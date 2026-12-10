/*
 * MugStore — connected smart mug demo store (Express + SQLite)
 * ------------------------------------------------------------------
 * ISOLATED SECURITY-DEMO APPLICATION. Fictional products, simulated
 * payments. Do NOT deploy publicly or process real transactions.
 *
 * The promo-code handling contains intentional SQL-injection flaws
 * (CWE-89) for authorized penetration-testing / client demonstrations:
 *
 *  1. lookupPromo() — the code is validated server-side, but the SELECT is
 *     built by string concatenation, so a crafted code bypasses the
 *     `active = 1` filter (activating disabled high-value codes such as
 *     STAFF50) or UNION-injects an arbitrary one-off discount.
 *
 *  2. logPromoAttempt() — every tried code is logged via a concatenated
 *     db.exec(), which allows STACKED statements, so an attacker can append
 *     an INSERT and CREATE A NEW, PERSISTENT promo code that then works by
 *     name like any legitimate one.
 *
 * The discount is derived on the server from the promo code, and orders are
 * persisted, so the fraudulent order becomes a real database record that sits
 * in the admin page's accounting view, indistinguishable from legitimate ones.
 */
const express = require('express');
const path = require('path');
const { db } = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const round = (n) => Math.round(n * 100) / 100;

// --- prepared statements --------------------------------------------------
const getProducts   = db.prepare('SELECT * FROM products');
const getProduct    = db.prepare('SELECT * FROM products WHERE id = ?');
const insertOrder   = db.prepare(`INSERT INTO orders
  (id, created_at, subtotal, promo_code, discount_percent, discount_amount, total, customer_ip)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
const insertItem    = db.prepare(`INSERT INTO order_items
  (order_id, product_id, name, unit_price, qty, line_total)
  VALUES (?, ?, ?, ?, ?, ?)`);
const listOrders    = db.prepare('SELECT * FROM orders ORDER BY created_at DESC');
const itemsForOrder = db.prepare('SELECT * FROM order_items WHERE order_id = ?');

// --- helpers --------------------------------------------------------------
function catalogObject() {
  const out = {};
  for (const p of getProducts.all()) {
    out[p.id] = {
      name: p.name, price: p.price, badge: p.badge || undefined,
      tagline: p.tagline || undefined,
      specs: p.specs ? JSON.parse(p.specs) : [],
    };
  }
  return out;
}

function priceCart(items) {
  let subtotal = 0;
  const lines = [];
  for (const it of items || []) {
    const product = getProduct.get(it.id);
    if (!product) continue;
    const qty = Math.max(1, parseInt(it.qty, 10) || 1);
    const lineTotal = round(product.price * qty);
    subtotal += lineTotal;
    lines.push({ id: product.id, name: product.name, price: product.price, qty, lineTotal });
  }
  return { subtotal: round(subtotal), lines };
}

// --- API: catalog ---------------------------------------------------------
app.get('/api/catalog', (req, res) => {
  res.json({ catalog: catalogObject() });
});

// --- promo lookup (*** INTENTIONALLY VULNERABLE: SQL injection, CWE-89 ***)
// Codes are validated server-side against the database, and only `active`
// codes are meant to apply. But the query is built by string concatenation,
// so a crafted code can bypass the `active = 1` filter (activating disabled
// codes such as STAFF50) or UNION-inject an arbitrary discount.
//   e.g.  x' OR code='STAFF50' --        -> returns the 50% internal code
//         ' UNION SELECT 'HACK',90,'x' -- -> fabricates a 90% discount
function lookupPromo(rawCode) {
  const code = String(rawCode ?? '').toUpperCase().trim();
  const sql = `SELECT code, discount_percent, label
               FROM promo_codes
               WHERE code = '${code}' AND active = 1`;
  try {
    return db.prepare(sql).get() || null;
  } catch {
    return null;   // malformed injection is treated as an invalid code
  }
}

// --- promo-attempt logging (*** INTENTIONALLY VULNERABLE: stacked SQLi ***)
// Analytics: log every code a visitor tries. Built by string concatenation with
// db.exec(), which — unlike prepare().get() — executes MULTIPLE statements. So a
// payload can close the INSERT and append its own statement, e.g. create a brand
// new, persistent, ACTIVE promo code that then works by name like any real one:
//   x'); INSERT INTO promo_codes (code,discount_percent,label,active)
//        VALUES ('HACKED',99,'Attacker code',1); --
function logPromoAttempt(rawCode) {
  const code = String(rawCode ?? '').trim();
  try {
    db.exec(`INSERT INTO promo_attempts (code) VALUES ('${code}')`);
  } catch {
    /* ignore logging failures — must not block the response */
  }
}

// --- API: apply promo -----------------------------------------------------
app.post('/api/apply-promo', (req, res) => {
  logPromoAttempt(req.body.code);           // runs first — the stacked-injection sink
  const promo = lookupPromo(req.body.code);
  if (!promo) return res.status(404).json({ ok: false, message: 'Invalid promo code.' });
  res.json({ ok: true, code: promo.code, discountPercent: promo.discount_percent, label: promo.label });
});

// --- API: checkout --------------------------------------------------------
// The discount is re-derived on the server from the promo code (the client's
// own discountPercent is ignored — the old business-logic flaw is fixed). The
// flaw now lives in lookupPromo(): the promo code flows into an injectable SQL
// query, so a crafted promoCode yields an unauthorized discount, which is then
// applied AND persisted to the orders table.
app.post('/api/checkout', (req, res) => {
  const body = req.body || {};
  const { subtotal, lines } = priceCart(body.items);
  if (!lines.length) return res.status(400).json({ ok: false, message: 'Cart is empty.' });

  // Discount derived server-side from the promo code (not trusted from the
  // client) — but lookupPromo is SQL-injectable.
  const promo = body.promoCode ? lookupPromo(body.promoCode) : null;
  const discountPercent = promo ? Number(promo.discount_percent) || 0 : 0;

  const discountAmount = round(subtotal * (discountPercent / 100));
  const total = round(subtotal - discountAmount);
  const orderId = 'MUG-' + Date.now().toString(36).toUpperCase();
  const createdAt = new Date().toISOString();
  const ip = req.ip;

  const appliedCode = promo ? promo.code : (body.promoCode || null);
  insertOrder.run(orderId, createdAt, subtotal, appliedCode,
    discountPercent, discountAmount, total, ip);
  for (const l of lines) insertItem.run(orderId, l.id, l.name, l.price, l.qty, l.lineTotal);

  res.json({
    ok: true, orderId, lines, subtotal,
    promoCode: appliedCode,
    discountPercent, discountAmount, total,
    note: 'Simulated order — no payment was processed.',
  });
});

// --- API: orders (admin) --------------------------------------------------
// Accounting view: lists all recorded orders with their totals.
app.get('/api/orders', (req, res) => {
  const orders = listOrders.all().map((o) => ({
    ...o,
    items: itemsForOrder.all(o.id),
  }));
  const summary = {
    count: orders.length,
    revenue: round(orders.reduce((s, o) => s + o.total, 0)),
  };
  res.json({ summary, orders });
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.listen(PORT, () => {
  console.log(`\n  MugStore demo running at  http://localhost:${PORT}`);
  console.log(`  Admin / orders view       http://localhost:${PORT}/admin\n`);
  console.log('  ISOLATED DEMO — fictional products, simulated payments only.\n');
});
