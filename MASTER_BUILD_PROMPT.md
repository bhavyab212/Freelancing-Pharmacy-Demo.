# MASTER BUILD PROMPT — Complete Pharmacy Management System

## 0. Your mission

You are the lead product engineer, senior UI/UX designer, database architect, backend developer, QA engineer and security engineer responsible for building a working, original Indian retail pharmacy administration system for the fictional **Sharma Medical Store**.

You are operating inside the extracted kit. The nine original desktop design references in `ui-references/` are authoritative for the visual language and the master prompt defines the functionality. Build an actual application, not an image, wireframe, static mock, frontend-only prototype, tutorial, architecture answer or incomplete collection of disconnected pages.

Your deliverable is a functioning, locally runnable demonstration of an end-to-end pharmacy operation: suppliers and purchase orders create stock, batches become available through receipt and verification, sales reduce the correct inventory, credit and payments reconcile, expiry and returns adjust inventory and balances, and all analytics/reports use the same underlying records. Provide authentication, durable storage, responsive UI, demo data, testing and reproducible startup.

Do not request confirmation for routine development choices or dependency installation. Ask before actions with material external consequences: using real patient/customer information, public deployment, exposing the application, paid services, destructive changes to existing data, or external integrations requiring credentials. Do not invent legal/tax compliance. Use synthetic demo data. When an implementation detail is absent, choose a maintainable default and document why. If environment constraints prevent an optional capability, build its usable local equivalent and record the limitation.

### Definition of done

All nine routes must work with actual persisted database data; every visible primary action, filter, menu, tab and link must work or be removed/replaced with an honest supported alternative. Complete the workflows, not just individual page components. Demonstrate purchase → receipt → sale → invoice → stock deduction → report, expiry → quarantine → supplier return, customer credit → settlement, customer return → inspection → disposition/refund, and backup/restore on a disposable test database. Verify server-side authorization and constraints. Run real build/test commands, inspect generated screenshots, fix defects, and provide honest evidence of results.

## 1. Reference map and fidelity contract

All nine images are supplied at 1672 × 941 pixels and must be inspected. Do not recreate them by placing a raster screenshot behind clickable hotspots. The user owns this generated design direction and expects the same design language implemented with real HTML/CSS, controls with accessible names, editable text, tables and responsive layouts.

| Reference | Route | Main purpose |
|---|---|---|
| ui-references/01-dashboard.png | /dashboard | Business overview and actionable alerts |
| ui-references/02-stock-management.png | /inventory | Searchable batch-aware medicine inventory |
| ui-references/03-stock-analysis.png | /inventory/analysis | Stock movement, demand and expiry risk |
| ui-references/04-sales-and-billing.png | /sales | Fast point-of-sale / invoicing |
| ui-references/05-purchase-and-suppliers.png | /purchases | Purchase orders, suppliers, payables, receipts |
| ui-references/06-expiry-and-returns.png | /expiry-returns | Expiry tracking and return lifecycle |
| ui-references/07-reports.png | /reports | Business reporting and exports |
| ui-references/08-customers.png | /customers | Customer directory, purchase and credit history |
| ui-references/09-settings.png | /settings | Store profile, operational settings, roles, backup |

Fidelity priority: (1) layout and spacing proportions, (2) typography and hierarchy, (3) color and card borders, (4) navigation/sidebar/branding, (5) actual widgets and information density, (6) illustrative data. Use the reference layout instead of selecting a random dashboard template. If reference pages differ slightly in top headers or sizing, normalize with a shared design token system without changing their overall appearance. Do not copy mock data mistakes, cramped text or impossible arithmetic.

### 1.1 Shared application shell

- Desktop at 1672 px wide: target left sidebar ~283 px (17% width), main area ~1389 px. Use CSS grid/flex, a fixed/ sticky sidebar where appropriate and independently scrollable content. Sidebar has its brand block, divider, vertical nav, lower separator, store photo card, address/phone, subtle green corner motif. Use a clean small green cross logo and editable store name/subtitle. Do not add a giant gradient or promotional graphics.
- Header: greeting and owner name, optional contextual subtitle; global search on right with Ctrl+K hint, notification bell with unread dot/count, circular owner avatar and menu. Keep header heights consistent. Store/owner imagery must be supplied from user-approved reference crop or local demo asset; use separate photo assets only, never rasterized UI text or whole screen. Editable store profile replaces demo branding. Do not connect public random avatar services.
- Sidebar order exactly: Dashboard, Stock Management, Stock Analysis, Sales & Billing, Purchase & Suppliers, Expiry & Returns, Reports, Customers, Settings. Active item green filled with white text and icon; inactive item dark ink, transparent background, subtle hover. Expand existing child menus without adding competing primary navigation. Accessible current-page indicator, visible focus.
- Main panel gutters 18–24px at target viewport; grid gaps 12–16px; cards white or near-white with 1px solid gray-blue outlines and gentle shadow. Section rows follow original reference hierarchy. Content may scroll at smaller height; do not cram or reduce type to fit every widget above the fold.
- Desktop target 1672×941 and common 1440×900 / 1920×1080; at 1280px make sidebar narrower, allow local horizontal table scrolling and wrap KPI cards as needed; at <= 1024px use collapsing sidebar / drawer; at phone sizes stack KPIs, filters and panels, avoid horizontal viewport scrolling, leave wide tables in labeled horizontal regions or accessible record cards. Billing critical controls stay easily reachable. Provide keyboard and touch usability.

