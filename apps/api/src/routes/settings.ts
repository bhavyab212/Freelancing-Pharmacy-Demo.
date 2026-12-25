import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  BillingSettingsSchema,
  InventorySettingsSchema,
  NotificationSettingsSchema,
  sanitizeFilename,
  StoreSettingsSchema,
} from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { randomId, sha256Hex } from '../auth/security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export function registerSettingsRoutes(app: FastifyInstance, db: DbInstance): void {
  app.get('/api/v1/settings', async (request) => {
    const auth = requirePermission(request, 'settings:read');
    const store = db.raw.prepare('SELECT * FROM stores WHERE id = ?').get(auth.storeId);
    const backups = db.raw
      .prepare('SELECT id, filename, size_bytes, sha256, status, created_at FROM backups WHERE store_id = ? ORDER BY created_at DESC LIMIT 10')
      .all(auth.storeId);
    return { store, backups };
  });

  app.put('/api/v1/settings/store', async (request) => {
    const auth = requirePermission(request, 'settings:write');
    const body = StoreSettingsSchema.parse(request.body);
    const now = new Date().toISOString();
    db.raw
      .prepare(`
        UPDATE stores SET
          name = ?, subtitle = ?, owner_name = ?, phone = ?, email = ?,
          address = ?, pin_code = ?, drug_licence_no = ?, gstin = ?,
          currency = ?, timezone = ?, language = ?, date_format = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        body.name.trim(), body.subtitle.trim(), body.ownerName.trim(), body.phone.trim(), body.email.trim(),
        body.address.trim(), body.pinCode.trim(), body.drugLicenceNo.trim(), body.gstin.trim(),
        body.currency, body.timezone, body.language, body.dateFormat, now, auth.storeId
      );
    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'settings.store_updated', entityType: 'store', entityId: auth.storeId,
    });
    return { ok: true, store: db.raw.prepare('SELECT * FROM stores WHERE id = ?').get(auth.storeId) };
  });

  app.put('/api/v1/settings/billing', async (request) => {
    const auth = requirePermission(request, 'settings:write');
    const body = BillingSettingsSchema.parse(request.body);
    db.raw
      .prepare(`
        UPDATE stores SET
          invoice_prefix = ?, default_tax_mode = ?, round_to_rupee = ?,
          print_format = ?, max_cashier_discount_bps = ?, require_rx_approval = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        body.invoicePrefix.trim(), body.defaultTaxMode, body.roundToRupee ? 1 : 0,
        body.printFormat, body.maxCashierDiscountBps, body.requireRxApproval ? 1 : 0,
        new Date().toISOString(), auth.storeId
      );
    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'settings.billing_updated', entityType: 'store', entityId: auth.storeId,
    });
    return { ok: true };
  });

  app.put('/api/v1/settings/inventory', async (request) => {
    const auth = requirePermission(request, 'settings:write');
    const body = InventorySettingsSchema.parse(request.body);
    db.raw
      .prepare('UPDATE stores SET default_reorder_level = ?, expiry_alert_days = ?, near_expiry_days = ?, updated_at = ? WHERE id = ?')
      .run(body.defaultReorderLevel, body.expiryAlertDays, body.nearExpiryDays, new Date().toISOString(), auth.storeId);
    return { ok: true };
  });

  app.put('/api/v1/settings/notifications', async (request) => {
    const auth = requirePermission(request, 'settings:write');
    const body = NotificationSettingsSchema.parse(request.body);
    db.raw
      .prepare('UPDATE stores SET low_stock_alerts = ?, expiry_reminders = ?, daily_sales_summary = ?, auto_backup_enabled = ?, updated_at = ? WHERE id = ?')
      .run(body.lowStockAlerts ? 1 : 0, body.expiryReminders ? 1 : 0, body.dailySalesSummary ? 1 : 0, body.autoBackupEnabled ? 1 : 0, new Date().toISOString(), auth.storeId);
    return { ok: true };
  });

  // Safe local branding upload (logo or store photo)
  app.post('/api/v1/settings/upload', async (request) => {
    const auth = requirePermission(request, 'settings:write');
    const kind = String((request.query as { kind?: string }).kind ?? 'logo');
    if (kind !== 'logo' && kind !== 'photo') {
      throw new AppError(400, 'INVALID_KIND', 'Upload kind must be "logo" or "photo".');
    }
    const file = await request.file();
    if (!file) throw new AppError(400, 'NO_FILE', 'No image file received.');
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowed.has(file.mimetype)) {
      throw new AppError(400, 'INVALID_MIME', 'Only PNG, JPEG, or WebP images are allowed.');
    }
    const buffer = await file.toBuffer();
    if (buffer.length > 2 * 1024 * 1024) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'Image must be smaller than 2 MB.');
    }
    if (!fs.existsSync(config.uploadDir)) {
      fs.mkdirSync(config.uploadDir, { recursive: true });
    }
    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = sanitizeFilename(`${kind}-${Date.now()}.${ext}`);
    const fullPath = path.join(config.uploadDir, filename);
    fs.writeFileSync(fullPath, buffer);
    const url = `/api/v1/uploads/${filename}`;

    if (kind === 'logo') {
      db.raw.prepare('UPDATE stores SET logo_url = ?, updated_at = ? WHERE id = ?').run(url, new Date().toISOString(), auth.storeId);
    } else {
      db.raw.prepare('UPDATE stores SET store_photo_url = ?, updated_at = ? WHERE id = ?').run(url, new Date().toISOString(), auth.storeId);
    }
    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: `settings.${kind}_uploaded`, entityType: 'store', entityId: auth.storeId,
    });
    return { url };
  });

  app.get('/api/v1/uploads/:filename', async (request, reply) => {
    const { filename } = request.params as { filename: string };
    const safe = path.basename(filename);
    const fullPath = path.join(config.uploadDir, safe);
    if (!fs.existsSync(fullPath)) throw new AppError(404, 'NOT_FOUND', 'File not found.');
    const ext = path.extname(safe).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    reply.header('Content-Type', mime);
    return reply.send(fs.readFileSync(fullPath));
  });

  // Backups
  app.get('/api/v1/backups', async (request) => {
    const auth = requirePermission(request, 'backup:manage');
    const backups = db.raw
      .prepare('SELECT id, filename, size_bytes, sha256, status, created_at FROM backups WHERE store_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(auth.storeId);
    return { backups };
  });

  app.post('/api/v1/backups', async (request, reply) => {
    const auth = requirePermission(request, 'backup:manage');
    if (!fs.existsSync(config.backupDir)) {
      fs.mkdirSync(config.backupDir, { recursive: true });
    }
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `sharma-backup-${ts}.db`;
    const dest = path.join(config.backupDir, filename);
    const escaped = dest.replace(/'/g, "''");
    db.raw.exec(`VACUUM INTO '${escaped}';`);
    const buf = fs.readFileSync(dest);
    const hash = sha256Hex(buf.toString('base64'));
    const id = randomId('bkp');
    const now = new Date().toISOString();

    db.raw
      .prepare('INSERT INTO backups (id, store_id, filename, size_bytes, sha256, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, auth.storeId, filename, buf.length, hash, 'completed', auth.userId, now);

    writeAudit(db, {
      storeId: auth.storeId, actorId: auth.userId, actorName: auth.name,
      action: 'backup.created', entityType: 'backup', entityId: id, metadata: { filename, sizeBytes: buf.length },
    });

    reply.status(201);
    return { id, filename, size_bytes: buf.length, sha256: hash, status: 'completed', created_at: now };
  });

  app.get('/api/v1/audit-logs', async (request) => {
    const auth = requirePermission(request, 'audit:read');
    const rows = db.raw
      .prepare('SELECT id, actor_name, action, entity_type, entity_id, reason, metadata_json, created_at FROM audit_logs WHERE store_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(auth.storeId);
    return { logs: rows };
  });
}
