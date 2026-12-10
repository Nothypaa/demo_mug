// MugStore storefront — demo client
const imgFor = (id) => `/images/${id}.png`;
const euro = (n) => '€' + Number(n).toFixed(2);

let CATALOG = {};
let cart = {};            // { id: qty }
let promo = null;         // { code, discountPercent } once applied

// --- load catalog -----------------------------------------------------
fetch('/api/catalog').then(r => r.json()).then(({ catalog }) => {
  CATALOG = catalog;
  renderProducts();
});

function renderProducts() {
  const grid = document.getElementById('productGrid');
  grid.innerHTML = '';
  for (const [id, p] of Object.entries(CATALOG)) {
    const el = document.createElement('div');
    el.className = 'card';
    const badge = p.badge ? `<span class="card-badge">${p.badge}</span>` : '';
    const specs = (p.specs || []).map(s => `<li>${s}</li>`).join('');
    el.innerHTML = `
      <div class="card-img">${badge}<img src="${imgFor(id)}" alt="${p.name}" loading="lazy"></div>
      <div class="card-body">
        <div class="card-name">${p.name}</div>
        ${p.tagline ? `<div class="card-tag">${p.tagline}</div>` : ''}
        <ul class="card-specs">${specs}</ul>
        <div class="card-foot">
          <span class="card-price">${euro(p.price)}</span>
          <button class="btn btn-primary" data-add="${id}">Add to cart</button>
        </div>
      </div>`;
    grid.appendChild(el);
  }
  grid.querySelectorAll('[data-add]').forEach(b =>
    b.onclick = () => addToCart(b.dataset.add));
}

// --- cart -------------------------------------------------------------
function addToCart(id) { cart[id] = (cart[id] || 0) + 1; renderCart(); }
function setQty(id, d) {
  cart[id] = (cart[id] || 0) + d;
  if (cart[id] <= 0) delete cart[id];
  renderCart();
}

function cartItemsArray() {
  return Object.entries(cart).map(([id, qty]) => ({ id, qty }));
}

function renderCart() {
  const box = document.getElementById('cartItems');
  const ids = Object.keys(cart);
  document.getElementById('cartCount').textContent =
    Object.values(cart).reduce((a, b) => a + b, 0);

  if (!ids.length) {
    box.innerHTML = '<p class="empty">Your cart is empty.</p>';
  } else {
    box.innerHTML = '';
    let subtotal = 0;
    for (const id of ids) {
      const p = CATALOG[id]; const qty = cart[id]; const line = p.price * qty;
      subtotal += line;
      const row = document.createElement('div');
      row.className = 'cart-line';
      row.innerHTML = `
        <div class="ci-img"><img src="${imgFor(id)}" alt="${p.name}"></div>
        <div>
          <div class="ci-name">${p.name}</div>
          <div class="ci-price">${euro(p.price)}</div>
          <div class="qty">
            <button data-dec="${id}">−</button><span>${qty}</span><button data-inc="${id}">+</button>
          </div>
        </div>
        <div class="ci-total">${euro(line)}</div>`;
      box.appendChild(row);
    }
    box.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => setQty(b.dataset.inc, 1));
    box.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => setQty(b.dataset.dec, -1));
  }
  updateTotals();
}

function updateTotals() {
  const subtotal = Object.entries(cart)
    .reduce((s, [id, qty]) => s + CATALOG[id].price * qty, 0);
  const dPct = promo ? promo.discountPercent : 0;
  const dAmt = subtotal * (dPct / 100);

  document.getElementById('sumSubtotal').textContent = euro(subtotal);
  const dLine = document.getElementById('discountLine');
  if (promo) {
    dLine.hidden = false;
    document.getElementById('discountLabel').textContent = `Discount (${promo.code} · ${dPct}%)`;
    document.getElementById('sumDiscount').textContent = '−' + euro(dAmt);
  } else dLine.hidden = true;
  document.getElementById('sumTotal').textContent = euro(subtotal - dAmt);
}

// --- promo ------------------------------------------------------------
document.getElementById('applyPromo').onclick = async () => {
  const code = document.getElementById('promoInput').value;
  const msg = document.getElementById('promoMsg');
  const r = await fetch('/api/apply-promo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await r.json();
  if (data.ok) {
    promo = { code: data.code, discountPercent: data.discountPercent, raw: code };
    msg.textContent = `✓ ${data.label} applied`;
    msg.className = 'promo-msg ok';
  } else {
    promo = null;
    msg.textContent = data.message || 'Invalid code';
    msg.className = 'promo-msg err';
  }
  updateTotals();
};

// --- checkout ---------------------------------------------------------
// Sends the cart and the promo code the shopper applied. The server re-derives
// the discount from that code — but its lookup is SQL-injectable, so an
// injected promo string (e.g. x' OR code='STAFF50' --) is honoured here too.
document.getElementById('checkoutBtn').onclick = async () => {
  if (!Object.keys(cart).length) return;
  const payload = {
    items: cartItemsArray(),
    promoCode: promo ? promo.raw : null,
  };
  const r = await fetch('/api/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const order = await r.json();
  showReceipt(order);
};

function showReceipt(order) {
  document.getElementById('orderId').textContent = 'Order ' + order.orderId;
  const box = document.getElementById('receipt');
  let html = order.lines.map(l =>
    `<div class="r-line"><span>${l.qty}× ${l.name}</span><span>${euro(l.lineTotal)}</span></div>`
  ).join('');
  html += `<div class="r-line"><span>Subtotal</span><span>${euro(order.subtotal)}</span></div>`;
  if (order.discountPercent) {
    html += `<div class="r-line r-disc"><span>Discount (${order.discountPercent}%)</span>` +
            `<span>−${euro(order.discountAmount)}</span></div>`;
  }
  html += `<div class="r-line r-total"><span>Total paid</span><span>${euro(order.total)}</span></div>`;
  box.innerHTML = html;
  document.getElementById('modalOverlay').classList.add('open');

  // reset
  cart = {}; promo = null;
  document.getElementById('promoInput').value = '';
  document.getElementById('promoMsg').textContent = '';
  renderCart();
}

// --- drawer / modal wiring -------------------------------------------
const overlay = document.getElementById('overlay');
const drawer = document.getElementById('cartDrawer');
function openCart() { drawer.classList.add('open'); overlay.classList.add('open'); }
function closeCart() { drawer.classList.remove('open'); overlay.classList.remove('open'); }
document.getElementById('cartBtn').onclick = openCart;
document.getElementById('closeCart').onclick = closeCart;
overlay.onclick = closeCart;
document.getElementById('modalClose').onclick =
  () => document.getElementById('modalOverlay').classList.remove('open');

renderCart();
