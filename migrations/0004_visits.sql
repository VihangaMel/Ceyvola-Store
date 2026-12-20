-- Daily visitor counts for the dashboard. Totals only: nothing here identifies a person or a device.
-- Each number counts a visitor once per day, in Sri Lanka time.

CREATE TABLE daily_stats (
  day TEXT PRIMARY KEY,
  visitors INTEGER NOT NULL DEFAULT 0,
  carts INTEGER NOT NULL DEFAULT 0,
  checkouts INTEGER NOT NULL DEFAULT 0,
  orders INTEGER NOT NULL DEFAULT 0,
  whatsapp INTEGER NOT NULL DEFAULT 0
);

-- The dashboard reads orders by date
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
