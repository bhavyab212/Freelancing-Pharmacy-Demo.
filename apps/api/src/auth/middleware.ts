import type { FastifyRequest, FastifyReply } from 'fastify';
import { hasPermission, type Permission, type Role } from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { sha256Hex } from './security.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

export interface AuthSession {
  sessionId: string;
  userId: string;
  storeId: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl: string;
  csrfToken: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthSession;
  }
}

export function loadSession(db: DbInstance, request: FastifyRequest): AuthSession | undefined {
  const token = request.cookies?.[config.sessionCookieName];
  if (!token) return undefined;
  const tokenHash = sha256Hex(token);
  const nowIso = new Date().toISOString();
  const row = db.raw
    .prepare(`
      SELECT
        s.id AS session_id,
        s.user_id,
        s.store_id,
        s.csrf_token,
        s.expires_at,
        u.name,
        u.email,
        u.role,
        u.avatar_url,
        u.is_active
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        session_id: string;
        user_id: string;
        store_id: string;
        csrf_token: string;
        expires_at: string;
        name: string;
        email: string;
        role: Role;
        avatar_url: string;
        is_active: number;
      }
    | undefined;

  if (!row || row.is_active !== 1 || row.expires_at <= nowIso) {
    if (row) {
      db.raw.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    }
    return undefined;
  }

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    storeId: row.store_id,
    name: row.name,
    email: row.email,
    role: row.role,
    avatarUrl: row.avatar_url,
    csrfToken: row.csrf_token,
  };
}

export function requireAuth(request: FastifyRequest): AuthSession {
  if (!request.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in.');
  }
  return request.auth;
}

export function requirePermission(request: FastifyRequest, permission: Permission): AuthSession {
  const auth = requireAuth(request);
  if (!hasPermission(auth.role, permission)) {
    throw new AppError(403, 'FORBIDDEN', `Your role (${auth.role}) does not have permission: ${permission}`);
  }
  return auth;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function verifyCsrf(request: FastifyRequest, reply: FastifyReply): void {
  if (SAFE_METHODS.has(request.method)) return;
  // Exempt login endpoint
  if (request.url.startsWith('/api/v1/auth/login')) return;
  if (!request.auth) return;
  const headerToken = request.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || headerToken !== request.auth.csrfToken) {
    reply.status(403);
    throw new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF security token.');
  }
}
