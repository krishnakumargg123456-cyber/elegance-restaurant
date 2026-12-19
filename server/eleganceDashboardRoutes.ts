import type { Express } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import { requireAuth } from './authRoutes.ts';
import {
  ADMIN_ALL_PERMISSIONS,
  ADMIN_DEFAULT_PERMISSIONS,
  MANAGER_DEFAULT_PERMISSIONS,
  requireElegancePermission,
  requireEleganceStrictRole,
  writeEleganceAudit,
  type EleganceAuthedRequest,
} from './eleganceAuthRoutes.ts';
import { hashValue } from './security.ts';
import { emitRealtimeEvent } from './socket.ts';
import {
  getUnifiedAnalytics,
  listUnifiedOrders,
  mapUnifiedStatusToOffline,
  restoreMenuStock,
} from './unifiedOrderService.ts';

const DEFAULT_RESTAURANT_ID = 'rest_royal_bites';

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeImageUrl(url: string | undefined | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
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

export function registerEleganceDashboardRoutes(app: Express): void {
  // =========================================================================
  // SHARED AUTHENTICATED NOTIFICATIONS
  // =========================================================================
  app.get('/api/elegance/notifications', requireAuth, (req: EleganceAuthedRequest, res) => {
    const userId = req.authUser!.id;
    const personal = db
      .prepare(`SELECT id, title, message, category, is_read, created_at FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`)
      .all(userId);

    const userRow = db.prepare(`SELECT COALESCE(role, 'CUSTOMER') as role FROM users WHERE id = ?`).get(userId) as
      | { role: string }
      | undefined;

    let staffAlerts: unknown[] = [];
    if (userRow && ['OWNER', 'ADMIN', 'MANAGER'].includes(userRow.role)) {
      staffAlerts = db
        .prepare(
          `SELECT id, title, message, category, is_read, created_at
           FROM owner_notifications WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 25`
        )
        .all(DEFAULT_RESTAURANT_ID);
    }

    res.json({ notifications: [...(personal as unknown[]), ...staffAlerts] });
  });

  app.patch('/api/elegance/notifications/:id/read', requireAuth, (req: EleganceAuthedRequest, res) => {
    db.prepare(`UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
      req.params.id,
      req.authUser!.id
    );
    db.prepare(`UPDATE owner_notifications SET is_read = 1 WHERE id = ? AND restaurant_id = ?`).run(
      req.params.id,
      DEFAULT_RESTAURANT_ID
    );
    res.json({ ok: true });
  });

  // =========================================================================
  // 1. OWNER DASHBOARD APIS (Strictly OWNER role only)
  // =========================================================================
  app.get(
    '/api/elegance/owner/overview',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (_req, res) => {
      const unified = getUnifiedAnalytics(DEFAULT_RESTAURANT_ID);

      const custRow = db
        .prepare(`SELECT COUNT(*) as totalCustomers FROM users WHERE COALESCE(role, 'CUSTOMER') = 'CUSTOMER' AND anonymized_at IS NULL`)
        .get() as { totalCustomers: number };

      const activeResRow = db
        .prepare(
          `SELECT COUNT(*) as activeReservations FROM table_reservations
           WHERE restaurant_id = ? AND status IN ('PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED')`
        )
        .get(DEFAULT_RESTAURANT_ID) as { activeReservations: number };

      const popularDishes = db
        .prepare(
          `SELECT id, name, cuisine_group as cuisine, price_paise as pricePaise, image_url as imageUrl,
                  is_available as isAvailable, is_popular as isPopular,
                  stock_qty as stockQty, low_stock_threshold as lowStockThreshold
           FROM menu_items WHERE restaurant_id = ?
           ORDER BY is_popular DESC, is_chef_special DESC, name ASC LIMIT 6`
        )
        .all(DEFAULT_RESTAURANT_ID);

      res.json({
        metrics: {
          ...unified.summary,
          totalCustomers: custRow?.totalCustomers || 0,
          activeReservations: activeResRow?.activeReservations || 0,
        },
        monthlyRevenue: unified.monthlySeries,
        weeklySales: unified.dailySeries.slice(-7),
        bySource: unified.bySource,
        byOrderType: unified.byOrderType,
        byPaymentMethod: unified.byPaymentMethod,
        lowStockMenuItems: unified.lowStockMenuItems,
        popularDishes,
        recentOrders: unified.allOrders.slice(0, 10),
      });
    }
  );

  // Staff / Admin / Manager List & Invitations
  app.get(
    '/api/elegance/owner/staff',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (_req, res) => {
      const users = db
        .prepare(
          `SELECT id, full_name, email, phone, COALESCE(role, 'CUSTOMER') as role,
                  COALESCE(permissions_json, '[]') as permissions_json,
                  COALESCE(is_active, 1) as is_active,
                  COALESCE(email_verified, 0) as email_verified,
                  last_login_at, created_at
           FROM users
           WHERE COALESCE(role, 'CUSTOMER') IN ('OWNER', 'ADMIN', 'MANAGER') AND anonymized_at IS NULL
           ORDER BY CASE role WHEN 'OWNER' THEN 1 WHEN 'ADMIN' THEN 2 ELSE 3 END, created_at DESC`
        )
        .all() as Array<Record<string, unknown>>;

      const invitations = db
        .prepare(
          `SELECT id, email, full_name, phone, role, permissions_json, status, expires_at, created_at
           FROM staff_invitations
           WHERE restaurant_id = ?
           ORDER BY created_at DESC LIMIT 50`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      res.json({
        staff: users.map((u) => ({
          ...u,
          permissions: safeJson<string[]>(u.permissions_json, []),
          isActive: Boolean(u.is_active),
          emailVerified: Boolean(u.email_verified),
        })),
        invitations: invitations.map((inv) => ({
          ...inv,
          permissions: safeJson<string[]>(inv.permissions_json, []),
        })),
        availableAdminPermissions: ADMIN_ALL_PERMISSIONS,
        availableManagerPermissions: MANAGER_DEFAULT_PERMISSIONS,
      });
    }
  );

  app.post(
    '/api/elegance/owner/invitations',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        email: z.string().email(),
        fullName: z.string().min(2).max(80),
        phone: z.string().max(20).optional(),
        role: z.enum(['ADMIN', 'MANAGER']),
        permissions: z.array(z.string()).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid invite details required.' });
        return;
      }

      const email = parsed.data.email.toLowerCase().trim();
      const existingOwner = db
        .prepare(`SELECT id FROM users WHERE email = ? AND role = 'OWNER'`)
        .get(email);
      if (existingOwner) {
        res.status(400).json({ error: 'Cannot invite an existing Owner account.' });
        return;
      }

      const perms =
        parsed.data.permissions && parsed.data.permissions.length > 0
          ? parsed.data.permissions
          : parsed.data.role === 'ADMIN'
          ? [...ADMIN_DEFAULT_PERMISSIONS]
          : [...MANAGER_DEFAULT_PERMISSIONS];

      const rawToken = `inv_${crypto.randomBytes(16).toString('hex')}`;
      const invId = `si_${crypto.randomBytes(6).toString('hex')}`;

      db.prepare(
        `INSERT INTO staff_invitations (
          id, restaurant_id, email, full_name, phone, role, permissions_json, token_hash, invited_by_user_id, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+7 days'))`
      ).run(
        invId,
        DEFAULT_RESTAURANT_ID,
        email,
        parsed.data.fullName.trim(),
        parsed.data.phone?.trim() || null,
        parsed.data.role,
        JSON.stringify(perms),
        hashValue(rawToken),
        req.authUser!.id
      );

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: 'OWNER',
        action: 'STAFF_INVITATION_CREATED',
        targetType: 'staff_invitation',
        targetId: invId,
        metadata: { email, role: parsed.data.role },
        req,
      });

      res.status(201).json({
        invitation: db.prepare(`SELECT id, email, full_name, phone, role, status, expires_at, created_at FROM staff_invitations WHERE id = ?`).get(invId),
        inviteToken: rawToken,
        invitePath: `/login?mode=invite&token=${rawToken}`,
      });
    }
  );

  app.patch(
    '/api/elegance/owner/staff/:userId',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        role: z.enum(['ADMIN', 'MANAGER', 'CUSTOMER']).optional(),
        permissions: z.array(z.string()).optional(),
        isActive: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid staff update payload.' });
        return;
      }

      const target = db
        .prepare(`SELECT id, role, email FROM users WHERE id = ?`)
        .get(req.params.userId) as { id: string; role: string; email: string } | undefined;
      if (!target) {
        res.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      if (target.id === req.authUser!.id && (parsed.data.role || parsed.data.isActive === false)) {
        res.status(400).json({ error: 'Owner cannot demote or deactivate their own active account.' });
        return;
      }
      if (target.role === 'OWNER') {
        res.status(403).json({ error: 'Owner accounts cannot be modified through staff controls.' });
        return;
      }

      db.transaction(() => {
        if (parsed.data.role) {
          db.prepare(`UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?`).run(
            parsed.data.role,
            target.id
          );
          if (parsed.data.role === 'CUSTOMER') {
            db.prepare(`UPDATE restaurant_members SET status = 'REMOVED' WHERE restaurant_id = ? AND user_id = ?`).run(
              DEFAULT_RESTAURANT_ID,
              target.id
            );
          } else {
            db.prepare(
              `INSERT OR REPLACE INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
               VALUES (?, ?, ?, ?, '["branch_rb_main"]', 'ACTIVE')`
            ).run(`mem_${crypto.randomBytes(6).toString('hex')}`, DEFAULT_RESTAURANT_ID, target.id, parsed.data.role);
          }
        }
        if (parsed.data.permissions) {
          db.prepare(`UPDATE users SET permissions_json = ?, updated_at = datetime('now') WHERE id = ?`).run(
            JSON.stringify(parsed.data.permissions),
            target.id
          );
        }
        if (typeof parsed.data.isActive === 'boolean') {
          db.prepare(`UPDATE users SET is_active = ?, status = ?, updated_at = datetime('now') WHERE id = ?`).run(
            parsed.data.isActive ? 1 : 0,
            parsed.data.isActive ? 'ACTIVE' : 'SUSPENDED',
            target.id
          );
          if (!parsed.data.isActive) {
            db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(target.id);
          }
        }

        writeEleganceAudit({
          actorUserId: req.authUser!.id,
          actorRole: 'OWNER',
          action: 'STAFF_ACCESS_UPDATED',
          targetType: 'user',
          targetId: target.id,
          metadata: parsed.data,
          req,
        });
      })();

      res.json({ ok: true });
    }
  );

  app.delete(
    '/api/elegance/owner/invitations/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (req: EleganceAuthedRequest, res) => {
      db.prepare(`UPDATE staff_invitations SET status = 'REVOKED' WHERE id = ? AND restaurant_id = ?`).run(
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: 'OWNER',
        action: 'STAFF_INVITATION_REVOKED',
        targetType: 'staff_invitation',
        targetId: req.params.id,
        req,
      });
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/elegance/owner/audit-logs',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (_req, res) => {
      const auditLogs = db
        .prepare(
          `SELECT a.*, u.email as actor_email, u.full_name as actor_name
           FROM audit_logs a
           LEFT JOIN users u ON u.id = a.actor_user_id
           ORDER BY a.created_at DESC LIMIT 80`
        )
        .all();
      const securityEvents = db
        .prepare(`SELECT * FROM security_events ORDER BY created_at DESC LIMIT 60`)
        .all();
      res.json({ auditLogs, securityEvents });
    }
  );

  app.get(
    '/api/elegance/owner/reports',
    requireAuth,
    requireEleganceStrictRole(['OWNER']),
    (_req, res) => {
      const unified = getUnifiedAnalytics(DEFAULT_RESTAURANT_ID);

      const onlineRefunds = db
        .prepare(
          `SELECT id, order_number, customer_name, total_paise, payment_method, rejection_reason, updated_at
           FROM online_orders
           WHERE restaurant_id = ? AND payment_status = 'REFUNDED'
           ORDER BY updated_at DESC LIMIT 30`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      const posRefunds = db
        .prepare(
          `SELECT rf.id, COALESCE(b.invoice_number, rf.bill_id) as order_number,
                  'POS Diner' as customer_name, rf.amount_paise as total_paise,
                  COALESCE(p.method, 'POS') as payment_method,
                  rf.reason as rejection_reason, rf.created_at as updated_at
           FROM refunds rf
           LEFT JOIN bills b ON b.id = rf.bill_id
           LEFT JOIN payments p ON p.id = rf.payment_id
           WHERE rf.restaurant_id = ?
           ORDER BY rf.created_at DESC LIMIT 20`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      res.json({
        byMethod: unified.byPaymentMethod,
        bySource: unified.bySource,
        byOrderType: unified.byOrderType,
        summary: unified.summary,
        refunds: [...onlineRefunds, ...posRefunds].slice(0, 30),
      });
    }
  );

  // =========================================================================
  // 2. OWNER + ADMIN SHARED ADMIN ENDPOINTS (Permission-Enforced)
  // =========================================================================
  app.get(
    '/api/elegance/admin/overview',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const perms = req.elegancePermissions || [];
      const revenueAuthorized = req.eleganceRole === 'OWNER' || perms.includes('*') || perms.includes('view_revenue');
      const rawRange = String(req.query.range || 'all').toLowerCase();
      const range = (['today', '7d', '30d', 'all'].includes(rawRange) ? rawRange : 'all') as
        | 'today'
        | '7d'
        | '30d'
        | 'all';
      const channelFilter = String(req.query.channel || 'ALL').toUpperCase();
      const unified = getUnifiedAnalytics(DEFAULT_RESTAURANT_ID, { range, channelFilter });

      const resStats = db
        .prepare(
          `SELECT COUNT(*) as totalReservations,
                  COALESCE(SUM(CASE WHEN date(reserved_for) = date('now') THEN 1 ELSE 0 END), 0) as todayReservations,
                  COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) as pendingReservations,
                  COALESCE(SUM(CASE WHEN status IN ('PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED') THEN 1 ELSE 0 END), 0) as activeReservations,
                  COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'ARRIVED', 'SEATED') THEN 1 ELSE 0 END), 0) as confirmedReservations
           FROM table_reservations WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as Record<string, number>;

      const custUsers = db
        .prepare(`SELECT COUNT(*) as cnt FROM users WHERE COALESCE(role, 'CUSTOMER') = 'CUSTOMER' AND anonymized_at IS NULL`)
        .get() as { cnt: number };
      const orderPhones = db
        .prepare(`SELECT COUNT(DISTINCT customer_phone) as cnt FROM online_orders WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };
      const totalCustomers = Math.max(custUsers?.cnt || 0, orderPhones?.cnt || 0);

      // Repeat customer rate & review average from real DB records
      const custOrderCounts = db
        .prepare(
          `SELECT customer_phone, COUNT(*) as cnt
           FROM online_orders
           WHERE restaurant_id = ? AND status != 'CANCELLED' AND customer_phone IS NOT NULL
           GROUP BY customer_phone`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<{ customer_phone: string; cnt: number }>;
      const repeatCustCount = custOrderCounts.filter((c) => Number(c.cnt) >= 2).length;
      const repeatRatePct =
        custOrderCounts.length > 0 ? Number(((repeatCustCount / custOrderCounts.length) * 100).toFixed(1)) : 0;

      const ratingStats = db
        .prepare(
          `SELECT COALESCE(AVG(rating), 0) as avgRating, COUNT(*) as reviewCount,
                  COALESCE(SUM(CASE WHEN reply_text IS NULL OR reply_text = '' THEN 1 ELSE 0 END), 0) as unrepliedReviews
           FROM reviews WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as { avgRating: number; reviewCount: number; unrepliedReviews: number };

      const menuStats = db
        .prepare(
          `SELECT
             COUNT(*) as totalDishes,
             COALESCE(SUM(CASE WHEN is_available = 1 THEN 1 ELSE 0 END), 0) as availableDishes,
             COALESCE(SUM(CASE WHEN is_available = 0 THEN 1 ELSE 0 END), 0) as unavailableDishesCount
           FROM menu_items WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as { totalDishes: number; availableDishes: number; unavailableDishesCount: number };

      const popularDishes = db
        .prepare(
          `SELECT id, name, cuisine_group as cuisine, price_paise as pricePaise, image_url as imageUrl,
                  is_available as isAvailable, is_popular as isPopular, is_bestseller as isBestseller,
                  stock_qty as stockQty, low_stock_threshold as lowStockThreshold
           FROM menu_items WHERE restaurant_id = ?
           ORDER BY is_bestseller DESC, is_popular DESC, is_chef_special DESC, name ASC LIMIT 8`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const unavailableDishes = db
        .prepare(
          `SELECT id, name, cuisine_group as cuisine, price_paise as pricePaise, image_url as imageUrl, stock_qty as stockQty
           FROM menu_items WHERE restaurant_id = ? AND is_available = 0
           ORDER BY name ASC LIMIT 8`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const lowIngredients = db
        .prepare(
          `SELECT id, name, unit, stock_qty as stockQty, reorder_level as reorderLevel, expiry_date as expiryDate
           FROM ingredients
           WHERE restaurant_id = ? AND (stock_qty <= reorder_level OR (expiry_date IS NOT NULL AND date(expiry_date) <= date('now', '+5 days')))
           ORDER BY stock_qty ASC LIMIT 8`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<{
          id: string;
          name: string;
          unit: string;
          stockQty: number;
          reorderLevel: number;
          expiryDate: string | null;
        }>;

      const openFeedback = db
        .prepare(
          `SELECT COUNT(*) as cnt FROM customer_requests WHERE restaurant_id = ? AND status IN ('OPEN', 'IN_PROGRESS')`
        )
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };

      const pendingDelivery = db
        .prepare(
          `SELECT COUNT(*) as cnt FROM online_orders
           WHERE restaurant_id = ? AND order_type = 'DELIVERY'
             AND status IN ('ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY')`
        )
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };

      const recentOrders = unified.allOrders.slice(0, 12).map((o) => ({
        ...o,
        total_paise: revenueAuthorized ? o.total_paise : null,
        subtotal_paise: revenueAuthorized ? o.subtotal_paise : null,
      }));

      const upcomingReservations = db
        .prepare(
          `SELECT * FROM table_reservations
           WHERE restaurant_id = ? AND status IN ('PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED')
           ORDER BY reserved_for ASC LIMIT 8`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const recentReviews = db
        .prepare(
          `SELECT id, reviewer_name, dish_name, rating, comment, status, created_at
           FROM reviews WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 4`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const unreadNotifs = db
        .prepare(`SELECT COUNT(*) as cnt FROM owner_notifications WHERE restaurant_id = ? AND is_read = 0`)
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };

      // Real DB-derived operational checklist items ("To do today")
      const todoItems: Array<{
        id: string;
        title: string;
        detail: string;
        urgency: 'high' | 'medium' | 'normal';
        actionLabel: string;
        targetTab: string;
      }> = [];

      if (unified.summary.pendingOrders > 0) {
        todoItems.push({
          id: 'todo_pending_orders',
          title: `${unified.summary.pendingOrders} order${unified.summary.pendingOrders > 1 ? 's' : ''} awaiting kitchen confirmation`,
          detail: 'Review new incoming orders and dispatch to kitchen prep.',
          urgency: 'high',
          actionLabel: 'Review Orders',
          targetTab: 'orders',
        });
      }
      if ((resStats.pendingReservations || 0) > 0) {
        todoItems.push({
          id: 'todo_pending_res',
          title: `${resStats.pendingReservations} pending reservation${resStats.pendingReservations > 1 ? 's' : ''}`,
          detail: 'Assign dining tables and send booking confirmation.',
          urgency: 'high',
          actionLabel: 'Assign Tables',
          targetTab: 'reservations',
        });
      }
      if (unified.lowStockMenuItems.length > 0 || lowIngredients.length > 0) {
        const count = unified.lowStockMenuItems.length + lowIngredients.length;
        todoItems.push({
          id: 'todo_low_stock',
          title: `${count} dish or ingredient stock alert${count > 1 ? 's' : ''}`,
          detail: lowIngredients[0]
            ? `${lowIngredients[0].name} (${lowIngredients[0].stockQty} ${lowIngredients[0].unit} left)`
            : 'Restock unavailable dishes before evening service.',
          urgency: 'medium',
          actionLabel: 'Check Alerts',
          targetTab: 'stock-alerts',
        });
      }
      if ((openFeedback?.cnt || 0) > 0) {
        todoItems.push({
          id: 'todo_feedback',
          title: `${openFeedback.cnt} open guest support request${openFeedback.cnt > 1 ? 's' : ''}`,
          detail: 'Respond to guest inquiries or delivery assistance notes.',
          urgency: 'medium',
          actionLabel: 'Open Feedback',
          targetTab: 'feedback',
        });
      }
      if ((ratingStats?.unrepliedReviews || 0) > 0) {
        todoItems.push({
          id: 'todo_reviews',
          title: `${ratingStats.unrepliedReviews} guest review${ratingStats.unrepliedReviews > 1 ? 's' : ''} awaiting reply`,
          detail: 'Thank diners or address feedback directly on the Reviews page.',
          urgency: 'normal',
          actionLabel: 'Reply Now',
          targetTab: 'reviews',
        });
      }
      if (pendingDelivery.cnt > 0) {
        todoItems.push({
          id: 'todo_delivery',
          title: `${pendingDelivery.cnt} active delivery order${pendingDelivery.cnt > 1 ? 's' : ''} to track`,
          detail: 'Verify rider assignment and live doorstep ETAs.',
          urgency: 'normal',
          actionLabel: 'Delivery Desk',
          targetTab: 'delivery',
        });
      }

      const totalOrdersForShare = Math.max(1, unified.summary.totalOrders);
      const channelPerformance = unified.bySource.map((s) => ({
        channel: s.orderSource,
        orders: s.count,
        sharePct: Number(((s.count / totalOrdersForShare) * 100).toFixed(1)),
        completed: s.completed,
        fulfillmentPct: s.count > 0 ? Math.round((s.completed / s.count) * 100) : 0,
        avgOrderValuePaise: revenueAuthorized && s.count > 0 ? Math.round(s.revenuePaise / s.count) : null,
        revenuePaise: revenueAuthorized ? s.revenuePaise : null,
      }));

      res.json({
        revenueAuthorized,
        range,
        channelFilter,
        stats: {
          totalOrders: unified.summary.totalOrders,
          todayOrders: unified.summary.todayOrders,
          onlineOrders: unified.summary.onlineOrders,
          offlineOrders: unified.summary.offlineOrders,
          pendingOrders: unified.summary.pendingOrders,
          preparingOrders: unified.summary.preparingOrders,
          readyOrders: unified.summary.readyOrders,
          completedOrders: unified.summary.completedOrders,
          cancelledOrders: unified.summary.cancelledOrders,
          activeOrders: unified.summary.activeOrders,
          totalRevenuePaise: revenueAuthorized ? unified.summary.totalRevenuePaise : null,
          monthlyRevenuePaise: revenueAuthorized ? unified.summary.monthlyRevenuePaise : null,
          todayRevenuePaise: revenueAuthorized ? unified.summary.todayRevenuePaise : null,
          onlineRevenuePaise: revenueAuthorized ? unified.summary.onlineRevenuePaise : null,
          offlineRevenuePaise: revenueAuthorized ? unified.summary.offlineRevenuePaise : null,
          avgOrderValuePaise: revenueAuthorized ? unified.summary.avgOrderValuePaise : null,
          completionRate: unified.summary.completionRate,
          cancellationRate: unified.summary.cancellationRate,
          avgPrepMinutes: unified.summary.avgPrepMinutes,
          revenueChangePct: revenueAuthorized ? unified.summary.revenueChangePct : null,
          ordersChangePct: unified.summary.ordersChangePct,
          aovChangePct: revenueAuthorized ? unified.summary.aovChangePct : null,
          totalCustomers,
          repeatRatePct,
          avgRating: ratingStats?.reviewCount ? Number(ratingStats.avgRating.toFixed(2)) : 0,
          reviewCount: ratingStats?.reviewCount || 0,
          totalReservations: resStats.totalReservations || 0,
          todayReservations: resStats.todayReservations || 0,
          pendingReservations: resStats.pendingReservations || 0,
          activeReservations: resStats.activeReservations || 0,
          confirmedReservations: resStats.confirmedReservations || 0,
          totalDishes: menuStats?.totalDishes || 0,
          availableDishes: menuStats?.availableDishes || 0,
          unavailableDishesCount: menuStats?.unavailableDishesCount || 0,
          lowStockCount: unified.lowStockMenuItems.length + lowIngredients.length,
          unreadNotifications: unreadNotifs?.cnt || 0,
          openFeedbackCount: openFeedback?.cnt || 0,
          pendingDeliveryCount: pendingDelivery?.cnt || 0,
        },
        dailySeries: unified.dailySeries.map((d) => ({
          ...d,
          revenuePaise: revenueAuthorized ? d.revenuePaise : null,
          onlineRevenuePaise: revenueAuthorized ? d.onlineRevenuePaise : null,
          offlineRevenuePaise: revenueAuthorized ? d.offlineRevenuePaise : null,
        })),
        monthlySeries: unified.monthlySeries.map((m) => ({
          ...m,
          revenuePaise: revenueAuthorized ? m.revenuePaise : null,
        })),
        channelPerformance,
        todoItems,
        orderStatusBreakdown: unified.statusBreakdown,
        bySource: unified.bySource.map((s) => ({
          ...s,
          revenuePaise: revenueAuthorized ? s.revenuePaise : null,
        })),
        byOrderType: unified.byOrderType.map((t) => ({
          ...t,
          revenuePaise: revenueAuthorized ? t.revenuePaise : null,
        })),
        lowStockMenuItems: unified.lowStockMenuItems,
        lowIngredients,
        popularDishes,
        unavailableDishes,
        recentOrders,
        upcomingReservations,
        recentReservations: upcomingReservations,
        recentReviews,
      });
    }
  );

  // Customer Detail Profile + Order/Reservation/Review History (OWNER or ADMIN with manage_customers)
  app.get(
    '/api/elegance/admin/customers/:key',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('manage_customers'),
    (req: EleganceAuthedRequest, res) => {
      const key = decodeURIComponent(req.params.key || '').trim();
      const perms = req.elegancePermissions || [];
      const revenueAuthorized = req.eleganceRole === 'OWNER' || perms.includes('*') || perms.includes('view_revenue');

      const userRow = db
        .prepare(
          `SELECT id, full_name, email, phone, preferred_cuisine, default_address,
                  COALESCE(is_active, 1) as is_active, COALESCE(email_verified, 0) as email_verified,
                  last_login_at, created_at
           FROM users
           WHERE (id = ? OR phone = ? OR email = ?) AND anonymized_at IS NULL
           LIMIT 1`
        )
        .get(key, key, key.toLowerCase()) as Record<string, unknown> | undefined;

      const phone = userRow?.phone ? String(userRow.phone) : key;
      const userId = userRow?.id ? String(userRow.id) : '';

      const orders = db
        .prepare(
          `SELECT id, order_number, customer_name, customer_phone, customer_email, order_type, status,
                  payment_method, payment_status, total_paise, items_json, created_at
           FROM online_orders
           WHERE restaurant_id = ? AND (customer_phone = ? OR (? != '' AND customer_user_id = ?))
           ORDER BY created_at DESC LIMIT 40`
        )
        .all(DEFAULT_RESTAURANT_ID, phone, userId, userId) as Array<Record<string, unknown>>;

      const reservations = db
        .prepare(
          `SELECT id, customer_name, customer_phone, party_size, reserved_for, seating_zone, table_code, status, occasion, created_at
           FROM table_reservations
           WHERE restaurant_id = ? AND (customer_phone = ? OR (? != '' AND customer_user_id = ?))
           ORDER BY reserved_for DESC LIMIT 30`
        )
        .all(DEFAULT_RESTAURANT_ID, phone, userId, userId);

      const reviews = userId
        ? db
            .prepare(
              `SELECT id, dish_name, rating, comment, status, reply_text, created_at
               FROM reviews WHERE restaurant_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20`
            )
            .all(DEFAULT_RESTAURANT_ID, userId)
        : [];

      const totalSpentPaise = orders.reduce(
        (sum, o) => (o.status !== 'CANCELLED' ? sum + Number(o.total_paise || 0) : sum),
        0
      );
      const nonCancelledOrders = orders.filter((o) => o.status !== 'CANCELLED');
      const lastOrderMs = orders[0]?.created_at ? Date.parse(String(orders[0].created_at).replace(' ', 'T')) : 0;
      const daysSinceLast = lastOrderMs ? Math.floor((Date.now() - lastOrderMs) / 86_400_000) : 999;
      let segment: 'VIP' | 'LOYAL' | 'NEW' | 'AT_RISK' = 'NEW';
      if (orders.length >= 3 || totalSpentPaise >= 300000) {
        segment = 'VIP';
      } else if (orders.length >= 1 && daysSinceLast > 30) {
        segment = 'AT_RISK';
      } else if (orders.length >= 2) {
        segment = 'LOYAL';
      }

      const spendSeries = [...nonCancelledOrders]
        .reverse()
        .slice(-12)
        .map((o) => ({
          label: String(o.order_number),
          date: String(o.created_at).slice(0, 10),
          amountPaise: revenueAuthorized ? Number(o.total_paise || 0) : null,
        }));

      res.json({
        revenueAuthorized,
        customer: {
          id: userId || null,
          name: userRow?.full_name || orders[0]?.customer_name || 'Guest Diner',
          email: userRow?.email || orders[0]?.customer_email || null,
          phone: phone || null,
          preferredCuisine: userRow?.preferred_cuisine || 'Indian',
          defaultAddress: userRow?.default_address || null,
          isActive: userRow ? Boolean(userRow.is_active) : true,
          emailVerified: userRow ? Boolean(userRow.email_verified) : false,
          createdAt: userRow?.created_at || orders[orders.length - 1]?.created_at || null,
          lastLoginAt: userRow?.last_login_at || null,
          totalOrders: orders.length,
          totalReservations: reservations.length,
          segment,
          totalSpentPaise: revenueAuthorized ? totalSpentPaise : null,
        },
        spendSeries,
        orders: orders.map((o) => ({
          ...o,
          total_paise: revenueAuthorized ? o.total_paise : null,
        })),
        reservations,
        reviews,
      });
    }
  );

  // Admin Business & Operational Reports (OWNER or ADMIN with view_reports; financial figures gated by view_revenue)
  app.get(
    '/api/elegance/admin/reports',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('view_reports'),
    (req: EleganceAuthedRequest, res) => {
      const perms = req.elegancePermissions || [];
      const revenueAuthorized = req.eleganceRole === 'OWNER' || perms.includes('*') || perms.includes('view_revenue');
      const rawRange = String(req.query.range || 'all').toLowerCase();
      const range = (['today', '7d', '30d', 'all'].includes(rawRange) ? rawRange : 'all') as
        | 'today'
        | '7d'
        | '30d'
        | 'all';
      const unified = getUnifiedAnalytics(DEFAULT_RESTAURANT_ID, { range });

      const reservationSummary = db
        .prepare(
          `SELECT status, COUNT(*) as count, COALESCE(SUM(party_size), 0) as guests
           FROM table_reservations WHERE restaurant_id = ?
           GROUP BY status`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const categoryPerformance = db
        .prepare(
          `SELECT MAX(COALESCE(NULLIF(TRIM(mc.name), ''), 'Uncategorized')) as category,
                  COUNT(mi.id) as dishCount,
                  COALESCE(SUM(CASE WHEN mi.is_available = 1 THEN 1 ELSE 0 END), 0) as availableCount
           FROM menu_categories mc
           LEFT JOIN menu_items mi ON mi.category_id = mc.id AND mi.restaurant_id = mc.restaurant_id
           WHERE mc.restaurant_id = ?
           GROUP BY LOWER(COALESCE(NULLIF(TRIM(mc.name), ''), 'Uncategorized'))
           ORDER BY dishCount DESC`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const reviewStats = db
        .prepare(
          `SELECT COUNT(*) as reviewCount,
                  COALESCE(AVG(rating), 0) as avgRating,
                  COALESCE(SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END), 0) as fiveStarReviews,
                  COALESCE(SUM(CASE WHEN reply_text IS NULL OR reply_text = '' THEN 1 ELSE 0 END), 0) as unrepliedReviews
           FROM reviews WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as {
          reviewCount: number;
          avgRating: number;
          fiveStarReviews: number;
          unrepliedReviews: number;
        };

      const supportStats = db
        .prepare(
          `SELECT COUNT(*) as totalSupportRequests,
                  COALESCE(SUM(CASE WHEN status IN ('OPEN', 'IN_PROGRESS') THEN 1 ELSE 0 END), 0) as openSupportRequests,
                  COALESCE(SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END), 0) as resolvedSupportRequests
           FROM customer_requests WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as {
          totalSupportRequests: number;
          openSupportRequests: number;
          resolvedSupportRequests: number;
        };

      const newsletterCountRow = db
        .prepare(`SELECT COUNT(*) as cnt FROM newsletter_subscribers WHERE status = 'ACTIVE'`)
        .get() as { cnt: number };

      const recentSubscribers = db
        .prepare(
          `SELECT email, created_at FROM newsletter_subscribers WHERE status = 'ACTIVE' ORDER BY created_at DESC LIMIT 12`
        )
        .all() as Array<{ email: string; created_at: string }>;

      const couponPerformance = db
        .prepare(
          `SELECT code, title, discount_type, discount_value, used_count, is_active
           FROM coupons WHERE restaurant_id = ? ORDER BY used_count DESC, code ASC`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<{
          code: string;
          title: string | null;
          discount_type: string;
          discount_value: number;
          used_count: number;
          is_active: number;
        }>;

      const totalDiscountGivenPaise = unified.allOrders.reduce(
        (acc, o) => acc + (o.status !== 'CANCELLED' ? Number(o.discount_paise || 0) : 0),
        0
      );

      const galleryStats = db
        .prepare(`SELECT COUNT(*) as cnt FROM elegance_gallery WHERE restaurant_id = ? AND is_active = 1`)
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };

      res.json({
        revenueAuthorized,
        range,
        summary: {
          totalOrders: unified.summary.totalOrders,
          completedOrders: unified.summary.completedOrders,
          cancelledOrders: unified.summary.cancelledOrders,
          completionRate: unified.summary.completionRate,
          cancellationRate: unified.summary.cancellationRate,
          avgPrepMinutes: unified.summary.avgPrepMinutes,
          totalRevenuePaise: revenueAuthorized ? unified.summary.totalRevenuePaise : null,
          monthlyRevenuePaise: revenueAuthorized ? unified.summary.monthlyRevenuePaise : null,
          avgOrderValuePaise: revenueAuthorized ? unified.summary.avgOrderValuePaise : null,
        },
        funnel: unified.funnel,
        dailyOrders: unified.dailySeries.map((r) => ({
          day: r.day,
          totalOrders: r.orders,
          completedOrders: r.completedOrders,
          cancelledOrders: r.cancelledOrders,
          revenuePaise: revenueAuthorized ? r.revenuePaise : null,
          onlineRevenuePaise: revenueAuthorized ? r.onlineRevenuePaise : null,
          offlineRevenuePaise: revenueAuthorized ? r.offlineRevenuePaise : null,
        })),
        monthlyOrders: unified.monthlySeries.map((r) => ({
          period: r.period,
          orders: r.orders,
          cancelled: r.cancelled,
          revenuePaise: revenueAuthorized ? r.revenuePaise : null,
          onlineRevenuePaise: revenueAuthorized ? r.onlineRevenuePaise : null,
          offlineRevenuePaise: revenueAuthorized ? r.offlineRevenuePaise : null,
        })),
        byOrderType: unified.byOrderType.map((r) => ({
          ...r,
          revenuePaise: revenueAuthorized ? r.revenuePaise : null,
        })),
        bySource: unified.bySource.map((r) => ({
          ...r,
          revenuePaise: revenueAuthorized ? r.revenuePaise : null,
        })),
        byChannel: [
          {
            channel: 'ONLINE',
            count: unified.summary.onlineOrders,
            revenuePaise: revenueAuthorized ? unified.summary.onlineRevenuePaise : null,
          },
          {
            channel: 'OFFLINE',
            count: unified.summary.offlineOrders,
            revenuePaise: revenueAuthorized ? unified.summary.offlineRevenuePaise : null,
          },
        ],
        reservationSummary,
        categoryPerformance,
        lowStockMenuItems: unified.lowStockMenuItems,
        topDishes: unified.topDishes.map((d) => ({
          name: d.name,
          quantity: d.quantity,
          revenuePaise: revenueAuthorized ? d.revenuePaise : null,
        })),
        websiteEngagement: {
          reviewCount: Number(reviewStats?.reviewCount || 0),
          avgRating: Number(Number(reviewStats?.avgRating || 0).toFixed(1)),
          fiveStarReviews: Number(reviewStats?.fiveStarReviews || 0),
          unrepliedReviews: Number(reviewStats?.unrepliedReviews || 0),
          totalSupportRequests: Number(supportStats?.totalSupportRequests || 0),
          openSupportRequests: Number(supportStats?.openSupportRequests || 0),
          resolvedSupportRequests: Number(supportStats?.resolvedSupportRequests || 0),
          newsletterSubscribersCount: Number(newsletterCountRow?.cnt || 0),
          recentSubscribers,
          activeCouponsCount: couponPerformance.filter((c) => Boolean(c.is_active)).length,
          totalCouponRedemptions: couponPerformance.reduce((s, c) => s + Number(c.used_count || 0), 0),
          totalDiscountGivenPaise: revenueAuthorized ? totalDiscountGivenPaise : null,
          couponPerformance,
          publishedGalleryCount: Number(galleryStats?.cnt || 0),
        },
      });
    }
  );

  // Admin Send Notification to Customer(s)
  app.post(
    '/api/elegance/admin/notify-customer',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        userId: z.string().optional(),
        broadcastAllCustomers: z.boolean().optional(),
        title: z.string().min(2).max(100),
        message: z.string().min(4).max(400),
        category: z.enum(['ORDER', 'RESERVATION', 'OFFER', 'GENERAL']).default('GENERAL'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide a notification title and message.' });
        return;
      }

      const d = parsed.data;
      let sentCount = 0;

      if (d.broadcastAllCustomers) {
        const customers = db
          .prepare(`SELECT id FROM users WHERE COALESCE(role, 'CUSTOMER') = 'CUSTOMER' AND COALESCE(is_active, 1) = 1 AND anonymized_at IS NULL`)
          .all() as Array<{ id: string }>;
        const insertStmt = db.prepare(
          `INSERT INTO user_notifications (id, user_id, title, message, category) VALUES (?, ?, ?, ?, ?)`
        );
        db.transaction(() => {
          for (const c of customers) {
            insertStmt.run(`un_${crypto.randomBytes(6).toString('hex')}`, c.id, d.title.trim(), d.message.trim(), d.category);
            sentCount += 1;
          }
        })();
      } else if (d.userId) {
        db.prepare(`INSERT INTO user_notifications (id, user_id, title, message, category) VALUES (?, ?, ?, ?, ?)`).run(
          `un_${crypto.randomBytes(6).toString('hex')}`,
          d.userId,
          d.title.trim(),
          d.message.trim(),
          d.category
        );
        sentCount = 1;
      } else {
        res.status(400).json({ error: 'Select a customer or enable broadcast to all registered guests.' });
        return;
      }

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'ADMIN_CUSTOMER_NOTIFICATION_SENT',
        targetType: 'user_notifications',
        metadata: { sentCount, category: d.category, broadcast: Boolean(d.broadcastAllCustomers) },
        req,
      });

      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
        title: d.title.trim(),
        category: d.category,
        sentCount,
      });

      res.status(201).json({ ok: true, sentCount });
    }
  );

  // Admin Active Sessions & Recent Security Activity
  app.get(
    '/api/elegance/admin/sessions',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const currentSessionId = req.tokenPayload?.sessionId || '';
      const sessions = db
        .prepare(
          `SELECT id, token_jti, ip_address, device_label, created_at, last_seen_at, expires_at
           FROM admin_sessions
           WHERE user_id = ? AND is_revoked = 0 AND datetime(expires_at) > datetime('now')
           ORDER BY last_seen_at DESC LIMIT 15`
        )
        .all(req.authUser!.id) as Array<Record<string, unknown>>;

      const recentActivity = db
        .prepare(
          `SELECT id, action, target_type, target_id, result, created_at
           FROM audit_logs
           WHERE actor_user_id = ?
           ORDER BY created_at DESC LIMIT 15`
        )
        .all(req.authUser!.id);

      res.json({
        sessions: sessions.map((s) => ({
          ...s,
          isCurrent: s.token_jti === currentSessionId,
        })),
        recentActivity,
      });
    }
  );

  app.post(
    '/api/elegance/admin/sessions/revoke-others',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const currentSessionId = req.tokenPayload?.sessionId || '';
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ? AND token_jti != ?`).run(
        req.authUser!.id,
        currentSessionId
      );
      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'ADMIN_OTHER_SESSIONS_REVOKED',
        targetType: 'admin_sessions',
        req,
      });
      res.json({ ok: true });
    }
  );

  // Gallery CRUD (OWNER or ADMIN with manage_gallery)
  app.get(
    '/api/elegance/gallery',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (_req, res) => {
      const items = db
        .prepare(`SELECT * FROM elegance_gallery WHERE restaurant_id = ? ORDER BY sort_order ASC, created_at DESC`)
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ items });
    }
  );

  app.post(
    '/api/elegance/gallery',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('manage_gallery'),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        category: z.string().min(2).max(50),
        title: z.string().min(2).max(100),
        caption: z.string().max(240).optional(),
        imageUrl: z.string().min(4).max(500),
        sortOrder: z.number().int().min(0).max(999).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Title, category, and image URL are required.' });
        return;
      }
      const safeUrl = sanitizeImageUrl(parsed.data.imageUrl);
      if (!safeUrl) {
        res.status(400).json({ error: 'Only safe http(s) or local asset image paths are allowed.' });
        return;
      }

      const id = `gal_${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(
        `INSERT INTO elegance_gallery (id, restaurant_id, category, title, caption, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        parsed.data.category.trim(),
        parsed.data.title.trim(),
        parsed.data.caption?.trim() || '',
        safeUrl,
        parsed.data.sortOrder ?? 20
      );

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'GALLERY_ITEM_ADDED',
        targetType: 'elegance_gallery',
        targetId: id,
        req,
      });

      const createdGallery = db.prepare(`SELECT * FROM elegance_gallery WHERE id = ?`).get(id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'gallery.updated', {
        item: createdGallery,
      });
      res.status(201).json({ item: createdGallery });
    }
  );

  app.patch(
    '/api/elegance/gallery/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('manage_gallery'),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        category: z.string().min(2).max(50).optional(),
        title: z.string().min(2).max(100).optional(),
        caption: z.string().max(240).optional(),
        imageUrl: z.string().min(4).max(500).optional(),
        sortOrder: z.number().int().min(0).max(999).optional(),
        isActive: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid gallery update payload.' });
        return;
      }

      let safeUrl: string | null = null;
      if (parsed.data.imageUrl !== undefined) {
        safeUrl = sanitizeImageUrl(parsed.data.imageUrl);
        if (!safeUrl) {
          res.status(400).json({ error: 'Only safe http(s) or local asset image paths are allowed.' });
          return;
        }
      }

      db.prepare(
        `UPDATE elegance_gallery
         SET category = COALESCE(?, category),
             title = COALESCE(?, title),
             caption = COALESCE(?, caption),
             image_url = COALESCE(?, image_url),
             sort_order = COALESCE(?, sort_order),
             is_active = COALESCE(?, is_active)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        parsed.data.category?.trim() || null,
        parsed.data.title?.trim() || null,
        parsed.data.caption !== undefined ? parsed.data.caption.trim() : null,
        safeUrl,
        parsed.data.sortOrder ?? null,
        typeof parsed.data.isActive === 'boolean' ? (parsed.data.isActive ? 1 : 0) : null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'GALLERY_ITEM_UPDATED',
        targetType: 'elegance_gallery',
        targetId: req.params.id,
        req,
      });

      const updatedGallery = db.prepare(`SELECT * FROM elegance_gallery WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'gallery.updated', {
        item: updatedGallery,
      });
      res.json({ item: updatedGallery });
    }
  );

  app.delete(
    '/api/elegance/gallery/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('manage_gallery'),
    (req: EleganceAuthedRequest, res) => {
      db.prepare(`DELETE FROM elegance_gallery WHERE id = ? AND restaurant_id = ?`).run(
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'GALLERY_ITEM_DELETED',
        targetType: 'elegance_gallery',
        targetId: req.params.id,
        req,
      });
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'gallery.updated', {
        deletedId: req.params.id,
      });
      res.json({ ok: true });
    }
  );

  // Website Content Update (Admin with manage_website can edit content only; Owner can also edit financial/slot settings)
  app.patch(
    '/api/elegance/website-content',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    requireElegancePermission('manage_website'),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        tagline: z.string().max(160).optional(),
        heroHeadline: z.string().max(160).optional(),
        heroSubtext: z.string().max(400).optional(),
        aboutStory: z.string().max(1200).optional(),
        aboutMission: z.string().max(600).optional(),
        aboutVision: z.string().max(600).optional(),
        seoTitle: z.string().max(160).optional(),
        seoDescription: z.string().max(320).optional(),
        ogImageUrl: z.string().max(500).optional().or(z.literal('')),
        address: z.string().max(240).optional(),
        phone: z.string().max(40).optional(),
        email: z.string().email().optional().or(z.literal('')),
        whatsapp: z.string().max(40).optional(),
        openingHoursMonThu: z.string().max(60).optional(),
        openingHoursFriSun: z.string().max(60).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid website content input.' });
        return;
      }

      const d = parsed.data;
      const safeOgImage = d.ogImageUrl ? sanitizeImageUrl(d.ogImageUrl) : null;
      const existing = db
        .prepare(`SELECT opening_hours_json FROM website_settings WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID) as { opening_hours_json?: string } | undefined;
      const curHours = safeJson<{ monThu: string; friSun: string }>(existing?.opening_hours_json, {
        monThu: '12:00 PM - 11:00 PM',
        friSun: '12:00 PM - 12:00 AM',
      });
      const nextHours = JSON.stringify({
        monThu: d.openingHoursMonThu || curHours.monThu,
        friSun: d.openingHoursFriSun || curHours.friSun,
      });

      db.prepare(
        `UPDATE website_settings
         SET tagline = COALESCE(?, tagline),
             hero_headline = COALESCE(?, hero_headline),
             hero_subtext = COALESCE(?, hero_subtext),
             about_story = COALESCE(?, about_story),
             about_mission = COALESCE(?, about_mission),
             about_vision = COALESCE(?, about_vision),
             seo_title = COALESCE(?, seo_title),
             seo_description = COALESCE(?, seo_description),
             og_image_url = COALESCE(?, og_image_url),
             address = COALESCE(?, address),
             phone = COALESCE(?, phone),
             email = COALESCE(?, email),
             whatsapp = COALESCE(?, whatsapp),
             opening_hours_json = ?,
             updated_at = datetime('now')
         WHERE restaurant_id = ?`
      ).run(
        d.tagline || null,
        d.heroHeadline || null,
        d.heroSubtext || null,
        d.aboutStory || null,
        d.aboutMission || null,
        d.aboutVision || null,
        d.seoTitle || null,
        d.seoDescription || null,
        safeOgImage,
        d.address || null,
        d.phone || null,
        d.email || null,
        d.whatsapp || null,
        nextHours,
        DEFAULT_RESTAURANT_ID
      );

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'WEBSITE_CONTENT_UPDATED',
        targetType: 'website_settings',
        targetId: DEFAULT_RESTAURANT_ID,
        req,
      });

      const updatedSettings = db.prepare(`SELECT * FROM website_settings WHERE restaurant_id = ?`).get(DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'website.updated', {
        settings: updatedSettings,
      });
      res.json({ settings: updatedSettings });
    }
  );

  // =========================================================================
  // 3. MANAGER DAILY OPERATIONS APIS (OWNER, ADMIN, MANAGER — NO financial/permission mutations)
  // =========================================================================
  app.get(
    '/api/elegance/manager/operations',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const orders = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 100 });

      const reservations = db
        .prepare(
          `SELECT * FROM table_reservations
           WHERE restaurant_id = ?
           ORDER BY reserved_for DESC LIMIT 60`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const tables = db
        .prepare(
          `SELECT t.id, t.code, t.capacity, t.status, f.name as floor_name
           FROM tables t
           LEFT JOIN floors f ON f.id = t.floor_id
           WHERE t.restaurant_id = ?
           ORDER BY t.code ASC`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const requests = db
        .prepare(
          `SELECT * FROM customer_requests
           WHERE restaurant_id = ?
           ORDER BY CASE status WHEN 'OPEN' THEN 1 WHEN 'IN_PROGRESS' THEN 2 ELSE 3 END, created_at DESC LIMIT 50`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const opsTeam = db
        .prepare(
          `SELECT u.id, u.full_name, u.phone, u.email, rm.role, rm.status
           FROM restaurant_members rm
           JOIN users u ON u.id = rm.user_id
           WHERE rm.restaurant_id = ? AND rm.status = 'ACTIVE' AND rm.role IN ('MANAGER', 'KITCHEN', 'WAITER', 'POS')
           ORDER BY rm.role ASC`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const lowStockMenuItems = db
        .prepare(
          `SELECT id, name, cuisine_group as cuisine, stock_qty as stockQty, low_stock_threshold as lowStockThreshold, is_available as isAvailable
           FROM menu_items
           WHERE restaurant_id = ?
             AND (is_available = 0 OR (stock_qty IS NOT NULL AND stock_qty <= low_stock_threshold))
           ORDER BY COALESCE(stock_qty, 0) ASC LIMIT 12`
        )
        .all(DEFAULT_RESTAURANT_ID);

      res.json({
        orders,
        reservations,
        tables,
        requests,
        opsTeam,
        lowStockMenuItems,
      });
    }
  );

  app.patch(
    '/api/elegance/manager/orders/:id/status',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN', 'MANAGER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        status: z.enum([
          'ORDER_PLACED',
          'ORDER_CONFIRMED',
          'PREPARING',
          'READY_FOR_PICKUP',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'CANCELLED',
        ]),
        reason: z.string().max(200).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      const order = db
        .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

      if (order) {
        const timeline = safeJson<Array<{ status: string; label: string; at: string }>>(order.timeline_json, []);
        timeline.push({
          status: parsed.data.status,
          label: `Updated to ${parsed.data.status.replace(/_/g, ' ')} by ${req.eleganceRole}`,
          at: new Date().toISOString(),
        });

        db.transaction(() => {
          db.prepare(
            `UPDATE online_orders
             SET status = ?, rejection_reason = COALESCE(?, rejection_reason), timeline_json = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(parsed.data.status, parsed.data.reason || null, JSON.stringify(timeline), order.id);

          if (parsed.data.status === 'CANCELLED' && order.status !== 'CANCELLED') {
            const lineItems = safeJson<Array<{ menuItemId?: string; quantity?: number }>>(order.items_json, []);
            restoreMenuStock(
              DEFAULT_RESTAURANT_ID,
              lineItems,
              `Order ${String(order.order_number)} cancelled by ${req.eleganceRole}`,
              req.authUser!.id
            );
          }
        })();

        writeEleganceAudit({
          actorUserId: req.authUser!.id,
          actorRole: req.eleganceRole,
          action: 'ORDER_STATUS_UPDATED',
          targetType: 'online_order',
          targetId: String(order.id),
          metadata: { status: parsed.data.status },
          req,
        });

        const updatedOnline = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
        emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
          order: updatedOnline,
        });
        res.json({ order: updatedOnline });
        return;
      }

      const offlineOrder = db
        .prepare(`SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!offlineOrder) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const nextOffline = mapUnifiedStatusToOffline(parsed.data.status);
      db.transaction(() => {
        db.prepare(
          `UPDATE orders
           SET status = ?, rejection_reason = COALESCE(?, rejection_reason), updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextOffline, parsed.data.reason || null, offlineOrder.id);

        if (nextOffline === 'CANCELLED' && offlineOrder.status !== 'CANCELLED') {
          const lines = db
            .prepare(`SELECT menu_item_id, quantity FROM order_items WHERE order_id = ?`)
            .all(offlineOrder.id) as Array<{ menu_item_id: string; quantity: number }>;
          restoreMenuStock(
            DEFAULT_RESTAURANT_ID,
            lines.map((l) => ({ menuItemId: l.menu_item_id, quantity: l.quantity })),
            `Offline order ${String(offlineOrder.order_number)} cancelled by ${req.eleganceRole}`,
            req.authUser!.id
          );
        }
      })();

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'ORDER_STATUS_UPDATED',
        targetType: 'order',
        targetId: String(offlineOrder.id),
        metadata: { status: nextOffline },
        req,
      });

      const updatedUnified = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 150 }).find((o) => o.id === offlineOrder.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'order.updated', {
        order: updatedUnified || offlineOrder,
      });
      res.json({ order: updatedUnified || offlineOrder });
    }
  );

  app.patch(
    '/api/elegance/manager/tables/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN', 'MANAGER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid table status required.' });
        return;
      }

      db.prepare(`UPDATE tables SET status = ? WHERE id = ? AND restaurant_id = ?`).run(
        parsed.data.status,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'TABLE_STATUS_UPDATED',
        targetType: 'table',
        targetId: req.params.id,
        metadata: { status: parsed.data.status },
        req,
      });

      const updatedTable = db.prepare(`SELECT * FROM tables WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'table.status.changed', {
        table: updatedTable,
      });
      res.json({ table: updatedTable });
    }
  );

  app.patch(
    '/api/elegance/manager/reservations/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN', 'MANAGER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        status: z.enum(['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
        tableCode: z.string().max(20).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid reservation update.' });
        return;
      }

      const existing = db
        .prepare(`SELECT * FROM table_reservations WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Reservation not found.' });
        return;
      }

      if (parsed.data.tableCode) {
        const conflict = db
          .prepare(
            `SELECT id, customer_name FROM table_reservations
             WHERE restaurant_id = ? AND id != ? AND reserved_for = ? AND table_code = ? AND status IN ('CONFIRMED', 'ARRIVED', 'SEATED')`
          )
          .get(DEFAULT_RESTAURANT_ID, existing.id, existing.reserved_for, parsed.data.tableCode) as
          | { id: string; customer_name: string }
          | undefined;
        if (conflict) {
          res.status(409).json({
            error: `Table ${parsed.data.tableCode} is already assigned to ${conflict.customer_name}.`,
          });
          return;
        }
      }

      db.prepare(
        `UPDATE table_reservations
         SET status = COALESCE(?, status), table_code = COALESCE(?, table_code), updated_at = datetime('now')
         WHERE id = ?`
      ).run(parsed.data.status || null, parsed.data.tableCode || null, existing.id);

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'RESERVATION_UPDATED',
        targetType: 'reservation',
        targetId: String(existing.id),
        metadata: parsed.data,
        req,
      });

      const updatedRes = db.prepare(`SELECT * FROM table_reservations WHERE id = ?`).get(existing.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'reservation.updated', {
        reservation: updatedRes,
      });
      res.json({ reservation: updatedRes });
    }
  );

  app.patch(
    '/api/elegance/manager/requests/:id',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN', 'MANAGER']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
        resolutionNote: z.string().max(300).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid request update.' });
        return;
      }

      db.prepare(
        `UPDATE customer_requests
         SET status = ?, resolution_note = COALESCE(?, resolution_note),
             handled_by_user_id = ?, updated_at = datetime('now')
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        parsed.data.status,
        parsed.data.resolutionNote?.trim() || null,
        req.authUser!.id,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );

      const updatedReq = db.prepare(`SELECT * FROM customer_requests WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'customer_request.updated', {
        request: updatedReq,
      });
      res.json({ request: updatedReq });
    }
  );

  // =========================================================================
  // 4. CUSTOMER PERSONAL DASHBOARD APIS (Strict Personal Ownership Only)
  // =========================================================================
  app.get('/api/elegance/customer/overview', requireAuth, (req: EleganceAuthedRequest, res) => {
    const userId = req.authUser!.id;
    const phone = req.authUser!.phone || '';

    const onlineOrders = db
      .prepare(
        `SELECT * FROM online_orders
         WHERE restaurant_id = ? AND (customer_user_id = ? OR (? != '' AND customer_phone = ?))
         ORDER BY created_at DESC LIMIT 40`
      )
      .all(DEFAULT_RESTAURANT_ID, userId, phone, phone) as Array<Record<string, unknown>>;

    const linkedOfflineOrders = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { channel: 'OFFLINE', limit: 60 }).filter(
      (o) => (phone && o.customer_phone === phone) || db.prepare(`SELECT 1 FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.id = ? AND c.user_id = ?`).get(o.id, userId)
    );

    const orders = [...onlineOrders, ...linkedOfflineOrders].sort((a, b) =>
      String(a.created_at) < String(b.created_at) ? 1 : -1
    );

    const reservations = db
      .prepare(
        `SELECT * FROM table_reservations
         WHERE restaurant_id = ? AND (customer_user_id = ? OR (? != '' AND customer_phone = ?))
         ORDER BY reserved_for DESC LIMIT 30`
      )
      .all(DEFAULT_RESTAURANT_ID, userId, phone, phone);

    const wishlistRows = db
      .prepare(
        `SELECT mi.*, mc.name as category_name
         FROM customer_wishlist cw
         JOIN menu_items mi ON mi.id = cw.menu_item_id
         LEFT JOIN menu_categories mc ON mc.id = mi.category_id
         WHERE cw.user_id = ?
         ORDER BY cw.created_at DESC`
      )
      .all(userId) as Array<Record<string, unknown>>;

    const addresses = db
      .prepare(`SELECT * FROM customer_addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC`)
      .all(userId);

    const myReviews = db
      .prepare(
        `SELECT id, reviewer_name, dish_name, rating, food_rating, service_rating, comment, reply_text, created_at
         FROM reviews WHERE restaurant_id = ? AND user_id = ? ORDER BY created_at DESC`
      )
      .all(DEFAULT_RESTAURANT_ID, userId);

    const offers = db
      .prepare(
        `SELECT id, code, discount_type, discount_value, min_order_paise, max_discount_paise, expires_at
         FROM coupons WHERE restaurant_id = ? AND is_active = 1`
      )
      .all(DEFAULT_RESTAURANT_ID);

    const requests = db
      .prepare(
        `SELECT * FROM customer_requests WHERE restaurant_id = ? AND customer_user_id = ? ORDER BY created_at DESC LIMIT 20`
      )
      .all(DEFAULT_RESTAURANT_ID, userId);

    const notifications = db
      .prepare(`SELECT * FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
      .all(userId);

    res.json({
      orders,
      reservations,
      wishlist: wishlistRows.map((row) => ({
        id: String(row.id),
        categoryId: String(row.category_id),
        categoryName: row.category_name ? String(row.category_name) : 'Chef Curated',
        cuisine: String(row.cuisine_group || 'Indian'),
        name: String(row.name),
        description: String(row.description || ''),
        pricePaise: Number(row.price_paise || 0),
        imageUrl: row.image_url ? String(row.image_url) : null,
        isVeg: Boolean(row.is_veg),
        isAvailable: Boolean(row.is_available),
        isPopular: Boolean(row.is_popular),
        isChefSpecial: Boolean(row.is_chef_special),
        prepMinutes: Number(row.prep_minutes || 15),
        stockQty: typeof row.stock_qty === 'number' ? row.stock_qty : null,
        lowStockThreshold: typeof row.low_stock_threshold === 'number' ? row.low_stock_threshold : 5,
        allergens: safeJson(row.allergens_json, []),
        ingredients: safeJson(row.ingredients_json, []),
        addons: safeJson(row.addons_json, []),
        variants: safeJson(row.variants_json, []),
        spiceLevels: safeJson(row.spice_levels_json, ['Mild', 'Medium', 'Hot']),
      })),
      addresses,
      myReviews,
      offers,
      requests,
      notifications,
    });
  });

  app.post('/api/elegance/customer/orders/:id/cancel', requireAuth, (req: EleganceAuthedRequest, res) => {
    const order = db
      .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const ownsOrder =
      order.customer_user_id === req.authUser!.id ||
      (req.authUser!.phone && order.customer_phone === req.authUser!.phone);
    if (!ownsOrder) {
      res.status(403).json({ error: 'You can only cancel your own orders.' });
      return;
    }

    if (!['ORDER_PLACED', 'ORDER_CONFIRMED'].includes(String(order.status))) {
      res.status(400).json({
        error: 'Kitchen preparation has already begun. Contact our Manager desk for assistance.',
      });
      return;
    }

    const timeline = safeJson<Array<{ status: string; label: string; at: string }>>(order.timeline_json, []);
    timeline.push({
      status: 'CANCELLED',
      label: 'Cancelled by Guest within Policy Window',
      at: new Date().toISOString(),
    });

    db.transaction(() => {
      db.prepare(
        `UPDATE online_orders
         SET status = 'CANCELLED',
             rejection_reason = 'Cancelled by guest before preparation',
             timeline_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(JSON.stringify(timeline), order.id);

      const lineItems = safeJson<Array<{ menuItemId?: string; quantity?: number }>>(order.items_json, []);
      restoreMenuStock(
        DEFAULT_RESTAURANT_ID,
        lineItems,
        `Order ${String(order.order_number)} cancelled by customer`,
        req.authUser!.id
      );
    })();

    writeEleganceAudit({
      actorUserId: req.authUser!.id,
      actorRole: 'CUSTOMER',
      action: 'CUSTOMER_ORDER_CANCELLED',
      targetType: 'online_order',
      targetId: String(order.id),
      req,
    });

    const updatedOrder = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
      order: updatedOrder,
    });
    res.json({ order: updatedOrder });
  });

  app.post('/api/elegance/customer/reservations/:id/cancel', requireAuth, (req: EleganceAuthedRequest, res) => {
    const reservation = db
      .prepare(`SELECT * FROM table_reservations WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!reservation) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }

    const ownsRes =
      reservation.customer_user_id === req.authUser!.id ||
      (req.authUser!.phone && reservation.customer_phone === req.authUser!.phone);
    if (!ownsRes) {
      res.status(403).json({ error: 'You can only cancel your own reservations.' });
      return;
    }

    if (!['PENDING', 'CONFIRMED', 'WAITLIST'].includes(String(reservation.status))) {
      res.status(400).json({ error: 'Only upcoming reservations can be cancelled online.' });
      return;
    }

    db.prepare(`UPDATE table_reservations SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?`).run(
      reservation.id
    );

    writeEleganceAudit({
      actorUserId: req.authUser!.id,
      actorRole: 'CUSTOMER',
      action: 'CUSTOMER_RESERVATION_CANCELLED',
      targetType: 'reservation',
      targetId: String(reservation.id),
      req,
    });

    const cancelledRes = db.prepare(`SELECT * FROM table_reservations WHERE id = ?`).get(reservation.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'reservation.updated', {
      reservation: cancelledRes,
    });
    res.json({ reservation: cancelledRes });
  });

  app.patch('/api/elegance/customer/reservations/:id', requireAuth, (req: EleganceAuthedRequest, res) => {
    const reservation = db
      .prepare(`SELECT * FROM table_reservations WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!reservation) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }

    const ownsRes =
      reservation.customer_user_id === req.authUser!.id ||
      (req.authUser!.phone && reservation.customer_phone === req.authUser!.phone);
    if (!ownsRes) {
      res.status(403).json({ error: 'You can only modify your own reservations.' });
      return;
    }

    if (!['PENDING', 'CONFIRMED', 'WAITLIST'].includes(String(reservation.status))) {
      res.status(400).json({ error: 'Only upcoming reservations can be modified online.' });
      return;
    }

    const schema = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      time: z.string().min(4).max(16).optional(),
      partySize: z.number().int().min(1).max(20).optional(),
      seatingZone: z.string().min(2).max(50).optional(),
      occasion: z.string().max(60).optional(),
      specialRequests: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reservation modification details.' });
      return;
    }

    const curReservedFor = String(reservation.reserved_for || '');
    const [curDate, curTime] = curReservedFor.includes(' ') ? curReservedFor.split(' ') : [curReservedFor, '19:30'];
    const nextDate = parsed.data.date || curDate;
    const nextTime = parsed.data.time || curTime;
    const nextReservedFor = `${nextDate} ${nextTime}`;
    const nextPartySize = parsed.data.partySize ?? Number(reservation.party_size || 2);
    const custPhone = String(reservation.customer_phone || '');

    const duplicate = db
      .prepare(
        `SELECT id FROM table_reservations
         WHERE restaurant_id = ? AND id != ? AND customer_phone = ? AND reserved_for = ?
           AND status NOT IN ('CANCELLED', 'NO_SHOW', 'COMPLETED')`
      )
      .get(DEFAULT_RESTAURANT_ID, reservation.id, custPhone, nextReservedFor);
    if (duplicate) {
      res.status(409).json({ error: 'You already have another reservation in that time slot.' });
      return;
    }

    const slotBooked = db
      .prepare(
        `SELECT COALESCE(SUM(party_size), 0) as guests
         FROM table_reservations
         WHERE restaurant_id = ? AND id != ? AND reserved_for = ? AND status IN ('PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED')`
      )
      .get(DEFAULT_RESTAURANT_ID, reservation.id, nextReservedFor) as { guests: number };
    const ws = db
      .prepare(`SELECT COALESCE(max_guests_per_slot, 48) as cap FROM website_settings WHERE restaurant_id = ?`)
      .get(DEFAULT_RESTAURANT_ID) as { cap: number } | undefined;
    if ((slotBooked?.guests || 0) + nextPartySize > (ws?.cap || 48)) {
      res.status(409).json({ error: 'This dining slot is at full capacity. Please choose an adjacent time.' });
      return;
    }

    db.prepare(
      `UPDATE table_reservations
       SET reserved_for = ?,
           party_size = ?,
           seating_zone = COALESCE(?, seating_zone),
           occasion = COALESCE(?, occasion),
           special_requests = COALESCE(?, special_requests),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      nextReservedFor,
      nextPartySize,
      parsed.data.seatingZone || null,
      parsed.data.occasion !== undefined ? parsed.data.occasion.trim() : null,
      parsed.data.specialRequests !== undefined ? parsed.data.specialRequests.trim() : null,
      reservation.id
    );

    db.prepare(
      `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
       VALUES (?, ?, 'SYSTEM', ?, ?, ?, 'INFO')`
    ).run(
      `on_${crypto.randomBytes(6).toString('hex')}`,
      DEFAULT_RESTAURANT_ID,
      `Reservation Updated · ${String(reservation.customer_name)}`,
      `${nextPartySize} guests rescheduled to ${nextReservedFor}`,
      String(reservation.id)
    );

    writeEleganceAudit({
      actorUserId: req.authUser!.id,
      actorRole: 'CUSTOMER',
      action: 'CUSTOMER_RESERVATION_MODIFIED',
      targetType: 'reservation',
      targetId: String(reservation.id),
      metadata: { nextReservedFor, nextPartySize },
      req,
    });

    const modifiedRes = db.prepare(`SELECT * FROM table_reservations WHERE id = ?`).get(reservation.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'reservation.updated', {
      reservation: modifiedRes,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      title: `Reservation Updated · ${String(reservation.customer_name)}`,
    });
    res.json({ reservation: modifiedRes });
  });

  app.post('/api/elegance/customer/reviews', requireAuth, (req: EleganceAuthedRequest, res) => {
    const schema = z.object({
      dishName: z.string().min(2).max(100),
      rating: z.number().int().min(1).max(5),
      comment: z.string().min(6).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include dish name, star rating (1-5), and review comment.' });
      return;
    }

    const revId = `rev_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO reviews (id, restaurant_id, user_id, reviewer_name, dish_name, rating, food_rating, service_rating, comment, is_featured, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PUBLISHED')`
      ).run(
        revId,
        DEFAULT_RESTAURANT_ID,
        req.authUser!.id,
        req.authUser!.full_name,
        parsed.data.dishName.trim(),
        parsed.data.rating,
        parsed.data.rating,
        parsed.data.rating,
        parsed.data.comment.trim()
      );
      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'REVIEW', ?, ?, ?, ?)`
      ).run(
        `notif_${crypto.randomBytes(6).toString('hex')}`,
        DEFAULT_RESTAURANT_ID,
        `New ${parsed.data.rating}★ Guest Review`,
        `${req.authUser!.full_name} reviewed ${parsed.data.dishName.trim()}.`,
        revId,
        parsed.data.rating <= 2 ? 'WARNING' : 'INFO'
      );
    })();

    const createdRev = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(revId);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'review.updated', {
      review: createdRev,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      title: `New ${parsed.data.rating}★ Guest Review`,
    });
    res.status(201).json({ review: createdRev });
  });

  app.post('/api/elegance/customer/requests', requireAuth, (req: EleganceAuthedRequest, res) => {
    const schema = z.object({
      type: z.enum(['REQUEST', 'COMPLAINT']).default('REQUEST'),
      subject: z.string().min(3).max(120),
      message: z.string().min(6).max(500),
      orderNumber: z.string().max(40).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a subject and message.' });
      return;
    }

    const id = `creq_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO customer_requests (
          id, restaurant_id, customer_user_id, customer_name, customer_phone, type, subject, message, order_number
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        req.authUser!.id,
        req.authUser!.full_name,
        req.authUser!.phone || null,
        parsed.data.type,
        parsed.data.subject.trim(),
        parsed.data.message.trim(),
        parsed.data.orderNumber?.trim() || null
      );
      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'ORDER', ?, ?, ?, ?)`
      ).run(
        `notif_${crypto.randomBytes(6).toString('hex')}`,
        DEFAULT_RESTAURANT_ID,
        `Support Ticket: ${parsed.data.subject.trim()}`,
        `${req.authUser!.full_name} submitted a ${parsed.data.type.toLowerCase()}.`,
        id,
        parsed.data.type === 'COMPLAINT' ? 'WARNING' : 'INFO'
      );
    })();

    const createdReq = db.prepare(`SELECT * FROM customer_requests WHERE id = ?`).get(id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'customer_request.updated', {
      request: createdReq,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      title: `Support Ticket: ${parsed.data.subject.trim()}`,
    });
    res.status(201).json({ request: createdReq });
  });
}
