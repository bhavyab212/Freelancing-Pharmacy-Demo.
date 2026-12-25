import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { openDatabase, type DbInstance } from '../../apps/api/src/db/connection.js';
import { migrateDatabase } from '../../apps/api/src/db/schema.js';
import { seedDatabase } from '../../apps/api/src/db/seed-data.js';
import { buildApp } from '../../apps/api/src/app.js';

describe('Pharmacy API Integration Tests (Real SQLite DB)', () => {
  let db: DbInstance;
  let app: FastifyInstance;
  let ownerCookie = '';
  let ownerCsrf = '';

  beforeAll(async () => {
    db = openDatabase(':memory:');
    migrateDatabase(db.raw);
    seedDatabase(db, {
      asOfDate: '2026-12-25',
      ownerEmail: 'owner@test.local',
      ownerPassword: 'TestOwnerPassword!123',
    });
    app = buildApp(db, { serveWeb: false });
    await app.ready();

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'owner@test.local', password: 'TestOwnerPassword!123' },
    });
    expect(loginRes.statusCode).toBe(200);
    const setCookie = loginRes.headers['set-cookie'];
    ownerCookie = Array.isArray(setCookie) ? setCookie[0].split(';')[0] : String(setCookie).split(';')[0];
    ownerCsrf = loginRes.json().csrfToken;
  });

  afterAll(async () => {
    await app.close();
    db.close();
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/dashboard' });
    expect(res.statusCode).toBe(401);
  });

  it('rejects state-changing requests without CSRF token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: ownerCookie },
      payload: { name: 'No CSRF User' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('returns consistent dashboard & inventory metrics from real DB', async () => {
    const dash = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard',
      headers: { cookie: ownerCookie },
    });
    expect(dash.statusCode).toBe(200);
    const body = dash.json();
    expect(body.kpis.totalActiveSkus).toBe(56);
    expect(body.weeklyTrend.length).toBe(7);
  });

  it('blocks selling expired or quarantined batches even via forged API request', async () => {
    // batch_exp_1 is seeded expired; batch_exp_3 is quarantined
    const expiredRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sales/finalize',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: {
        idempotencyKey: 'test_block_exp_1',
        paymentMode: 'cash',
        lines: [{ productId: 'prod_007', batchId: 'batch_exp_1', quantity: 1 }],
      },
    });
    expect(expiredRes.statusCode).toBe(409);

    const quarRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sales/finalize',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: {
        idempotencyKey: 'test_block_quar_1',
        paymentMode: 'cash',
        lines: [{ productId: 'prod_004', batchId: 'batch_exp_3', quantity: 1 }],
      },
    });
    expect(quarRes.statusCode).toBe(409);
  });

  it('supports idempotent sale finalization and exact stock deduction', async () => {
    const before = db.raw.prepare('SELECT available_qty FROM batches WHERE id = ?').get('batch_003') as { available_qty: number };
    const payload = {
      idempotencyKey: 'test_idem_sale_1',
      paymentMode: 'upi',
      lines: [{ productId: 'prod_003', batchId: 'batch_003', quantity: 2 }],
    };

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/sales/finalize',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload,
    });
    expect(first.statusCode).toBe(201);
    const inv1 = first.json();
    expect(inv1.replayed).toBe(false);

    // Replay same key & payload -> returns original invoice without double deduction
    const replay = await app.inject({
      method: 'POST',
      url: '/api/v1/sales/finalize',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayed).toBe(true);
    expect(replay.json().invoiceNumber).toBe(inv1.invoiceNumber);

    const after = db.raw.prepare('SELECT available_qty FROM batches WHERE id = ?').get('batch_003') as { available_qty: number };
    expect(after.available_qty).toBe(before.available_qty - 2);
  });

  it('completes purchase order -> receive -> customer credit -> settlement workflow', async () => {
    // 1. Create PO
    const poRes = await app.inject({
      method: 'POST',
      url: '/api/v1/purchase-orders',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: {
        supplierId: 'sup_1',
        expectedDate: '2026-12-30',
        status: 'ordered',
        lines: [{ productId: 'prod_001', orderedQty: 25, unitCostPaise: 800, gstRateBps: 1200 }],
      },
    });
    expect(poRes.statusCode).toBe(201);
    const poId = poRes.json().id;

    // 2. Get PO line id & receive stock
    const poDetail = await app.inject({ method: 'GET', url: `/api/v1/purchase-orders/${poId}`, headers: { cookie: ownerCookie } });
    const poLineId = poDetail.json().lines[0].id;
    const recvRes = await app.inject({
      method: 'POST',
      url: `/api/v1/purchase-orders/${poId}/receive`,
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: {
        supplierInvoiceRef: 'SINV-TEST-001',
        lines: [{
          poLineId,
          productId: 'prod_001',
          batchCode: 'TEST-RCV-1',
          expiryDate: '2028-01-31',
          receivedQty: 25,
          rejectedQty: 0,
          unitCostPaise: 800,
          mrpPaise: 1200,
        }],
      },
    });
    expect(recvRes.statusCode).toBe(201);
    expect(recvRes.json().poStatus).toBe('received');

    // 3. Create customer & credit sale -> settle
    const custRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: { name: 'Credit Test Buyer', creditLimitPaise: 500000 },
    });
    const custId = custRes.json().id;
    const creditSale = await app.inject({
      method: 'POST',
      url: '/api/v1/sales/finalize',
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: {
        idempotencyKey: 'test_credit_sale_1',
        customerId: custId,
        paymentMode: 'credit',
        lines: [{ productId: 'prod_003', batchId: 'batch_003', quantity: 1 }],
      },
    });
    expect(creditSale.statusCode).toBe(201);
    const due = creditSale.json().duePaise;
    expect(due).toBeGreaterThan(0);

    const settle = await app.inject({
      method: 'POST',
      url: `/api/v1/customers/${custId}/payments`,
      headers: { cookie: ownerCookie, 'x-csrf-token': ownerCsrf },
      payload: { amountPaise: due, paymentMode: 'cash' },
    });
    expect(settle.statusCode).toBe(200);
    expect(settle.json().remainingDuePaise).toBe(0);
  });

  it('enforces RBAC: cashier cannot adjust stock or manage backups', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'cashier@sharma-demo.local', password: 'Cashier@Demo2026!' },
    });
    expect(login.statusCode).toBe(200);
    const cCookie = String(login.headers['set-cookie']).split(';')[0];
    const cCsrf = login.json().csrfToken;

    const adj = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/adjustments',
      headers: { cookie: cCookie, 'x-csrf-token': cCsrf },
      payload: { batchId: 'batch_003', deltaQty: 5, reason: 'Unauthorized attempt' },
    });
    expect(adj.statusCode).toBe(403);

    const bkp = await app.inject({
      method: 'POST',
      url: '/api/v1/backups',
      headers: { cookie: cCookie, 'x-csrf-token': cCsrf },
    });
    expect(bkp.statusCode).toBe(403);
  });

  it('serves read-only public catalog without auth and omits internal fields', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/public/catalog?limit=4',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.medicines.length).toBe(4);
    expect(body.medicines[0].name).toBe('Dolo 650');
    expect(body.medicines[0].cost_paise).toBeUndefined();
    expect(body.medicines[0].costPaise).toBeUndefined();
    expect(body.medicines[0].supplier_id).toBeUndefined();

    const filtered = await app.inject({
      method: 'GET',
      url: '/api/v1/public/catalog?category=antibiotics&limit=12',
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().medicines.every((m: any) => m.publicCategory === 'antibiotics')).toBe(true);
  });
});
