import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import type { DbInstance } from './db/connection.js';
import { loadSession, verifyCsrf } from './auth/middleware.js';
import { sendError } from './http.js';
import { config } from './config.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerDashboardRoutes } from './routes/dashboard.js';
import { registerInventoryRoutes } from './routes/inventory.js';
import { registerSalesRoutes } from './routes/sales.js';
import { registerPurchaseRoutes } from './routes/purchases.js';
import { registerExpiryReturnsRoutes } from './routes/expiry-returns.js';
import { registerCustomerRoutes } from './routes/customers.js';
import { registerReportRoutes } from './routes/reports.js';
import { registerSettingsRoutes } from './routes/settings.js';
import { registerPublicRoutes } from './routes/public.js';

export function buildApp(db: DbInstance, options?: { serveWeb?: boolean }) {
  const app = Fastify({ logger: false });

  app.register(cookie);
  app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024 } });

  // Security headers
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  // Load session & CSRF verification for /api/v1/*
  app.addHook('preHandler', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;
    request.auth = loadSession(db, request);
    verifyCsrf(request, reply);
  });

  app.setErrorHandler((err, request, reply) => {
    return sendError(reply, err, request.id);
  });

  // Health & readiness
  app.get('/api/health', async () => {
    db.raw.prepare('SELECT 1 AS ok').get();
    return { status: 'ok', service: 'sharma-medical-store-api', timestamp: new Date().toISOString() };
  });

  registerAuthRoutes(app, db);
  registerDashboardRoutes(app, db);
  registerInventoryRoutes(app, db);
  registerSalesRoutes(app, db);
  registerPurchaseRoutes(app, db);
  registerExpiryReturnsRoutes(app, db);
  registerCustomerRoutes(app, db);
  registerReportRoutes(app, db);
  registerSettingsRoutes(app, db);
  registerPublicRoutes(app, db);

  // Serve built frontend in production / combined mode
  if (options?.serveWeb && fs.existsSync(config.webDistDir)) {
    app.register(fastifyStatic, { root: config.webDistDir, prefix: '/' });
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Endpoint not found.', requestId: request.id } });
      }
      return reply.sendFile('index.html', path.resolve(config.webDistDir));
    });
  }

  return app;
}