### 1.2 Design tokens (starting values; adjust against PNGs)

Use CSS custom properties or a central Tailwind theme. Values below are approximate, not measurements of the exact pixels; visually calibrate during development. Keep a light, high-contrast, real-world professional pharmacy admin interface, not a generic AI SaaS dashboard.

| Token | Initial value | Application |
|---|---|---|
| canvas | #F4F7FB | main background |
| surface | #FFFFFF | operational panels |
| surface-muted | #EDF2F8 | table heading/filter controls |
| border | #D0DAE8 | card, inputs and separators |
| ink | #111827 | titles and dominant data |
| secondary | #344054 | normal body text |
| muted | #667085 | secondary labels |
| primary | #07843D | navigation and save/add actions |
| primary hover | #056B32 | hover/pressed |
| primary pale | #E5F8EC | selected states/healthy stock |
| blue | #1769D2 | neutral information / stock out |
| amber | #B76B00 | reorder or approaching expiry |
| red | #D8202B | expired, failed or blocked |
| purple | #7434D7 | secondary analytical category |
| radius | 10–14px cards; 6–9px controls | restrained rounding |
| shadow | 0 1px 3px rgba(20,35,55,.08) | only subtle elevation |

Use a locally hosted, licensed font resembling the reference's compact, strong sans-serif (e.g. Inter or another appropriate humanist/condensed sans paired with system fallbacks). Do not fetch a remote font at run time. Reference labels look slightly condensed; ensure legibility rather than distorting text. Desktop greeting and page title ~26–34px bold, section title 18–22px semibold/bold, KPI figures ~30–34px bold tabular, label 13–15px medium, table body 13–15px, muted supporting text 13–14px. Set line-height 1.35–1.55; controlled truncation with tooltip/focus display for long values. Use tabular numbers, right-aligned money and quantities. Never communicate status by color alone; include icon and clear text. Use restrained tinted KPI icons and compact chips. Use consistent outline icons (Lucide or equivalent, locally bundled); no emoji for functional UI except if deliberately matching the day greeting. Explicit labels and tooltips for icon-only actions. Provide accessible focus contrast, form errors and sufficient touch targets.

### 1.3 Component system

Implement shared AppShell, Sidebar, Topbar, StoreBrand, PageHeader, KpiCard, Panel, Toolbar, SearchBox, Select, DateRange, Button, Badge, DataTable, Pagination, EmptyState, Skeleton, ErrorState, Modal/Drawer, Toast, ConfirmDialog, Currency, Quantity, ChartCard and FormField components. Provide real sortable columns, pagination, stable selection, loading/error/empty states and server-driven filters. Search and filter updates should debounce and be cancellable, preserve important URL state, and reset page index. Ensure keyboard navigation, accessible dialogs/focus trap, valid labels, Enter/Escape and reduced motion. Primary action on right, destructive action with confirmation and an audit reason. Avoid irrelevant badge clutter, glassmorphism, oversized heroes, giant empty whitespace, artificial 3D and dark mode as the default.

## 2. Technical architecture

Choose this baseline stack unless a materially simpler equivalent is justified and recorded in docs/DECISIONS.md. Verify compatible stable versions before installing, pin via lockfiles, and do not hardcode unverified current versions.

- Monorepo: TypeScript strict mode; npm workspaces (or pnpm if available), frontend React + Vite, server Fastify (or a comparably lightweight typed HTTP framework), PostgreSQL, Prisma ORM or another typed SQL/migration layer, Zod/shared validation. Use a real REST API with documented endpoints and an OpenAPI schema if feasible. Same origin in development through Vite proxy and in production; no wildcard credentialed CORS.
- Tailwind/CSS modules or clean CSS with tokens; accessible component primitives rather than an imported template; Recharts or equivalent for interactive charts; TanStack Table or robust custom accessible tables; React Router; TanStack Query for remote state, invalidate precise affected keys; React Hook Form or equivalent.
- Server-calculated invoice and financial values; use integer paise or a fixed decimal representation / Decimal at all money boundaries. Never compute financial totals with floating-point JS numbers. Explicit rounding policy, validate range and overflow. Use integer base quantities and exact unit conversions. PostgreSQL numeric constraints/transactions are required.
- Use database migrations, deterministic synthetic seed, foreign keys, CHECK constraints where applicable, uniqueness and indexes. Store UTC timestamps, date-only expiry values in local store interpretation, default Asia/Kolkata timezone, INR and en-IN number formatting. Backend is authoritative.
- Support local Windows 11 and Linux. Provide a Docker Compose profile for PostgreSQL plus app services, and clear manual instructions for local PostgreSQL already installed. Include .env.example (no real secrets), scripts to setup/migrate/seed/dev/build/test/lint/typecheck, a health check and readiness checks. Avoid external paid databases and services for demo. Local operation should not require the internet after dependencies/assets are installed and services configured.
- Build local CSV/XLSX/PDF or print-ready exports as appropriate using reputable libraries. Support browser print with receipt/A4 layout, hiding navigation. Barcode reader is keyboard wedge compatible; focus on scan field or SKU search; no special hardware required for demo. Camera barcode scanning, payment gateways, third-party messaging are optional and not implied to be live.

