import type { Express, NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import { createClerkClient, verifyToken } from '@clerk/backend';
import { z } from 'zod';
import { db } from './db.ts';
import {
  checkRateLimit,
  generateBackupCodes,
  generateTotpSecret,
  hashPassword,
  hashValue,
  parseCookies,
  signSessionToken,
  verifyHmacHex,
  verifyPassword,
  verifySessionToken,
  verifyTotpCode,
  type SessionTokenPayload,
} from './security.ts';
import { disconnectUserSockets } from './socket.ts';
import { notifyOwnerAuthActivity } from './whatsappNotify.ts';

export interface AuthUser {
  id: string;
  clerk_user_id: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  full_name: string;
  status: string;
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'CUSTOMER';
  is_active: number;
  email_verified: number;
  mfa_enabled: number;
  must_change_password: number;
}

export interface AuthedRequest extends Request {
  authUser?: AuthUser;
  tokenPayload?: { sub: string; mfaVerified?: boolean; sessionId?: string };
  platformRole?: string;
  platformPermissions?: string[];
  guestSessionId?: string;
}

function getGlobalSecurityConfig(): { sessionDurationHours: number; maxLoginAttempts: number; lockoutMinutes: number } {
  try {
    const row = db.prepare(`SELECT value_json FROM platform_config WHERE key = 'global'`).get() as { value_json: string } | undefined;
    const cfg = JSON.parse(row?.value_json || '{}') as Record<string, unknown>;
    return {
      sessionDurationHours: Number(cfg.sessionDurationHours) || 12,
      maxLoginAttempts: Number(cfg.maxLoginAttempts) || 5,
      lockoutMinutes: Number(cfg.lockoutMinutes) || 15,
    };
  } catch {
    return { sessionDurationHours: 12, maxLoginAttempts: 5, lockoutMinutes: 15 };
  }
}

function parseDeviceLabel(ua: string | undefined): string {
  if (!ua) return 'Unknown Client';
  if (ua.includes('Mobile') || ua.includes('Android') || ua.includes('iPhone')) return 'Mobile Browser';
  if (ua.includes('Chrome')) return 'Desktop · Chrome';
  if (ua.includes('Firefox')) return 'Desktop · Firefox';
  if (ua.includes('Safari')) return 'Desktop · Safari';
  return 'API / Browser Client';
}

export const SESSION_COOKIE_NAME = 'sanju_session';

export function setSessionCookie(res: Response, token: string, rememberMe = false): void {
  const cfg = getGlobalSecurityConfig();
  const baseSeconds = Math.max(3600, Math.round(cfg.sessionDurationHours * 3600));
  const maxAgeSeconds = rememberMe ? 7 * 24 * 3600 : baseSeconds;
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

function buildPortableClaimsForUser(userId: string): SessionTokenPayload['u'] | undefined {
  try {
    const row = db
      .prepare(
        `SELECT id, clerk_user_id, email, phone, full_name, COALESCE(role, 'CUSTOMER') as role,
                avatar_url, preferred_cuisine, default_address,
                COALESCE(profile_completed, 0) as profile_completed,
                COALESCE(email_verified, 0) as email_verified
         FROM users WHERE id = ?`
      )
      .get(userId) as
      | {
          id: string;
          clerk_user_id: string;
          email: string | null;
          phone: string | null;
          full_name: string;
          role: string;
          avatar_url: string | null;
          preferred_cuisine: string | null;
          default_address: string | null;
          profile_completed: number;
          email_verified: number;
        }
      | undefined;
    if (!row) return undefined;
    const compactAvatar =
      row.avatar_url && row.avatar_url.length <= 500 && !row.avatar_url.startsWith('data:')
        ? row.avatar_url
        : null;
    return {
      id: row.id,
      clerkUserId: row.clerk_user_id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      role: row.role,
      avatarUrl: compactAvatar,
      preferredCuisine: row.preferred_cuisine,
      defaultAddress: row.default_address,
      profileCompleted: Boolean(row.profile_completed),
      emailVerified: Boolean(row.email_verified),
    };
  } catch {
    return undefined;
  }
}

function rehydrateUserFromVerifiedToken(payload: SessionTokenPayload): void {
  if (!payload.u || !payload.sub) return;
  try {
    const u = payload.u;
    const existing = db.prepare(`SELECT id FROM users WHERE id = ?`).get(payload.sub);
    if (existing) return;
    const safeRole = ['OWNER', 'ADMIN', 'MANAGER', 'CUSTOMER'].includes(String(u.role || 'CUSTOMER'))
      ? String(u.role || 'CUSTOMER')
      : 'CUSTOMER';
    db.transaction(() => {
      db.prepare(
        `INSERT OR IGNORE INTO users (
          id, clerk_user_id, email, phone, full_name, avatar_url, preferred_cuisine, default_address,
          role, permissions_json, status, is_active, email_verified, profile_completed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'ACTIVE', 1, ?, ?)`
      ).run(
        payload.sub,
        u.clerkUserId || `user_vercel_${payload.sub}`,
        u.email || null,
        u.phone || null,
        u.fullName || 'ÉLÉGANCE Guest',
        u.avatarUrl || null,
        u.preferredCuisine || 'Indian',
        u.defaultAddress || null,
        safeRole,
        u.emailVerified ? 1 : 0,
        u.profileCompleted ? 1 : 0
      );
      db.prepare(`INSERT OR IGNORE INTO customers (id, user_id, phone, name) VALUES (?, ?, ?, ?)`).run(
        `cus_${payload.sub}`,
        payload.sub,
        u.phone || null,
        u.fullName || 'ÉLÉGANCE Guest'
      );
    })();
  } catch {
    // non-fatal hydration guard
  }
}

export function createUserSession(
  userId: string,
  req: Request,
  mfaVerified: boolean,
  rememberMe = false,
  res?: Response
): { token: string; sessionId: string } {
  const cfg = getGlobalSecurityConfig();
  const baseSeconds = Math.max(3600, Math.round(cfg.sessionDurationHours * 3600));
  const ttlSeconds = rememberMe ? 7 * 24 * 3600 : baseSeconds;
  const jti = `sess_${crypto.randomBytes(12).toString('hex')}`;
  const ua = String(req.headers['user-agent'] || '').slice(0, 220);
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);

  try {
    db.prepare(
      `INSERT INTO admin_sessions (id, user_id, token_jti, ip_address, user_agent, device_label, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+' || ? || ' seconds'))`
    ).run(jti, userId, jti, ip, ua, parseDeviceLabel(ua), ttlSeconds);
  } catch {
    // fallback if running minimal schema
  }

  const portableClaims = buildPortableClaimsForUser(userId);
  const token = signSessionToken({ sub: userId, mfaVerified, sessionId: jti, u: portableClaims }, ttlSeconds);
  if (res) {
    setSessionCookie(res, token, rememberMe);
  }
  return { token, sessionId: jti };
}

export function logSecurityEvent(params: {
  userId?: string | null;
  email?: string | null;
  eventType: string;
  severity?: 'INFO' | 'WARNING' | 'CRITICAL';
  req?: Request;
  details?: Record<string, unknown>;
}): void {
  try {
    const ip = params.req ? String(params.req.ip || params.req.socket?.remoteAddress || 'unknown').slice(0, 64) : null;
    const ua = params.req ? String(params.req.headers['user-agent'] || '').slice(0, 220) : null;
    db.prepare(
      `INSERT INTO security_events (id, user_id, email, event_type, severity, ip_address, user_agent, details_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `sec_${crypto.randomBytes(8).toString('hex')}`,
      params.userId || null,
      params.email || null,
      params.eventType,
      params.severity || 'INFO',
      ip,
      ua,
      params.details ? JSON.stringify(params.details) : null
    );
  } catch {
    // non-fatal
  }
}

export function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

export function getGuestSessionIdFromReq(req: Request): string {
  const headerId = (req.headers['x-sanju-guest-session'] as string | undefined)?.trim();
  if (headerId) return headerId;
  const cookies = parseCookies(req.headers.cookie);
  return cookies.sanju_guest_session || '';
}

export function requireOriginOnCookieMutation(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const bearer = extractBearerToken(req);
    if (!bearer && req.headers.cookie) {
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            res.status(403).json({ error: 'Cross-origin cookie mutation blocked' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid Origin header' });
          return;
        }
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  let user = db
    .prepare(
      `SELECT id, clerk_user_id, email, phone, username, full_name, status,
              COALESCE(role, 'CUSTOMER') as role,
              COALESCE(is_active, 1) as is_active,
              COALESCE(email_verified, 0) as email_verified,
              mfa_enabled, must_change_password, anonymized_at
       FROM users WHERE id = ?`
    )
    .get(payload.sub) as (AuthUser & { anonymized_at: string | null }) | undefined;

  if (!user && payload.u) {
    rehydrateUserFromVerifiedToken(payload);
    user = db
      .prepare(
        `SELECT id, clerk_user_id, email, phone, username, full_name, status,
                COALESCE(role, 'CUSTOMER') as role,
                COALESCE(is_active, 1) as is_active,
                COALESCE(email_verified, 0) as email_verified,
                mfa_enabled, must_change_password, anonymized_at
         FROM users WHERE id = ?`
      )
      .get(payload.sub) as (AuthUser & { anonymized_at: string | null }) | undefined;
  }

  if (!user || user.anonymized_at) {
    res.status(401).json({ error: 'Account not found or deleted' });
    return;
  }
  if (user.status === 'SUSPENDED' || !user.is_active) {
    res.status(403).json({ error: 'Account is inactive or suspended by administrator.' });
    return;
  }

  if (payload.sessionId) {
    const sess = db
      .prepare(
        `SELECT id, is_revoked, datetime(expires_at) <= datetime('now') as is_expired
         FROM admin_sessions WHERE token_jti = ?`
      )
      .get(payload.sessionId) as { id: string; is_revoked: number; is_expired: number } | undefined;
    if (sess && (sess.is_revoked || sess.is_expired)) {
      res.status(401).json({ error: 'Your session has been revoked or expired. Please sign in again.' });
      return;
    }
    if (sess) {
      db.prepare(`UPDATE admin_sessions SET last_seen_at = datetime('now') WHERE id = ?`).run(sess.id);
    }
  }

  req.authUser = user;
  req.tokenPayload = payload;
  next();
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      let user = db
        .prepare(
          `SELECT id, clerk_user_id, email, phone, username, full_name, status,
                  COALESCE(role, 'CUSTOMER') as role,
                  COALESCE(is_active, 1) as is_active,
                  COALESCE(email_verified, 0) as email_verified,
                  mfa_enabled, must_change_password, anonymized_at
           FROM users WHERE id = ?`
        )
        .get(payload.sub) as (AuthUser & { anonymized_at: string | null }) | undefined;
      if (!user && payload.u) {
        rehydrateUserFromVerifiedToken(payload);
        user = db
          .prepare(
            `SELECT id, clerk_user_id, email, phone, username, full_name, status,
                    COALESCE(role, 'CUSTOMER') as role,
                    COALESCE(is_active, 1) as is_active,
                    COALESCE(email_verified, 0) as email_verified,
                    mfa_enabled, must_change_password, anonymized_at
             FROM users WHERE id = ?`
          )
          .get(payload.sub) as (AuthUser & { anonymized_at: string | null }) | undefined;
      }
      if (user && !user.anonymized_at && user.status !== 'SUSPENDED' && user.is_active) {
        let sessionValid = true;
        if (payload.sessionId) {
          const sess = db
            .prepare(`SELECT is_revoked, datetime(expires_at) <= datetime('now') as is_expired FROM admin_sessions WHERE token_jti = ?`)
            .get(payload.sessionId) as { is_revoked: number; is_expired: number } | undefined;
          if (sess && (sess.is_revoked || sess.is_expired)) sessionValid = false;
        }
        if (sessionValid) {
          req.authUser = user;
          req.tokenPayload = payload;
        }
      }
    }
  }
  next();
}

export function requireTenantRole(allowedRoles: string[], opts?: { requireMfaForOwner?: boolean }) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const restaurantId = req.params.restaurantId;
    if (!restaurantId) {
      res.status(400).json({ error: 'Missing restaurant scope in route' });
      return;
    }

    // Allow paired kitchen device token on kitchen-only routes if configured
    const deviceToken = (req.headers['x-kitchen-device-token'] as string | undefined)?.trim();
    if (deviceToken && allowedRoles.includes('KITCHEN')) {
      const device = db
        .prepare(`SELECT id, restaurant_id, branch_id FROM kitchen_devices WHERE token_hash = ? AND is_active = 1`)
        .get(hashValue(deviceToken)) as { id: string; restaurant_id: string; branch_id: string } | undefined;
      if (device && device.restaurant_id === restaurantId) {
        (req as unknown as Record<string, unknown>).tenantMembership = {
          role: 'KITCHEN',
          branchIds: [device.branch_id],
          isDevice: true,
        };
        next();
        return;
      }
    }

    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    // Never trust client-supplied restaurant_id or role; resolve strictly from PostgreSQL/SQLite membership
    const member = db
      .prepare(
        `SELECT id, role, branch_ids_json, status FROM restaurant_members
         WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`
      )
      .get(restaurantId, req.authUser.id) as
      | { id: string; role: string; branch_ids_json: string; status: string }
      | undefined;

    if (!member) {
      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
         VALUES (?, ?, ?, 'CROSS_TENANT_ACCESS_DENIED', 'restaurant', ?, ?)`
      ).run(`aud_${crypto.randomBytes(8).toString('hex')}`, restaurantId, req.authUser.id, restaurantId, JSON.stringify({ path: req.path }));
      res.status(403).json({ error: 'Tenant access denied: you are not an active member of this restaurant.' });
      return;
    }

    if (!allowedRoles.includes(member.role)) {
      res.status(403).json({ error: `Role ${member.role} is not authorized for this operation.` });
      return;
    }

    // Blueprint Section 5.3: Enforce MFA for OWNER on sensitive routes (billing, staff, settings)
    if (opts?.requireMfaForOwner && member.role === 'OWNER' && !req.authUser.mfa_enabled) {
      res.status(403).json({
        error: 'Multi-factor authentication (MFA) is required for restaurant owners before accessing billing, staff, or settings.',
        code: 'MFA_REQUIRED',
      });
      return;
    }

    (req as unknown as Record<string, unknown>).tenantMembership = {
      role: member.role,
      branchIds: JSON.parse(member.branch_ids_json || '[]') as string[],
    };
    next();
  };
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const role = db
    .prepare(`SELECT role, permissions_json, status FROM platform_roles WHERE user_id = ? AND role IN ('SUPER_ADMIN', 'SUPPORT')`)
    .get(req.authUser.id) as { role: string; permissions_json?: string; status?: string } | undefined;

  if (!role || role.status === 'INACTIVE') {
    res.status(403).json({ error: 'Super Admin platform access required.' });
    return;
  }
  if (!req.authUser.mfa_enabled) {
    res.status(403).json({
      error: 'MFA must be enabled on your Super Admin account before accessing platform controls.',
      code: 'MFA_REQUIRED',
    });
    return;
  }
  req.platformRole = role.role;
  try {
    req.platformPermissions = JSON.parse(role.permissions_json || '[]') as string[];
  } catch {
    req.platformPermissions = [];
  }
  next();
}

