# REST API Reference — Sharma Medical Store (`/api/v1`)

All protected routes require an authenticated `HttpOnly` `sms_session` cookie. State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) except `/api/v1/auth/login` require header `X-CSRF-Token: <csrfToken>`.

## Auth & Users
- `POST /api/v1/auth/login` — Authenticate with `{ email, password }`; returns user, store, `csrfToken`.
- `POST /api/v1/auth/logout` — Revoke current session and clear cookie.
- `GET /api/v1/auth/me` — Current session, permissions, store profile, `csrfToken`.
- `GET /api/v1/roles` — Role-to-permission matrix.
- `GET /api/v1/users` / `POST /api/v1/users` / `PATCH /api/v1/users/:id` — Owner user management (last-owner safeguard).

## Dashboard, Search & Notifications
- `GET /api/v1/dashboard` — KPIs, 7-day sales/items trend, today stats, low stock, high demand, recent sales, SKU donut, alerts.
- `GET /api/v1/search?q=` — Role-scoped Ctrl+K global search across products, batches, suppliers, invoices.
- `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`.

## Inventory & Analysis
- `GET /api/v1/products`, `GET /api/v1/products/:id`, `POST /api/v1/products`, `PATCH /api/v1/products/:id`.
- `GET /api/v1/batches?eligibleOnly=true&search=`.
- `POST /api/v1/inventory/intake` — Create batch + opening ledger movement.
- `POST /api/v1/inventory/adjustments` — Signed, audited stock correction / quarantine.
- `GET /api/v1/inventory/movements` — Append-only movement ledger.
- `POST /api/v1/inventory/import/preview` & `POST /api/v1/inventory/import/commit` — CSV validation & atomic import.
- `GET /api/v1/analytics/stock?from=&to=` — Cost-layer valuation, turnover, sell-through, movement chart, category bars, expiry bands.

## Sales, Billing & Invoices
- `GET /api/v1/sales/summary` — Today's sales, bills, items sold, pending dues, next invoice number.
- `GET /api/v1/sales/drafts`, `POST /api/v1/sales/drafts`, `DELETE /api/v1/sales/drafts/:id`.
- `POST /api/v1/sales/finalize` — Atomic FEFO sale transaction with idempotency key, strict expired/quarantined/recalled block, Rx rule check, credit limit check.
- `GET /api/v1/invoices`, `GET /api/v1/invoices/:id`, `POST /api/v1/invoices/:id/payments`.

## Purchases & Suppliers
- `GET /api/v1/purchases/summary`.
- `GET /api/v1/suppliers`, `POST /api/v1/suppliers`.
- `GET /api/v1/purchase-orders`, `GET /api/v1/purchase-orders/:id`, `POST /api/v1/purchase-orders`.
- `POST /api/v1/purchase-orders/:id/receive` — Partial or full receipt; atomically creates batches & ledger movements.
- `GET /api/v1/supplier-payments`, `POST /api/v1/supplier-payments`.

## Expiry & Returns
- `GET /api/v1/expiry?search=&window=&supplierId=&status=`.
- `POST /api/v1/batches/:id/quarantine`.
- `GET /api/v1/returns/supplier`, `POST /api/v1/returns/supplier`, `POST /api/v1/returns/supplier/:id/actions`.
- `GET /api/v1/returns/customer`, `POST /api/v1/returns/customer`, `POST /api/v1/returns/customer/:id/actions`.

## Customers & Reports & Settings
- `GET /api/v1/customers`, `GET /api/v1/customers/:id`, `POST /api/v1/customers`, `PATCH /api/v1/customers/:id`, `POST /api/v1/customers/:id/payments`, `GET /api/v1/customers/export`.
- `GET /api/v1/reports?from=&to=`, `GET /api/v1/reports/:type/preview`, `GET /api/v1/reports/:type/export?format=xlsx|csv`.
- `GET /api/v1/settings`, `PUT /api/v1/settings/{store,billing,inventory,notifications}`, `POST /api/v1/settings/upload?kind=logo|photo`, `GET /api/v1/backups`, `POST /api/v1/backups`, `GET /api/v1/audit-logs`.