Suggested folder organization (adapt if necessary, preserve references):
- apps/web/src/{app,components,features,pages,lib,styles,assets}
- apps/api/src/{routes,services,repositories,auth,validation, jobs, exports}
- packages/shared/src/{schemas,types,constants}
- db/prisma or equivalent migrations/seed
- tests/{unit,integration,e2e}
- docs/{ARCHITECTURE,API,DATA_MODEL,DECISIONS,PROGRESS,TEST_REPORT,DEPLOYMENT,SECURITY}
- ui-references/ unchanged
- .env.example, compose.yaml, root package.json, lockfile, README.md, AGENTS.md

Use a unified API error format with code, safe user-facing message, optional field errors and request ID. Document route status codes. Pagination bounded, search parameterized, allowlist sorts/filter values. Validate all inputs server-side; no client-trusted totals/roles. Return 409 for write conflicts and duplicate idempotency mismatches; allow UI refresh/retry. Data freshness: invalidate after mutations; refresh analytics and alerts; avoid stale chart numbers. Avoid unnecessary event buses, microservices or AI systems.

## 3. Core data model and ledger rules

Model these entities with typed IDs, created/updated timestamps where appropriate, status enums and foreign keys. Include store_id on tenant-owned records and scope every query; if only single-store demo, retain tenant-ready boundaries and never accidentally permit cross-store access. Document exact final schema and indexes.

### 3.1 Master data
- Store: name, owner, address, contact, timezone, currency, date format, logo/photo paths, licence/GSTIN fields, invoice sequence/configuration. Licence fields are descriptive; do not claim verification.
- User, Role, Permission (or fixed role map), session, store membership, audit event. Roles Owner/Admin, Pharmacist, Cashier, Inventory Manager, Accountant or sensible bounded equivalents.
- Product/Medicine: brand/display name, generic/strength/form, SKU, barcode, category, manufacturer, pack configuration, sale unit, base unit, reorder threshold, active flag, tax category/rate configuration/effective date, prescription-required/restricted flag, optional nonclinical storage notes. No treatment recommendations or autonomous prescription decisions.
- Batch: product_id, batch code, supplier provenance/receipt lineage, expiry date (or month precision), purchase/unit cost, MRP, sell price rule, receiving/available state. Disallow negative stock, track separate available/quarantined/expired/returned or reserved state appropriately. Same batch may be received at different costs; preserve receipt lots and historical cost layers. Track product units clearly: strip/tablet/bottle/etc, not interchangeable.
- Supplier: business name, contact, address, GSTIN optional, terms, active flag. Customer: name/contact (optional/minimized), consent/preferences where relevant, customer code, optional credit limit, active status. Avoid collecting health data by default; support walk-in anonymous customer without mandatory phone or identity.

### 3.2 Transactions and records
- PurchaseOrder + lines; GoodsReceipt + lines (batch, expiry, quantity received, cost, tax, rejection/damage, supplier invoice reference); SupplierInvoice/payable; supplier payment allocations; supplier return + item lines; supplier credit note/refund.
- SaleDraft, finalized Sale/Invoice, SaleLine with immutable snapshots of product name, batch, conversion, quantity, rate, discount, tax, line amounts, COGS, receipt layer; Payment + allocation (cash/UPI/card/credit/mixed, status and external reference optional, no real card details). Sales returns/customer credit notes and refunds. Maintain explicit receipt/return records linked to originals.
- InventoryMovement append-only ledger: product/batch/lot, quantity delta or state transfer, movement type, source document/line, before/after where useful, cost basis, timestamp, actor, reason and idempotency key. Movement types purchase_receipt, sale, supplier_return, customer_return_quarantine, restock_verified, quarantine, expired, adjustment, reversal. Use signed delta and/or source/destination states with exact conservation. Transfers must not double-count stock. Available count from ledger or transactionally maintained balance plus reconciliation.
- Notification: type, severity, source, dedupe key, read state, time, resolved state. Report export record optional. Settings, tax configuration revisions, audit log.
- Never hard-delete posted transactions or edit finalized financial/batch history in place. Reversal/credit note with original link and audit reason. Archive inactive master records. Use unique reference numbers per store/sequence; never reuse finalized invoice numbers; draft IDs distinct. Keep ordered event chronology.
- Opening balances may be seeded as explicit stock adjustment/receipt movements, not magic values. Historical inventory balance and income/expense reports must derive from the same ledger and posted transaction records.
- Credit ledger: customer receivable and supplier payable journal from finalized invoices, payments, credit notes and adjustments. Positive/negative signs documented. Partial/overpayment policy explicit; never allow accidental double application. Reconcile outstanding amounts using allocations, not UI values.
- Protect money and quantities with DB checks, indexes on sku/barcode/product/category/expiry/store/date/status and references for efficient lookup. Unique SKU/barcode per store as appropriate; batch identity based on product and manufacturer batch code plus variant/expiry if required. Store exact invoice snapshots to prevent later price/GST settings changes altering historical invoices.

