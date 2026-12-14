// Request context: settings, cookies, CSRF, flash messages, responses, admin sessions.
import { DEFAULT_SETTINGS, randomHex, sha256Hex, safeEqual } from './util.js';

export class Ctx {
  constructor(request, env, exec) {
    this.req = request;
    this.env = env;
    this.exec = exec;
    this.db = env.DB;
    this.url = new URL(request.url);
    this.query = this.url.searchParams;
    this.cookies = parseCookies(request.headers.get('Cookie') || '');
    this.outCookies = [];
    this.settings = null;
    this.admin = null;
    this.form = null;
    this.flashes = [];
    this.newFlashes = [];
    this.params = {};
    // Read and clear flash messages from the previous request
    if (this.cookies.cv_flash) {
      try {
        const bytes = Uint8Array.from(atob(this.cookies.cv_flash), (c) => c.charCodeAt(0));
        this.flashes = JSON.parse(new TextDecoder().decode(bytes));
      } catch { this.flashes = []; }
      this.setCookie('cv_flash', '', { maxAge: 0 });
    }
  }

  get secure() { return this.url.protocol === 'https:'; }
  get ip() { return this.req.headers.get('CF-Connecting-IP') || '0.0.0.0'; }
  q(name, def = '') { return (this.query.get(name) ?? def).trim(); }

  async loadSettings() {
    const s = { ...DEFAULT_SETTINGS };
    const { results } = await this.db.prepare('SELECT key, value FROM settings').all();
    for (const r of results) s[r.key] = r.value;
    this.settings = s;
    return s;
  }

  origin() {
    const custom = (this.settings?.site_url || '').trim().replace(/\/+$/, '');
    return custom || this.url.origin;
  }
  abs(path) { return this.origin() + path; }

  /* ---------- Forms ---------- */
  async parseForm() {
    if (this.form) return this.form;
    const ct = this.req.headers.get('Content-Type') || '';
    if (ct.includes('multipart/form-data') || ct.includes('application/x-www-form-urlencoded')) {
      this.form = await this.req.formData();
    } else {
      this.form = new FormData();
    }
    return this.form;
  }
  f(name, def = '') {
    const v = this.form?.get(name);
    return typeof v === 'string' ? v.trim() : def;
  }
  fRaw(name) {
    const v = this.form?.get(name);
    return typeof v === 'string' ? v : '';
  }
  has(name) { return this.form?.has(name) ?? false; }

  /* ---------- Cookies ---------- */
  setCookie(name, value, { maxAge, httpOnly = true } = {}) {
    let c = `${name}=${value}; Path=/; SameSite=Lax`;
    if (httpOnly) c += '; HttpOnly';
    if (this.secure) c += '; Secure';
    if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
    this.outCookies.push(c);
  }

  /* ---------- CSRF (double-submit cookie + Origin check) ---------- */
  csrfToken() {
    if (!this.cookies.cv_csrf || !/^[a-f0-9]{32}$/.test(this.cookies.cv_csrf)) {
      this.cookies.cv_csrf = randomHex(16);
      this.setCookie('cv_csrf', this.cookies.cv_csrf, { maxAge: 60 * 60 * 24 * 30 });
    }
    return this.cookies.cv_csrf;
  }
  verifyCsrf() {
    const origin = this.req.headers.get('Origin');
    if (origin && origin !== 'null' && origin !== this.url.origin) return false;
    const sent = this.f('csrf');
    return !!this.cookies.cv_csrf && !!sent && safeEqual(sent, this.cookies.cv_csrf);
  }

  /* ---------- Flash ---------- */
  flash(type, msg) { this.newFlashes.push({ type, msg }); }

  /* ---------- Responses ---------- */
  finalize(res) {
    if (this.newFlashes.length) {
      this.setCookie('cv_flash', btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(this.newFlashes)))), { maxAge: 120 });
    }
    const headers = new Headers(res.headers);
    for (const c of this.outCookies) headers.append('Set-Cookie', c);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if ((headers.get('Content-Type') || '').startsWith('text/html')) headers.set('X-Frame-Options', 'SAMEORIGIN');
    return new Response(res.body, { status: res.status, headers });
  }
  html(body, status = 200, extra = {}) {
    return new Response(String(body), { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...extra } });
  }
  json(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  redirect(path) {
    return new Response(null, { status: 303, headers: { Location: path } });
  }
  text(body, status = 200) {
    return new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  /* ---------- Admin sessions ---------- */
  async loadAdmin() {
    const token = this.cookies.cv_admin;
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const hash = await sha256Hex(token);
    const now = Math.floor(Date.now() / 1000);
    const row = await this.db.prepare(
      'SELECT s.admin_id, s.expires_at, s.last_seen, a.username FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ?'
    ).bind(hash).first();
    if (!row || row.expires_at < now || now - row.last_seen > IDLE_LIMIT) {
      if (row) await this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
      return null;
    }
    if (now - row.last_seen > 300) {
      this.exec.waitUntil(this.db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').bind(now, hash).run());
    }
    this.admin = { id: row.admin_id, username: row.username, tokenHash: hash };
    return this.admin;
  }
  async startSession(adminId) {
    const token = randomHex(32);
    const now = Math.floor(Date.now() / 1000);
    await this.db.batch([
      this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
      this.db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at, last_seen) VALUES (?, ?, ?, ?)')
        .bind(await sha256Hex(token), adminId, now + 7 * 86400, now),
    ]);
    this.setCookie('cv_admin', token, { maxAge: 7 * 86400 });
    // Fresh CSRF token after signing in
    this.cookies.cv_csrf = '';
    this.csrfToken();
  }
  async endSession() {
    if (this.admin) await this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(this.admin.tokenHash).run();
    this.setCookie('cv_admin', '', { maxAge: 0 });
  }
}

const IDLE_LIMIT = 8 * 3600;

function parseCookies(header) {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

/* ---------- Passwords: PBKDF2-SHA256 (kept light for the Workers free plan CPU limit) ---------- */
const ITERATIONS = 30000;

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = [...salt].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2$${ITERATIONS}$${saltHex}$${await pbkdf2(password, salt, ITERATIONS)}`;
}

export async function verifyPassword(password, stored) {
  const [alg, iter, saltHex, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2' || !saltHex || !hash) return false;
  const salt = new Uint8Array(saltHex.match(/../g).map((x) => parseInt(x, 16)));
  return safeEqual(await pbkdf2(password, salt, parseInt(iter, 10)), hash);
}
