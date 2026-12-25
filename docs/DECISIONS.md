# Architecture Decisions — Sharma Medical Store

## AD-001: Database Engine (Local SQLite via `node:sqlite` + PostgreSQL Compose Profile)
- **Context:** Local environment has Node.js v24.18.0 and npm 11.16.0. Docker Desktop is installed but the engine daemon is not running, and PostgreSQL is not installed locally as a Windows service.
- **Decision:** Use Node.js 24's built-in `node:sqlite` (`DatabaseSync`) with WAL mode, `PRAGMA foreign_keys = ON`, `CHECK` constraints, `UNIQUE` indexes, parameterized SQL, and `BEGIN IMMEDIATE` transactions for the runnable local application and automated integration tests. Provide `compose.yaml` with PostgreSQL 16 and document the PostgreSQL migration path for production deployments.
- **Trade-offs:** Avoids native C++ compilation failures (`better-sqlite3`) and external service blockers while delivering real ACID relational storage, foreign key integrity, serialized write locking, and instant verified backup/restore via `VACUUM INTO`. True multi-node PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) is documented as a production requirement in `docs/DEPLOYMENT.md`.

## AD-002: Monorepo Layout
- **Decision:** npm workspaces monorepo with:
  - `packages/shared`: Zod schemas, TypeScript DTOs, constants, money/paise helpers, FEFO/expiry/tax pure domain math, permission matrix.
  - `apps/api`: Fastify 5 + TypeScript REST API under `/api/v1`, scrypt/Argon2-grade password hashing (`node:crypto` `scrypt` with random salt and `timingSafeEqual`), HttpOnly `SameSite=Lax` session cookies, CSRF origin/header protection, rate limiting, audit log, CSV/XLSX/PDF-print exports, backup/restore.
  - `apps/web`: React 19 + Vite + TypeScript + Tailwind CSS v4 (or CSS custom properties design tokens) + React Router + TanStack Query + Recharts + Lucide Icons. Same-origin proxy in dev (`/api` → `http://127.0.0.1:4000`).
  - `tests/`: Vitest unit & integration tests (isolated temporary SQLite databases).
  - `docs/`: Architecture, API, Data Model, Decisions, Progress, Test Report, Deployment, Security, and generated QA screenshots.

## AD-003: Money & Quantity Precision
- **Decision:** All monetary values stored and computed as **integer paise** (`1 INR = 100 paise`). Never use floating-point arithmetic for financial totals, discounts, taxes, or balances. Quantities stored as integers in base sale units (strips/sachets/bottles/etc.) with exact pack conversion factors.
- **Rounding:** Standard half-up integer rounding (`Math.round` on exact integer rational numerator/denominator using BigInt-safe helper) documented on every invoice.

## AD-004: Date, Timezone & Expiry Policy
- **Decision:** Timestamps stored in UTC ISO-8601. Store timezone defaults to `Asia/Kolkata`. Expiry dates stored as `YYYY-MM-DD` (and optional `YYYY-MM` label normalized conservatively to the **last day of the month** for display, or conservative blocking on expiry day). A batch is considered **expired** and blocked from sale when `expiry_date <= current_store_date` (conservative rule: do not sell on or after expiry date). Quarantined and recalled batches are always blocked at finalization regardless of expiry date.

## AD-005: Visual Fidelity & Typography
- **Decision:** Match the 9 reference PNGs in `ui-references/` using real HTML/CSS components and design tokens (`#F4F7FB` canvas, `#FFFFFF` surface, `#EDF2F8` muted surface, `#D0DAE8` border, `#07843D` primary pharmacy green, `#056B32` hover, `#E5F8EC` pale green, `#1769D2` blue, `#B76B00` amber, `#D8202B` red, `#7434D7` purple). Use clean local system humanist sans-serif stack (`"Inter", "Segoe UI", system-ui, -apple-system, sans-serif`) without fetching external remote fonts at runtime.