### 3.3 Critical transaction invariants
For sale finalization, lock/atomically decrement relevant batch balances inside one database transaction; revalidate batch availability, expiry, MRP rules, permissions, prices, quantities and currency, then persist invoice + lines + payment/credit + inventory movements + audit atomically. Use FEFO (first-expiry-first-out) among eligible batches, with transparent split/allocation and pharmacist-authorized override only within valid batches. No expired, quarantined, recalled or otherwise blocked lots (including pending-return-reserved stock) can be sold, even through a forged API request. Enforce while finalizing, not only at search time. Date-only expiry interpretation and last-day handling must be explicitly configured/tested and conservatively block when uncertain; support month-year labels without inventing a day. A background expiry alert does not replace finalization checks.
- Receiving a PO updates quantities only when receipt is posted. Support partial receipt, rejection and cancel unreceived remainder; never generate stock on order creation.
- Return quantities cannot exceed original sold/received quantity minus previous returned quantities, including concurrent requests. Customer returns default to quarantined state, not automatically resellable. Authorized inspection and documented disposition required before eligible restocking; expired/unsafe returned goods never restocked. Supplier returns reduce or transfer stock exactly once according to dispatch workflow; create linked financial credit only when actually recorded. No duplicate refunds.
- Concurrent sale of last unit: exactly one succeeds, another gets clear stock conflict. Replayed same idempotency key returns original result (same payload) or rejects mismatch. Failed/rolled-back transactions create no partial records. Test transaction locking and concurrency in real PostgreSQL.
- Use optimistic concurrency for ordinary edit forms; permissions for price overrides, discounts, adjustments, stock disposition, refunds, backup and role changes; reason + audit log. Never silently accept negative transaction amounts, invalid dates, invalid batch/pack counts or unknown IDs.

## 4. Functional requirements by screen

### 4.1 Dashboard — /dashboard

Reference 01: shared header; four KPI cards; weekly sales trend, today at a glance, alerts; low-stock table, high-demand table, quick actions; recent sales and stock analysis donut. Keep the same composition at reference desktop width.

- Define and label metrics precisely. "Total Stock (Items)" may be stock received/available depending on defined metric; avoid pretending lifetime received − sold always equals on-hand stock after adjustments and returns. Prefer unambiguous labels "Total Stock (Units)" current physical inventory; "Total Sold" selected-period net units; "Stock Left" sellable units, with physical vs sellable distinction and denominator. "Total Sales (This Week)" uses finalized sales less posted returns and stated inclusive/exclusive tax basis. Display comparison period and zero-baseline behavior. Do not reuse conflicting screenshot values blindly.
- Weekly chart with Sales/Items Sold segmented toggle, axes, accessible summary/tooltips and dates; daily view from store timezone, today metrics actual sold units, sales and invoices.
- Alerts: low stock per product usable units <= threshold, expiry windows, reconciliation/return statuses, high-demand signals; actionable links to prefiltered page, read/unread state. Do not duplicate alerts every reload.
- Quick actions Add Stock (receipt/adjustment modal), Scan & Update (scan SKU then authorized stock workflow), New Sale, View Reports. Recent sales row opens actual invoice. Low stock table links to inventory and optional draft PO; high-demand table links to SKU analysis.
- Donut categories mutually exclusive with a clearly defined denominator. If showing product status groups, ensure each product counted once with precedence; do not combine batch counts with SKU counts or unit counts. Labels explain values.

### 4.2 Stock Management — /inventory

Reference 02: title/subtitle, Import Stock, Add Stock, four KPI cards, inventory tabs, search and filters, dense data table with checkbox, medicine, batch, category, expiry, available, reorder level, MRP, status, actions, pagination.
- Distinguish medicine catalog rows from batch rows; support expand product → batches or list individual batches as reference. KPI total medicines counts unique active SKUs, while per-batch stock table cannot claim SKU counts; label separately. Status filters low/out of stock based on available product quantity, expiry based on batch, with clear overlapping semantics. Display units.
- CRUD for product details; add supplier receipt or reasoned opening stock/adjustment, view batch details, edit master data, archive medicine, stock ledger/transaction history, barcode assignment, category/mfg/date/status filters and sortable headers.
- Stock intake: batch code, quantity/unit conversion, expiry, supplier/receipt, cost, MRP, tax setting; validate. Receive or adjustment according to reason; no direct hidden overwrite of balances. Inventory correction uses a signed, authorized movement with audit reason and visible before/after.
- Bulk import CSV with downloadable template, row preview and validation errors, duplicate policy, transaction boundaries, file size/type limits and report; no blindly overwriting batch stock. Export filtered view and reconcile. Bulk actions intentional and permission-gated. Barcode scanner supported.
- Low stock workflow select items and draft purchase order; expired stock workflow quarantine; no clinical recommendations.

### 4.3 Stock Analysis — /inventory/analysis

