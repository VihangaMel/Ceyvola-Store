#!/usr/bin/env node
// One-command setup for the Ceyvola store on Cloudflare.
//   npm run setup            -> sign in, create the database, load the catalogue, publish the site
//   npm run connect-domain   -> also serve the site on ceyvola.com and www.ceyvola.com
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const CONFIG = path.join(root, 'wrangler.jsonc');
const DOMAIN = 'ceyvola.com';
const DB_NAME = 'ceyvola';
const wantDomain = process.argv.includes('--domain');

const say = (msg) => console.log(`\n\x1b[1m▸ ${msg}\x1b[0m`);
const fail = (msg) => { console.error(`\n\x1b[31m✖ ${msg}\x1b[0m\n`); process.exit(1); };

const WRANGLER = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'wrangler.cmd' : 'wrangler');

function run(args, { capture = false, allowFail = false, cwd = root } = {}) {
  const res = spawnSync(WRANGLER, args, {
    cwd,
    stdio: capture ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0 && !allowFail) {
    if (capture) console.error(res.stdout, res.stderr);
    fail(`This step failed: wrangler ${args.join(' ')}`);
  }
  return res;
}

const [major] = process.versions.node.split('.').map(Number);
if (major < 18) fail(`Node.js 18 or newer is needed (you have ${process.versions.node}). Install the LTS version from https://nodejs.org`);

if (!existsSync(path.join(root, 'node_modules', 'wrangler'))) {
  say('Installing tools (one time)…');
  const r = spawnSync('npm', ['install'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) fail('npm install failed. Check your internet connection and try again.');
}

say('Checking your Cloudflare sign-in…');
const who = run(['whoami'], { capture: true, allowFail: true });
if (who.status !== 0 || /not authenticated|You are not logged in/i.test(who.stdout + who.stderr)) {
  say('A browser window will open. Sign in to Cloudflare and click “Allow”.');
  run(['login']);
}

let config = readFileSync(CONFIG, 'utf8');
if (config.includes('REPLACED_BY_SETUP_SCRIPT')) {
  say(`Creating the “${DB_NAME}” database on Cloudflare D1…`);
  const findDb = () => {
    const list = run(['d1', 'list', '--json'], { capture: true });
    try {
      const dbs = JSON.parse(list.stdout.slice(list.stdout.indexOf('[')));
      return dbs.find((d) => d.name === DB_NAME);
    } catch { return null; }
  };
  let db = findDb();
  if (!db) {
    // Run outside the project so Wrangler doesn't try to edit wrangler.jsonc itself
    run(['d1', 'create', DB_NAME, '--location', 'apac'], { cwd: os.tmpdir() });
    db = findDb();
  }
  if (!db?.uuid) fail('Couldn’t find the new database ID. Run “npx wrangler d1 list” and paste the ID for “ceyvola” into wrangler.jsonc as database_id.');
  config = config.replace('"database_id": "REPLACED_BY_SETUP_SCRIPT"', `"database_id": "${db.uuid}"`);
  writeFileSync(CONFIG, config);
  console.log(`  Database ID ${db.uuid} saved in wrangler.jsonc`);
}

say('Loading the store tables and your 3 starter products…');
run(['d1', 'migrations', 'apply', DB_NAME, '--remote']);

if (wantDomain && !config.includes('"custom_domain"')) {
  say(`Connecting ${DOMAIN} and www.${DOMAIN}…`);
  config = config.replace(
    /\n(\s*)"observability"/,
    `\n$1"routes": [\n$1  { "pattern": "${DOMAIN}", "custom_domain": true },\n$1  { "pattern": "www.${DOMAIN}", "custom_domain": true }\n$1],\n$1"observability"`,
  );
  writeFileSync(CONFIG, config);
}

say('Publishing the site…');
const dep = run(['deploy'], { capture: true });
process.stdout.write(dep.stdout);
const url = (dep.stdout.match(/https:\/\/[^\s]+workers\.dev/) || [])[0];

console.log('\n\x1b[32m✔ Your store is live.\x1b[0m');
if (url) console.log(`  Test address: ${url}`);
if (wantDomain || config.includes('"custom_domain"')) console.log(`  Your address: https://${DOMAIN}`);
console.log(`  Admin: add /admin to the address, then enter the setup key from README.md.\n`);
