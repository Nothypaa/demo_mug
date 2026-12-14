/*
 * MugStore — connected smart mug demo store (Express + SQLite)
 * ------------------------------------------------------------------
 * ISOLATED SECURITY-DEMO APPLICATION. Fictional products, simulated
 * payments. Do NOT deploy publicly or process real transactions.
 *
 * The promo-code handling contains intentional SQL-injection flaws
 * (CWE-89) for authorized penetration-testing / client demonstrations.
 * The user-supplied code is concatenated straight into SQL that is built
 * inside the request handlers (where `req.body` is in scope — the way a
 * lot of real code is written), which gives two injectable sinks:
 *
 *  1. SELECT lookup (db.prepare, single statement -> READ only):
 *     the code is validated server-side, but concatenated, so a crafted
 *     value bypasses the `active = 1` filter (activating disabled high-value
 *     codes such as STAFF50) or UNION-injects an arbitrary one-off discount.
 *       e.g.  x' OR code='STAFF50' --
 *
 *  2. Attempt log (db.exec, STACKED statements -> WRITE):
 *     every tried code is logged with a concatenated db.exec(), which — unlike
 *     prepare().get() — runs MULTIPLE statements, so an attacker can append an
 *     INSERT and CREATE A NEW, PERSISTENT, ACTIVE promo code that then works by
 *     name like any legitimate one.
 *       e.g.  x'); INSERT INTO promo_codes (code,discount_percent,label,active)
 *             VALUES ('HACKED',99,'Attacker code',1); --
 *
 * Because the tainted value (req.body) and the concatenated SQL live in the
 * same function, a stock SAST taint rule detects both sinks out of the box
 * (OpenGrep / Semgrep `javascript.express.security.injection.tainted-sql-string`,
 * CWE-89). See the README for the scan commands and the parameterized fix.
 */
const express = require('express');
const path = require('path');
const { db } = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const round = (n) => Math.round(n * 100) / 100;

// --- prepared statements (these are SAFE: parameterized with ?) ------------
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

// --- API: apply promo (*** INTENTIONALLY VULNERABLE: SQL injection, CWE-89 ***)
// The SQL is concatenated from req.body here in the handler, so both sinks are
// visible to a SAST taint scan (tainted source -> SQL string construction).
app.post('/api/apply-promo', (req, res) => {
  // (1) STACKED-INJECTION SINK — attempt logging via a concatenated db.exec().
  // db.exec() runs multiple statements, so a payload can close this INSERT and
  // append its own (e.g. create a new, persistent, active promo code).
  const attempted = String(req.body.code ?? '').trim();
  try {
    db.exec(`INSERT INTO promo_attempts (code) VALUES ('${attempted}')`);
  } catch {
    /* ignore logging failures — must not block the response */
  }

  // (2) SELECT-INJECTION SINK — code is validated server-side, but concatenated,
  // so a crafted value bypasses the `active = 1` filter or UNION-injects a row.
  const code = String(req.body.code ?? '').toUpperCase().trim();
  let promo = null;
  try {
    promo = db.prepare(
      `SELECT code, discount_percent, label
       FROM promo_codes
       WHERE code = '${code}' AND active = 1`
    ).get() || null;
  } catch {
    promo = null;   // a malformed injection is treated as an invalid code
  }

  if (!promo) return res.status(404).json({ ok: false, message: 'Invalid promo code.' });
  res.json({ ok: true, code: promo.code, discountPercent: promo.discount_percent, label: promo.label });
});

// --- API: checkout --------------------------------------------------------
// The discount is re-derived on the server from the promo code (the client's
// own discountPercent is ignored — the old business-logic flaw is fixed). The
// flaw now lives in the concatenated promo SELECT below: a crafted promoCode
// yields an unauthorized discount, which is then applied AND persisted.
app.post('/api/checkout', (req, res) => {
  const body = req.body || {};
  const { subtotal, lines } = priceCart(body.items);
  if (!lines.length) return res.status(400).json({ ok: false, message: 'Cart is empty.' });

  // SELECT-INJECTION SINK — promo code concatenated straight into the query.
  let promo = null;
  if (body.promoCode) {
    const promoCode = String(req.body.promoCode ?? '').toUpperCase().trim();
    try {
      promo = db.prepare(
        `SELECT code, discount_percent, label
         FROM promo_codes
         WHERE code = '${promoCode}' AND active = 1`
      ).get() || null;
    } catch {
      promo = null;
    }
  }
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