Reference 03: date range + export, four KPIs, movement line chart, inventory by category horizontal bars, high demand and slow-moving tables, expiry risk cards.
- Current inventory valuation by remaining cost layers, not MRP; state valuation method. Turnover = COGS/average inventory value for declared period; average availability or documented approximation; show N/A when denominator zero. Sell-through definition, e.g. net units sold / (opening eligible units + period received units) with documented return treatment and unit consistency. Near-expiry value is current relevant remaining cost, not predicted recovery; distinguish expired/quarantined amounts.
- Movement chart stock in/out by day or week using ledger timestamps; selectable range, no fake lines. Category bars based on an explicit common denominator (base units only within comparable categories, or SKU count/value), with labels. High demand ranked by net units per normalized product and period growth; handle prior period zero as new/no baseline. Slow moving by last sale date and remaining stock; no-sale products labeled. Expiry risk bands 0–30, 31–60, 61–90 days mutually exclusive plus expired separate. Drilldowns go to filtered inventory. Export actual data.

### 4.4 Sales & Billing — /sales

Reference 04: header New Sale/Invoice History, KPI cards, left New Invoice lines, right Payment Summary and payment method chips, bottom recent invoices. This is the main fast POS screen.
- Create/edit draft, optional anonymous walk-in or search existing customer, optional prescription reference as applicable, scan/search products by medicine/SKU/barcode, show eligible batch and expiry/available stock; FEFO allocation, alternatives only within product batches (do not recommend substitutes). Keyboard scan → add line → quantity → next line. Batch selection clearly shown, minimum qty, remove actions. No inventory deduction for mere draft unless explicit timed reservation (not required for MVP).
- Whole base units and exact conversions; enter quantity, rate, eligible discount (line/invoice), configured tax, calculate and display consistent tax-inclusive or tax-exclusive numbers. Specify rounding on every invoice and test examples. No assumed universal GST rate; store versioned per-product settings and place-of-supply/tax configuration placeholders. No real tax authority submission. Label whether discounts before tax and whether displayed price includes tax. Respect configured maximum retail price restrictions; independently validate applicable policies before production.
- Optional prescription/restricted-item workflow: store only minimal required reference where authorized; require pharmacist review/record when configured, don't imply checkbox alone is a valid prescription, avoid storing files unless explicitly authorized. Display blocked sale reason clearly. No dosage advice, automatic prescription, substitution or recommendation. Demo rules conservative and configurable only by authorized roles; real legal and clinical workflows require professional review.
- Payments cash/UPI/card as manually recorded tender, optional mixed payment and customer credit with credit limit/authorization. Never store PAN/CVV or claim gateway payment succeeded. Credit requires a customer, record charge; cash tender/change, validation. Finalize idempotently, show invoice number, print A4/thermal print preview, download PDF, reopen posted invoice, show tax lines and amount due. Finalized invoices read-only; cancel draft and return/credit note for finalized invoice with reasons.
- History modal/subroute with date/status/payment/customer search, invoice details, print/return actions. Recent invoices update instantly. Draft persistence and save/restore (server). Handle stock conflict and reprice warning. Confirm any cashier override.
- KPIs derived from posted sales, net units, finalized bill count and receivable balance for stated period. Do not copy original screenshot's incorrect line amounts/total.

### 4.5 Purchase & Suppliers — /purchases

Reference 05: KPI cards, tabs Purchase Orders / Suppliers / Payments, searchable/filterable table, supplier overview and incoming deliveries.
- Create supplier, edit/archive, supplier detail/order and payment history, outstanding balance, search by name, avoid duplicate active record where practical. New PO multi-line product/qty/unit/cost/tax/expected date, save draft, submit, approve (if role requires), delivery states Draft/Ordered/In Transit/Partial/Received/Cancelled. Track status history.
- Receive stock against PO, capture batch/expiry, received vs ordered/damaged quantity, actual cost and supplier invoice, validate dates, allow multiple receipts, permission check over-receipt, reject or quarantine unsuitable lots, atomically post stock and appropriate payable. Prevent duplicate receipt and invoice references, permit correction via reversal. Reconcile partial receipts. Handle payments independently of delivery status.
- Payable settlement partial/full, payment records and allocations, supplier credit notes, supplier statement, aging and overdue filters. Demo mock payment refs. Purchase order detail/edit actions and receive-stock button functional. Track pending deliveries expected date; list overdue clearly. KPI Monthly Purchases = posted purchase/receipt value per documented accounting basis; outstanding payables from ledger.
- No real supplier email/WhatsApp send without approval/integration. Export PO document for local use.

### 4.6 Expiry & Returns — /expiry-returns

Reference 06: expiry batch table, search/expiry window/supplier/status, KPI cards, pending supplier returns and expiry timeline; tabs Expiry Tracking, Supplier Returns, Customer Returns.
- Determine expiry status from server date + configured conservative interpretation, batch availability and expiry date. Days remaining calculated, no static dates. Default sorted urgent first; red expired, amber near expiry, healthy neutral/green. Track expired and quarantined stock separately from sellable stock. Quarantine action with reason, different from supplier return disposition; lock sale on expiry even before manual quarantine.
- Supplier return wizard pick supplier/receipt and eligible batch/qty, reason (expired, damaged, overstock, recall), movement/stock reservation on approval/dispatch as designed, statuses Draft, Pending Approval, Approved, Sent, Received/Acknowledged, Credit Recorded, Closed/Cancelled with valid transitions; record return reference and credit/refund if received; outstanding recovery is estimate, not guaranteed income. Prevent duplicates and quantity over-return.
- Customer return select original invoice/line, validate quantities, record reason/refund mode, return policy and eligibility require authorized staff judgment, put returned items in quarantine unless authorized inspection and safe disposition. Record refund/credit note and stock movement in transaction, never resell expired items. Audit review. No assumption any medicine return is legally permitted.
- Expiry timeline bands with batch counts and estimated cost; drilldown. Export filtered list for authorized operators. Use notifications for upcoming expiry; schedule local task OR compute live at read with dedupe. Never rely entirely on scheduler to block sale.

