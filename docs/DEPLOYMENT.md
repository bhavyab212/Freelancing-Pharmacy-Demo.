# Deployment & Operations Notes — Sharma Medical Store

## Local Development (Windows PowerShell)
```powershell
npm install
npm run db:migrate
npm run db:seed
npm run build
npm start        # Serves both API + built React app at http://127.0.0.1:4000
```
For hot-reload development:
```powershell
npm run dev      # API on http://127.0.0.1:4000, Vite web on http://127.0.0.1:5173
```

## Safe Demo Reset
```powershell
$env:ALLOW_DEMO_RESET="YES"; npm run db:reset-demo
```

## Production Readiness Gaps (Must Resolve Before Real Pharmacy Use)
1. **Database:** Local runnable demo uses SQLite (`node:sqlite` WAL + `BEGIN IMMEDIATE`). For multi-user/multi-node production, migrate to PostgreSQL 16 (template provided in `compose.yaml`) with row-level locks (`SELECT ... FOR UPDATE`).
2. **HTTPS & Secrets:** Terminate TLS behind a reverse proxy, set `COOKIE_SECURE=true`, generate strong unique secrets, and remove all pre-filled demo passwords.
3. **Regulatory / Legal / Tax Compliance:** Verify Indian Drugs & Cosmetics Act compliance, Schedule H/H1/X record keeping, GST HSN/slab rates, e-invoicing, and return policies with qualified legal, clinical, and tax professionals.
4. **Encrypted Offsite Backups:** Local `VACUUM INTO` backups should be encrypted at rest, replicated offsite, and regularly tested for restore integrity.
5. **Security Review:** Conduct independent penetration testing and dependency audit (`npm audit`) prior to production exposure.