export function requireStrictSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireSuperAdmin(req, res, () => {
    if (req.platformRole !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Full SUPER_ADMIN role required for this sensitive operation.' });
      return;
    }
    next();
  });
}

export function resolveRedirectForRole(role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'CUSTOMER'): string {
  if (role === 'OWNER') return '/owner';
  if (role === 'ADMIN') return '/admin';
  if (role === 'MANAGER') return '/manager';
  return '/dashboard';
}

export function buildUserProfileResponse(userId: string) {
  const user = db
    .prepare(
      `SELECT id, clerk_user_id, email, phone, username, full_name,
              COALESCE(role, 'CUSTOMER') as role,
              COALESCE(permissions_json, '[]') as permissions_json,
              COALESCE(is_active, 1) as is_active,
              COALESCE(email_verified, 0) as email_verified,
              avatar_url, preferred_cuisine, default_address,
              COALESCE(profile_completed, 0) as profile_completed,
              status, mfa_enabled, must_change_password, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as AuthUser & {
    permissions_json: string;
    avatar_url: string | null;
    preferred_cuisine: string | null;
    default_address: string | null;
    profile_completed: number;
    created_at: string;
  };

  const platformRoles = db
    .prepare(`SELECT role FROM platform_roles WHERE user_id = ?`)
    .all(userId) as Array<{ role: string }>;

  const memberships = db
    .prepare(
      `SELECT rm.restaurant_id, rm.role, rm.branch_ids_json, rm.status,
              r.name as restaurant_name, r.slug as restaurant_slug, r.status as restaurant_status, r.is_pilot
       FROM restaurant_members rm
       JOIN restaurants r ON r.id = rm.restaurant_id
       WHERE rm.user_id = ? AND rm.status = 'ACTIVE' AND r.deleted_at IS NULL`
    )
    .all(userId) as Array<{
    restaurant_id: string;
    role: string;
    branch_ids_json: string;
    status: string;
    restaurant_name: string;
    restaurant_slug: string;
    restaurant_status: string;
    is_pilot: number;
  }>;

  const customer = db.prepare(`SELECT id, phone, name FROM customers WHERE user_id = ?`).get(userId) as
    | { id: string; phone: string | null; name: string }
    | undefined;

  let canonicalRole: 'OWNER' | 'ADMIN' | 'MANAGER' | 'CUSTOMER' = 'CUSTOMER';
  if (['OWNER', 'ADMIN', 'MANAGER', 'CUSTOMER'].includes(user.role)) {
    canonicalRole = user.role;
  }
  if (canonicalRole === 'CUSTOMER') {
    if (memberships.some((m) => m.role === 'OWNER')) canonicalRole = 'OWNER';
    else if (memberships.some((m) => m.role === 'ADMIN')) canonicalRole = 'ADMIN';
    else if (memberships.some((m) => m.role === 'MANAGER')) canonicalRole = 'MANAGER';
  }

  let permissions: string[] = [];
  try {
    const parsed = JSON.parse(user.permissions_json || '[]');
    if (Array.isArray(parsed)) permissions = parsed.map(String);
  } catch {
    permissions = [];
  }

  return {
    ...user,
    role: canonicalRole,
    permissions,
    isActive: Boolean(user.is_active) && user.status !== 'SUSPENDED',
    emailVerified: Boolean(user.email_verified),
    avatarUrl: user.avatar_url || null,
    preferredCuisine: user.preferred_cuisine || 'Indian',
    defaultAddress: user.default_address || null,
    profileCompleted: Boolean(user.profile_completed),
    redirectTo: resolveRedirectForRole(canonicalRole),
    mfaEnabled: Boolean(user.mfa_enabled),
    mustChangePassword: Boolean(user.must_change_password),
    platformRoles: platformRoles.map((r) => r.role),
    memberships: memberships.map((m) => ({
      restaurantId: m.restaurant_id,
      restaurantName: m.restaurant_name,
      restaurantSlug: m.restaurant_slug,
      restaurantStatus: m.restaurant_status,
      isPilot: Boolean(m.is_pilot),
      role: m.role,
      branchIds: JSON.parse(m.branch_ids_json || '[]') as string[],
    })),
    customer: customer || null,
  };
}

export function registerAuthRoutes(app: Express): void {
  // Check Super Admin / Pilot Claim Status (for clean first-run claim without hardcoded credentials)
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const superAdminCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM platform_roles WHERE role = 'SUPER_ADMIN'`).get() as { cnt: number }
    ).cnt;
    const pilotOwnerCount = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = 'rest_royal_bites' AND role = 'OWNER' AND status = 'ACTIVE'`
        )
        .get() as { cnt: number }
    ).cnt;
    const publishableKey =
      process.env.VITE_CLERK_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
      process.env.CLERK_PUBLISHABLE_KEY ||
      '';
    res.json({
      superAdminClaimed: superAdminCount > 0,
      pilotOwnerClaimed: pilotOwnerCount > 0,
      clerkConfigured: Boolean(process.env.CLERK_SECRET_KEY && publishableKey),
      clerkPublishableKey: publishableKey,
    });
  });

  // First-Run Super Admin Claim (atomic, locks once claimed)
  app.post('/api/auth/super-admin/claim', (req, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(80),
      email: z.string().email(),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
      return;
    }

    const existingSuper = db.prepare(`SELECT id FROM platform_roles WHERE role = 'SUPER_ADMIN'`).get();
    if (existingSuper) {
      res.status(409).json({ error: 'Super Admin has already been claimed. Please sign in.' });
      return;
    }

    const { fullName, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const clerkUserId = `user_sanju_${crypto.randomBytes(8).toString('hex')}`;
    const totpSecret = generateTotpSecret();
    const backupCodes = generateBackupCodes();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, clerk_user_id, email, full_name, password_hash, mfa_enabled, mfa_secret, backup_codes_json)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(userId, clerkUserId, normalizedEmail, fullName, hashPassword(password), totpSecret, JSON.stringify(backupCodes.map(hashValue)));

      db.prepare(`INSERT INTO platform_roles (id, user_id, role) VALUES (?, ?, 'SUPER_ADMIN')`).run(
        `pr_${crypto.randomBytes(6).toString('hex')}`,
        userId
      );

      db.prepare(
        `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id)
         VALUES (?, ?, 'SUPER_ADMIN_CLAIMED', 'user', ?)`
      ).run(`aud_${crypto.randomBytes(8).toString('hex')}`, userId, userId);
    })();

    const { token } = createUserSession(userId, req, false, false, res);
    logSecurityEvent({ userId, email: normalizedEmail, eventType: 'SUPER_ADMIN_CLAIMED', severity: 'INFO', req });
    res.status(201).json({
      token,
      user: buildUserProfileResponse(userId),
      mfaSetupRequired: true,
      totpSecret,
      backupCodes,
    });
  });

  // First-Run Pilot Restaurant Owner Claim (claims Royal Bites pilot owner slot cleanly without hardcoded passwords)
  app.post('/api/auth/pilot-owner/claim', (req, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(80),
      email: z.string().email(),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
      return;
    }

    const existingOwner = db
      .prepare(`SELECT id FROM restaurant_members WHERE restaurant_id = 'rest_royal_bites' AND role = 'OWNER' AND status = 'ACTIVE'`)
      .get();
    if (existingOwner) {
      res.status(409).json({ error: 'Pilot restaurant owner is already claimed. Sign in with your account.' });
      return;
    }

    const { fullName, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();
    const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existingEmail) {
      res.status(409).json({ error: 'Email already registered. Use a different email or sign in.' });
      return;
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const clerkUserId = `user_sanju_${crypto.randomBytes(8).toString('hex')}`;
    const totpSecret = generateTotpSecret();
    const backupCodes = generateBackupCodes();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, clerk_user_id, email, full_name, password_hash, mfa_enabled, mfa_secret, backup_codes_json)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(userId, clerkUserId, normalizedEmail, fullName, hashPassword(password), totpSecret, JSON.stringify(backupCodes.map(hashValue)));

      db.prepare(
        `INSERT INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
         VALUES (?, 'rest_royal_bites', ?, 'OWNER', '["branch_rb_main"]', 'ACTIVE')`
      ).run(`mem_${crypto.randomBytes(8).toString('hex')}`, userId);
    })();

    const token = signSessionToken({ sub: userId, mfaVerified: false });
    setSessionCookie(res, token, false);
    res.status(201).json({
      token,
      user: buildUserProfileResponse(userId),
      mfaSetupRequired: true,
      totpSecret,
      backupCodes,
    });
  });

  // Public Customer Registration (ALWAYS creates CUSTOMER role; never allows public Owner/Admin/Manager signup)
  app.post('/api/auth/register', (req, res) => {
    const rl = checkRateLimit(`register:${req.ip}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many registration attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }

    const schema = z
      .object({
        fullName: z.string().min(2).max(80),
        email: z.string().email(),
        phone: z.string().min(8).max(16).optional(),
        password: z.string().min(8).max(128),
        confirmPassword: z.string().optional(),
        consentAccepted: z.boolean().optional(),
        acceptTerms: z.boolean().optional(),
      })
      .refine((d) => d.consentAccepted === true || d.acceptTerms === true, {
        message: 'Terms and Conditions acceptance is required',
      });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
      return;
    }
    if (parsed.data.confirmPassword !== undefined && parsed.data.confirmPassword !== parsed.data.password) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase().trim();
    const normalizedPhone = parsed.data.phone?.trim() || null;
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (normalizedPhone) {
      const existingPhone = db.prepare(`SELECT id FROM users WHERE phone = ?`).get(normalizedPhone);
      if (existingPhone) {
        res.status(409).json({ error: 'An account with this mobile number already exists.' });
        return;
      }
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const clerkUserId = `user_el_${crypto.randomBytes(8).toString('hex')}`;
    const customerId = `cus_${crypto.randomBytes(8).toString('hex')}`;
    const totpSecret = generateTotpSecret();
    const backupCodes = generateBackupCodes();
    const verificationToken = `evf_${crypto.randomBytes(16).toString('hex')}`;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO users (
          id, clerk_user_id, email, phone, full_name, password_hash,
          role, permissions_json, is_active, email_verified, mfa_enabled, mfa_secret, backup_codes_json
        ) VALUES (?, ?, ?, ?, ?, ?, 'CUSTOMER', '[]', 1, 0, 0, ?, ?)`
      ).run(
        userId,
        clerkUserId,
        normalizedEmail,
        parsed.data.phone?.trim() || null,
        parsed.data.fullName.trim(),
        hashPassword(parsed.data.password),
        totpSecret,
        JSON.stringify(backupCodes.map(hashValue))
      );

      db.prepare(`INSERT INTO customers (id, user_id, phone, name) VALUES (?, ?, ?, ?)`).run(
        customerId,
        userId,
        parsed.data.phone?.trim() || null,
        parsed.data.fullName.trim()
      );

      db.prepare(
        `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at)
         VALUES (?, ?, ?, datetime('now', '+24 hours'))`
      ).run(`evt_${crypto.randomBytes(6).toString('hex')}`, userId, hashValue(verificationToken));

      db.prepare(`INSERT INTO consents (id, user_id, purpose, version, ip_hash) VALUES (?, ?, 'ACCOUNT_AND_OPERATIONS', '2026-v2', ?)`).run(
        `con_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        hashValue(req.ip || 'unknown')
      );

      db.prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id)
         VALUES (?, ?, 'CUSTOMER', 'CUSTOMER_REGISTERED', 'user', ?)`
      ).run(`aud_${crypto.randomBytes(6).toString('hex')}`, userId, userId);
    })();

    const { token } = createUserSession(userId, req, false, false, res);
    logSecurityEvent({ userId, email: normalizedEmail, eventType: 'CUSTOMER_REGISTERED', severity: 'INFO', req });
    notifyOwnerAuthActivity({
      event: 'SIGNUP',
      method: 'Email Password Signup',
      userId,
      fullName: parsed.data.fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      req,
    });
    const isSandbox = process.env.NODE_ENV !== 'production';
    res.status(201).json({
      token,
      user: buildUserProfileResponse(userId),
      totpSecret,
      backupCodes,
      ...(isSandbox ? { sandboxVerificationToken: verificationToken } : {}),
    });
  });

  // Password Sign-In (Email or Username + Password with Remember Me, Lockout & Audit Tracking)
  app.post('/api/auth/login', (req, res) => {
    const rl = checkRateLimit(`login:${req.ip}`, 25, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }

    const schema = z.object({
      identifier: z.string().min(3),
      password: z.string().min(1),
      rememberMe: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const identifier = parsed.data.identifier.toLowerCase().trim();
    const user = db
      .prepare(
        `SELECT id, email, password_hash, mfa_enabled, status, COALESCE(is_active, 1) as is_active,
                failed_login_attempts, locked_until, anonymized_at
         FROM users WHERE email = ? OR username = ?`
      )
      .get(identifier, identifier) as
      | {
          id: string;
          email: string | null;
          password_hash: string | null;
          mfa_enabled: number;
          status: string;
          is_active: number;
          failed_login_attempts: number;
          locked_until: string | null;
          anonymized_at: string | null;
        }
      | undefined;

    if (!user || user.anonymized_at) {
      logSecurityEvent({ email: identifier, eventType: 'LOGIN_FAILED', severity: 'WARNING', req, details: { reason: 'unknown_user' } });
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (user.status === 'SUSPENDED' || !user.is_active) {
      logSecurityEvent({ userId: user.id, email: user.email, eventType: 'SUSPENDED_LOGIN_BLOCKED', severity: 'WARNING', req });
      res.status(403).json({ error: 'This account has been deactivated or suspended by an administrator.' });
      return;
    }

    if (user.locked_until) {
      const lockCheck = db.prepare(`SELECT datetime(?) > datetime('now') as is_locked`).get(user.locked_until) as { is_locked: number };
      if (lockCheck.is_locked) {
        logSecurityEvent({ userId: user.id, email: user.email, eventType: 'LOCKOUT_BLOCKED', severity: 'CRITICAL', req });
        res.status(423).json({ error: 'Account temporarily locked due to repeated failed login attempts. Try again later or contact support.' });
        return;
      }
    }

    if (!user.password_hash || !verifyPassword(parsed.data.password, user.password_hash)) {
      const cfg = getGlobalSecurityConfig();
      const nextFails = (user.failed_login_attempts || 0) + 1;
      const shouldLock = nextFails >= cfg.maxLoginAttempts;
      if (shouldLock) {
        db.prepare(
          `UPDATE users SET failed_login_attempts = ?, locked_until = datetime('now', '+' || ? || ' minutes') WHERE id = ?`
        ).run(nextFails, cfg.lockoutMinutes, user.id);
        logSecurityEvent({ userId: user.id, email: user.email, eventType: 'ACCOUNT_LOCKED', severity: 'CRITICAL', req, details: { attempts: nextFails } });
        try {
          db.prepare(
            `INSERT INTO platform_notifications (id, category, title, message, severity)
             VALUES (?, 'SECURITY', 'Account Locked After Failed Logins', ?, 'CRITICAL')`
          ).run(`ntf_${crypto.randomBytes(6).toString('hex')}`, `${user.email || user.id} locked for ${cfg.lockoutMinutes}m after ${nextFails} failed attempts.`);
        } catch {
          // non-fatal
        }
      } else {
        db.prepare(`UPDATE users SET failed_login_attempts = ? WHERE id = ?`).run(nextFails, user.id);
        logSecurityEvent({ userId: user.id, email: user.email, eventType: 'LOGIN_FAILED', severity: 'WARNING', req, details: { attempts: nextFails } });
      }
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    db.prepare(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?`).run(user.id);
    const { token } = createUserSession(user.id, req, Boolean(user.mfa_enabled), Boolean(parsed.data.rememberMe), res);
    logSecurityEvent({ userId: user.id, email: user.email, eventType: 'LOGIN_SUCCESS', severity: 'INFO', req });
    const loggedInProfile = buildUserProfileResponse(user.id);
    notifyOwnerAuthActivity({
      event: 'LOGIN',
      method: 'Password Login',
      userId: user.id,
      fullName: String(loggedInProfile?.full_name || user.email || identifier),
      email: user.email,
      phone: (loggedInProfile?.phone as string | null) || null,
      req,
    });
    res.json({
      token,
      user: loggedInProfile,
    });
  });

  // Logout & Revoke Current Session
  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.tokenPayload?.sessionId) {
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE token_jti = ?`).run(req.tokenPayload.sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Redeem One-Time Owner Activation / Credential Reset Token (Never exposes plaintext passwords)
  app.post('/api/auth/activate-token', (req, res) => {
    const schema = z.object({
      token: z.string().min(12),
      newPassword: z.string().min(8).max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid activation token is required.' });
      return;
    }
    const tokenHash = hashValue(parsed.data.token.trim());
    const row = db
      .prepare(
        `SELECT oat.*, u.email as current_email
         FROM owner_activation_tokens oat
         JOIN users u ON u.id = oat.user_id
         WHERE oat.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          restaurant_id: string | null;
          purpose: 'ACTIVATION' | 'PASSWORD_RESET' | 'EMAIL_CHANGE';
          new_email: string | null;
          expires_at: string;
          used_at: string | null;
          current_email: string | null;
        }
      | undefined;

    if (!row || row.used_at) {
      res.status(400).json({ error: 'Activation or reset link is invalid or has already been used.' });
      return;
    }
    const expCheck = db.prepare(`SELECT datetime(?) <= datetime('now') as is_exp`).get(row.expires_at) as { is_exp: number };
    if (expCheck.is_exp) {
      res.status(400).json({ error: 'Activation or reset link has expired. Request a fresh link from SANJU Super Admin.' });
      return;
    }

    if ((row.purpose === 'ACTIVATION' || row.purpose === 'PASSWORD_RESET') && (!parsed.data.newPassword || parsed.data.newPassword.length < 8)) {
      res.status(400).json({ error: 'Please set a strong password (minimum 8 characters).' });
      return;
    }

    db.transaction(() => {
      if (row.purpose === 'EMAIL_CHANGE' && row.new_email) {
        db.prepare(`UPDATE users SET email = ?, updated_at = datetime('now') WHERE id = ?`).run(row.new_email.toLowerCase(), row.user_id);
      } else if (parsed.data.newPassword) {
        db.prepare(
          `UPDATE users SET password_hash = ?, status = 'ACTIVE', must_change_password = 0, failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
        ).run(hashPassword(parsed.data.newPassword), row.user_id);
      }
      db.prepare(`UPDATE owner_activation_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
         VALUES (?, ?, ?, ?, 'user', ?, ?)`
      ).run(
        `aud_${crypto.randomBytes(6).toString('hex')}`,
        row.restaurant_id,
        row.user_id,
        `OWNER_${row.purpose}_COMPLETED`,
        row.user_id,
        JSON.stringify({ purpose: row.purpose })
      );
    })();

    const { token } = createUserSession(row.user_id, req, false, false, res);
    logSecurityEvent({ userId: row.user_id, email: row.new_email || row.current_email, eventType: `OWNER_${row.purpose}_COMPLETED`, severity: 'INFO', req });
    res.json({
      ok: true,
      token,
      user: buildUserProfileResponse(row.user_id),
    });
  });

  // Change password (blocked for Restaurant Owners — must use Super Admin initiated credential reset)
  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const isOwner = db
      .prepare(`SELECT 1 FROM restaurant_members WHERE user_id = ? AND role = 'OWNER' AND status = 'ACTIVE'`)
      .get(req.authUser!.id);
    if (isOwner) {
      res.status(403).json({
        error: 'Restaurant owners cannot change login credentials directly. Request a secure reset from SANJU Super Admin.',
      });
      return;
    }

    const schema = z.object({ newPassword: z.string().min(8).max(128) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(parsed.data.newPassword),
      req.authUser!.id
    );
    res.json({ ok: true, user: buildUserProfileResponse(req.authUser!.id) });
  });

  // TOTP MFA Setup & Verification
  app.post('/api/auth/mfa/setup', requireAuth, (req: AuthedRequest, res) => {
    const secret = generateTotpSecret();
    const backupCodes = generateBackupCodes();
    db.prepare(`UPDATE users SET mfa_secret = ?, backup_codes_json = ? WHERE id = ?`).run(
      secret,
      JSON.stringify(backupCodes.map(hashValue)),
      req.authUser!.id
    );
    res.json({
      totpSecret: secret,
      otpauthUri: `otpauth://totp/SANJU:${encodeURIComponent(req.authUser!.email || req.authUser!.full_name)}?secret=${secret}&issuer=SANJU`,
      backupCodes,
    });
  });

  app.post('/api/auth/mfa/verify', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({ code: z.string().min(6).max(12) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid 6-digit authenticator code or backup code.' });
      return;
    }
    const row = db
      .prepare(`SELECT mfa_secret, backup_codes_json FROM users WHERE id = ?`)
      .get(req.authUser!.id) as { mfa_secret: string | null; backup_codes_json: string | null } | undefined;

    if (!row?.mfa_secret) {
      res.status(400).json({ error: 'MFA setup has not been initialized.' });
      return;
    }

    const code = parsed.data.code.trim().toUpperCase();
    let verified = verifyTotpCode(row.mfa_secret, code);
    if (!verified && row.backup_codes_json) {
      const storedHashes = JSON.parse(row.backup_codes_json) as string[];
      const codeHash = hashValue(code);
      if (storedHashes.includes(codeHash)) {
        verified = true;
        const remaining = storedHashes.filter((h) => h !== codeHash);
        db.prepare(`UPDATE users SET backup_codes_json = ? WHERE id = ?`).run(JSON.stringify(remaining), req.authUser!.id);
      }
    }

    if (!verified) {
      logSecurityEvent({ userId: req.authUser!.id, email: req.authUser!.email, eventType: 'MFA_FAILED', severity: 'WARNING', req });
      res.status(400).json({ error: 'Invalid authenticator code. Please check your time-based 6-digit code.' });
      return;
    }

    db.prepare(`UPDATE users SET mfa_enabled = 1, updated_at = datetime('now') WHERE id = ?`).run(req.authUser!.id);
    const { token } = createUserSession(req.authUser!.id, req, true, false, res);
    logSecurityEvent({ userId: req.authUser!.id, email: req.authUser!.email, eventType: 'MFA_VERIFIED', severity: 'INFO', req });
    res.json({
      token,
      user: buildUserProfileResponse(req.authUser!.id),
    });
  });

  // Mobile OTP Send (Customer / Staff) with 30s cooldown & rate limits per session/phone/IP
  app.post('/api/auth/otp/send', (req, res) => {
    const schema = z.object({
      phone: z.string().regex(/^\+?[1-9]\d{9,14}$/, 'Enter a valid 10-15 digit mobile number (e.g. +919876543210)'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mobile number' });
      return;
    }

    const phone = parsed.data.phone.startsWith('+') ? parsed.data.phone : `+91${parsed.data.phone}`;
    const guestSessionId = getGuestSessionIdFromReq(req) || 'none';

    const rlPhone = checkRateLimit(`otp:phone:${phone}`, 5, 600_000);
    const rlIp = checkRateLimit(`otp:ip:${req.ip}`, 15, 600_000);
    const rlCooldown = checkRateLimit(`otp:cooldown:${phone}:${guestSessionId}`, 1, 30_000);
    if (!rlCooldown.allowed) {
      res.status(429).json({ error: `Please wait ${rlCooldown.retryAfterSec}s before requesting another OTP.` });
      return;
    }
    if (!rlPhone.allowed || !rlIp.allowed) {
      res.status(429).json({ error: 'OTP rate limit exceeded. Please try again later.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const challengeId = `otp_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare(
      `INSERT INTO otp_challenges (id, phone, code_hash, expires_at)
       VALUES (?, ?, ?, datetime('now', '+10 minutes'))`
    ).run(challengeId, phone, hashValue(code));

    // In non-production without external SMS credentials, return sandboxOtpPreview so preview testing works end-to-end
    const isSandboxPreview = process.env.NODE_ENV !== 'production' && !process.env.CLERK_SECRET_KEY;
    res.json({
      challengeId,
      phone,
      expiresInSeconds: 600,
      resendCooldownSeconds: 30,
      ...(isSandboxPreview ? { sandboxOtpPreview: code } : {}),
    });
  });

  // Mobile OTP Verify (Links guest table session & upserts user + customer + DPDP consent)
  app.post('/api/auth/otp/verify', (req, res) => {
    const schema = z.object({
      challengeId: z.string().min(4),
      phone: z.string().min(10),
      code: z.string().length(6),
      fullName: z.string().min(2).max(80).optional(),
      consentAccepted: z.boolean().refine((v) => v === true, 'Please accept the DPDP privacy notice to continue'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid verification code' });
      return;
    }

    const phone = parsed.data.phone.startsWith('+') ? parsed.data.phone : `+91${parsed.data.phone}`;
    const challenge = db
      .prepare(
        `SELECT id, phone, code_hash, attempts, expires_at, verified_at
         FROM otp_challenges WHERE id = ? AND phone = ?`
      )
      .get(parsed.data.challengeId, phone) as
      | { id: string; phone: string; code_hash: string; attempts: number; expires_at: string; verified_at: string | null }
      | undefined;

    if (!challenge || challenge.verified_at) {
      res.status(400).json({ error: 'OTP challenge not found or already used.' });
      return;
    }
    if (challenge.attempts >= 5) {
      res.status(429).json({ error: 'Maximum OTP verification attempts exceeded. Request a new code.' });
      return;
    }
    const expired = db.prepare(`SELECT datetime('now') > ? as is_exp`).get(challenge.expires_at) as { is_exp: number };
    if (expired.is_exp) {
      res.status(400).json({ error: 'OTP code has expired (10-minute limit). Request a new code.' });
      return;
    }

    if (hashValue(parsed.data.code) !== challenge.code_hash) {
      db.prepare(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?`).run(challenge.id);
      res.status(400).json({ error: 'Incorrect 6-digit OTP code.' });
      return;
    }

    let userId = '';
    let customerId = '';
    const guestSessionId = getGuestSessionIdFromReq(req);

    db.transaction(() => {
      db.prepare(`UPDATE otp_challenges SET verified_at = datetime('now') WHERE id = ?`).run(challenge.id);

      const existingUser = db.prepare(`SELECT id FROM users WHERE phone = ?`).get(phone) as { id: string } | undefined;
      if (existingUser) {
        userId = existingUser.id;
      } else {
        userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
        const clerkUserId = `user_sanju_${crypto.randomBytes(8).toString('hex')}`;
        const name = parsed.data.fullName?.trim() || `Guest ${phone.slice(-4)}`;
        db.prepare(`INSERT INTO users (id, clerk_user_id, phone, full_name) VALUES (?, ?, ?, ?)`).run(
          userId,
          clerkUserId,
          phone,
          name
        );
      }

      const existingCust = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(userId) as { id: string } | undefined;
      if (existingCust) {
        customerId = existingCust.id;
      } else {
        customerId = `cus_${crypto.randomBytes(8).toString('hex')}`;
        const userRow = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(userId) as { full_name: string };
        db.prepare(`INSERT INTO customers (id, user_id, phone, name) VALUES (?, ?, ?, ?)`).run(
          customerId,
          userId,
          phone,
          userRow.full_name
        );
      }

      db.prepare(`INSERT INTO consents (id, user_id, purpose, version, ip_hash) VALUES (?, ?, 'DINER_ORDERING_DPDP', '2026-v2', ?)`).run(
        `con_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        hashValue(req.ip || 'unknown')
      );

      if (guestSessionId) {
        db.prepare(`UPDATE table_sessions SET customer_id = ?, updated_at = datetime('now') WHERE id = ? AND status = 'ACTIVE'`).run(
          customerId,
          guestSessionId
        );
      }
    })();

    const token = signSessionToken({ sub: userId, mfaVerified: false });
    setSessionCookie(res, token, false);
    const otpProfile = buildUserProfileResponse(userId);
    notifyOwnerAuthActivity({
      event: 'LOGIN',
      method: 'Mobile OTP',
      userId,
      fullName: String(otpProfile?.full_name || phone),
      email: (otpProfile?.email as string | null) || null,
      phone,
      req,
    });
    res.json({
      token,
      user: otpProfile,
      customerId,
    });
  });

  // Google Sign-In (Sandbox OAuth-style verified flow that preserves guest cart & links session)
  app.post('/api/auth/google', (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      fullName: z.string().min(2).max(80),
      consentAccepted: z.boolean().refine((v) => v === true, 'DPDP consent required'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Google profile data' });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const guestSessionId = getGuestSessionIdFromReq(req);
    const existing = db
      .prepare(`SELECT id, password_hash FROM users WHERE email = ?`)
      .get(email) as { id: string; password_hash: string | null } | undefined;

    if (existing?.password_hash) {
      const hasPrivilegedRole =
        Boolean(db.prepare(`SELECT 1 FROM platform_roles WHERE user_id = ?`).get(existing.id)) ||
        Boolean(
          db
            .prepare(
              `SELECT 1 FROM restaurant_members WHERE user_id = ? AND role IN ('OWNER', 'MANAGER') AND status = 'ACTIVE'`
            )
            .get(existing.id)
        );
      if (hasPrivilegedRole) {
        res.status(403).json({
          error:
            'This owner or administrator account is protected by a password. Please sign in with your password or verified Clerk Google OAuth.',
        });
        return;
      }
    }

    let userId = '';
    let customerId = '';

    db.transaction(() => {
      if (existing) {
        userId = existing.id;
      } else {
        userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare(`INSERT INTO users (id, clerk_user_id, email, full_name) VALUES (?, ?, ?, ?)`).run(
          userId,
          `user_google_${crypto.randomBytes(8).toString('hex')}`,
          email,
          parsed.data.fullName.trim()
        );
      }

      const existingCust = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(userId) as { id: string } | undefined;
      if (existingCust) {
        customerId = existingCust.id;
      } else {
        customerId = `cus_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare(`INSERT INTO customers (id, user_id, name) VALUES (?, ?, ?)`).run(customerId, userId, parsed.data.fullName.trim());
      }

      db.prepare(`INSERT INTO consents (id, user_id, purpose, version, ip_hash) VALUES (?, ?, 'GOOGLE_SIGNIN_DPDP', '2026-v2', ?)`).run(
        `con_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        hashValue(req.ip || 'unknown')
      );

      if (guestSessionId) {
        db.prepare(`UPDATE table_sessions SET customer_id = ?, updated_at = datetime('now') WHERE id = ? AND status = 'ACTIVE'`).run(
          customerId,
          guestSessionId
        );
      }
    })();

    const { token } = createUserSession(userId, req, false, false, res);
    logSecurityEvent({ userId, email, eventType: 'GOOGLE_SIGNIN', severity: 'INFO', req });
    notifyOwnerAuthActivity({
      event: existing ? 'LOGIN' : 'SIGNUP',
      method: 'Google Sign-In',
      userId,
      fullName: parsed.data.fullName.trim(),
      email,
      req,
    });
    res.json({
      token,
      user: buildUserProfileResponse(userId),
      customerId,
    });
  });

  // Real Clerk Session Exchange (Verifies Clerk JWT and links/creates SANJU user session)
  app.post('/api/auth/clerk/exchange', async (req, res) => {
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) {
      res.status(501).json({ error: 'Clerk server authentication is not configured on this environment.' });
      return;
    }

    const clerkToken = extractBearerToken(req) || String(req.body?.clerkToken || '').trim();
    if (!clerkToken) {
      res.status(400).json({ error: 'Missing Clerk session token.' });
      return;
    }

    try {
      const payload = await verifyToken(clerkToken, { secretKey });
      const clerkUserId = payload.sub;
      if (!clerkUserId) {
        res.status(401).json({ error: 'Invalid Clerk token subject.' });
        return;
      }

      const clerkClient = createClerkClient({ secretKey });
      const clerkUser = await clerkClient.users.getUser(clerkUserId);
      const primaryEmailObj = clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId) || clerkUser.emailAddresses[0];
      const email = primaryEmailObj?.emailAddress?.toLowerCase().trim() || null;
      const fullName =
        [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() ||
        clerkUser.username ||
        email?.split('@')[0] ||
        'SANJU User';
      const googleAvatar =
        typeof clerkUser.imageUrl === 'string' && clerkUser.imageUrl.startsWith('http')
          ? clerkUser.imageUrl.slice(0, 500)
          : null;

      let userRow = db
        .prepare(`SELECT id, mfa_enabled, status, COALESCE(is_active, 1) as is_active, anonymized_at FROM users WHERE clerk_user_id = ?`)
        .get(clerkUserId) as { id: string; mfa_enabled: number; status: string; is_active: number; anonymized_at: string | null } | undefined;

      if (!userRow && email) {
        userRow = db
          .prepare(`SELECT id, mfa_enabled, status, COALESCE(is_active, 1) as is_active, anonymized_at FROM users WHERE email = ?`)
          .get(email) as { id: string; mfa_enabled: number; status: string; is_active: number; anonymized_at: string | null } | undefined;
        if (userRow) {
          db.prepare(
            `UPDATE users
             SET clerk_user_id = ?,
                 email_verified = 1,
                 avatar_url = COALESCE(NULLIF(avatar_url, ''), ?),
                 updated_at = datetime('now')
             WHERE id = ?`
          ).run(clerkUserId, googleAvatar, userRow.id);
        }
      } else if (userRow && googleAvatar) {
        db.prepare(
          `UPDATE users
           SET avatar_url = COALESCE(NULLIF(avatar_url, ''), ?),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(googleAvatar, userRow.id);
      }

      let userId = userRow?.id || '';
      if (userRow?.anonymized_at) {
        res.status(403).json({ error: 'This account has been anonymized or deleted.' });
        return;
      }
      if (userRow && (userRow.status === 'SUSPENDED' || !userRow.is_active)) {
        res.status(403).json({ error: 'This account has been deactivated or suspended.' });
        return;
      }

      let isNewClerkUser = false;
      if (!userId) {
        isNewClerkUser = true;
        userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
        db.transaction(() => {
          db.prepare(
            `INSERT INTO users (id, clerk_user_id, email, full_name, avatar_url, role, permissions_json, is_active, email_verified)
             VALUES (?, ?, ?, ?, ?, 'CUSTOMER', '[]', 1, 1)`
          ).run(userId, clerkUserId, email, fullName, googleAvatar);
          db.prepare(`INSERT INTO customers (id, user_id, name) VALUES (?, ?, ?)`).run(
            `cus_${crypto.randomBytes(8).toString('hex')}`,
            userId,
            fullName
          );
          db.prepare(`INSERT INTO consents (id, user_id, purpose, version, ip_hash) VALUES (?, ?, 'CLERK_OAUTH_DPDP', '2026-v2', ?)`).run(
            `con_${crypto.randomBytes(6).toString('hex')}`,
            userId,
            hashValue(req.ip || 'unknown')
          );
        })();
      }

      const { token } = createUserSession(userId, req, Boolean(userRow?.mfa_enabled), false, res);
      logSecurityEvent({ userId, email, eventType: 'CLERK_OAUTH_LOGIN', severity: 'INFO', req });
      const clerkProfile = buildUserProfileResponse(userId);
      notifyOwnerAuthActivity({
        event: isNewClerkUser ? 'SIGNUP' : 'LOGIN',
        method: 'Continue with Google (Clerk)',
        userId,
        fullName: String(clerkProfile?.full_name || fullName),
        email,
        phone: (clerkProfile?.phone as string | null) || null,
        req,
      });
      res.json({
        token,
        user: clerkProfile,
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Clerk session token.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: buildUserProfileResponse(req.authUser!.id) });
  });

  // DPDP Account Deletion (Anonymizes personal data while keeping legal financial records)
  app.post('/api/auth/delete-account', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET email = NULL, phone = NULL, username = NULL, full_name = 'Deleted User',
             password_hash = NULL, mfa_secret = NULL, backup_codes_json = NULL,
             anonymized_at = datetime('now')
         WHERE id = ?`
      ).run(userId);
      db.prepare(`UPDATE customers SET phone = NULL, name = 'Anonymized Diner', anonymized_at = datetime('now') WHERE user_id = ?`).run(
        userId
      );
      db.prepare(`UPDATE restaurant_members SET status = 'REMOVED' WHERE user_id = ?`).run(userId);
      db.prepare(`INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id) VALUES (?, ?, 'ACCOUNT_ANONYMIZED', 'user', ?)`).run(
        `aud_${crypto.randomBytes(8).toString('hex')}`,
        userId,
        userId
      );
    })();
    disconnectUserSockets(userId);
    res.json({ ok: true, message: 'Personal data anonymized while preserving statutory financial records.' });
  });

  // Clerk Webhook Handler (Signature-verified + Idempotent)
  app.post('/api/webhooks/clerk', (req, res) => {
    const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
    const signature = (req.headers['svix-signature'] as string | undefined) || (req.headers['x-clerk-signature'] as string | undefined) || '';
    if (secret && !verifyHmacHex(JSON.stringify(req.body), signature, secret)) {
      res.status(401).json({ error: 'Invalid Clerk webhook signature' });
      return;
    }

    const eventId = (req.body?.id as string | undefined) || (req.headers['svix-id'] as string | undefined);
    const eventType = req.body?.type as string | undefined;
    if (!eventId || !eventType) {
      res.status(400).json({ error: 'Missing webhook event id or type' });
      return;
    }

    const existing = db.prepare(`SELECT id FROM webhook_events WHERE event_id = ?`).get(eventId);
    if (existing) {
      res.json({ ok: true, deduplicated: true });
      return;
    }

    db.prepare(`INSERT INTO webhook_events (id, provider, event_id, event_type) VALUES (?, 'clerk', ?, ?)`).run(
      `wh_${crypto.randomBytes(8).toString('hex')}`,
      eventId,
      eventType
    );

    if (eventType === 'organizationMembership.deleted' && req.body?.data?.public_user_data?.user_id) {
      const clerkUserId = String(req.body.data.public_user_data.user_id);
      const user = db.prepare(`SELECT id FROM users WHERE clerk_user_id = ?`).get(clerkUserId) as { id: string } | undefined;
      if (user) {
        db.prepare(`UPDATE restaurant_members SET status = 'REMOVED' WHERE user_id = ?`).run(user.id);
        disconnectUserSockets(user.id);
      }
    }

    res.json({ ok: true });
  });
}