### 4.7 Reports — /reports

Reference 07: range picker, Generate Report, KPIs, grouped sales/purchases bars, payment breakdown donut, report library with filters, preview and download PDF/Excel.
- Support range and store timezone; compare periods; net sales, purchases, gross profit = net sales excluding tax minus recognized COGS adjusted for returns; purchases alone are not COGS. Define tax-exclusive/inclusive basis, discounts, refunds, credit. If cost data missing show incomplete/N/A rather than false profit.
- Sales/payment-mode chart derived from actual allocations; if credit included show as credit vs settled tender, avoid counting receivables again upon later payment. Reconcile total with stated basis. Weekly grouped chart with clear date ranges and correct sums.
- Required report types: sales register/summary, stock valuation, purchase register, configurable tax/GST summary (informational; not official filing), expiry & returns, supplier outstanding, customer credit aging, stock movement ledger. Use appropriate columns, subtotals, report period/filters, generated timestamp, store identity. Implement real report preview, filtered export, CSV/XLSX (true file format, not CSV renamed), PDF or printable PDF generation. Export correct data from the same query; escape CSV formula injection and sanitize filenames. Do not expose private customer details to unauthorized roles.
- No live GST filing, e-invoice/IRN, e-way bill or statutory compliance claim unless separately scoped and independently verified. Report label sample/internal where appropriate. Chart accessible, keyboard-friendly and not dependent on color alone.

### 4.8 Customers — /customers

Reference 08: KPI cards, left customer directory, right selected customer detail and invoice history. Add/edit/export and filter (all/repeat/credit due).
- CRUD minimal customer profile, optional phone/email, anonymize/mask contact in lists by default and reveal only authorized roles. No mandatory personal data for ordinary walk-in sales. Validate phone only if provided, allow search for authorized roles. Do not log sensitive query terms.
- Calculate new vs repeat customers consistently for stated period, visit count distinct invoices, purchases total, outstanding balance. Detail panel with masked contact, dates, invoices, credit ledger + record settlement; partial payment, no double allocation. Click invoice opens restricted invoice view. Export scoped/minimized with role permission and audit.
- Optional credit limit and inactive/archive. Do not automatically delete required transaction history or store diagnosis/prescription images as part of CRM. Honor retention and access rules validated before production. Show privacy-conscious default profile.

### 4.9 Settings — /settings

Reference 09: Settings heading, Cancel/Save, horizontal tabs, Store Information and Branding cards, Business Preferences and System Preferences.
- Store Profile: shop name, proprietor, phone/email/address/PIN, drug licence and GSTIN descriptive values with input validation; store logo/photo upload with allowed types, file size, sanitized file names, private local storage, no arbitrary paths or remote fetch; preview and replace. Branding updates throughout shell, invoice header, exports.
- Billing & Tax: invoice prefix/sequence behavior, print format, tax-inclusive/exclusive default, line tax categories/rates/effective dates, permitted discounts, payment types. Prevent changing historic transactions; changes versioned/audited. Include tax validation note, do not assert statutory correctness.
- Inventory: default reorder threshold, expiry alert windows, units and pack settings, FEFO policy not disable safety checks, stock-adjustment permissions, category management.
- Users & Roles: invite/create local user, activate/deactivate, reset password securely, role capabilities table; last active owner safeguard, revoke sessions on role/deactivation where needed. Do not display passwords. Role updates audited.
- Notifications: alert types/toggles, unread list, mark read, links; low stock/expiry safe guards independent of optional reminder toggles.
- Backup & Security: encrypted or protected local backup plan with documented secret/key handling; manual backup now, last backup timestamp and status, retention, optional schedule if available, restore wizard with explicit owner confirmation + pre-restore backup; test in disposable database, never destructively restore actual user data unprompted. If backup scheduler unsupported, expose manual and truthful state (not fictitious automatic success). Session timeout, password change, activity/audit view. No sensitive data in logs.
- Save validates and persists, unsaved state visible and cancel restores last saved values, confirmation on navigation with unsaved changes. Each tab fully functioning or an honestly documented limited demo implementation; no dead tab placeholders.

## 5. Authentication, authorization and privacy

