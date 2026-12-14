// Shared catalogue queries
export async function activeCategories(db) {
  const { results } = await db.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
     FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.name`
  ).all();
  return results;
}

export async function attachImages(db, products) {
  if (!products.length) return products;
  const ids = products.map((p) => Number(p.id)).filter(Number.isFinite);
  const { results } = await db.prepare(
    `SELECT product_id, path FROM product_images WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY sort_order, id`
  ).bind(...ids).all();
  const map = {};
  for (const r of results) (map[r.product_id] ||= []).push(r.path);
  for (const p of products) {
    p.images = map[p.id] || [];
    p.image = p.images[0] || null;
  }
  return products;
}

export async function findProductBySlug(db, slug) {
  const p = await db.prepare(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p
     LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND p.is_active = 1`
  ).bind(slug).first();
  if (!p) return null;
  return (await attachImages(db, [p]))[0];
}

export async function saveSettings(db, values) {
  const st = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  await db.batch(Object.entries(values).map(([k, v]) => st.bind(k, String(v))));
}
