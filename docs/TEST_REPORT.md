# Test Report — Sharma Medical Store

## Test Environment
- OS: Windows 11
- Node.js: v24.18.0
- Database: Built-in `node:sqlite` (WAL mode, foreign keys ON, CHECK constraints, `BEGIN IMMEDIATE` transactions)
- Runner: Vitest v3.2.7

## Automated Build & Test Commands
| Command | Result | Details |
|---|---|---|
| `npm run db:migrate` | PASS | Schema v1 created at `data/sharma-pharmacy.db` |
| `npm run db:seed` | PASS | Deterministic synthetic dataset seeded (56 SKUs, 8 suppliers, 36 customers, 78+ invoices, 8 POs, returns, alerts) |
| `npm run build` | PASS | `@sharma/shared`, `@sharma/api`, `@sharma/web` (Vite production bundle) all exit code 0 |
| `npm test` | PASS | **2/2 test files, 19/19 tests passed** (`12` unit + `7` real-DB integration) in `4.60s` |

## Defects Found & Fixed During Testing
1. `sanitizeFilename('../etc/passwd.csv')` returned `'..-etc-passwd.csv'` — fixed by collapsing `..` and stripping leading/trailing dots and hyphens in `packages/shared/src/csv.ts`.
2. Initial `po_seq` in `seed-data.ts` was `10457` while seeded POs included `PO-10458`, causing a `409 UNIQUE constraint failed` when creating a new PO — fixed by setting `po_seq` to `10458` in `seed-data.ts` and patching the existing local demo DB.

## Coverage Summary
- **Unit (`tests/unit/domain.test.ts`, 12 tests):** integer paise GST exclusive/inclusive math, discounts, rupee round-off, `en-IN` INR formatting, conservative expiry & month-only normalization, expiry risk bands, FEFO allocation skipping expired/quarantined batches, RBAC matrix, CSV formula injection escaping, filename sanitization, phone masking.
- **Integration (`tests/integration/workflows.test.ts`, 7 tests):** unauthenticated 401 guard, CSRF 403 guard, real dashboard KPI/trend aggregation, blocking expired & quarantined batch sales even via forged API request, idempotent sale finalization & exact stock deduction, full `PO -> Goods Receipt -> Credit Sale -> Customer Settlement` workflow, RBAC enforcement (`cashier` blocked from adjustments & backups).
- **Not Yet Automated:** Full Playwright screenshot diff suite and multi-process PostgreSQL row-level concurrency test (requires running PostgreSQL instance).