Implement secure local demo auth with hashed passwords (Argon2id or strong bcrypt), login throttling, owner seeded with local-only credential via env variable or generated one-time password, change password requirement before deployment. Never hardcode production secrets or user credentials. Use secure HttpOnly SameSite cookies and CSRF protection for state-changing requests when relevant; production Secure cookies via HTTPS; sensible session expiry and revocation, logout. Avoid putting tokens in localStorage. Clear session on unauthorized response. RBAC checked on backend for every protected route and per-store record, not just hidden buttons. Owner/Admin broad authority; pharmacist restricted sale/return approval; cashier POS and permitted customer/payment views; inventory manager receiving, inventory, supplier returns; accountant read/report/payable with scoped controls. Explicitly document permission matrix. Prevent privileges from being self-granted. Protect object access from guessed IDs. Use audit for login failures, edits, approvals, exports, refunds, payments, price changes, tax config, stock adjustments, restore and role modifications without storing raw passwords, credentials or unnecessary PII. Log security events and request ID without leaking sensitive content. Parameterize SQL, safe errors, validate upload MIME/magic bytes and size, enforce rate limits/headers and no directory traversal. Minimize stored customer information; no clinical decision support or online medicine ordering in this scope. Avoid any claim of legal compliance or readiness for actual regulated sales without qualified verification, including Indian pharmacy, drug-licensing, taxation and data protection requirements. The prototype shows workflows only.

## 6. Cross-cutting workflows, API and state

REST API paths may use these names or equivalent documented contracts. Group under /api/v1:
- /auth/login, /auth/logout, /auth/me, /users, /roles; /settings/store, /settings/billing, /settings/inventory, /settings/notifications, /backups
- /dashboard, /notifications, /search; /products, /products/:id, /batches, /inventory/movements, /inventory/adjustments, /inventory/import/preview, /inventory/import/commit, /analytics/stock
- /sales/drafts, /sales/:id/finalize, /invoices, /invoices/:id, /invoices/:id/print, /payments, /customers, /customers/:id/credit
- /suppliers, /purchase-orders, /purchase-orders/:id/receive, /purchase-receipts, /supplier-payments, /returns/supplier, /returns/customer, /returns/:id/actions, /expiry
- /reports, /reports/:type/preview, /reports/:type/export
Use typed request/response DTOs, consistent cursor/page metadata and filter parameters, idempotency key on financial or stock postings, safe validation, status codes and atomic writes. Return masked data and least privilege. Do not hide all errors in generic toasts: display row-level and field-level specifics where safe. Document API examples. Implement Ctrl+K search with keyboard hit selection, grouped product/batch/supplier/invoice results filtered by user authorization, no unauthorized data leakage. Notifications badge, owner menu, logout and profile link functional. Add links between workflows via query params or context: dashboard low stock → stock drawer → draft PO; PO → receipt → inventory; sale → invoice → customer and return; expiry row → supplier return; reports → preview/download. Confirm any destructive/financial action; no direct ledger mutations from chart interactions.

## 7. Demo dataset, setup and quality

Generate deterministic synthetic data with a reference-like look but internally coherent:
- Fictional store/owner, generic demo contact/address (replace real contact details from screenshots with masked/non-real defaults), locally stored logo/photo extracted only from user design or generated demo art. 50–120 medicines (common names as illustrative inventory labels, not recommendations), multiple batches with different expiry dates; a small number low, out of stock, quarantined, expired, and upcoming expiry; 6–12 fictional suppliers, 30–60 fictional or anonymous customer profiles, 60–120 invoices over multiple weeks, paid and part-credit, partial PO receipts, customer/supplier returns and allocations. Use exact base units, costs and tax settings, consistent ledgers. Avoid real patient data, live supplier information or contact messaging. Relative dates based on seed date so alert ranges remain demonstrable. Currency INR; metrics may differ from screenshot.
- Seed via business services or validated ledger events, not contradictory random counters. Deterministic seed with fixed RNG and injectable as-of date/time; seed idempotently on empty demo DB or explicitly named demo reset. Never reset non-demo DB automatically.
- Setup: examine environment, install supported dependencies, write migrations, start database, run migrations, seed demo, start backend/frontend locally. Provide Windows PowerShell and Linux/macOS commands, e.g. npm ci, docker compose up -d db, npm run db:migrate, npm run db:seed, npm run dev, npm run test, npm run build. Adjust names to actual scripts; implement them. If Docker unavailable, use local supported PostgreSQL and document. Default local bind 127.0.0.1; no production/public deploy. Verify health and login. No paid infrastructure required.
- Provide README with prerequisites, actual ports/URL, local demo credential generation/access, troubleshooting, schema, environment variables, migration/backup instructions, safe demo reset and production gaps. Keep dev/test/prod databases separate. Provide .gitignore for env/DB exports/log/cache/upload artifacts/dependencies; do not commit secrets. Pin lockfiles and dependency versions.

## 8. Testing and visual acceptance

Treat tests as deliverable, not promises. Prefer Vitest/Jest unit tests, PostgreSQL integration tests and Playwright browser tests. Use isolated test DB, fake clock/date, deterministic seed. Record exact commands, pass/fail counts, skipped tests and reasons in docs/TEST_REPORT.md. If browser tools or dependencies are unavailable, run what you can and state exact missing checks.

### Unit tests
- Money precision and rounding, tax-inclusive/exclusive totals, discounts, mixed payment/change, line and invoice sums, credit balance allocation; verify example arithmetic.
- Unit pack conversion, FEFO selection with ties, expiry boundaries incl. month/year precision, stock availability per status, threshold, movement math, returns max quantities, state machine transitions, idempotency.
- Analytics metric formulas and date ranges, report total reconciliation, payment breakdown, zero denominators, partial refunds and cost layer COGS; input validation, CSV export escaping; role permissions and masking.

