import type { Express } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import { buildUserProfileResponse, requireAuth, type AuthedRequest } from './authRoutes.ts';
import {
  checkManagerWorkingHours,
  hasModuleAction,
  MANAGER_MODULES,
  recordManagerAudit,
  requireManagerPermission,
  resolveEffectiveBranchIds,
  resolveEffectiveManagerPolicy,
  type ManagerAuthedRequest,
} from './permissions.ts';
import { calculateGstBreakdownPaise, hashPassword } from './security.ts';
import { disconnectUserSockets, emitAdminEvent, emitRealtimeEvent } from './socket.ts';

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildBranchInClause(branchIds: string[], col = 'branch_id'): { sql: string; params: string[] } {
  if (branchIds.length === 0) return { sql: '1 = 0', params: [] };
  const placeholders = branchIds.map(() => '?').join(', ');
  return { sql: `${col} IN (${placeholders})`, params: branchIds };
}

const MANAGER_ORDER_TRANSITIONS: Record<string, string[]> = {
  CREATED: ['ACCEPTED', 'PREPARING', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function registerManagerRoutes(app: Express): void {
  // =========================================================================
  // 0. MANAGER WORKSPACE BOOTSTRAP (Policy, Permissions, Branches, Status)
  // =========================================================================
  app.get('/api/manager/:restaurantId/workspace', requireAuth, (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = resolveEffectiveManagerPolicy(restId, req.authUser!.id);
    if (!policy) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser!.id,
        actorRole: 'UNAUTHORIZED',
        action: 'CROSS_TENANT_ACCESS_DENIED',
        targetType: 'manager_workspace',
        targetId: restId,
        result: 'DENIED',
      });
      res.status(403).json({ error: 'You do not have active Manager or Owner access for this restaurant.' });
      return;
    }

    const scheduleCheck = checkManagerWorkingHours(policy);
    if (!scheduleCheck.allowed) {
      res.status(403).json({
        error: scheduleCheck.reason,
        code: 'OUTSIDE_WORKING_HOURS',
        schedule: {
          workHoursStart: policy.workHoursStart,
          workHoursEnd: policy.workHoursEnd,
          allowedDays: policy.allowedDays,
          timezone: policy.timezone,
        },
      });
      return;
    }

    const restaurant = db
      .prepare(
        `SELECT r.id, r.name, r.slug, r.cuisine, r.logo_url, r.cover_url, r.timezone, r.status,
                s.is_open, s.online_ordering_paused, s.qr_ordering_enabled, s.pos_enabled, s.kitchen_enabled
         FROM restaurants r
         LEFT JOIN restaurant_settings s ON s.restaurant_id = r.id
         WHERE r.id = ? AND r.deleted_at IS NULL`
      )
      .get(restId) as Record<string, unknown> | undefined;

    if (!restaurant) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const branchClause = buildBranchInClause(policy.assignedBranchIds, 'id');
    const branches =
      policy.assignedBranchIds.length > 0
        ? db
            .prepare(`SELECT id, name, address, phone, is_primary, operating_status FROM branches WHERE restaurant_id = ? AND ${branchClause.sql} ORDER BY is_primary DESC, name ASC`)
            .all(restId, ...branchClause.params)
        : [];

    const allowedModules = MANAGER_MODULES.filter((mod) => hasModuleAction(policy, mod, 'view'));

    const ordBranchClause = buildBranchInClause(policy.assignedBranchIds, 'branch_id');
    const activeOrders =
      policy.assignedBranchIds.length > 0
        ? (
            db
              .prepare(
                `SELECT COUNT(*) as cnt FROM orders WHERE restaurant_id = ? AND ${ordBranchClause.sql} AND status IN ('CREATED','ACCEPTED','PREPARING','READY')`
              )
              .get(restId, ...ordBranchClause.params) as { cnt: number }
          ).cnt
        : 0;

    const openRequests =
      policy.assignedBranchIds.length > 0
        ? (
            db
              .prepare(
                `SELECT COUNT(*) as cnt FROM service_requests WHERE restaurant_id = ? AND ${ordBranchClause.sql} AND status != 'RESOLVED'`
              )
              .get(restId, ...ordBranchClause.params) as { cnt: number }
          ).cnt
        : 0;

    const delayedOrders =
      policy.assignedBranchIds.length > 0
        ? (
            db
              .prepare(
                `SELECT COUNT(*) as cnt FROM orders
                 WHERE restaurant_id = ? AND ${ordBranchClause.sql}
                   AND status IN ('CREATED','ACCEPTED','PREPARING')
                   AND (julianday('now') - julianday(created_at)) * 1440 > 20`
              )
              .get(restId, ...ordBranchClause.params) as { cnt: number }
          ).cnt
        : 0;

    const pendingTasks =
      policy.assignedBranchIds.length > 0
        ? (
            db
              .prepare(
                `SELECT COUNT(*) as cnt FROM staff_tasks WHERE restaurant_id = ? AND ${ordBranchClause.sql} AND status IN ('PENDING','IN_PROGRESS','OVERDUE')`
              )
              .get(restId, ...ordBranchClause.params) as { cnt: number }
          ).cnt
        : 0;

    const unreadNotifications = (
      db.prepare(`SELECT COUNT(*) as cnt FROM owner_notifications WHERE restaurant_id = ? AND is_read = 0`).get(restId) as { cnt: number }
    ).cnt;

    res.json({
      restaurant: {
        ...restaurant,
        liveStatus: {
          isOpen: Boolean(restaurant.is_open ?? 1),
          onlineOrderingPaused: Boolean(restaurant.online_ordering_paused ?? 0),
          qrOrderingEnabled: Boolean(restaurant.qr_ordering_enabled ?? 1),
          posEnabled: Boolean(restaurant.pos_enabled ?? 1),
          kitchenEnabled: Boolean(restaurant.kitchen_enabled ?? 1),
        },
      },
      branches,
      policy,
      allowedModules,
      counts: {
        activeOrders,
        openRequests,
        delayedOrders,
        pendingTasks,
        unreadNotifications,
      },
    });
  });

  // =========================================================================
  // 1. MANAGER OVERVIEW
  // =========================================================================
  app.get('/api/manager/:restaurantId/overview', requireAuth, requireManagerPermission('overview', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }

    const bc = buildBranchInClause(brScope.branchIds, 'branch_id');
    const bco = buildBranchInClause(brScope.branchIds, 'o.branch_id');
    const bcsr = buildBranchInClause(brScope.branchIds, 'sr.branch_id');
    const bctr = buildBranchInClause(brScope.branchIds, 'tr.branch_id');

    const orderSummary = db
      .prepare(
        `SELECT COUNT(*) as total_today,
                SUM(CASE WHEN status IN ('CREATED','ACCEPTED','PREPARING','READY') THEN 1 ELSE 0 END) as active_orders,
                SUM(CASE WHEN status = 'CREATED' THEN 1 ELSE 0 END) as pending_orders,
                SUM(CASE WHEN status = 'PREPARING' THEN 1 ELSE 0 END) as preparing_orders,
                SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) as ready_orders,
                SUM(CASE WHEN status IN ('SERVED','COMPLETED') THEN 1 ELSE 0 END) as completed_today,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_today,
                SUM(CASE WHEN status IN ('CREATED','ACCEPTED','PREPARING') AND (julianday('now') - julianday(created_at)) * 1440 > 20 THEN 1 ELSE 0 END) as delayed_orders,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as revenue_today_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN discount_paise ELSE 0 END), 0) as discounts_today_paise
         FROM orders
         WHERE restaurant_id = ? AND ${bc.sql} AND datetime(created_at) >= datetime('now', 'start of day')`
      )
      .get(restId, ...bc.params) as Record<string, number>;

    const tableSummary = db
      .prepare(
        `SELECT COUNT(*) as total_tables,
                SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) as available_tables,
                SUM(CASE WHEN status IN ('OCCUPIED','IN_SERVICE') THEN 1 ELSE 0 END) as occupied_tables,
                SUM(CASE WHEN status = 'RESERVED' THEN 1 ELSE 0 END) as reserved_tables,
                SUM(CASE WHEN status = 'CLEANING' THEN 1 ELSE 0 END) as cleaning_tables
         FROM tables
         WHERE restaurant_id = ? AND ${bc.sql}`
      )
      .get(restId, ...bc.params) as Record<string, number>;

    const reqStats = db
      .prepare(
        `SELECT SUM(CASE WHEN status != 'RESOLVED' THEN 1 ELSE 0 END) as open_requests,
                COALESCE(AVG(CASE WHEN response_seconds IS NOT NULL THEN response_seconds END), 0) as avg_response_seconds
         FROM service_requests
         WHERE restaurant_id = ? AND ${bc.sql}`
      )
      .get(restId, ...bc.params) as { open_requests: number; avg_response_seconds: number };

    const staffOnDuty = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM staff_shifts WHERE restaurant_id = ? AND ${bc.sql} AND status = 'ACTIVE'`)
        .get(restId, ...bc.params) as { cnt: number }
    ).cnt;

    const staffPresentToday = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) as cnt FROM staff_attendance
           WHERE restaurant_id = ? AND ${bc.sql} AND shift_date = date('now') AND status IN ('PRESENT','WORKING','LATE')`
        )
        .get(restId, ...bc.params) as { cnt: number }
    ).cnt;

    const reservationsToday = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM table_reservations
           WHERE restaurant_id = ? AND ${bc.sql} AND date(reserved_for) = date('now') AND status NOT IN ('CANCELLED','NO_SHOW')`
        )
        .get(restId, ...bc.params) as { cnt: number }
    ).cnt;

    const urgentOrdersRaw = hasModuleAction(policy, 'orders', 'view')
      ? (db
          .prepare(
            `SELECT o.id, o.order_number, o.source, o.status, o.is_priority, o.total_paise, o.created_at, o.assigned_station,
                    t.code as table_code, b.name as branch_name,
                    ROUND((julianday('now') - julianday(o.created_at)) * 1440) as elapsed_minutes
             FROM orders o
             JOIN tables t ON t.id = o.table_id
             JOIN branches b ON b.id = o.branch_id
             WHERE o.restaurant_id = ? AND ${bco.sql} AND o.status IN ('CREATED','ACCEPTED','PREPARING','READY')
             ORDER BY o.is_priority DESC, o.created_at ASC LIMIT 12`
          )
          .all(restId, ...bco.params) as Array<Record<string, unknown>>)
      : [];

    const urgentOrders = urgentOrdersRaw.map((o) => ({
      ...o,
      total_paise: policy.financialAccess ? o.total_paise : null,
    }));

    const recentRequests = hasModuleAction(policy, 'requests', 'view')
      ? db
          .prepare(
            `SELECT sr.*, t.code as table_code, b.name as branch_name, u.full_name as waiter_name,
                    ROUND((julianday('now') - julianday(sr.created_at)) * 1440) as waiting_minutes
             FROM service_requests sr
             JOIN tables t ON t.id = sr.table_id
             JOIN branches b ON b.id = sr.branch_id
             LEFT JOIN users u ON u.id = sr.assigned_waiter_id
             WHERE sr.restaurant_id = ? AND ${bcsr.sql} AND sr.status != 'RESOLVED'
             ORDER BY sr.created_at ASC LIMIT 10`
          )
          .all(restId, ...bcsr.params)
      : [];

    const avgPrepRow = db
      .prepare(
        `SELECT COALESCE(AVG((julianday(updated_at) - julianday(created_at)) * 1440), 0) as avg_mins
         FROM orders
         WHERE restaurant_id = ? AND ${bc.sql} AND status IN ('READY','SERVED','COMPLETED')`
      )
      .get(restId, ...bc.params) as { avg_mins: number };

    const upcomingReservations = hasModuleAction(policy, 'reservations', 'view')
      ? db
          .prepare(
            `SELECT tr.*, t.code as table_code, b.name as branch_name
             FROM table_reservations tr
             JOIN branches b ON b.id = tr.branch_id
             LEFT JOIN tables t ON t.id = tr.table_id
             WHERE tr.restaurant_id = ? AND ${bctr.sql} AND tr.status IN ('PENDING','CONFIRMED','ARRIVED','WAITLIST')
             ORDER BY tr.reserved_for ASC LIMIT 8`
          )
          .all(restId, ...bctr.params)
      : [];

    const activeStaffOnDuty = hasModuleAction(policy, 'staff', 'view') || hasModuleAction(policy, 'attendance', 'view')
      ? db
          .prepare(
            `SELECT ss.id, ss.shift_name, ss.started_at, u.id as user_id, u.full_name, rm.role, b.name as branch_name
             FROM staff_shifts ss
             JOIN users u ON u.id = ss.user_id
             JOIN branches b ON b.id = ss.branch_id
             LEFT JOIN restaurant_members rm ON rm.user_id = ss.user_id AND rm.restaurant_id = ss.restaurant_id
             WHERE ss.restaurant_id = ? AND ${buildBranchInClause(brScope.branchIds, 'ss.branch_id').sql} AND ss.status = 'ACTIVE'
             ORDER BY ss.started_at DESC LIMIT 12`
          )
          .all(restId, ...brScope.branchIds)
      : [];

    const lowStockAlerts = hasModuleAction(policy, 'inventory', 'view')
      ? db.prepare(`SELECT id, name, unit, stock_qty, reorder_level FROM ingredients WHERE restaurant_id = ? AND stock_qty <= reorder_level ORDER BY stock_qty ASC LIMIT 8`).all(restId)
      : [];

    const activeNonCancelled = Math.max(0, (orderSummary.total_today || 0) - (orderSummary.cancelled_today || 0));

    res.json({
      kpis: {
        activeOrders: orderSummary.active_orders || 0,
        pendingOrders: orderSummary.pending_orders || 0,
        preparingOrders: orderSummary.preparing_orders || 0,
        readyOrders: orderSummary.ready_orders || 0,
        completedToday: orderSummary.completed_today || 0,
        cancelledToday: orderSummary.cancelled_today || 0,
        delayedOrders: orderSummary.delayed_orders || 0,
        totalOrdersToday: orderSummary.total_today || 0,
        occupiedTables: tableSummary.occupied_tables || 0,
        availableTables: tableSummary.available_tables || 0,
        reservedTables: tableSummary.reserved_tables || 0,
        cleaningTables: tableSummary.cleaning_tables || 0,
        totalTables: tableSummary.total_tables || 0,
        openRequests: reqStats.open_requests || 0,
        avgResponseSeconds: Math.round(reqStats.avg_response_seconds || 0),
        staffOnDuty,
        staffPresentToday,
        reservationsToday,
        avgPrepMinutes: Math.round(avgPrepRow.avg_mins || 0),
        revenueTodayPaise: policy.financialAccess ? orderSummary.revenue_today_paise || 0 : null,
        discountsTodayPaise: policy.financialAccess ? orderSummary.discounts_today_paise || 0 : null,
        avgOrderValuePaise:
          policy.financialAccess && activeNonCancelled > 0
            ? Math.round((orderSummary.revenue_today_paise || 0) / activeNonCancelled)
            : policy.financialAccess
            ? 0
            : null,
      },
      urgentOrders,
      recentRequests,
      upcomingReservations,
      activeStaffOnDuty,
      lowStockAlerts,
    });
  });

  // =========================================================================
  // 2. PERMISSION-FILTERED GLOBAL SEARCH
  // =========================================================================
  app.get('/api/manager/:restaurantId/search', requireAuth, requireManagerPermission('overview', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ orders: [], tables: [], reservations: [], staff: [], inventory: [], tasks: [] });
      return;
    }
    const like = `%${q}%`;
    const bc = buildBranchInClause(policy.assignedBranchIds, 'branch_id');
    const bco = buildBranchInClause(policy.assignedBranchIds, 'o.branch_id');
    const bctr = buildBranchInClause(policy.assignedBranchIds, 'tr.branch_id');

    const orders = hasModuleAction(policy, 'orders', 'view')
      ? db
          .prepare(
            `SELECT o.id, o.order_number, o.status, t.code as table_code
             FROM orders o JOIN tables t ON t.id = o.table_id
             WHERE o.restaurant_id = ? AND ${bco.sql} AND (o.order_number LIKE ? OR t.code LIKE ?)
             ORDER BY o.created_at DESC LIMIT 6`
          )
          .all(restId, ...bco.params, like, like)
      : [];

    const tables = hasModuleAction(policy, 'tables', 'view')
      ? db
          .prepare(`SELECT id, code, status, capacity FROM tables WHERE restaurant_id = ? AND ${bc.sql} AND code LIKE ? LIMIT 6`)
          .all(restId, ...bc.params, like)
      : [];

    const reservations = hasModuleAction(policy, 'reservations', 'view')
      ? db
          .prepare(
            `SELECT tr.id, tr.customer_name, tr.customer_phone, tr.reserved_for, tr.status
             FROM table_reservations tr
             WHERE tr.restaurant_id = ? AND ${bctr.sql} AND (tr.customer_name LIKE ? OR tr.customer_phone LIKE ?)
             ORDER BY tr.reserved_for ASC LIMIT 6`
          )
          .all(restId, ...bctr.params, like, like)
      : [];

    const staff = hasModuleAction(policy, 'staff', 'view')
      ? db
          .prepare(
            `SELECT rm.id as membership_id, u.full_name, rm.role
             FROM restaurant_members rm JOIN users u ON u.id = rm.user_id
             WHERE rm.restaurant_id = ? AND rm.status != 'REMOVED' AND (u.full_name LIKE ? OR u.username LIKE ?)
             LIMIT 6`
          )
          .all(restId, like, like)
      : [];

    const inventory = hasModuleAction(policy, 'inventory', 'view')
      ? db.prepare(`SELECT id, name, stock_qty, unit FROM ingredients WHERE restaurant_id = ? AND name LIKE ? LIMIT 6`).all(restId, like)
      : [];

    const tasks = hasModuleAction(policy, 'tasks', 'view')
      ? db
          .prepare(`SELECT id, title, status, priority FROM staff_tasks WHERE restaurant_id = ? AND ${bc.sql} AND title LIKE ? LIMIT 6`)
          .all(restId, ...bc.params, like)
      : [];

    res.json({ orders, tables, reservations, staff, inventory, tasks });
  });

  // =========================================================================
  // 3. LIVE ORDERS MODULE
  // =========================================================================
  app.get('/api/manager/:restaurantId/orders', requireAuth, requireManagerPermission('orders', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const statusFilter = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status.toUpperCase() : '';
    const sourceFilter = typeof req.query.source === 'string' && ['QR', 'POS'].includes(req.query.source) ? req.query.source : '';
    const bco = buildBranchInClause(brScope.branchIds, 'o.branch_id');

    const extraSql = `${statusFilter ? ' AND o.status = ?' : ''}${sourceFilter ? ' AND o.source = ?' : ''}`;
    const params: unknown[] = [restId, ...bco.params];
    if (statusFilter) params.push(statusFilter);
    if (sourceFilter) params.push(sourceFilter);

    const rows = db
      .prepare(
        `SELECT o.*, t.code as table_code, b.name as branch_name, u.full_name as waiter_name, c.name as customer_name,
                ROUND((julianday('now') - julianday(o.created_at)) * 1440) as elapsed_minutes
         FROM orders o
         JOIN tables t ON t.id = o.table_id
         JOIN branches b ON b.id = o.branch_id
         LEFT JOIN users u ON u.id = t.assigned_waiter_id
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.restaurant_id = ? AND ${bco.sql} ${extraSql}
         ORDER BY CASE WHEN o.status IN ('CREATED','ACCEPTED','PREPARING','READY') THEN 0 ELSE 1 END,
                  o.is_priority DESC, o.created_at DESC
         LIMIT 100`
      )
      .all(...params) as Array<Record<string, unknown>>;

    const orders = rows.map((o) => ({
      ...o,
      subtotal_paise: policy.financialAccess ? o.subtotal_paise : null,
      gst_paise: policy.financialAccess ? o.gst_paise : null,
      total_paise: policy.financialAccess ? o.total_paise : null,
      items: db.prepare(`SELECT id, name, quantity, variant, spice_level, instructions FROM order_items WHERE order_id = ?`).all(o.id),
    }));

    res.json({ orders });
  });

  app.patch('/api/manager/:restaurantId/orders/:orderId', requireAuth, requireManagerPermission('orders', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const order = db.prepare(`SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`).get(req.params.orderId, restId) as
      | Record<string, unknown>
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!policy.assignedBranchIds.includes(String(order.branch_id))) {
      res.status(403).json({ error: 'Branch access denied for this order.' });
      return;
    }

    const { status, reason, isPriority, assignedStation } = req.body || {};

    if (typeof isPriority === 'boolean') {
      db.prepare(`UPDATE orders SET is_priority = ?, updated_at = datetime('now') WHERE id = ?`).run(isPriority ? 1 : 0, order.id);
      emitRealtimeEvent(restId, `rest:${restId}:kitchen`, 'order.priority.changed', { orderId: order.id, isPriority });
    }

    if (typeof assignedStation === 'string') {
      db.prepare(`UPDATE orders SET assigned_station = ?, updated_at = datetime('now') WHERE id = ?`).run(assignedStation.trim() || null, order.id);
      emitRealtimeEvent(restId, `rest:${restId}:kitchen`, 'kitchen.updated', { orderId: order.id, assignedStation });
    }

    if (status) {
      const nextStatus = String(status).toUpperCase();
      const currentStatus = String(order.status);
      const allowed = MANAGER_ORDER_TRANSITIONS[currentStatus] || [];
      if (!allowed.includes(nextStatus)) {
        res.status(400).json({ error: `Invalid transition from ${currentStatus} to ${nextStatus}.` });
        return;
      }
      if (nextStatus === 'CANCELLED') {
        if (!hasModuleAction(policy, 'orders', 'delete') && !hasModuleAction(policy, 'orders', 'approve')) {
          res.status(403).json({ error: 'Order cancellation permission is restricted by the Restaurant Owner.' });
          return;
        }
        if (!reason || String(reason).trim().length < 3) {
          res.status(400).json({ error: 'Cancellation reason (min 3 characters) is required.' });
          return;
        }
      }
      db.transaction(() => {
        db.prepare(`UPDATE orders SET status = ?, rejection_reason = COALESCE(?, rejection_reason), updated_at = datetime('now') WHERE id = ?`).run(
          nextStatus,
          nextStatus === 'CANCELLED' ? String(reason).trim() : null,
          order.id
        );
        db.prepare(
          `INSERT INTO order_status_history (id, restaurant_id, order_id, from_status, to_status, actor_user_id, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(`osh_${crypto.randomBytes(6).toString('hex')}`, restId, order.id, currentStatus, nextStatus, req.authUser!.id, reason || null);
      })();
      emitRealtimeEvent(restId, `rest:${restId}:all`, 'order.updated', { id: order.id, status: nextStatus });
      emitRealtimeEvent(restId, `rest:${restId}:kitchen`, 'order.updated', { id: order.id, status: nextStatus });
      emitRealtimeEvent(restId, `rest:${restId}:waiter`, 'order.updated', { id: order.id, status: nextStatus });
    }

    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'MANAGER_ORDER_UPDATED',
      targetType: 'order',
      targetId: String(order.id),
      metadata: { status, isPriority, assignedStation },
    });

    res.json({ ok: true });
  });

  // =========================================================================
  // 4. FLOOR & TABLE MANAGEMENT
  // =========================================================================
  app.get('/api/manager/:restaurantId/tables', requireAuth, requireManagerPermission('tables', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bc = buildBranchInClause(brScope.branchIds, 'branch_id');
    const bct = buildBranchInClause(brScope.branchIds, 't.branch_id');

    const floors = db.prepare(`SELECT * FROM floors WHERE restaurant_id = ? AND ${bc.sql} ORDER BY sort_order ASC`).all(restId, ...bc.params);
    const tablesRaw = db
      .prepare(
        `SELECT t.*, f.name as floor_name, b.name as branch_name, u.full_name as waiter_name,
                (SELECT o.order_number FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED','CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as active_order_number,
                (SELECT o.status FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED','CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as active_order_status,
                (SELECT o.created_at FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED','CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as occupied_since,
                (SELECT COUNT(*) FROM table_sessions ts WHERE ts.table_id = t.id AND ts.status = 'ACTIVE') as active_sessions_count
         FROM tables t
         JOIN floors f ON f.id = t.floor_id
         JOIN branches b ON b.id = t.branch_id
         LEFT JOIN users u ON u.id = t.assigned_waiter_id
         WHERE t.restaurant_id = ? AND ${bct.sql}
         ORDER BY f.sort_order ASC, t.code ASC`
      )
      .all(restId, ...bct.params);

    res.json({ floors, tables: tablesRaw });
  });

  app.patch('/api/manager/:restaurantId/tables/:tableId', requireAuth, requireManagerPermission('tables', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const table = db.prepare(`SELECT * FROM tables WHERE id = ? AND restaurant_id = ?`).get(req.params.tableId, restId) as
      | Record<string, unknown>
      | undefined;

    if (!table) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    if (!policy.assignedBranchIds.includes(String(table.branch_id))) {
      res.status(403).json({ error: 'Branch access denied for this table.' });
      return;
    }

    const schema = z.object({
      status: z.enum(['AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING']).optional(),
      assignedWaiterId: z.string().nullable().optional(),
      guestCount: z.number().int().min(0).max(40).optional(),
      closeSession: z.boolean().optional(),
      transferToTableId: z.string().optional(),
      mergeWithTableId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid table action.' });
      return;
    }
    const d = parsed.data;

    if (d.transferToTableId) {
      if (!hasModuleAction(policy, 'tables', 'manage') && !hasModuleAction(policy, 'tables', 'edit')) {
        res.status(403).json({ error: 'Table transfer requires manage permission.' });
        return;
      }
      const target = db.prepare(`SELECT * FROM tables WHERE id = ? AND restaurant_id = ?`).get(d.transferToTableId, restId) as
        | Record<string, unknown>
        | undefined;
      if (!target || !policy.assignedBranchIds.includes(String(target.branch_id))) {
        res.status(403).json({ error: 'Target table is outside your assigned branch.' });
        return;
      }
      db.transaction(() => {
        db.prepare(`UPDATE orders SET table_id = ?, updated_at = datetime('now') WHERE restaurant_id = ? AND table_id = ? AND status NOT IN ('COMPLETED','CANCELLED')`).run(
          target.id,
          restId,
          table.id
        );
        db.prepare(`UPDATE table_sessions SET table_id = ?, updated_at = datetime('now') WHERE restaurant_id = ? AND table_id = ? AND status = 'ACTIVE'`).run(
          target.id,
          restId,
          table.id
        );
        db.prepare(`UPDATE tables SET status = 'OCCUPIED' WHERE id = ?`).run(target.id);
        db.prepare(`UPDATE tables SET status = 'CLEANING', guest_count = 0 WHERE id = ?`).run(table.id);
      })();
      emitRealtimeEvent(restId, `rest:${restId}:floor`, 'table.status.changed', { tableId: table.id, targetTableId: target.id });
      res.json({ ok: true });
      return;
    }

    if (d.assignedWaiterId) {
      const waiterMember = db
        .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
        .get(restId, d.assignedWaiterId);
      if (!waiterMember) {
        res.status(400).json({ error: 'Assigned waiter does not belong to this restaurant.' });
        return;
      }
    }

    db.transaction(() => {
      if (d.status) {
        db.prepare(`UPDATE tables SET status = ? WHERE id = ?`).run(d.status, table.id);
      }
      if (d.assignedWaiterId !== undefined) {
        db.prepare(`UPDATE tables SET assigned_waiter_id = ? WHERE id = ?`).run(d.assignedWaiterId, table.id);
      }
      if (d.guestCount !== undefined) {
        db.prepare(`UPDATE tables SET guest_count = ? WHERE id = ?`).run(d.guestCount, table.id);
      }
      if (d.mergeWithTableId !== undefined) {
        db.prepare(`UPDATE tables SET merged_with_table_id = ? WHERE id = ?`).run(d.mergeWithTableId, table.id);
      }
      if (d.closeSession) {
        db.prepare(`UPDATE table_sessions SET status = 'CLOSED', updated_at = datetime('now') WHERE restaurant_id = ? AND table_id = ? AND status = 'ACTIVE'`).run(
          restId,
          table.id
        );
        db.prepare(`UPDATE tables SET status = 'AVAILABLE', guest_count = 0, merged_with_table_id = NULL WHERE id = ?`).run(table.id);
      }
    })();

    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'TABLE_OPERATIONS_UPDATED',
      targetType: 'table',
      targetId: String(table.id),
      metadata: d,
    });
    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'table.status.changed', { tableId: table.id, status: d.status });
    res.json({ ok: true });
  });

  // =========================================================================
  // 5. RESERVATIONS (With Duplicate/Conflict Validation)
  // =========================================================================
  app.get('/api/manager/:restaurantId/reservations', requireAuth, requireManagerPermission('reservations', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bctr = buildBranchInClause(brScope.branchIds, 'tr.branch_id');
    const reservations = db
      .prepare(
        `SELECT tr.*, t.code as table_code, t.capacity as table_capacity, b.name as branch_name
         FROM table_reservations tr
         JOIN branches b ON b.id = tr.branch_id
         LEFT JOIN tables t ON t.id = tr.table_id
         WHERE tr.restaurant_id = ? AND ${bctr.sql}
         ORDER BY tr.reserved_for ASC, tr.created_at DESC LIMIT 120`
      )
      .all(restId, ...bctr.params);

    res.json({ reservations });
  });

  app.post('/api/manager/:restaurantId/reservations', requireAuth, requireManagerPermission('reservations', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const schema = z.object({
      branchId: z.string().min(2),
      tableId: z.string().optional().nullable(),
      customerName: z.string().min(2).max(80),
      customerPhone: z.string().min(8).max(20),
      partySize: z.number().int().min(1).max(40),
      reservedFor: z.string().min(8),
      durationMinutes: z.number().int().min(30).max(360).default(90),
      status: z.enum(['PENDING', 'CONFIRMED', 'WAITLIST']).default('CONFIRMED'),
      specialRequests: z.string().max(300).optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation details.' });
      return;
    }
    const d = parsed.data;
    if (!policy.assignedBranchIds.includes(d.branchId)) {
      res.status(403).json({ error: 'Cannot create reservation outside your assigned branches.' });
      return;
    }

    if (d.tableId) {
      const tbl = db.prepare(`SELECT id, capacity FROM tables WHERE id = ? AND branch_id = ? AND restaurant_id = ?`).get(d.tableId, d.branchId, restId) as
        | { id: string; capacity: number }
        | undefined;
      if (!tbl) {
        res.status(404).json({ error: 'Selected table not found in this branch.' });
        return;
      }
      // Prevent double booking on the same table within 90-minute overlap window
      const conflict = db
        .prepare(
          `SELECT id, customer_name, reserved_for FROM table_reservations
           WHERE restaurant_id = ? AND table_id = ? AND status IN ('PENDING','CONFIRMED','ARRIVED','SEATED')
             AND ABS((julianday(reserved_for) - julianday(?)) * 1440) < 90`
        )
        .get(restId, d.tableId, d.reservedFor) as { id: string; customer_name: string; reserved_for: string } | undefined;

      if (conflict) {
        res.status(409).json({
          error: `Table conflict: ${conflict.customer_name} already has an active reservation around ${conflict.reserved_for}.`,
        });
        return;
      }
    }

    const id = `res_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO table_reservations (id, restaurant_id, branch_id, table_id, customer_name, customer_phone, party_size, reserved_for, status, notes, special_requests, duration_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      restId,
      d.branchId,
      d.tableId || null,
      d.customerName.trim(),
      d.customerPhone.trim(),
      d.partySize,
      d.reservedFor,
      d.status,
      d.notes || null,
      d.specialRequests || null,
      d.durationMinutes
    );

    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'RESERVATION_CREATED',
      targetType: 'reservation',
      targetId: id,
    });
    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'reservation.updated', { id, status: d.status });
    res.status(201).json({ id });
  });

  app.patch('/api/manager/:restaurantId/reservations/:resId', requireAuth, requireManagerPermission('reservations', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const existing = db.prepare(`SELECT * FROM table_reservations WHERE id = ? AND restaurant_id = ?`).get(req.params.resId, restId) as
      | Record<string, unknown>
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    if (!policy.assignedBranchIds.includes(String(existing.branch_id))) {
      res.status(403).json({ error: 'Branch access denied for this reservation.' });
      return;
    }

    const schema = z.object({
      status: z.enum(['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
      tableId: z.string().nullable().optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reservation update.' });
      return;
    }
    const d = parsed.data;
    const targetTableId = d.tableId !== undefined ? d.tableId : (existing.table_id as string | null);

    if (d.tableId && ['PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED'].includes(d.status || String(existing.status))) {
      const conflict = db
        .prepare(
          `SELECT id, customer_name FROM table_reservations
           WHERE restaurant_id = ? AND table_id = ? AND id != ? AND status IN ('PENDING','CONFIRMED','ARRIVED','SEATED')
             AND ABS((julianday(reserved_for) - julianday(?)) * 1440) < 90`
        )
        .get(restId, d.tableId, existing.id, existing.reserved_for) as { id: string; customer_name: string } | undefined;
      if (conflict) {
        res.status(409).json({ error: `Selected table overlaps with ${conflict.customer_name}'s reservation.` });
        return;
      }
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE table_reservations SET
           status = COALESCE(?, status),
           table_id = ?,
           notes = COALESCE(?, notes),
           updated_at = datetime('now')
         WHERE id = ?`
      ).run(d.status ?? null, targetTableId, d.notes ?? null, existing.id);

      if (targetTableId && d.status === 'SEATED') {
        db.prepare(`UPDATE tables SET status = 'OCCUPIED', guest_count = ? WHERE id = ? AND restaurant_id = ?`).run(
          Number(existing.party_size || 2),
          targetTableId,
          restId
        );
      } else if (targetTableId && d.status === 'CONFIRMED') {
        db.prepare(`UPDATE tables SET status = 'RESERVED' WHERE id = ? AND restaurant_id = ? AND status = 'AVAILABLE'`).run(targetTableId, restId);
      } else if (targetTableId && ['CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(d.status || '')) {
        db.prepare(`UPDATE tables SET status = 'AVAILABLE' WHERE id = ? AND restaurant_id = ? AND status = 'RESERVED'`).run(targetTableId, restId);
      }
    })();

    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'reservation.updated', { id: existing.id, status: d.status });
    res.json({ ok: true });
  });

  app.delete('/api/manager/:restaurantId/reservations/:resId', requireAuth, requireManagerPermission('reservations', 'delete'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const existing = db.prepare(`SELECT branch_id FROM table_reservations WHERE id = ? AND restaurant_id = ?`).get(req.params.resId, restId) as
      | { branch_id: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(existing.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    db.prepare(`DELETE FROM table_reservations WHERE id = ? AND restaurant_id = ?`).run(req.params.resId, restId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 6. CUSTOMER REQUESTS & WAITER MANAGEMENT & SERVICE PERFORMANCE
  // =========================================================================
  app.get('/api/manager/:restaurantId/requests', requireAuth, requireManagerPermission('requests', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const brScope = resolveEffectiveBranchIds(req.managerPolicy!, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bcsr = buildBranchInClause(brScope.branchIds, 'sr.branch_id');
    const requests = db
      .prepare(
        `SELECT sr.*, t.code as table_code, b.name as branch_name, u.full_name as waiter_name,
                ROUND((julianday('now') - julianday(sr.created_at)) * 1440) as waiting_minutes
         FROM service_requests sr
         JOIN tables t ON t.id = sr.table_id
         JOIN branches b ON b.id = sr.branch_id
         LEFT JOIN users u ON u.id = sr.assigned_waiter_id
         WHERE sr.restaurant_id = ? AND ${bcsr.sql}
         ORDER BY CASE WHEN sr.status != 'RESOLVED' THEN 0 ELSE 1 END, sr.created_at DESC
         LIMIT 100`
      )
      .all(restId, ...bcsr.params);
    res.json({ requests });
  });

  app.patch('/api/manager/:restaurantId/requests/:reqId', requireAuth, requireManagerPermission('requests', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const sr = db.prepare(`SELECT * FROM service_requests WHERE id = ? AND restaurant_id = ?`).get(req.params.reqId, restId) as
      | Record<string, unknown>
      | undefined;
    if (!sr) {
      res.status(404).json({ error: 'Service request not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(String(sr.branch_id))) {
      res.status(403).json({ error: 'Branch access denied for this request.' });
      return;
    }

    const { status, assignedWaiterId } = req.body || {};
    if (assignedWaiterId) {
      const validWaiter = db
        .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
        .get(restId, assignedWaiterId);
      if (!validWaiter) {
        res.status(400).json({ error: 'Waiter does not belong to this restaurant.' });
        return;
      }
    }

    const nextStatus = status ? String(status).toUpperCase() : String(sr.status);
    if (!['OPEN', 'ACKNOWLEDGED', 'RESOLVED'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid request status.' });
      return;
    }

    db.prepare(
      `UPDATE service_requests SET
         status = ?,
         assigned_waiter_id = COALESCE(?, assigned_waiter_id),
         acknowledged_at = CASE WHEN ? = 'ACKNOWLEDGED' AND acknowledged_at IS NULL THEN datetime('now') ELSE acknowledged_at END,
         resolved_at = CASE WHEN ? = 'RESOLVED' THEN datetime('now') ELSE resolved_at END,
         response_seconds = CASE WHEN ? = 'RESOLVED' THEN MAX(1, CAST(ROUND((julianday('now') - julianday(created_at)) * 86400) AS INTEGER)) ELSE response_seconds END
       WHERE id = ?`
    ).run(nextStatus, assignedWaiterId ?? null, nextStatus, nextStatus, nextStatus, sr.id);

    emitRealtimeEvent(restId, `rest:${restId}:waiter`, 'service_request.updated', { id: sr.id, status: nextStatus });
    res.json({ ok: true });
  });

  app.get('/api/manager/:restaurantId/waiters', requireAuth, requireManagerPermission('waiters', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const waiters = db
      .prepare(
        `SELECT rm.id as membership_id, rm.branch_ids_json, rm.role, u.id as user_id, u.full_name, u.phone,
                (SELECT COUNT(*) FROM tables t WHERE t.restaurant_id = rm.restaurant_id AND t.assigned_waiter_id = u.id) as assigned_tables_count,
                (SELECT GROUP_CONCAT(t.code, ', ') FROM tables t WHERE t.restaurant_id = rm.restaurant_id AND t.assigned_waiter_id = u.id) as assigned_table_codes,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.restaurant_id = rm.restaurant_id AND sr.assigned_waiter_id = u.id AND sr.status != 'RESOLVED') as active_requests_count,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.restaurant_id = rm.restaurant_id AND sr.assigned_waiter_id = u.id AND sr.status = 'RESOLVED') as resolved_requests_count,
                (SELECT COALESCE(AVG(sr.response_seconds), 0) FROM service_requests sr WHERE sr.restaurant_id = rm.restaurant_id AND sr.assigned_waiter_id = u.id AND sr.response_seconds IS NOT NULL) as avg_response_seconds,
                (SELECT ss.status FROM staff_shifts ss WHERE ss.restaurant_id = rm.restaurant_id AND ss.user_id = u.id AND ss.status = 'ACTIVE' LIMIT 1) as shift_status
         FROM restaurant_members rm
         JOIN users u ON u.id = rm.user_id
         WHERE rm.restaurant_id = ? AND rm.role IN ('WAITER','MANAGER') AND rm.status = 'ACTIVE'
         ORDER BY rm.role DESC, u.full_name ASC`
      )
      .all(restId);
    res.json({ waiters });
  });

  app.get('/api/manager/:restaurantId/service-perf', requireAuth, requireManagerPermission('service-perf', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const brScope = resolveEffectiveBranchIds(req.managerPolicy!, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bc = buildBranchInClause(brScope.branchIds, 'branch_id');
    const bco = buildBranchInClause(brScope.branchIds, 'o.branch_id');

    const orderPerf = db
      .prepare(
        `SELECT COUNT(*) as total_orders,
                SUM(CASE WHEN status IN ('SERVED','COMPLETED') THEN 1 ELSE 0 END) as served_orders,
                SUM(CASE WHEN status IN ('CREATED','ACCEPTED','PREPARING') AND (julianday('now') - julianday(created_at)) * 1440 > 20 THEN 1 ELSE 0 END) as delayed_orders,
                COALESCE(AVG(CASE WHEN status IN ('READY','SERVED','COMPLETED') THEN (julianday(updated_at) - julianday(created_at)) * 1440 END), 0) as avg_prep_minutes
         FROM orders
         WHERE restaurant_id = ? AND ${bc.sql}`
      )
      .get(restId, ...bc.params) as Record<string, number>;

    const reqPerf = db
      .prepare(
        `SELECT COUNT(*) as total_requests,
                SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) as resolved_requests,
                COALESCE(AVG(response_seconds), 0) as avg_response_seconds
         FROM service_requests
         WHERE restaurant_id = ? AND ${bc.sql}`
      )
      .get(restId, ...bc.params) as Record<string, number>;

    const reviewAgg = db
      .prepare(
        `SELECT COALESCE(AVG(r.rating), 0) as avg_rating,
                COALESCE(AVG(r.food_rating), 0) as avg_food_rating,
                COALESCE(AVG(r.service_rating), 0) as avg_service_rating,
                COUNT(r.id) as review_count
         FROM reviews r
         LEFT JOIN orders o ON o.id = r.order_id
         WHERE r.restaurant_id = ? AND (r.order_id IS NULL OR ${bco.sql})`
      )
      .get(restId, ...bco.params) as Record<string, number>;

    const recentReviews = db
      .prepare(
        `SELECT r.id, r.rating, r.food_rating, r.service_rating, r.comment, r.created_at, c.name as customer_name
         FROM reviews r LEFT JOIN customers c ON c.id = r.customer_id
         WHERE r.restaurant_id = ?
         ORDER BY r.created_at DESC LIMIT 12`
      )
      .all(restId);

    res.json({
      metrics: {
        totalOrders: orderPerf.total_orders || 0,
        servedOrders: orderPerf.served_orders || 0,
        delayedOrders: orderPerf.delayed_orders || 0,
        avgPrepMinutes: Math.round(orderPerf.avg_prep_minutes || 0),
        totalRequests: reqPerf.total_requests || 0,
        resolvedRequests: reqPerf.resolved_requests || 0,
        avgResponseSeconds: Math.round(reqPerf.avg_response_seconds || 0),
        avgRating: Number((reviewAgg.avg_rating || 0).toFixed(1)),
        avgFoodRating: Number((reviewAgg.avg_food_rating || 0).toFixed(1)),
        avgServiceRating: Number((reviewAgg.avg_service_rating || 0).toFixed(1)),
        reviewCount: reviewAgg.review_count || 0,
      },
      recentReviews,
    });
  });

  // =========================================================================
  // 7. KITCHEN MONITORING
  // =========================================================================
  app.get('/api/manager/:restaurantId/kitchen', requireAuth, requireManagerPermission('kitchen', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const brScope = resolveEffectiveBranchIds(req.managerPolicy!, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bco = buildBranchInClause(brScope.branchIds, 'o.branch_id');
    const stations = db.prepare(`SELECT * FROM kitchen_stations WHERE restaurant_id = ? ORDER BY name ASC`).all(restId);
    const ticketsRaw = db
      .prepare(
        `SELECT o.id, o.order_number, o.status, o.is_priority, o.assigned_station, o.notes, o.created_at, o.updated_at,
                t.code as table_code, b.name as branch_name,
                ROUND((julianday('now') - julianday(o.created_at)) * 1440) as elapsed_minutes
         FROM orders o
         JOIN tables t ON t.id = o.table_id
         JOIN branches b ON b.id = o.branch_id
         WHERE o.restaurant_id = ? AND ${bco.sql} AND o.status IN ('CREATED','ACCEPTED','PREPARING','READY')
         ORDER BY o.is_priority DESC, o.created_at ASC`
      )
      .all(restId, ...bco.params) as Array<Record<string, unknown>>;

    const tickets = ticketsRaw.map((t) => ({
      ...t,
      items: db.prepare(`SELECT id, name, quantity, variant, spice_level, instructions FROM order_items WHERE order_id = ?`).all(t.id),
    }));

    const outOfStockItems = db
      .prepare(`SELECT id, name, prep_minutes FROM menu_items WHERE restaurant_id = ? AND is_available = 0`)
      .all(restId);

    res.json({ stations, tickets, outOfStockItems });
  });

  // =========================================================================
  // 8. TEAM MANAGEMENT (STAFF, ATTENDANCE, PERFORMANCE, TASKS)
  // =========================================================================
  app.get('/api/manager/:restaurantId/staff', requireAuth, requireManagerPermission('staff', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const members = db
      .prepare(
        `SELECT rm.id as membership_id, rm.role, rm.branch_ids_json, rm.status, rm.created_at,
                u.id as user_id, u.full_name, u.phone, u.username, u.email, u.last_login_at
         FROM restaurant_members rm
         JOIN users u ON u.id = rm.user_id
         WHERE rm.restaurant_id = ? AND rm.status != 'REMOVED' AND rm.role != 'OWNER'
         ORDER BY rm.created_at DESC`
      )
      .all(restId) as Array<Record<string, unknown>>;

    // Scope staff visible to assigned branches (or multi-branch)
    const allowedBranches = new Set(req.managerPolicy!.assignedBranchIds);
    const filtered = req.managerPolicy!.isOwner
      ? members
      : members.filter((m) => {
          try {
            const bIds = JSON.parse(String(m.branch_ids_json || '[]')) as string[];
            return bIds.length === 0 || bIds.some((b) => allowedBranches.has(b));
          } catch {
            return true;
          }
        });

    res.json({ staff: filtered });
  });

  app.post('/api/manager/:restaurantId/staff', requireAuth, requireManagerPermission('staff', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    if (!policy.isOwner && !policy.canCreateStaff) {
      res.status(403).json({ error: 'Staff creation is disabled by the Restaurant Owner.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().min(2).max(80),
      role: z.enum(['KITCHEN', 'WAITER', 'POS']), // Managers can NEVER create OWNER or MANAGER
      username: z.string().min(3).max(40).optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      tempPassword: z.string().min(8).max(64),
      branchIds: z.array(z.string()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Managers can only add Kitchen, Waiter, or POS staff.' });
      return;
    }
    const d = parsed.data;
    if (!d.username && !d.email) {
      res.status(400).json({ error: 'Provide either a username or email for staff sign-in.' });
      return;
    }

    const requestedBranches = d.branchIds.length > 0 ? d.branchIds : [policy.assignedBranchIds[0]].filter(Boolean);
    if (requestedBranches.some((bid) => !policy.assignedBranchIds.includes(bid))) {
      res.status(403).json({ error: 'Cannot assign staff to branches outside your assigned scope.' });
      return;
    }

    const sub = db
      .prepare(`SELECT sp.max_staff FROM subscriptions s JOIN subscription_plans sp ON sp.code = s.plan_code WHERE s.restaurant_id = ?`)
      .get(restId) as { max_staff: number } | undefined;
    const activeCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = ? AND status = 'ACTIVE'`).get(restId) as { cnt: number }
    ).cnt;
    if (sub && activeCount >= sub.max_staff) {
      res.status(403).json({ error: `Subscription plan limit of ${sub.max_staff} active staff reached.` });
      return;
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const membershipId = `mem_${crypto.randomBytes(8).toString('hex')}`;
    try {
      db.transaction(() => {
        db.prepare(
          `INSERT INTO users (id, clerk_user_id, email, phone, username, full_name, password_hash, must_change_password)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
        ).run(
          userId,
          `user_staff_${crypto.randomBytes(6).toString('hex')}`,
          d.email ? d.email.toLowerCase().trim() : null,
          d.phone || null,
          d.username ? d.username.toLowerCase().trim() : null,
          d.fullName.trim(),
          hashPassword(d.tempPassword)
        );
        db.prepare(
          `INSERT INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
           VALUES (?, ?, ?, ?, ?, 'ACTIVE')`
        ).run(membershipId, restId, userId, d.role, JSON.stringify(requestedBranches));
      })();
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser!.id,
        actorRole: policy.role,
        action: 'MANAGER_CREATED_STAFF',
        targetType: 'member',
        targetId: userId,
        metadata: { role: d.role, branchIds: requestedBranches },
      });
      emitRealtimeEvent(restId, `rest:${restId}:all`, 'staff.updated', { userId, role: d.role });
    } catch {
      res.status(409).json({ error: 'A user with that email, username, or phone already exists.' });
      return;
    }

    res.status(201).json({ membershipId, userId, role: d.role });
  });

  app.patch('/api/manager/:restaurantId/staff/:membershipId', requireAuth, requireManagerPermission('staff', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    if (!policy.isOwner && !policy.canEditStaff) {
      res.status(403).json({ error: 'Staff editing is disabled by the Restaurant Owner.' });
      return;
    }
    const member = db
      .prepare(`SELECT id, user_id, role FROM restaurant_members WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.membershipId, restId) as { id: string; user_id: string; role: string } | undefined;
    if (!member) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (!['KITCHEN', 'WAITER', 'POS'].includes(member.role)) {
      res.status(403).json({ error: 'Managers cannot modify Owner or Manager accounts.' });
      return;
    }

    const schema = z.object({
      status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
      role: z.enum(['KITCHEN', 'WAITER', 'POS']).optional(),
      branchIds: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff update fields.' });
      return;
    }
    const d = parsed.data;
    if (d.branchIds && d.branchIds.some((bid) => !policy.assignedBranchIds.includes(bid))) {
      res.status(403).json({ error: 'Cannot assign branches outside your scope.' });
      return;
    }

    db.prepare(
      `UPDATE restaurant_members SET
         status = COALESCE(?, status),
         role = COALESCE(?, role),
         branch_ids_json = COALESCE(?, branch_ids_json)
       WHERE id = ? AND restaurant_id = ?`
    ).run(d.status ?? null, d.role ?? null, d.branchIds ? JSON.stringify(d.branchIds) : null, member.id, restId);

    if (d.status === 'SUSPENDED') {
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(member.user_id);
      disconnectUserSockets(member.user_id);
    }
    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'MANAGER_UPDATED_STAFF',
      targetType: 'member',
      targetId: member.user_id,
      metadata: d,
    });
    res.json({ ok: true });
  });

  app.get('/api/manager/:restaurantId/attendance', requireAuth, requireManagerPermission('attendance', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const brScope = resolveEffectiveBranchIds(req.managerPolicy!, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bcsa = buildBranchInClause(brScope.branchIds, 'sa.branch_id');
    const bcss = buildBranchInClause(brScope.branchIds, 'ss.branch_id');

    const attendance = db
      .prepare(
        `SELECT sa.*, u.full_name, rm.role, b.name as branch_name
         FROM staff_attendance sa
         JOIN users u ON u.id = sa.user_id
         JOIN branches b ON b.id = sa.branch_id
         LEFT JOIN restaurant_members rm ON rm.user_id = sa.user_id AND rm.restaurant_id = sa.restaurant_id
         WHERE sa.restaurant_id = ? AND ${bcsa.sql}
         ORDER BY sa.shift_date DESC, sa.created_at DESC LIMIT 80`
      )
      .all(restId, ...bcsa.params);

    const shifts = db
      .prepare(
        `SELECT ss.*, u.full_name, rm.role, b.name as branch_name
         FROM staff_shifts ss
         JOIN users u ON u.id = ss.user_id
         JOIN branches b ON b.id = ss.branch_id
         LEFT JOIN restaurant_members rm ON rm.user_id = ss.user_id AND rm.restaurant_id = ss.restaurant_id
         WHERE ss.restaurant_id = ? AND ${bcss.sql}
         ORDER BY ss.started_at DESC LIMIT 60`
      )
      .all(restId, ...bcss.params);

    res.json({ attendance, shifts });
  });

  app.post('/api/manager/:restaurantId/attendance', requireAuth, requireManagerPermission('attendance', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      userId: z.string().min(2),
      branchId: z.string().min(2),
      shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      status: z.enum(['PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'WORKING']),
      breakMinutes: z.number().int().min(0).max(240).default(0),
      notes: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance payload.' });
      return;
    }
    const d = parsed.data;
    if (!req.managerPolicy!.assignedBranchIds.includes(d.branchId)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    const validStaff = db
      .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
      .get(restId, d.userId);
    if (!validStaff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    const id = `att_${crypto.randomBytes(6).toString('hex')}`;
    const checkIn = ['PRESENT', 'WORKING', 'LATE'].includes(d.status) ? new Date().toISOString() : null;
    db.prepare(
      `INSERT INTO staff_attendance (id, restaurant_id, branch_id, user_id, shift_date, status, check_in_at, break_minutes, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, restId, d.branchId, d.userId, d.shiftDate, d.status, checkIn, d.breakMinutes, d.notes || null);
    res.status(201).json({ id });
  });

  app.patch('/api/manager/:restaurantId/attendance/:attId', requireAuth, requireManagerPermission('attendance', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const row = db.prepare(`SELECT branch_id FROM staff_attendance WHERE id = ? AND restaurant_id = ?`).get(req.params.attId, restId) as
      | { branch_id: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(row.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    const { status, checkOutNow, breakMinutes, correctionNote } = req.body || {};
    db.prepare(
      `UPDATE staff_attendance SET
         status = COALESCE(?, status),
         check_out_at = CASE WHEN ? = 1 THEN datetime('now') ELSE check_out_at END,
         break_minutes = COALESCE(?, break_minutes),
         correction_note = COALESCE(?, correction_note),
         corrected_by_user_id = ?
       WHERE id = ?`
    ).run(status || null, checkOutNow ? 1 : 0, typeof breakMinutes === 'number' ? breakMinutes : null, correctionNote || null, req.authUser!.id, req.params.attId);
    res.json({ ok: true });
  });

  app.post('/api/manager/:restaurantId/shifts', requireAuth, requireManagerPermission('attendance', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({ userId: z.string().min(2), branchId: z.string().min(2), shiftName: z.string().min(2).max(60) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Staff member, branch, and shift name required.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(parsed.data.branchId)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    const id = `shf_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO staff_shifts (id, restaurant_id, branch_id, user_id, shift_name, status) VALUES (?, ?, ?, ?, ?, 'ACTIVE')`).run(
      id,
      restId,
      parsed.data.branchId,
      parsed.data.userId,
      parsed.data.shiftName.trim()
    );
    res.status(201).json({ id });
  });

  app.patch('/api/manager/:restaurantId/shifts/:shiftId/end', requireAuth, requireManagerPermission('attendance', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const shift = db.prepare(`SELECT branch_id FROM staff_shifts WHERE id = ? AND restaurant_id = ?`).get(req.params.shiftId, restId) as
      | { branch_id: string }
      | undefined;
    if (!shift) {
      res.status(404).json({ error: 'Shift not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(shift.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    db.prepare(`UPDATE staff_shifts SET status = 'ENDED', ended_at = datetime('now') WHERE id = ?`).run(req.params.shiftId);
    res.json({ ok: true });
  });

  app.get('/api/manager/:restaurantId/staff-perf', requireAuth, requireManagerPermission('staff-perf', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const metrics = db
      .prepare(
        `SELECT u.id as user_id, u.full_name, rm.role,
                (SELECT COUNT(*) FROM service_requests sr WHERE sr.restaurant_id = rm.restaurant_id AND sr.assigned_waiter_id = u.id AND sr.status = 'RESOLVED') as requests_resolved,
                (SELECT COALESCE(AVG(sr.response_seconds), 0) FROM service_requests sr WHERE sr.restaurant_id = rm.restaurant_id AND sr.assigned_waiter_id = u.id AND sr.response_seconds IS NOT NULL) as avg_response_seconds,
                (SELECT COUNT(*) FROM staff_tasks st WHERE st.restaurant_id = rm.restaurant_id AND st.assigned_to_user_id = u.id AND st.status = 'COMPLETED') as tasks_completed,
                (SELECT COUNT(*) FROM staff_tasks st WHERE st.restaurant_id = rm.restaurant_id AND st.assigned_to_user_id = u.id AND st.status IN ('PENDING','IN_PROGRESS','OVERDUE')) as tasks_open,
                (SELECT COUNT(*) FROM staff_attendance sa WHERE sa.restaurant_id = rm.restaurant_id AND sa.user_id = u.id AND sa.status IN ('PRESENT','WORKING','LATE')) as attendance_days
         FROM restaurant_members rm
         JOIN users u ON u.id = rm.user_id
         WHERE rm.restaurant_id = ? AND rm.status = 'ACTIVE' AND rm.role IN ('WAITER','KITCHEN','POS','MANAGER')
         ORDER BY requests_resolved DESC, tasks_completed DESC, u.full_name ASC`
      )
      .all(restId);

    res.json({ staffPerformance: metrics });
  });

  // =========================================================================
  // 9. STAFF TASK MANAGEMENT
  // =========================================================================
  app.get('/api/manager/:restaurantId/tasks', requireAuth, requireManagerPermission('tasks', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const brScope = resolveEffectiveBranchIds(req.managerPolicy!, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bc = buildBranchInClause(brScope.branchIds, 'st.branch_id');
    const tasks = db
      .prepare(
        `SELECT st.*, b.name as branch_name, u.full_name as assignee_name, c.full_name as creator_name
         FROM staff_tasks st
         JOIN branches b ON b.id = st.branch_id
         LEFT JOIN users u ON u.id = st.assigned_to_user_id
         LEFT JOIN users c ON c.id = st.created_by_user_id
         WHERE st.restaurant_id = ? AND ${bc.sql}
         ORDER BY CASE WHEN st.status IN ('OVERDUE','PENDING','IN_PROGRESS') THEN 0 ELSE 1 END, st.created_at DESC
         LIMIT 100`
      )
      .all(restId, ...bc.params);
    res.json({ tasks });
  });

  app.post('/api/manager/:restaurantId/tasks', requireAuth, requireManagerPermission('tasks', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      branchId: z.string().min(2),
      assignedToUserId: z.string().optional().nullable(),
      title: z.string().min(2).max(140),
      description: z.string().max(400).optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
      dueAt: z.string().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task details.' });
      return;
    }
    const d = parsed.data;
    if (!req.managerPolicy!.assignedBranchIds.includes(d.branchId)) {
      res.status(403).json({ error: 'Cannot assign task outside your assigned branches.' });
      return;
    }
    const id = `tsk_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO staff_tasks (id, restaurant_id, branch_id, assigned_to_user_id, created_by_user_id, title, description, priority, status, due_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`
    ).run(id, restId, d.branchId, d.assignedToUserId || null, req.authUser!.id, d.title.trim(), d.description || null, d.priority, d.dueAt || null);

    emitRealtimeEvent(restId, `rest:${restId}:all`, 'task.updated', { id, status: 'PENDING' });
    res.status(201).json({ id });
  });

  app.patch('/api/manager/:restaurantId/tasks/:taskId', requireAuth, requireManagerPermission('tasks', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const existing = db.prepare(`SELECT branch_id FROM staff_tasks WHERE id = ? AND restaurant_id = ?`).get(req.params.taskId, restId) as
      | { branch_id: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(existing.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED']).optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
      assignedToUserId: z.string().nullable().optional(),
      completionNote: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task update.' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      `UPDATE staff_tasks SET
         status = COALESCE(?, status),
         priority = COALESCE(?, priority),
         assigned_to_user_id = CASE WHEN ? = 1 THEN ? ELSE assigned_to_user_id END,
         completion_note = COALESCE(?, completion_note),
         completed_at = CASE WHEN ? = 'COMPLETED' THEN datetime('now') ELSE completed_at END
       WHERE id = ?`
    ).run(
      d.status ?? null,
      d.priority ?? null,
      d.assignedToUserId !== undefined ? 1 : 0,
      d.assignedToUserId ?? null,
      d.completionNote ?? null,
      d.status ?? null,
      req.params.taskId
    );
    emitRealtimeEvent(restId, `rest:${restId}:all`, 'task.updated', { id: req.params.taskId, status: d.status });
    res.json({ ok: true });
  });

  app.delete('/api/manager/:restaurantId/tasks/:taskId', requireAuth, requireManagerPermission('tasks', 'delete'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const existing = db.prepare(`SELECT branch_id FROM staff_tasks WHERE id = ? AND restaurant_id = ?`).get(req.params.taskId, restId) as
      | { branch_id: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (!req.managerPolicy!.assignedBranchIds.includes(existing.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    db.prepare(`DELETE FROM staff_tasks WHERE id = ?`).run(req.params.taskId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 10. POS SUPERVISION (Capped by Owner Approval Limits)
  // =========================================================================
  app.get('/api/manager/:restaurantId/pos', requireAuth, requireManagerPermission('pos', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }
    const bcb = buildBranchInClause(brScope.branchIds, 'b.branch_id');
    const billsRaw = db
      .prepare(
        `SELECT b.id, b.branch_id, b.table_id, b.invoice_number, b.subtotal_paise, b.cgst_paise, b.sgst_paise,
                b.service_paise, b.discount_paise, b.tip_paise, b.total_paise, b.paid_paise, b.status, b.created_at,
                t.code as table_code, br.name as branch_name
         FROM bills b
         JOIN tables t ON t.id = b.table_id
         JOIN branches br ON br.id = b.branch_id
         WHERE b.restaurant_id = ? AND ${bcb.sql}
         ORDER BY CASE WHEN b.status IN ('UNPAID','PARTIALLY_PAID') THEN 0 ELSE 1 END, b.created_at DESC
         LIMIT 40`
      )
      .all(restId, ...bcb.params) as Array<Record<string, unknown>>;

    const bills = billsRaw.map((b) => ({
      ...b,
      payments: db
        .prepare(`SELECT id, method, status, amount_paise, refunded_paise, created_at FROM payments WHERE bill_id = ? ORDER BY created_at DESC`)
        .all(b.id),
      refunds: db
        .prepare(`SELECT id, amount_paise, reason, created_at FROM refunds WHERE bill_id = ? ORDER BY created_at DESC`)
        .all(b.id),
    }));

    const paymentBreakdown = policy.financialAccess
      ? db
          .prepare(
            `SELECT p.method, COUNT(*) as count, COALESCE(SUM(p.amount_paise), 0) as total_paise, COALESCE(SUM(p.refunded_paise), 0) as refunded_paise
             FROM payments p JOIN bills b ON b.id = p.bill_id
             WHERE p.restaurant_id = ? AND ${bcb.sql} AND p.status IN ('VERIFIED','PARTIALLY_REFUNDED','REFUNDED')
             GROUP BY p.method`
          )
          .all(restId, ...bcb.params)
      : null;

    res.json({
      bills,
      paymentBreakdown,
      limits: {
        financialAccess: policy.financialAccess,
        refundLimitPaise: policy.refundLimitPaise,
        discountLimitBps: policy.discountLimitBps,
      },
    });
  });

  app.post('/api/manager/:restaurantId/pos/bills/:billId/discount', requireAuth, requireManagerPermission('pos', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const discountPaise = Math.max(0, Math.round(Number(req.body?.discountPaise || 0)));
    const reason = String(req.body?.reason || '').trim();

    const bill = db.prepare(`SELECT * FROM bills WHERE id = ? AND restaurant_id = ?`).get(req.params.billId, restId) as
      | Record<string, unknown>
      | undefined;
    if (!bill) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }
    if (!policy.assignedBranchIds.includes(String(bill.branch_id))) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    if (String(bill.status) === 'PAID' || String(bill.status) === 'REFUNDED') {
      res.status(400).json({ error: 'Cannot discount an already settled bill.' });
      return;
    }

    const subtotal = Number(bill.subtotal_paise || 0);
    const maxAllowedDiscount = policy.isOwner ? subtotal : Math.floor((subtotal * policy.discountLimitBps) / 10000);
    if (!policy.isOwner && discountPaise > maxAllowedDiscount) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser!.id,
        actorRole: policy.role,
        action: 'DISCOUNT_LIMIT_EXCEEDED',
        targetType: 'bill',
        targetId: String(bill.id),
        metadata: { requested: discountPaise, limitPaise: maxAllowedDiscount, limitBps: policy.discountLimitBps },
        result: 'DENIED',
      });
      res.status(403).json({
        error: `Discount exceeds your Owner-assigned limit (${(policy.discountLimitBps / 100).toFixed(1)}% / ₹${(maxAllowedDiscount / 100).toFixed(2)}).`,
        code: 'DISCOUNT_LIMIT_EXCEEDED',
      });
      return;
    }

    const settings = db
      .prepare(`SELECT gst_rate_bps, charges_gst, tax_inclusive, service_charge_bps FROM restaurant_settings WHERE restaurant_id = ?`)
      .get(restId) as { gst_rate_bps: number; charges_gst: number; tax_inclusive: number; service_charge_bps: number } | undefined;

    const gst = calculateGstBreakdownPaise(
      subtotal,
      discountPaise,
      settings?.gst_rate_bps ?? 500,
      Boolean(settings?.charges_gst ?? 1),
      Boolean(settings?.tax_inclusive ?? 0),
      settings?.service_charge_bps ?? 0
    );

    db.prepare(`UPDATE bills SET discount_paise = ?, cgst_paise = ?, sgst_paise = ?, service_paise = ?, total_paise = ? WHERE id = ?`).run(
      discountPaise,
      gst.cgstPaise,
      gst.sgstPaise,
      gst.servicePaise,
      gst.totalPaise + Number(bill.tip_paise || 0),
      bill.id
    );

    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'BILL_DISCOUNT_APPLIED',
      targetType: 'bill',
      targetId: String(bill.id),
      metadata: { discountPaise, reason },
    });
    res.json({ ok: true });
  });

  app.post('/api/manager/:restaurantId/pos/bills/:billId/refund', requireAuth, requireManagerPermission('pos', 'approve'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const paymentId = String(req.body?.paymentId || '');
    const amountPaise = Math.round(Number(req.body?.amountPaise || 0));
    const reason = String(req.body?.reason || '').trim();

    if (!paymentId || amountPaise <= 0 || reason.length < 3) {
      res.status(400).json({ error: 'Payment ID, positive amount, and audit reason are required.' });
      return;
    }

    const bill = db.prepare(`SELECT id, branch_id FROM bills WHERE id = ? AND restaurant_id = ?`).get(req.params.billId, restId) as
      | { id: string; branch_id: string }
      | undefined;
    if (!bill) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }
    if (!policy.assignedBranchIds.includes(bill.branch_id)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }

    if (!policy.isOwner && (policy.refundLimitPaise <= 0 || amountPaise > policy.refundLimitPaise)) {
      recordManagerAudit({
        restaurantId: restId,
        actorUserId: req.authUser!.id,
        actorRole: policy.role,
        action: 'REFUND_LIMIT_EXCEEDED',
        targetType: 'bill',
        targetId: bill.id,
        metadata: { requested: amountPaise, refundLimitPaise: policy.refundLimitPaise },
        result: 'DENIED',
      });
      res.status(403).json({
        error: `Refund exceeds your Owner-assigned approval limit (₹${(policy.refundLimitPaise / 100).toFixed(2)}). Escalate to Restaurant Owner.`,
        code: 'REFUND_LIMIT_EXCEEDED',
      });
      return;
    }

    const pay = db
      .prepare(`SELECT id, amount_paise, refunded_paise FROM payments WHERE id = ? AND bill_id = ? AND restaurant_id = ?`)
      .get(paymentId, bill.id, restId) as { id: string; amount_paise: number; refunded_paise: number } | undefined;
    if (!pay) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    if (pay.refunded_paise + amountPaise > pay.amount_paise) {
      res.status(400).json({ error: 'Refund exceeds remaining captured payment.' });
      return;
    }

    const refundId = `ref_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(`INSERT INTO refunds (id, restaurant_id, payment_id, bill_id, amount_paise, reason, actor_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        refundId,
        restId,
        pay.id,
        bill.id,
        amountPaise,
        reason,
        req.authUser!.id
      );
      const nextRefunded = pay.refunded_paise + amountPaise;
      db.prepare(`UPDATE payments SET refunded_paise = ?, status = ? WHERE id = ?`).run(
        nextRefunded,
        nextRefunded >= pay.amount_paise ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        pay.id
      );
      const billSums = db
        .prepare(`SELECT COALESCE(SUM(amount_paise),0) as paid, COALESCE(SUM(refunded_paise),0) as refunded FROM payments WHERE bill_id = ?`)
        .get(bill.id) as { paid: number; refunded: number };
      db.prepare(`UPDATE bills SET status = ? WHERE id = ?`).run(billSums.refunded >= billSums.paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED', bill.id);
    })();

    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: policy.role,
      action: 'MANAGER_REFUND_APPROVED',
      targetType: 'refund',
      targetId: refundId,
      metadata: { amountPaise, reason },
    });
    res.json({ ok: true, refundId });
  });

  // =========================================================================
  // 11. INVENTORY & SUPPLIERS & OPERATIONAL REPORTS
  // =========================================================================
  app.get('/api/manager/:restaurantId/inventory', requireAuth, requireManagerPermission('inventory', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const ingredientsRaw = db.prepare(`SELECT * FROM ingredients WHERE restaurant_id = ? ORDER BY stock_qty <= reorder_level DESC, name ASC`).all(restId) as Array<
      Record<string, unknown>
    >;
    const ingredients = ingredientsRaw.map((ing) => ({
      ...ing,
      unit_cost_paise: policy.financialAccess ? ing.unit_cost_paise : null,
    }));
    const transactions = db
      .prepare(
        `SELECT it.*, i.name as ingredient_name, i.unit
         FROM inventory_transactions it
         JOIN ingredients i ON i.id = it.ingredient_id
         WHERE it.restaurant_id = ? ORDER BY it.created_at DESC LIMIT 30`
      )
      .all(restId);
    res.json({ ingredients, transactions });
  });

  app.post('/api/manager/:restaurantId/inventory/:ingredientId/adjust', requireAuth, requireManagerPermission('inventory', 'edit'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const deltaQty = Number(req.body?.deltaQty || 0);
    const reason = String(req.body?.reason || 'Manager stock adjustment').trim();
    if (!Number.isFinite(deltaQty) || deltaQty === 0) {
      res.status(400).json({ error: 'Provide a non-zero quantity delta.' });
      return;
    }
    const ing = db.prepare(`SELECT id, stock_qty FROM ingredients WHERE id = ? AND restaurant_id = ?`).get(req.params.ingredientId, restId) as
      | { id: string; stock_qty: number }
      | undefined;
    if (!ing) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    const nextQty = Math.max(0, Number((ing.stock_qty + deltaQty).toFixed(2)));
    db.transaction(() => {
      db.prepare(`UPDATE ingredients SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?`).run(nextQty, ing.id);
      db.prepare(`INSERT INTO inventory_transactions (id, restaurant_id, ingredient_id, delta_qty, reason) VALUES (?, ?, ?, ?, ?)`).run(
        `itx_${crypto.randomBytes(6).toString('hex')}`,
        restId,
        ing.id,
        deltaQty,
        reason
      );
    })();
    recordManagerAudit({
      restaurantId: restId,
      actorUserId: req.authUser!.id,
      actorRole: req.managerPolicy!.role,
      action: 'INVENTORY_ADJUSTED',
      targetType: 'ingredient',
      targetId: ing.id,
      metadata: { deltaQty, reason, nextQty },
    });
    res.json({ ok: true, stockQty: nextQty });
  });

  app.get('/api/manager/:restaurantId/suppliers', requireAuth, requireManagerPermission('suppliers', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const suppliersRaw = db.prepare(`SELECT * FROM suppliers WHERE restaurant_id = ? ORDER BY name ASC`).all(restId) as Array<Record<string, unknown>>;
    const suppliers = suppliersRaw.map((s) => ({
      ...s,
      outstanding_paise: policy.financialAccess ? s.outstanding_paise : null,
    }));
    const purchaseOrdersRaw = db
      .prepare(
        `SELECT po.*, s.name as supplier_name, b.name as branch_name
         FROM purchase_orders po
         LEFT JOIN suppliers s ON s.id = po.supplier_id
         LEFT JOIN branches b ON b.id = po.branch_id
         WHERE po.restaurant_id = ? ORDER BY po.created_at DESC LIMIT 60`
      )
      .all(restId) as Array<Record<string, unknown>>;
    const purchaseOrders = purchaseOrdersRaw.map((po) => ({
      ...po,
      total_paise: policy.financialAccess ? po.total_paise : null,
    }));
    res.json({ suppliers, purchaseOrders, maxPoLimitPaise: policy.maxPoLimitPaise });
  });

  app.post('/api/manager/:restaurantId/purchase-requests', requireAuth, requireManagerPermission('suppliers', 'create'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const schema = z.object({
      branchId: z.string().min(2),
      supplierId: z.string().optional(),
      vendorName: z.string().min(2).max(100),
      itemsSummary: z.string().min(2).max(400),
      totalPaise: z.number().int().min(100),
      purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid purchase request.' });
      return;
    }
    const d = parsed.data;
    if (!policy.assignedBranchIds.includes(d.branchId)) {
      res.status(403).json({ error: 'Branch access denied.' });
      return;
    }
    if (!policy.isOwner && (policy.maxPoLimitPaise <= 0 || d.totalPaise > policy.maxPoLimitPaise)) {
      res.status(403).json({
        error: `Purchase request exceeds your Owner-assigned PO limit (₹${(policy.maxPoLimitPaise / 100).toFixed(2)}).`,
        code: 'PO_LIMIT_EXCEEDED',
      });
      return;
    }
    const id = `po_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO purchase_orders (id, restaurant_id, branch_id, supplier_id, vendor_name, items_json, total_paise, approval_status, received_status, purchase_date, notes, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 'PENDING', ?, ?, ?)`
    ).run(id, restId, d.branchId, d.supplierId || null, d.vendorName.trim(), JSON.stringify([{ summary: d.itemsSummary }]), d.totalPaise, d.purchaseDate, d.notes || null, req.authUser!.id);
    res.status(201).json({ id });
  });

  app.patch('/api/manager/:restaurantId/purchase-orders/:poId/receive', requireAuth, requireManagerPermission('suppliers', 'approve'), (req: ManagerAuthedRequest, res) => {
    const receivedStatus = String(req.body?.receivedStatus || '');
    if (!['PARTIAL', 'RECEIVED'].includes(receivedStatus)) {
      res.status(400).json({ error: 'Invalid received status.' });
      return;
    }
    const info = db
      .prepare(`UPDATE purchase_orders SET received_status = ? WHERE id = ? AND restaurant_id = ?`)
      .run(receivedStatus, req.params.poId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/manager/:restaurantId/reports', requireAuth, requireManagerPermission('reports', 'view'), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const policy = req.managerPolicy!;
    const brScope = resolveEffectiveBranchIds(policy, typeof req.query.branchId === 'string' ? req.query.branchId : undefined);
    if (!brScope.ok) {
      res.status(403).json({ error: brScope.error });
      return;
    }

    const range = String(req.query.range || '7d').toLowerCase();
    const startExpr =
      range === 'today'
        ? `datetime('now', 'start of day')`
        : range === '30d'
        ? `datetime('now', '-30 days')`
        : `datetime('now', '-7 days')`;

    const bco = buildBranchInClause(brScope.branchIds, 'o.branch_id');
    const orders = db
      .prepare(
        `SELECT o.order_number, o.source, o.status, o.created_at, o.total_paise, o.gst_paise, o.discount_paise,
                t.code as table_code, b.name as branch_name
         FROM orders o
         JOIN tables t ON t.id = o.table_id
         JOIN branches b ON b.id = o.branch_id
         WHERE o.restaurant_id = ? AND ${bco.sql} AND datetime(o.created_at) >= ${startExpr}
         ORDER BY o.created_at DESC LIMIT 300`
      )
      .all(restId, ...bco.params) as Array<Record<string, unknown>>;

    if (String(req.query.format || '') === 'csv') {
      if (!hasModuleAction(policy, 'reports', 'export')) {
        res.status(403).json({ error: 'Report export permission is disabled by the Restaurant Owner.' });
        return;
      }
      const header = policy.financialAccess
        ? ['Order Number', 'Branch', 'Table', 'Channel', 'Status', 'Total (INR)', 'Tax (INR)', 'Discount (INR)', 'Created At']
        : ['Order Number', 'Branch', 'Table', 'Channel', 'Status', 'Created At'];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...orders.map((o) =>
          (policy.financialAccess
            ? [
                o.order_number,
                o.branch_name,
                o.table_code,
                o.source,
                o.status,
                (Number(o.total_paise || 0) / 100).toFixed(2),
                (Number(o.gst_paise || 0) / 100).toFixed(2),
                (Number(o.discount_paise || 0) / 100).toFixed(2),
                o.created_at,
              ]
            : [o.order_number, o.branch_name, o.table_code, o.source, o.status, o.created_at]
          )
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sanju-manager-ops-${restId}.csv"`);
      res.send(lines.join('\n'));
      return;
    }

    const dailyCounts = db
      .prepare(
        `SELECT strftime('%Y-%m-%d', o.created_at) as day,
                COUNT(*) as orders,
                SUM(CASE WHEN o.status IN ('SERVED','COMPLETED') THEN 1 ELSE 0 END) as completed,
                SUM(CASE WHEN o.status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled,
                SUM(CASE WHEN o.source = 'QR' THEN 1 ELSE 0 END) as qr_orders,
                SUM(CASE WHEN o.source = 'POS' THEN 1 ELSE 0 END) as pos_orders,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN o.total_paise ELSE 0 END), 0) as revenue_paise
         FROM orders o
         WHERE o.restaurant_id = ? AND ${bco.sql} AND datetime(o.created_at) >= ${startExpr}
         GROUP BY day ORDER BY day ASC`
      )
      .all(restId, ...bco.params) as Array<Record<string, unknown>>;

    res.json({
      orders: orders.map((o) => ({
        ...o,
        total_paise: policy.financialAccess ? o.total_paise : null,
        gst_paise: policy.financialAccess ? o.gst_paise : null,
        discount_paise: policy.financialAccess ? o.discount_paise : null,
      })),
      dailyCounts: dailyCounts.map((d) => ({
        ...d,
        revenue_paise: policy.financialAccess ? d.revenue_paise : null,
      })),
      canExport: hasModuleAction(policy, 'reports', 'export'),
      financialAccess: policy.financialAccess,
    });
  });

  // =========================================================================
  // 12. COMMUNICATION: NOTIFICATIONS, ANNOUNCEMENTS, TEAM MESSAGES
  // =========================================================================
  app.get('/api/manager/:restaurantId/notifications', requireAuth, requireManagerPermission('notifications', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const notifications = db
      .prepare(`SELECT * FROM owner_notifications WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 60`)
      .all(req.params.restaurantId);
    res.json({ notifications });
  });

  app.patch('/api/manager/:restaurantId/notifications/read-all', requireAuth, requireManagerPermission('notifications', 'edit', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    db.prepare(`UPDATE owner_notifications SET is_read = 1 WHERE restaurant_id = ?`).run(req.params.restaurantId);
    res.json({ ok: true });
  });

  app.get('/api/manager/:restaurantId/announcements', requireAuth, requireManagerPermission('announcements', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const announcements = db
      .prepare(`SELECT * FROM restaurant_announcements WHERE restaurant_id = ? AND audience IN ('ALL','STAFF') ORDER BY created_at DESC LIMIT 40`)
      .all(req.params.restaurantId);
    res.json({ announcements });
  });

  app.post('/api/manager/:restaurantId/announcements', requireAuth, requireManagerPermission('announcements', 'create', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const policy = req.managerPolicy!;
    if (!policy.isOwner && !policy.canCreateAnnouncements) {
      res.status(403).json({ error: 'Announcement publishing is restricted by the Restaurant Owner.' });
      return;
    }
    const schema = z.object({
      title: z.string().min(2).max(120),
      message: z.string().min(4).max(500),
      audience: z.enum(['STAFF', 'ALL']).default('STAFF'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Announcement title and message required.' });
      return;
    }
    const id = `ann_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO restaurant_announcements (id, restaurant_id, title, message, audience, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.restaurantId, parsed.data.title.trim(), parsed.data.message.trim(), parsed.data.audience, req.authUser!.id);
    emitRealtimeEvent(req.params.restaurantId, `rest:${req.params.restaurantId}:all`, 'announcement.created', { id });
    res.status(201).json({ id });
  });

  app.get('/api/manager/:restaurantId/messages', requireAuth, requireManagerPermission('messages', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const channel = typeof req.query.channel === 'string' && ['ALL', 'FLOOR', 'KITCHEN', 'MANAGERS'].includes(req.query.channel) ? req.query.channel : '';
    const messages = channel
      ? db
          .prepare(
            `SELECT tm.*, u.full_name as sender_name
             FROM team_messages tm JOIN users u ON u.id = tm.sender_user_id
             WHERE tm.restaurant_id = ? AND tm.channel = ?
             ORDER BY tm.created_at DESC LIMIT 80`
          )
          .all(req.params.restaurantId, channel)
      : db
          .prepare(
            `SELECT tm.*, u.full_name as sender_name
             FROM team_messages tm JOIN users u ON u.id = tm.sender_user_id
             WHERE tm.restaurant_id = ?
             ORDER BY tm.created_at DESC LIMIT 80`
          )
          .all(req.params.restaurantId);
    res.json({ messages: messages.reverse() });
  });

  app.post('/api/manager/:restaurantId/messages', requireAuth, requireManagerPermission('messages', 'create', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const schema = z.object({
      channel: z.enum(['ALL', 'FLOOR', 'KITCHEN', 'MANAGERS']).default('ALL'),
      message: z.string().min(1).max(600),
      branchId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message text required.' });
      return;
    }
    const id = `msg_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO team_messages (id, restaurant_id, branch_id, sender_user_id, sender_role, channel, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.restaurantId, parsed.data.branchId || null, req.authUser!.id, req.managerPolicy!.role, parsed.data.channel, parsed.data.message.trim());
    emitRealtimeEvent(req.params.restaurantId, `rest:${req.params.restaurantId}:all`, 'team.message', { id, channel: parsed.data.channel });
    res.status(201).json({ id });
  });

  // =========================================================================
  // 13. MANAGER ACCOUNT: MY PROFILE, MY ACTIVITY, HELP & SUPPORT
  // =========================================================================
  app.get('/api/manager/:restaurantId/profile', requireAuth, requireManagerPermission('profile', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const userId = req.authUser!.id;
    const profile = db
      .prepare(`SELECT id, full_name, email, username, phone, language_pref, timezone_pref, mfa_enabled, last_login_at, created_at FROM users WHERE id = ?`)
      .get(userId);
    const sessions = db
      .prepare(
        `SELECT id, ip_address, device_label, last_seen_at, created_at,
                CASE WHEN token_jti = ? THEN 1 ELSE 0 END as is_current
         FROM admin_sessions
         WHERE user_id = ? AND is_revoked = 0 AND datetime(expires_at) > datetime('now')
         ORDER BY last_seen_at DESC`
      )
      .all(req.tokenPayload?.sessionId || '', userId);
    res.json({ profile, sessions, policy: req.managerPolicy });
  });

  app.patch('/api/manager/:restaurantId/profile', requireAuth, requireManagerPermission('profile', 'edit', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    if (
      req.body?.role !== undefined ||
      req.body?.permissions !== undefined ||
      req.body?.branchIds !== undefined ||
      req.body?.email !== undefined ||
      req.body?.password !== undefined
    ) {
      res.status(403).json({
        error: 'Managers cannot alter roles, Owner-assigned permissions, branches, or email/password here.',
      });
      return;
    }
    const schema = z.object({
      fullName: z.string().min(2).max(80).optional(),
      phone: z.string().max(24).optional(),
      languagePref: z.enum(['en', 'hi', 'mr']).optional(),
      timezonePref: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update.' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      `UPDATE users SET
         full_name = COALESCE(?, full_name),
         phone = COALESCE(?, phone),
         language_pref = COALESCE(?, language_pref),
         timezone_pref = COALESCE(?, timezone_pref),
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(d.fullName ?? null, d.phone ?? null, d.languagePref ?? null, d.timezonePref ?? null, req.authUser!.id);
    res.json({ ok: true, user: buildUserProfileResponse(req.authUser!.id) });
  });

  app.get('/api/manager/:restaurantId/activity', requireAuth, requireManagerPermission('activity', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const userId = req.authUser!.id;
    const logs = db
      .prepare(
        `SELECT id, action, target_type, target_id, result, reason, metadata_json, created_at
         FROM audit_logs
         WHERE restaurant_id = ? AND actor_user_id = ?
         ORDER BY created_at DESC LIMIT 60`
      )
      .all(restId, userId);

    const loginEvents = db
      .prepare(
        `SELECT id, event_type, severity, ip_address, user_agent, created_at
         FROM security_events WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 20`
      )
      .all(userId);

    res.json({ logs, loginEvents });
  });

  app.get('/api/manager/:restaurantId/support', requireAuth, requireManagerPermission('support', 'view', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const tickets = db
      .prepare(
        `SELECT st.*, u.full_name as created_by_name
         FROM support_tickets st
         LEFT JOIN users u ON u.id = st.created_by_user_id
         WHERE st.restaurant_id = ? AND st.created_by_user_id = ?
         ORDER BY st.created_at DESC LIMIT 30`
      )
      .all(restId, req.authUser!.id);
    res.json({ tickets });
  });

  app.post('/api/manager/:restaurantId/support', requireAuth, requireManagerPermission('support', 'create', { skipBranchCheck: true }), (req: ManagerAuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      subject: z.string().min(3).max(120),
      description: z.string().min(5).max(1000),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
      category: z.enum(['ACCOUNT', 'TECHNICAL', 'RESTAURANT_OPERATIONS', 'OTHER']).default('RESTAURANT_OPERATIONS'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Subject and description required.' });
      return;
    }
    const id = `tkt_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO support_tickets (id, restaurant_id, created_by_user_id, subject, description, priority, category, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      ).run(id, restId, req.authUser!.id, parsed.data.subject.trim(), parsed.data.description.trim(), parsed.data.priority, parsed.data.category);

      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'STAFF', 'Manager Escalation / Help Request', ?, ?, ?)`
      ).run(`ntf_${crypto.randomBytes(6).toString('hex')}`, restId, `${req.authUser!.full_name}: ${parsed.data.subject}`, id, parsed.data.priority === 'HIGH' ? 'WARNING' : 'INFO');
    })();
    emitAdminEvent('admin.ticket.created', { id, restaurantId: restId, subject: parsed.data.subject });
    res.status(201).json({ id });
  });
}
