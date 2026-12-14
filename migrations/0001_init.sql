-- Ceyvola store schema and starter catalogue.
-- Times are stored in Sri Lanka time (UTC+05:30).

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes'))
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL DEFAULT '',
  short_code TEXT NOT NULL DEFAULT '',
  scale TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  compare_price INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  specs TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes'))
);
CREATE INDEX idx_products_cat ON products(category_id);

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_images_product ON product_images(product_id);

-- Uploaded photos (resized in the browser to well under D1's 2 MB row limit)
CREATE TABLE media (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes'))
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE,
  access_key TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  status TEXT NOT NULL DEFAULT 'new',
  payment_ref TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes'))
);
CREATE INDEX idx_orders_status ON orders(status);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL
);
CREATE INDEX idx_items_order ON order_items(order_id);

CREATE TABLE admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', '+330 minutes'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE TABLE login_attempts (
  ip TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX idx_attempts_ip ON login_attempts(ip, attempted_at);

-- Starter catalogue
INSERT INTO categories (name, slug, description, sort_order) VALUES
  ('Aircraft models', 'aircraft-models', 'Die-cast airliners at 1:400 scale, about 16 cm long, each with a clear display stand.', 1),
  ('Diecast cars', 'diecast-cars', 'Die-cast car models are coming soon.', 2);

INSERT INTO products (category_id, name, slug, brand, short_code, scale, size, price, stock, specs, description, is_featured, sort_order) VALUES
  (1, 'SriLankan Airlines Airbus A320', 'srilankan-airlines-airbus-a320', 'SriLankan', 'A320', '1:400', '16 cm', 3000, 10,
   'Scale: 1:400
Length: 16 cm
Material: Die-cast metal
Stand: Clear display stand included',
   'The workhorse of SriLankan’s regional network, in the airline’s current livery with the peacock tail.

A 16 cm die-cast metal model at 1:400 scale. It comes with a clear stand, so it’s ready for a desk or shelf straight out of the box.', 1, 1),
  (1, 'Emirates Boeing 777', 'emirates-boeing-777', 'Emirates', 'B777', '1:400', '16 cm', 3000, 10,
   'Scale: 1:400
Length: 16 cm
Material: Die-cast metal
Stand: Clear display stand included',
   'The long-haul twin that connects Colombo to Dubai, in Emirates livery with gold titles and the flag tail.

A 16 cm die-cast metal model at 1:400 scale, supplied with a clear display stand.', 1, 2),
  (1, 'Emirates Airbus A380', 'emirates-airbus-a380', 'Emirates', 'A380', '1:400', '16 cm', 3200, 10,
   'Scale: 1:400
Length: 16 cm
Material: Die-cast metal
Stand: Clear display stand included',
   'The double-deck superjumbo in Emirates livery, with all four engines and the full upper-deck window line.

A 16 cm die-cast metal model at 1:400 scale, supplied with a clear display stand.', 1, 3);

INSERT INTO product_images (product_id, path, sort_order) VALUES
  (1, 'seed-srilankan-a320-1.jpg', 0),
  (1, 'seed-srilankan-a320-2.jpg', 1),
  (1, 'seed-srilankan-a320-3.jpg', 2),
  (1, 'seed-srilankan-a320-4.jpg', 3),
  (2, 'seed-emirates-b777-1.jpg', 0),
  (2, 'seed-emirates-b777-2.jpg', 1),
  (2, 'seed-emirates-b777-3.jpg', 2),
  (3, 'seed-emirates-a380-1.jpg', 0),
  (3, 'seed-emirates-a380-2.jpg', 1),
  (3, 'seed-emirates-a380-3.jpg', 2);