### Integration tests (real DB)
- Unauthorized and cross-store object access denied; auth/login throttling/session expiry/CSRF; audit log event on restricted mutation. Race two finalizations against last available unit; only one succeeds; failed transaction leaves no partial invoice. Replay idempotency key, conflicting payload rejection.
- Create product, supplier, PO, partial receive posted batch, reconcile inventory; invalid expiry rejected/quarantined; receive remaining quantity; duplicate receipt fails; payment partially settles payable. Stock quantity/inventory ledger match.
- Sale from eligible FEFO lot at exact amount, split lots, finalize with payment/credit, invoice history opens, stock decremented and reports change; expired/quarantined/recall state sale rejected even via direct API. Price/discount override requires role. Void draft no stock movement.
- Customer return against original invoice; validate prior returned quantities; record refund and quarantined returned stock; approve eligible restock with proper authority; expired return blocked; supplier return and linked credit; no double refund or stock decrement, return status transitions validated.
- Create/edit customer, sale on credit, settle partially/full, outstanding reconciles, export allowed only for role. Tax/config change affects new sale only. Backups restore on isolated disposable DB and compare counts/ledger balances. Inspect report download bytes/type and sanitized input.
- Verify migrations can initialize fresh DB, seed deterministic, no destructive reset of existing data.

### Browser E2E
1. Login → all nine routes from sidebar; active nav and owner/notifications/search.
2. Stock: search, filter, sort/paginate, import preview invalid/valid, add batch/adjustment via authorized workflow, reload confirms persistence.
3. Purchases: create PO, receive partial/final stock, supplier payables and incoming deliveries update.
4. Billing: barcode keyboard entry, add line, qty and discount, draft save/reload, finalization, invoice print, dashboard and inventory update. Try invalid quantity and expired stock. Walk-in and named customer flows.
5. Expiry: filter, quarantine, create supplier return and progress approved stages; customer return and refund linked invoice; verify stock states.
6. Reports: change date range, preview, download real report and reconcile chart/metrics.
7. Customer: select row, view invoice, settlement and masked contact logic.
8. Settings: store name/logo update shows across nav/invoice, toggle alert, role restriction, unsaved cancel, backup status.
9. Responsive at 1672×941, 1440×900, 1280×720, 768 and 390px; keyboard interactions, intentional focus, no console errors, no broken links, no layout overlap, no viewport-wide horizontal overflow. Verify primary action flows are accessible.

### Visual QA protocol
- Take browser screenshots for each route at 1672×941 after stable fonts/data/charts load. Store in docs/screenshots/ (generated, not replacing reference files). Compare side-by-side with nine corresponding PNGs; inspect sidebar width, logo and photo, header spacing, section grid, title size, card borders, table density, active menu, button alignment, chart labels. Correct misalignment, missing controls, oversized spacing, clipped text, low contrast or generic template drift. Capture final screenshots after changes. Use visual regression snapshots if reliable; deliberately update baselines only after review.
- Target matching recognizable design language and composition; exact pixel matching of raster text/data is not required and should never override accessibility or correct calculations. Work to reproduce approved look faithfully. Document meaningful deviations. Mobile screenshot of key flows and one error/empty state at minimum.
- No false quality claims. E.g. if tests fail report issue and steps, not "100% tested." If mockup's arithmetic differs, prefer actual database results.

## 9. Implementation order and completion requirements

1. Inspect PNGs, current folder, dependencies; add architecture notes, design tokens, progress checklist, threat model/data invariants. Do not stop after plan. Avoid altering reference PNGs.
2. Scaffold monorepo, shared schemas, authentication, DB schema/migrations, seed and shell + navigation, login, responsive UI primitives.
3. Complete inventory/product/batch ledger and receiving/purchase flows with tests first; then POS/sales/payment/credit and invoice printing with transaction tests.
4. Implement returns/expiry controls and customer/credit flows, authorization and audit; connect all mutation invalidation.
5. Implement dashboard, stock analysis, reports with real aggregations, exports and notifications. Finish settings and backup workflows.
6. Add all filters, error states, validations, confirmations, keyboard workflows, responsive behavior and accessibility.
7. Execute migrations/seed in demo DB, typecheck/lint/unit/integration/E2E/build; run actual app. Reconcile data and fix errors. Render/inspect nine final screenshots and compare to images.
8. Document exact startup/shutdown, environment variables, demo use, roles, API, model, backup/restore, deployment requirements (not public deployed), tests, deviations. Leave working local application if environment supports it. Commit code only if asked/appropriate, never push or upload externally without authorization.

Final response to project owner must include:
- What was built, all nine route URLs, startup instructions and demo sign-in approach.
- Exact commands used, actual observed statuses, tested workflows with evidence and output file paths.
- Key architecture/integrity/security choices, visual comparison results, any changed assumptions (e.g. token/style normalization).
- Known limitations and remaining production tasks: professional validation of pharmacy/returns/tax/retention requirements, HTTPS/secure deployment, real backup retention and recovery verification, operational training, real data migration, licenses/dependencies, possibly independent security review. Do not assert production compliance.
- Clearly state any missing or untested feature. Do not ship broken primary controls without disclosure. Do not call this job complete merely because all nine screens render.

BEGIN IMPLEMENTING NOW. Continue iterating until the application is as complete and tested as the environment and instructions allow.
