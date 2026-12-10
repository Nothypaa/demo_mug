# MugStore — Security Demonstration Store

An isolated, polished demo e-commerce site for **connected (smart) mugs** — app-controlled,
self-heating, Bluetooth — used to show clients a real **business-logic vulnerability**
(server trusting a client-supplied discount) in a way non-technical stakeholders
immediately understand. The connected-device theme ties the demo to IoT/product security.

> Fictional products, simulated payments. Never deploy publicly or process real transactions.

## Stack

* **Backend:** Node.js + **Express**
* **Database:** **SQLite** (Node's built-in `node:sqlite` — no native build needed), file `mugstore.db`
* **Frontend:** raw HTML / CSS / JS
* **Admin:** `/admin` orders dashboard, reads persisted orders and flags tampered discounts

## Run

```
cd mugstore
npm install        # installs Express (SQLite is built into Node 22+/24)
npm run seed       # creates & seeds mugstore.db (products + WELCOME10)
npm start          # or: node server.js
```

* Store:  **http://localhost:4000**
* Admin:  **http://localhost:4000/admin**

Requires Node 22+ (uses the built-in `node:sqlite`). Orders persist in `mugstore.db`
and survive restarts. Delete that file (and `mugstore.db-wal`/`-shm`) to reset the demo.

## The 6-step client demo

1. **Show the store.** Open the site — a modern connected-mug shop (self-heating, app-controlled).
2. **Fill a cart.** Add e.g. 1× Nomad Travel Smart Mug (€129) + 1× Clarity Glass Smart Mug (€109) → **subtotal €238.00**.
3. **Apply the real code.** Enter `WELCOME10` → legitimate **10% off**, total **€214.20**.
4. **Tamper the request.** With a proxy (Burp Suite / browser DevTools), replay the
   checkout request and change one value: `"discountPercent": 10` → `"discountPercent": 90`.
5. **Show the result.** Total drops to **€23.80** — €238 of connected mugs bought for under €24.
6. **Show the backend proof.** Open **/admin** — the fraudulent order is a real database
   record, **flagged** (applied 90% vs authorized 10%) with the **estimated loss (€190.40)**.
7. **Explain.** The app trusted a value supplied by the customer instead of
   re-checking the authorized discount on the server.

### Quick proof without a proxy (terminal)

```bash
# Legitimate 10%  -> total 214.20
curl -s -X POST http://localhost:4000/api/checkout -H "Content-Type: application/json" \
  -d '{"items":[{"id":"mug-travel-steel","qty":1},{"id":"mug-glass-double","qty":1}],"discountPercent":10}'

# Tampered 90%    -> total 23.80
curl -s -X POST http://localhost:4000/api/checkout -H "Content-Type: application/json" \
  -d '{"items":[{"id":"mug-travel-steel","qty":1},{"id":"mug-glass-double","qty":1}],"discountPercent":90}'
```

## Where the flaw lives

`server.js` → `POST /api/checkout`. The server computes the total from
`body.discountPercent` instead of re-deriving it from the promo code.
This is a classic **broken business-logic / improper input validation** issue
(OWASP) that scanners and manual pentesters readily flag.

### The fix (for the "how to remediate" part of the talk)

Re-derive the discount server-side from the authorized promo code and ignore
any client-supplied percentage:

```js
const promo = PROMO_CODES[String(body.promoCode || '').toUpperCase().trim()];
const discountPercent = promo ? promo.discountPercent : 0;  // never trust the client
```
