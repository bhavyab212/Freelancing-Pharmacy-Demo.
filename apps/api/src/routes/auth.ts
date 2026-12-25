import type { FastifyInstance } from 'fastify';
import { LoginSchema, ROLE_PERMISSIONS, UserCreateSchema, UserUpdateSchema } from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { generateOpaqueToken, hashPassword, randomId, sha256Hex, verifyPassword } from '../auth/security.js';
import { requireAuth, requirePermission } from '../auth/middleware.js';
import { writeAudit } from '../audit.js';
import { config } from '../config.js';
import { AppError } from '../http.js';

// In-memory login throttle per email/IP (local demo protection)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkThrottle(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 0, resetAt: now + 5 * 60 * 1000 });
    return;
  }
  if (entry.count >= 12) {
    throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed login attempts. Please wait a few minutes.');
  }
}

function recordFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

export function registerAuthRoutes(app: FastifyInstance, db: DbInstance): void {
  app.post('/api/v1/auth/login', async (request, reply) => {
    const body = LoginSchema.parse(request.body);
    const email = body.email.trim().toLowerCase();
    const throttleKey = `${request.ip}:${email}`;
    checkThrottle(throttleKey);

    const user = db.raw
      .prepare(`
        SELECT id, store_id, name, email, password_hash, role, avatar_url, is_active
        FROM users WHERE lower(email) = ?
      `)
      .get(email) as
      | {
          id: string;
          store_id: string;
          name: string;
          email: string;
          password_hash: string;
          role: string;
          avatar_url: string;
          is_active: number;
        }
      | undefined;

    if (!user || user.is_active !== 1 || !verifyPassword(body.password, user.password_hash)) {
      recordFailure(throttleKey);
      if (user) {
        writeAudit(db, {
          storeId: user.store_id,
          actorId: user.id,
          actorName: user.name,
          action: 'auth.login_failed',
          entityType: 'user',
          entityId: user.id,
          reason: 'Invalid credentials',
        });
      }
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    loginAttempts.delete(throttleKey);
    const rawToken = generateOpaqueToken();
    const csrfToken = generateOpaqueToken();
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + config.sessionTtlHours * 3600 * 1000).toISOString();

    db.raw
      .prepare(`
        INSERT INTO sessions (id, token_hash, user_id, store_id, csrf_token, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(randomId('ses'), tokenHash, user.id, user.store_id, csrfToken, expiresAt, now.toISOString());

    db.raw.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now.toISOString(), user.id);

    writeAudit(db, {
      storeId: user.store_id,
      actorId: user.id,
      actorName: user.name,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
    });

    reply.setCookie(config.sessionCookieName, rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
      maxAge: config.sessionTtlHours * 3600,
    });

    const store = db.raw
      .prepare('SELECT id, name, subtitle, owner_name, phone, email, address, pin_code, logo_url, store_photo_url, currency, timezone, date_format, default_tax_mode, round_to_rupee FROM stores WHERE id = ?')
      .get(user.store_id) as Record<string, unknown>;

    return {
      user: {
        id: user.id,
        storeId: user.store_id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.avatar_url,
        permissions: ROLE_PERMISSIONS[user.role as keyof typeof ROLE_PERMISSIONS] ?? [],
      },
      store,
      csrfToken,
    };
  });

  app.post('/api/v1/auth/logout', async (request, reply) => {
    if (request.auth) {
      db.raw.prepare('DELETE FROM sessions WHERE id = ?').run(request.auth.sessionId);
      writeAudit(db, {
        storeId: request.auth.storeId,
        actorId: request.auth.userId,
        actorName: request.auth.name,
        action: 'auth.logout',
        entityType: 'user',
        entityId: request.auth.userId,
      });
    }
    reply.clearCookie(config.sessionCookieName, { path: '/' });
    return { ok: true };
  });

  app.get('/api/v1/auth/me', async (request) => {
    const auth = requireAuth(request);
    const store = db.raw
      .prepare('SELECT id, name, subtitle, owner_name, phone, email, address, pin_code, logo_url, store_photo_url, currency, timezone, date_format, default_tax_mode, round_to_rupee, print_format, drug_licence_no, gstin FROM stores WHERE id = ?')
      .get(auth.storeId) as Record<string, unknown>;
    return {
      user: {
        id: auth.userId,
        storeId: auth.storeId,
        name: auth.name,
        email: auth.email,
        role: auth.role,
        avatarUrl: auth.avatarUrl,
        permissions: ROLE_PERMISSIONS[auth.role] ?? [],
      },
      store,
      csrfToken: auth.csrfToken,
    };
  });

  app.get('/api/v1/roles', async (request) => {
    requireAuth(request);
    return { roles: ROLE_PERMISSIONS };
  });

  app.get('/api/v1/users', async (request) => {
    const auth = requirePermission(request, 'users:manage');
    const rows = db.raw
      .prepare(`
        SELECT id, name, email, role, avatar_url, is_active, last_login_at, created_at
        FROM users WHERE store_id = ? ORDER BY created_at ASC
      `)
      .all(auth.storeId);
    return { users: rows };
  });

  app.post('/api/v1/users', async (request, reply) => {
    const auth = requirePermission(request, 'users:manage');
    const body = UserCreateSchema.parse(request.body);
    const now = new Date().toISOString();
    const id = randomId('usr');
    db.raw
      .prepare(`
        INSERT INTO users (id, store_id, name, email, password_hash, role, avatar_url, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, '', 1, ?, ?)
      `)
      .run(id, auth.storeId, body.name.trim(), body.email.trim().toLowerCase(), hashPassword(body.password), body.role, now, now);

    writeAudit(db, {
      storeId: auth.storeId,
      actorId: auth.userId,
      actorName: auth.name,
      action: 'user.created',
      entityType: 'user',
      entityId: id,
      metadata: { role: body.role, email: body.email },
    });
    reply.status(201);
    return { id, name: body.name, email: body.email, role: body.role, is_active: 1 };
  });

  app.patch('/api/v1/users/:id', async (request) => {
    const auth = requirePermission(request, 'users:manage');
    const { id } = request.params as { id: string };
    const body = UserUpdateSchema.parse(request.body);
    const target = db.raw
      .prepare('SELECT id, role, is_active, name FROM users WHERE id = ? AND store_id = ?')
      .get(id, auth.storeId) as { id: string; role: string; is_active: number; name: string } | undefined;

    if (!target) throw new AppError(404, 'NOT_FOUND', 'User not found.');

    // Safeguard: never remove or deactivate the last active owner
    const removingOwner =
      target.role === 'owner' &&
      target.is_active === 1 &&
      (body.isActive === false || (body.role && body.role !== 'owner'));
    if (removingOwner) {
      const ownerCount = (
        db.raw
          .prepare("SELECT COUNT(*) AS cnt FROM users WHERE store_id = ? AND role = 'owner' AND is_active = 1")
          .get(auth.storeId) as { cnt: number }
      ).cnt;
      if (ownerCount <= 1) {
        throw new AppError(409, 'LAST_OWNER', 'Cannot deactivate or demote the last active owner account.');
      }
    }

    const now = new Date().toISOString();
    if (body.name !== undefined) {
      db.raw.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ? AND store_id = ?').run(body.name, now, id, auth.storeId);
    }
    if (body.role !== undefined) {
      db.raw.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ? AND store_id = ?').run(body.role, now, id, auth.storeId);
      db.raw.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }
    if (body.isActive !== undefined) {
      db.raw.prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ? AND store_id = ?').run(body.isActive ? 1 : 0, now, id, auth.storeId);
      if (!body.isActive) {
        db.raw.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      }
    }
    if (body.newPassword) {
      db.raw.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ? AND store_id = ?').run(hashPassword(body.newPassword), now, id, auth.storeId);
      db.raw.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }

    writeAudit(db, {
      storeId: auth.storeId,
      actorId: auth.userId,
      actorName: auth.name,
      action: 'user.updated',
      entityType: 'user',
      entityId: id,
      metadata: { role: body.role, isActive: body.isActive, passwordReset: Boolean(body.newPassword) },
    });
    return { ok: true };
  });
}
