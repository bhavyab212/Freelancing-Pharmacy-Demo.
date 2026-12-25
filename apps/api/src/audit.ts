import type { DbInstance } from './db/connection.js';
import { randomId } from './auth/security.js';

export interface AuditEntryInput {
  storeId: string;
  actorId?: string | null;
  actorName?: string;
  action: string;
  entityType: string;
  entityId?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export function writeAudit(db: DbInstance, entry: AuditEntryInput): void {
  db.raw
    .prepare(`
      INSERT INTO audit_logs (id, store_id, actor_id, actor_name, action, entity_type, entity_id, reason, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      randomId('aud'),
      entry.storeId,
      entry.actorId ?? null,
      entry.actorName ?? 'System',
      entry.action,
      entry.entityType,
      entry.entityId ?? '',
      entry.reason ?? '',
      JSON.stringify(entry.metadata ?? {}),
      new Date().toISOString()
    );
}
