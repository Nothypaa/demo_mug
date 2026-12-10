// MugStore admin — orders dashboard
const euro = (n) => '€' + Number(n).toFixed(2);
const fmtTime = (iso) => new Date(iso).toLocaleString();

async function load() {
  const r = await fetch('/api/orders');
  const { summary, orders } = await r.json();

  document.getElementById('stats').innerHTML = `
    <div class="stat"><div class="stat-k">${summary.count}</div><div class="stat-l">Orders</div></div>
    <div class="stat"><div class="stat-k">${euro(summary.revenue)}</div><div class="stat-l">Revenue collected</div></div>`;

  const body = document.getElementById('ordersBody');
  document.getElementById('emptyMsg').hidden = orders.length > 0;
  body.innerHTML = orders.map((o) => {
    const items = o.items.map((i) => `${i.qty}× ${i.name}`).join('<br>');
    return `<tr>
      <td class="mono">${o.id}</td>
      <td class="nowrap">${fmtTime(o.created_at)}</td>
      <td class="items">${items}</td>
      <td>${euro(o.subtotal)}</td>
      <td>${o.promo_code || '—'}</td>
      <td class="total">${euro(o.total)}</td>
    </tr>`;
  }).join('');
}

document.getElementById('refreshBtn').onclick = load;
load();
setInterval(load, 4000);   // live-ish refresh for the demo
