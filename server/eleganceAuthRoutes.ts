import type { Express, NextFunction, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import {
  buildUserProfileResponse,
  createUserSession,
  logSecurityEvent,
  requireAuth,
  type AuthedRequest,
} from './authRoutes.ts';
import {
  checkRateLimit,
  generateBackupCodes,
  generateTotpSecret,
  hashPassword,
  hashValue,
  verifyPassword,
} from './security.ts';
import { notifyOwnerAuthActivity } from './whatsappNotify.ts';

const DEFAULT_RESTAURANT_ID = 'rest_royal_bites';
const DEFAULT_BRANCH_ID = 'branch_rb_main';

export type EleganceCanonicalRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'CUSTOMER';

export const ADMIN_DEFAULT_PERMISSIONS = [
  'manage_orders',
  'manage_menu',
  'manage_categories',
  'manage_reservations',
  'manage_customers',
  'manage_coupons',
  'manage_reviews',
  'manage_gallery',
  'manage_website',
  'view_reports',
] as const;

export const ADMIN_ALL_PERMISSIONS = [
  ...ADMIN_DEFAULT_PERMISSIONS,
  'delete_food',
  'view_revenue',
] as const;

export const MANAGER_DEFAULT_PERMISSIONS = [
  'manage_orders',
  'manage_reservations',
  'manage_tables',
  'manage_requests',
  'view_daily_ops',
] as const;

export interface EleganceAuthedRequest extends AuthedRequest {
  eleganceRole?: EleganceCanonicalRole;
  elegancePermissions?: string[];
}

function sanitizeMediaUrl(url: string | undefined | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 350_000 ? trimmed : null;
  }
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed.slice(0, 500);
  }
  return null;
}

export function resolveTrustedRoleAndPerms(userId: string): {
  role: EleganceCanonicalRole;
  permissions: string[];
  isActive: boolean;
} {
  const row = db
    .prepare(
      `SELECT COALESCE(role, 'CUSTOMER') as role,
              COALESCE(permissions_json, '[]') as permissions_json,
              COALESCE(is_active, 1) as is_active,
              status
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | { role: string; permissions_json: string; is_active: number; status: string }
    | undefined;

  if (!row) {
    return { role: 'CUSTOMER', permissions: [], isActive: false };
  }

  let role: EleganceCanonicalRole = ['OWNER', 'ADMIN', 'MANAGER', 'CUSTOMER'].includes(row.role)
    ? (row.role as EleganceCanonicalRole)
    : 'CUSTOMER';

  // Cross-check active restaurant_members if user role is still CUSTOMER
  if (role === 'CUSTOMER') {
    const member = db
      .prepare(
        `SELECT role, permissions_json FROM restaurant_members
         WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`
      )
      .get(DEFAULT_RESTAURANT_ID, userId) as { role: string; permissions_json?: string } | undefined;
    if (member && ['OWNER', 'ADMIN', 'MANAGER'].includes(member.role)) {
      role = member.role as EleganceCanonicalRole;
    }
  }

  let perms: string[] = [];
  try {
    const parsed = JSON.parse(row.permissions_json || '[]');
    if (Array.isArray(parsed)) perms = parsed.map(String);
  } catch {
    perms = [];
  }

  if (role === 'OWNER') {
    perms = ['*'];
  } else if (role === 'ADMIN' && perms.length === 0) {
    perms = [...ADMIN_DEFAULT_PERMISSIONS];
  } else if (role === 'MANAGER' && perms.length === 0) {
    perms = [...MANAGER_DEFAULT_PERMISSIONS];
  }

  return {
    role,
    permissions: perms,
    isActive: Boolean(row.is_active) && row.status !== 'SUSPENDED',
  };
}

export function writeEleganceAudit(params: {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: unknown;
  result?: 'SUCCESS' | 'DENIED';
  reason?: string | null;
  req?: AuthedRequest;
}): void {
  try {
    const ip = params.req ? String(params.req.ip || params.req.socket?.remoteAddress || '').slice(0, 64) : null;
    const ua = params.req ? String(params.req.headers['user-agent'] || '').slice(0, 220) : null;
    db.prepare(
      `INSERT INTO audit_logs (
        id, restaurant_id, actor_user_id, actor_role, action, target_type, target_id,
        metadata_json, ip_address, user_agent, result, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `aud_${crypto.randomBytes(8).toString('hex')}`,
      DEFAULT_RESTAURANT_ID,
      params.actorUserId || null,
      params.actorRole || null,
      params.action,
      params.targetType,
      params.targetId || null,
      params.metadata ? JSON.stringify(params.metadata) : null,
      ip,
      ua,
      params.result || 'SUCCESS',
      params.reason || null
    );
  } catch {
    // non-fatal audit logging
  }
}

