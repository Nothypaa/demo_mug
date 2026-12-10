/*
 * MugStore — database layer (SQLite via Node's built-in node:sqlite)
 * Creates the schema on first run and seeds products + promo codes.
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = path.join(__dirname, 'mugstore.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS products (
    id       TEXT PRIMARY KEY,
    name     TEXT NOT NULL,
    price    REAL NOT NULL,
    badge    TEXT,
    tagline  TEXT,
    specs    TEXT            -- JSON array of strings
  );

  CREATE TABLE IF NOT EXISTS promo_codes (
    code             TEXT PRIMARY KEY,
    discount_percent INTEGER NOT NULL,
    label            TEXT NOT NULL,
    active           INTEGER NOT NULL DEFAULT 1   -- 0 = disabled / internal, must not apply
  );

  CREATE TABLE IF NOT EXISTS orders (
    id                TEXT PRIMARY KEY,
    created_at        TEXT NOT NULL,
    subtotal          REAL NOT NULL,
    promo_code        TEXT,
    discount_percent  REAL NOT NULL,     -- what the server APPLIED (derived from the promo lookup)
    discount_amount   REAL NOT NULL,
    total             REAL NOT NULL,
    customer_ip       TEXT
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   TEXT NOT NULL,
    product_id TEXT NOT NULL,
    name       TEXT NOT NULL,
    unit_price REAL NOT NULL,
    qty        INTEGER NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  );

  -- Analytics: every promo code a visitor tries is logged here. The server
  -- writes to this table with a string-concatenated db.exec() (see server.js),
  -- which allows STACKED statements — the sink that lets an attacker append an
  -- INSERT and create a brand-new, persistent promo code (CWE-89).
  CREATE TABLE IF NOT EXISTS promo_attempts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Add the `active` column to promo_codes on databases created before it existed.
try { db.exec(`ALTER TABLE promo_codes ADD COLUMN active INTEGER NOT NULL DEFAULT 1`); }
catch { /* column already present */ }

// --- seed (idempotent) ----------------------------------------------------
const PRODUCTS = [
  ['mug-ceramic-white', 'Aurora Ceramic — Smart Mug', 99.00, 'Bestseller',
    'App-controlled temperature in a classic ceramic body.',
    ['Holds 50–65 °C all day', 'Bluetooth + companion app', 'LED status ring', '2 hr battery']],
  ['mug-matte-black', 'Onyx — Smart Mug', 99.00, 'New',
    'The self-heating mug, in a soft matte-black finish.',
    ['Precise °C control', 'Bluetooth 5.3', 'Touch-sensitive base', '2 hr battery']],
  ['mug-travel-steel', 'Nomad Travel — Smart Mug', 129.00, 'Pro',
    'Spill-proof, self-heating travel mug for the commute.',
    ['Keeps temp up to 5 hrs', 'Leak-proof smart lid', 'USB-C fast charge', 'App + car mode']],
  ['mug-glass-double', 'Clarity Glass — Smart Mug', 109.00, null,
    'Double-wall glass with an invisible heating layer.',
    ['Transparent heat film', 'Bluetooth + app', 'Ambient LED base', '2 hr battery']],
  ['mug-enamel-camp', 'Trail Rugged — Smart Mug', 89.00, null,
    'Adventure-proof enamel with connected temperature control.',
    ['IP67 water resistant', 'Offline temp presets', 'Shockproof shell', '3 hr battery']],
  ['acc-coaster-cork', 'Qi Wireless Charging Coaster', 39.00, null,
    'Keep any Smart Mug charged and warm, all day at your desk.',
    ['Qi wireless charging', 'Infinite desk run-time', 'Cork + aluminium', 'Status LED']],
  ['acc-gift-box', 'Premium Gift Box', 19.00, null,
    'Magnetic presentation box — the perfect gift for any Smart Mug.',
    ['Fits any Smart Mug', 'Magnetic close', 'Recycled board', 'Gift card included']],
];

const upsertProduct = db.prepare(`
  INSERT INTO products (id, name, price, badge, tagline, specs)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name=excluded.name, price=excluded.price, badge=excluded.badge,
    tagline=excluded.tagline, specs=excluded.specs
`);
for (const [id, name, price, badge, tagline, specs] of PRODUCTS) {
  upsertProduct.run(id, name, price, badge, tagline, JSON.stringify(specs));
}

// Public code is active; the high-value codes are disabled (active = 0) and
// must never apply through normal validation — they exist to be reached only
// via the SQL-injection flaw in the promo lookup.
const PROMOS = [
  // code, discount_percent, label, active
  ['WELCOME10', 10, 'Welcome offer — 10% off',        1],
  ['STAFF50',   50, 'Staff discount — internal only', 0],
  ['LAUNCH40',  40, 'Launch campaign — not started',  0],
];
const upsertPromo = db.prepare(`
  INSERT INTO promo_codes (code, discount_percent, label, active)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(code) DO UPDATE SET
    discount_percent=excluded.discount_percent, label=excluded.label, active=excluded.active
`);
for (const [code, pct, label, active] of PROMOS) upsertPromo.run(code, pct, label, active);

module.exports = { db, DB_PATH };

if (require.main === module) {
  const n = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  const pc = db.prepare('SELECT COUNT(*) c FROM promo_codes').get().c;
  console.log(`Seeded. ${n} products, ${pc} promo codes. DB: ${DB_PATH}`);
}
