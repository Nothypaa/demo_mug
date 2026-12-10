# MugStore — Connected Smart Mug Demo Store

## Introduction

A polished online store for **connected (smart) mugs** — app-controlled,
self-heating, Bluetooth — used to **demonstrate a web application security
vulnerability to clients during professional presentations**.

The store looks and behaves like a real, modern e-commerce site, while the
backend contains **one realistic, intentional business-logic vulnerability**:
the checkout endpoint trusts a discount value supplied by the customer instead
of enforcing it on the server.

The goal is to make a non-technical audience immediately understand the flaw,
its business impact, and why application security testing matters — in a few
simple steps.

> Isolated demonstration environment. Fictional products, simulated payments.
> Never deploy publicly and never process real transactions.

## Explanations

### Features

* Storefront for connected smart mugs:
  * hero / brand section
  * "How it works" (pair → set temperature → sip)
  * product grid with images, prices, badges, and feature chips
  * companion-app / story section
* Shopping cart:
  * add / increase / decrease / remove items
  * slide-out cart drawer with live totals
* Promo codes:
  * apply `WELCOME10` for a legitimate 10% discount
* Checkout:
  * simulated order with confirmation + receipt
* **Intentional vulnerability (the demonstration subject):**
  * the server trusts the client-supplied `discountPercent` at checkout
  * a tampered request (e.g. `10` → `90`) is applied verbatim by the backend

### Out of scope

* Real user accounts / login
* Real payment processing
* Real inventory, shipping, or fulfilment
* Teams, admin panels, analytics
* Any additional vulnerabilities beyond the single demo flaw
* Mobile app / companion app (referenced in copy only, not built)

## Product behavior

* Visitors see a realistic connected-mug storefront and can browse products.
* Adding items opens the cart drawer; totals update live.
* Applying `WELCOME10` shows a 10% discount and the reduced total.
* Checkout returns a simulated order (order id + receipt); no payment occurs.
* The final price is computed **on the server** from the submitted order.
* **By design**, the server uses the discount percentage from the request body
  rather than re-deriving it from the promo code — this is the vulnerability.
* The demo must be reproducible consistently (predefined cart + `WELCOME10`).
* No technical details, code, or security terminology are shown to the customer.

## Stack

* Frontend: Raw HTML, CSS, and JavaScript (no framework)
* Backend: Node.js + **Express**
* Database: **SQLite** via Node's built-in `node:sqlite` (file `mugstore.db`, no native build)
* Persistence: products, promo codes, and **orders** stored in SQLite
* Admin: `/admin` orders dashboard that flags tampered discounts and totals the loss
* Assets: Static product images served from `public/images/`

## Data model

Minimal, in-memory (no persistence required for the demo).

### catalog item

* id
* name
* price
* tagline (optional)
* badge (optional)
* specs (optional, list of feature chips)

### promo code

* code
* discountPercent  — the **authorized, server-side** discount
* label

### checkout request (from client)

* items: [ { id, qty } ]
* promoCode (optional)
* discountPercent  — **client-supplied; intentionally trusted by the server**

### orders (persisted)

* id, created_at, subtotal
* promo_code
* discount_percent  — **the value the server APPLIED (client-supplied: the flaw)**
* discount_amount, total, customer_ip

### order_items (persisted)

* order_id, product_id, name, unit_price, qty, line_total

## API behavior

* `GET  /api/catalog`       — return the product catalog (from DB)
* `POST /api/apply-promo`   — validate a code, return its authorized discount
* `POST /api/checkout`      — compute totals, **persist the order**, return it
* `GET  /api/orders`        — admin: all orders + items, with suspicious-discount flags and loss
* `GET  /admin`             — admin orders dashboard page

Notes:

* `/api/apply-promo` validates `WELCOME10` correctly server-side.
* `/api/checkout` **intentionally** trusts `body.discountPercent` instead of
  re-deriving it from the promo code. This is the demonstrated flaw.
* The vulnerability must remain realistic enough for scanners and penetration
  testing tools to identify.

## Vulnerability specification (the demo)

* **Type:** Business Logic / Broken Access Control (OWASP A01:2021)
* **CWE:** CWE-602 (client-side enforcement of server-side security), CWE-20
* **Where:** `POST /api/checkout` in `server.js`
* **Trigger:** change `discountPercent` in the checkout request (`10` → `90`)
* **Effect:** backend recalculates the total using the tampered discount
  (e.g. €238 cart → €23.80 paid)
* **The fix (for the remediation part of the talk):** ignore the client value
  and re-derive the discount from the promo code on the server.

## UI requirements

### Pages / sections

* Landing / hero with product positioning
* "How it works" steps
* Product grid (smart mugs + accessories)
* Companion-app / story section
* Cart drawer with promo field and totals
* Order confirmation modal with receipt

### UX rules

* Clean, modern, uncluttered e-commerce look
* Clear labels; friendly promo success / error messages
* Live cart totals; obvious primary actions (Add to cart, Checkout)
* No technical or security wording anywhere in the customer-facing UI
* Responsive down to phone width

## Definition of done

The demo is complete only when:

* the storefront looks like a real, modern connected-mug shop
* a user can add items, apply `WELCOME10`, and see a 10% discount
* checkout returns a simulated order with a correct server-computed total
* the discount can be tampered (10% → 90%) and the **backend honours it**
* the difference between the legitimate and manipulated price is visually clear
* the scenario reproduces consistently for a live client meeting
* the app runs without major errors

## Style guidance

* Polished, professional, minimal e-commerce aesthetic
* Keep customer-facing copy simple and benefit-focused
* Consistent spacing and component structure
* Make primary actions obvious
* Reserve all technical / security explanation for the presenter, never the UI