export function requireEleganceStrictRole(allowed: EleganceCanonicalRole[]) {
  return (req: EleganceAuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const resolved = resolveTrustedRoleAndPerms(req.authUser.id);
    if (!resolved.isActive) {
      writeEleganceAudit({
        actorUserId: req.authUser.id,
        actorRole: resolved.role,
        action: 'INACTIVE_ACCOUNT_BLOCKED',
        targetType: 'route',
        targetId: req.path,
        result: 'DENIED',
        req,
      });
      res.status(403).json({ error: 'Your account is currently deactivated.', code: 'ACCOUNT_INACTIVE' });
      return;
    }

    if (!allowed.includes(resolved.role)) {
      writeEleganceAudit({
        actorUserId: req.authUser.id,
        actorRole: resolved.role,
        action: 'ROLE_ACCESS_DENIED',
        targetType: 'route',
        targetId: req.path,
        metadata: { required: allowed, actual: resolved.role },
        result: 'DENIED',
        req,
      });
      res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(' or ')}.`,
        code: 'ROLE_FORBIDDEN',
      });
      return;
    }

    req.eleganceRole = resolved.role;
    req.elegancePermissions = resolved.permissions;
    next();
  };
}

export function requireElegancePermission(permKey: string) {
  return (req: EleganceAuthedRequest, res: Response, next: NextFunction): void => {
    const role = req.eleganceRole;
    const perms = req.elegancePermissions || [];
    if (role === 'OWNER') {
      next();
      return;
    }
    if (!perms.includes('*') && !perms.includes(permKey)) {
      writeEleganceAudit({
        actorUserId: req.authUser?.id,
        actorRole: role,
        action: 'PERMISSION_DENIED',
        targetType: 'permission',
        targetId: permKey,
        result: 'DENIED',
        req,
      });
      res.status(403).json({
        error: `Permission '${permKey}' has not been granted by the Restaurant Owner.`,
        code: 'PERMISSION_DENIED',
      });
      return;
    }
    next();
  };
}

export function registerEleganceAuthRoutes(app: Express): void {
  // 1. First-Run Owner Provisioning (Atomic, permanently locked once an OWNER exists)
  app.get('/api/elegance/auth/owner-status', (_req, res) => {
    const ownerRow = db
      .prepare(`SELECT id FROM users WHERE role = 'OWNER' AND COALESCE(is_active, 1) = 1 LIMIT 1`)
      .get();
    const publishableKey =
      process.env.VITE_CLERK_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
      process.env.CLERK_PUBLISHABLE_KEY ||
      '';
    res.json({
      ownerProvisioned: Boolean(ownerRow),
      clerkConfigured: Boolean(process.env.CLERK_SECRET_KEY && publishableKey),
      clerkPublishableKey: publishableKey,
    });
  });

  app.post('/api/elegance/auth/owner-claim', (req, res) => {
    const rl = checkRateLimit(`owner-claim:${req.ip}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many attempts. Please try again shortly.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().min(2).max(80),
      email: z.string().email(),
      phone: z.string().min(8).max(16).optional(),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid details required.' });
      return;
    }

    const existingOwner = db
      .prepare(`SELECT id FROM users WHERE role = 'OWNER' AND COALESCE(is_active, 1) = 1 LIMIT 1`)
      .get();
    if (existingOwner) {
      res.status(409).json({
        error: 'Restaurant Owner account is already provisioned. Public Owner registration is permanently disabled.',
      });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase().trim();
    const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
    if (existingEmail) {
      res.status(409).json({ error: 'Email already registered. Use a unique Owner email.' });
      return;
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const clerkUserId = `user_el_owner_${crypto.randomBytes(8).toString('hex')}`;
    const totpSecret = generateTotpSecret();
    const backupCodes = generateBackupCodes();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO users (
          id, clerk_user_id, email, phone, full_name, password_hash,
          role, permissions_json, is_active, email_verified, profile_completed,
          mfa_enabled, mfa_secret, backup_codes_json
        ) VALUES (?, ?, ?, ?, ?, ?, 'OWNER', '["*"]', 1, 1, 1, 1, ?, ?)`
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

      db.prepare(
        `INSERT OR REPLACE INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, permissions_json, status)
         VALUES (?, ?, ?, 'OWNER', ?, '["*"]', 'ACTIVE')`
      ).run(
        `mem_${crypto.randomBytes(6).toString('hex')}`,
        DEFAULT_RESTAURANT_ID,
        userId,
        JSON.stringify([DEFAULT_BRANCH_ID])
      );

      writeEleganceAudit({
        actorUserId: userId,
        actorRole: 'OWNER',
        action: 'FIRST_OWNER_PROVISIONED',
        targetType: 'user',
        targetId: userId,
        req: req as AuthedRequest,
      });
    })();

    const { token } = createUserSession(userId, req, true, false, res);
    logSecurityEvent({ userId, email: normalizedEmail, eventType: 'FIRST_OWNER_PROVISIONED', severity: 'INFO', req });
    res.status(201).json({
      token,
      user: buildUserProfileResponse(userId),
    });
  });

  // 2. Forgot Password & Reset Flow
  app.post('/api/elegance/auth/forgot-password', (req, res) => {
    const rl = checkRateLimit(`forgot-pwd:${req.ip}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Please wait ${rl.retryAfterSec}s before requesting another reset.` });
      return;
    }

    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const user = db
      .prepare(`SELECT id, role, is_active FROM users WHERE email = ? AND anonymized_at IS NULL`)
      .get(email) as { id: string; role: string; is_active: number } | undefined;

    let sandboxResetToken: string | undefined;
    if (user && user.is_active) {
      const rawToken = `rst_${crypto.randomBytes(16).toString('hex')}`;
      db.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
         VALUES (?, ?, ?, datetime('now', '+30 minutes'))`
      ).run(`prt_${crypto.randomBytes(6).toString('hex')}`, user.id, hashValue(rawToken));

      writeEleganceAudit({
        actorUserId: user.id,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        targetType: 'user',
        targetId: user.id,
        req: req as AuthedRequest,
      });
      if (process.env.NODE_ENV !== 'production') {
        sandboxResetToken = rawToken;
      }
    }

    res.json({
      ok: true,
      message: 'If an active ÉLÉGANCE account matches that email, password reset instructions have been prepared.',
      ...(sandboxResetToken ? { sandboxResetToken } : {}),
    });
  });

  app.post('/api/elegance/auth/reset-password', (req, res) => {
    const rl = checkRateLimit(`reset-pwd:${req.ip}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait a minute.' });
      return;
    }

    const schema = z.object({
      token: z.string().min(12),
      newPassword: z.string().min(8).max(128),
      confirmPassword: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Reset token and strong password (min 8 chars) are required.' });
      return;
    }
    if (parsed.data.confirmPassword !== undefined && parsed.data.confirmPassword !== parsed.data.newPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const tokenHash = hashValue(parsed.data.token.trim());
    const row = db
      .prepare(
        `SELECT prt.*, u.email, u.role
         FROM password_reset_tokens prt
         JOIN users u ON u.id = prt.user_id
         WHERE prt.token_hash = ?`
      )
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null; email: string; role: string }
      | undefined;

    if (!row || row.used_at) {
      res.status(400).json({ error: 'Password reset link is invalid or already used.' });
      return;
    }
    const expCheck = db.prepare(`SELECT datetime(?) <= datetime('now') as is_exp`).get(row.expires_at) as { is_exp: number };
    if (expCheck.is_exp) {
      res.status(400).json({ error: 'Password reset link has expired. Request a fresh link.' });
      return;
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
      ).run(hashPassword(parsed.data.newPassword), row.user_id);
      db.prepare(`UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(row.user_id);
      writeEleganceAudit({
        actorUserId: row.user_id,
        actorRole: row.role,
        action: 'PASSWORD_RESET_COMPLETED',
        targetType: 'user',
        targetId: row.user_id,
        req: req as AuthedRequest,
      });
    })();

    res.json({ ok: true, message: 'Your ÉLÉGANCE password has been updated. You may now sign in.' });
  });

  // 3. Email Verification & Resend
  app.post('/api/elegance/auth/verify-email', (req, res) => {
    const schema = z.object({ token: z.string().min(10) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid verification token required.' });
      return;
    }

    const row = db
      .prepare(`SELECT * FROM email_verification_tokens WHERE token_hash = ?`)
      .get(hashValue(parsed.data.token.trim())) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!row || row.used_at) {
      res.status(400).json({ error: 'Verification token is invalid or has already been used.' });
      return;
    }
    const expCheck = db.prepare(`SELECT datetime(?) <= datetime('now') as is_exp`).get(row.expires_at) as { is_exp: number };
    if (expCheck.is_exp) {
      res.status(400).json({ error: 'Verification link expired. Request a new verification email.' });
      return;
    }

    db.transaction(() => {
      db.prepare(`UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(row.user_id);
      db.prepare(`UPDATE email_verification_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      writeEleganceAudit({
        actorUserId: row.user_id,
        action: 'EMAIL_VERIFIED',
        targetType: 'user',
        targetId: row.user_id,
        req: req as AuthedRequest,
      });
    })();

    res.json({ ok: true, user: buildUserProfileResponse(row.user_id), message: 'Email address verified.' });
  });

  app.post('/api/elegance/auth/resend-verification', (req: AuthedRequest, res) => {
    const rl = checkRateLimit(`resend-ver:${req.ip}`, 8, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Please wait ${rl.retryAfterSec}s before resending verification.` });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    const user = req.authUser
      ? db.prepare(`SELECT id, email, email_verified FROM users WHERE id = ?`).get(req.authUser.id)
      : email
      ? db.prepare(`SELECT id, email, email_verified FROM users WHERE email = ?`).get(email)
      : undefined;

    const u = user as { id: string; email: string; email_verified: number } | undefined;
    if (!u) {
      res.json({ ok: true, message: 'If an account exists, a verification link has been sent.' });
      return;
    }
    if (u.email_verified) {
      res.json({ ok: true, alreadyVerified: true, message: 'This email address is already verified.' });
      return;
    }

    const rawToken = `evf_${crypto.randomBytes(16).toString('hex')}`;
    db.prepare(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, datetime('now', '+24 hours'))`
    ).run(`evt_${crypto.randomBytes(6).toString('hex')}`, u.id, hashValue(rawToken));

    res.json({
      ok: true,
      message: 'A fresh email verification link has been dispatched.',
      ...(process.env.NODE_ENV !== 'production' ? { sandboxVerificationToken: rawToken } : {}),
    });
  });

  // 4. Profile Setup & Update
  app.patch('/api/elegance/auth/profile-setup', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(80),
      phone: z.string().min(8).max(20).optional().or(z.literal('')),
      defaultAddress: z.string().max(260).optional().or(z.literal('')),
      preferredCuisine: z.string().max(50).optional(),
      avatarUrl: z.string().max(350_000).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid full name and contact details.' });
      return;
    }

    const safeAvatar = sanitizeMediaUrl(parsed.data.avatarUrl);
    db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET full_name = ?,
             phone = COALESCE(NULLIF(?, ''), phone),
             default_address = ?,
             preferred_cuisine = COALESCE(?, preferred_cuisine),
             avatar_url = COALESCE(?, avatar_url),
             profile_completed = 1,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        parsed.data.fullName.trim(),
        parsed.data.phone?.trim() || '',
        parsed.data.defaultAddress?.trim() || null,
        parsed.data.preferredCuisine?.trim() || 'Indian',
        safeAvatar,
        req.authUser!.id
      );

      const existingCustomer = db
        .prepare(`SELECT id FROM customers WHERE user_id = ?`)
        .get(req.authUser!.id) as { id: string } | undefined;

      if (existingCustomer) {
        db.prepare(`UPDATE customers SET name = ?, phone = COALESCE(NULLIF(?, ''), phone) WHERE id = ?`).run(
          parsed.data.fullName.trim(),
          parsed.data.phone?.trim() || '',
          existingCustomer.id
        );
      } else {
        db.prepare(
          `INSERT INTO customers (id, user_id, phone, name) VALUES (?, ?, ?, ?)`
        ).run(
          `cust_${crypto.randomBytes(6).toString('hex')}`,
          req.authUser!.id,
          parsed.data.phone?.trim() || req.authUser!.phone || null,
          parsed.data.fullName.trim()
        );
      }

      const cleanedAddr = parsed.data.defaultAddress?.trim();
      if (cleanedAddr && cleanedAddr.length >= 4) {
        const hasDefaultAddr = db
          .prepare(`SELECT id FROM customer_addresses WHERE user_id = ? AND is_default = 1`)
          .get(req.authUser!.id) as { id: string } | undefined;
        if (!hasDefaultAddr) {
          db.prepare(
            `INSERT INTO customer_addresses (id, user_id, label, recipient_name, phone, address_line, city, is_default)
             VALUES (?, ?, 'Home', ?, ?, ?, 'Mathura', 1)`
          ).run(
            `addr_${crypto.randomBytes(6).toString('hex')}`,
            req.authUser!.id,
            parsed.data.fullName.trim(),
            parsed.data.phone?.trim() || req.authUser!.phone || '',
            cleanedAddr
          );
        }
      }
    })();

    const { token: refreshedToken } = createUserSession(
      req.authUser!.id,
      req,
      Boolean(req.tokenPayload?.mfaVerified),
      false,
      res
    );
    res.json({ ok: true, token: refreshedToken, user: buildUserProfileResponse(req.authUser!.id) });
  });

  // 5. Staff Invitation Acceptance (ADMIN or MANAGER provisioned exclusively via Owner invite)
  app.post('/api/elegance/auth/accept-invitation', (req, res) => {
    const rl = checkRateLimit(`invite-accept:${req.ip}`, 15, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many activation attempts. Please wait a minute.' });
      return;
    }

    const schema = z.object({
      token: z.string().min(10),
      password: z.string().min(8).max(128),
      phone: z.string().min(8).max(20).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid invitation code and password (min 8 chars) required.' });
      return;
    }

    const invite = db
      .prepare(`SELECT * FROM staff_invitations WHERE token_hash = ?`)
      .get(hashValue(parsed.data.token.trim())) as
      | {
          id: string;
          restaurant_id: string;
          email: string;
          full_name: string;
          phone: string | null;
          role: 'ADMIN' | 'MANAGER';
          permissions_json: string;
          status: string;
          expires_at: string;
        }
      | undefined;

    if (!invite || invite.status !== 'PENDING') {
      res.status(400).json({ error: 'Staff invitation is invalid, revoked, or already redeemed.' });
      return;
    }

    const expCheck = db.prepare(`SELECT datetime(?) <= datetime('now') as is_exp`).get(invite.expires_at) as { is_exp: number };
    if (expCheck.is_exp) {
      res.status(400).json({ error: 'Invitation has expired. Ask the Restaurant Owner for a new invite.' });
      return;
    }

    const email = invite.email.toLowerCase().trim();
    const existing = db.prepare(`SELECT id, role FROM users WHERE email = ?`).get(email) as
      | { id: string; role: string }
      | undefined;

    if (existing && existing.role === 'OWNER') {
      res.status(403).json({ error: 'Cannot alter Owner account via staff invitation.' });
      return;
    }

    let userId = existing?.id || '';
    db.transaction(() => {
      if (existing) {
        db.prepare(
          `UPDATE users
           SET full_name = ?, phone = COALESCE(?, phone), password_hash = ?,
               role = ?, permissions_json = ?, is_active = 1, email_verified = 1,
               status = 'ACTIVE', updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          invite.full_name,
          parsed.data.phone?.trim() || invite.phone,
          hashPassword(parsed.data.password),
          invite.role,
          invite.permissions_json,
          userId
        );
      } else {
        userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
        db.prepare(
          `INSERT INTO users (
            id, clerk_user_id, email, phone, full_name, password_hash,
            role, permissions_json, is_active, email_verified, profile_completed
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1)`
        ).run(
          userId,
          `user_el_${crypto.randomBytes(8).toString('hex')}`,
          email,
          parsed.data.phone?.trim() || invite.phone,
          invite.full_name,
          hashPassword(parsed.data.password),
          invite.role,
          invite.permissions_json
        );
      }

      db.prepare(
        `INSERT OR REPLACE INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, permissions_json, status)
         VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`
      ).run(
        `mem_${crypto.randomBytes(6).toString('hex')}`,
        invite.restaurant_id,
        userId,
        invite.role,
        JSON.stringify([DEFAULT_BRANCH_ID]),
        invite.permissions_json
      );

      db.prepare(`UPDATE staff_invitations SET status = 'ACCEPTED', accepted_at = datetime('now') WHERE id = ?`).run(
        invite.id
      );

      writeEleganceAudit({
        actorUserId: userId,
        actorRole: invite.role,
        action: 'STAFF_INVITATION_ACCEPTED',
        targetType: 'staff_invitation',
        targetId: invite.id,
        metadata: { role: invite.role, email },
        req: req as AuthedRequest,
      });
    })();

    const { token } = createUserSession(userId, req, false, false, res);
    res.json({
      ok: true,
      token,
      user: buildUserProfileResponse(userId),
    });
  });

  // 6. Dedicated Admin Portal Sign-In (Strictly ADMIN or OWNER; rejects inactive accounts, Customer, and Manager)
  app.post('/api/elegance/auth/admin-login', (req, res) => {
    const rl = checkRateLimit(`admin-login:${req.ip}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Too many Admin sign-in attempts. Retry in ${rl.retryAfterSec}s.` });
      return;
    }

    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
      rememberMe: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid Admin email address and password are required.' });
      return;
    }

    const normalizedEmail = parsed.data.email.toLowerCase().trim();
    const user = db
      .prepare(
        `SELECT id, email, password_hash, mfa_enabled, status, COALESCE(is_active, 1) as is_active,
                failed_login_attempts, locked_until, anonymized_at, COALESCE(email_verified, 0) as email_verified
         FROM users WHERE email = ?`
      )
      .get(normalizedEmail) as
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
          email_verified: number;
        }
      | undefined;

    if (!user || user.anonymized_at) {
      logSecurityEvent({ email: normalizedEmail, eventType: 'ADMIN_LOGIN_FAILED', severity: 'WARNING', req, details: { reason: 'unknown_user' } });
      res.status(401).json({ error: 'Invalid Admin portal credentials.' });
      return;
    }

    if (user.status === 'SUSPENDED' || !user.is_active) {
      writeEleganceAudit({
        actorUserId: user.id,
        action: 'ADMIN_INACTIVE_LOGIN_BLOCKED',
        targetType: 'user',
        targetId: user.id,
        result: 'DENIED',
        req: req as AuthedRequest,
      });
      res.status(403).json({
        error: 'This Admin account has been deactivated by the Restaurant Owner. Access denied.',
        code: 'ACCOUNT_INACTIVE',
      });
      return;
    }

    if (user.locked_until) {
      const lockCheck = db.prepare(`SELECT datetime(?) > datetime('now') as is_locked`).get(user.locked_until) as { is_locked: number };
      if (lockCheck.is_locked) {
        logSecurityEvent({ userId: user.id, email: user.email, eventType: 'ADMIN_LOCKOUT_BLOCKED', severity: 'CRITICAL', req });
        res.status(423).json({ error: 'Admin account temporarily locked after repeated failed attempts. Try again later.' });
        return;
      }
    }

    if (!user.password_hash || !verifyPassword(parsed.data.password, user.password_hash)) {
      const nextFails = (user.failed_login_attempts || 0) + 1;
      const shouldLock = nextFails >= 5;
      if (shouldLock) {
        db.prepare(`UPDATE users SET failed_login_attempts = ?, locked_until = datetime('now', '+15 minutes') WHERE id = ?`).run(nextFails, user.id);
      } else {
        db.prepare(`UPDATE users SET failed_login_attempts = ? WHERE id = ?`).run(nextFails, user.id);
      }
      logSecurityEvent({ userId: user.id, email: user.email, eventType: 'ADMIN_LOGIN_FAILED', severity: 'WARNING', req, details: { attempts: nextFails } });
      res.status(401).json({ error: 'Invalid Admin portal credentials.' });
      return;
    }

    const resolved = resolveTrustedRoleAndPerms(user.id);
    if (!['ADMIN', 'OWNER'].includes(resolved.role)) {
      writeEleganceAudit({
        actorUserId: user.id,
        actorRole: resolved.role,
        action: 'ADMIN_PORTAL_ROLE_DENIED',
        targetType: 'route',
        targetId: '/api/elegance/auth/admin-login',
        result: 'DENIED',
        req: req as AuthedRequest,
      });
      res.status(403).json({
        error: 'Access denied. Only invited Restaurant Admins or the Owner may sign into the Admin Portal.',
        code: 'ROLE_FORBIDDEN',
      });
      return;
    }

    if (!resolved.isActive) {
      res.status(403).json({
        error: 'This Admin account is currently inactive. Contact the Restaurant Owner.',
        code: 'ACCOUNT_INACTIVE',
      });
      return;
    }

    db.prepare(`UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?`).run(user.id);
    const { token } = createUserSession(user.id, req, Boolean(user.mfa_enabled), Boolean(parsed.data.rememberMe), res);
    logSecurityEvent({ userId: user.id, email: user.email, eventType: 'ADMIN_LOGIN_SUCCESS', severity: 'INFO', req });
    writeEleganceAudit({
      actorUserId: user.id,
      actorRole: resolved.role,
      action: 'ADMIN_PORTAL_LOGIN',
      targetType: 'user',
      targetId: user.id,
      req: req as AuthedRequest,
    });

    const adminProfile = buildUserProfileResponse(user.id);
    notifyOwnerAuthActivity({
      event: 'LOGIN',
      method: `Admin Portal (${resolved.role})`,
      userId: user.id,
      fullName: String(adminProfile?.full_name || user.email || 'Admin'),
      email: user.email,
      req,
    });

    res.json({
      token,
      user: adminProfile,
      redirectTo: '/admin',
    });
  });
}
