import type { Express } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import {
  buildUserProfileResponse,
  requireAuth,
  requireTenantRole,
  type AuthedRequest,
} from './authRoutes.ts';
import { disconnectUserSockets, emitAdminEvent, emitRealtimeEvent, emitToUser } from './socket.ts';
import { hashPassword } from './security.ts';
import {
  createDefaultRestrictedManagerPermissions,
  MANAGER_MODULES,
  MODULE_CAPABILITIES,
  resolveEffectiveManagerPolicy,
  sanitizePermissionMatrix,
} from './permissions.ts';

function resolveOwnerDateWindow(req: AuthedRequest): {
  currentStartExpr: string;
  currentEndExpr: string;
  prevStartExpr: string;
  prevEndExpr: string;
  groupFormat: string;
} {
  const range = String(req.query.range || 'today').toLowerCase();
  if (range === 'custom') {
    const startRaw = String(req.query.start || '');
    const endRaw = String(req.query.end || '');
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    if (isoRe.test(startRaw) && isoRe.test(endRaw)) {
      const startDate = new Date(`${startRaw}T00:00:00Z`);
      const endDate = new Date(`${endRaw}T23:59:59Z`);
      if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime()) && endDate >= startDate) {
        const spanDays = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000));
        const prevStartDate = new Date(startDate.getTime() - spanDays * 86_400_000);
        return {
          currentStartExpr: `'${startRaw} 00:00:00'`,
          currentEndExpr: `'${endRaw} 23:59:59'`,
          prevStartExpr: `'${prevStartDate.toISOString().slice(0, 10)} 00:00:00'`,
          prevEndExpr: `'${startRaw} 00:00:00'`,
          groupFormat: spanDays > 90 ? '%Y-%m' : '%Y-%m-%d',
        };
      }
    }
  }
  if (range === 'yesterday') {
    return {
      currentStartExpr: `datetime('now', 'start of day', '-1 day')`,
      currentEndExpr: `datetime('now', 'start of day')`,
      prevStartExpr: `datetime('now', 'start of day', '-2 days')`,
      prevEndExpr: `datetime('now', 'start of day', '-1 day')`,
      groupFormat: '%Y-%m-%d %H:00',
    };
  }
  if (range === '7d') {
    return {
      currentStartExpr: `datetime('now', '-7 days')`,
      currentEndExpr: `datetime('now')`,
      prevStartExpr: `datetime('now', '-14 days')`,
      prevEndExpr: `datetime('now', '-7 days')`,
      groupFormat: '%Y-%m-%d',
    };
  }
  if (range === '30d') {
    return {
      currentStartExpr: `datetime('now', '-30 days')`,
      currentEndExpr: `datetime('now')`,
      prevStartExpr: `datetime('now', '-60 days')`,
      prevEndExpr: `datetime('now', '-30 days')`,
      groupFormat: '%Y-%m-%d',
    };
  }
  if (range === '90d') {
    return {
      currentStartExpr: `datetime('now', '-90 days')`,
      currentEndExpr: `datetime('now')`,
      prevStartExpr: `datetime('now', '-180 days')`,
      prevEndExpr: `datetime('now', '-90 days')`,
      groupFormat: '%Y-%m-%d',
    };
  }
  if (range === '12m') {
    return {
      currentStartExpr: `datetime('now', '-365 days')`,
      currentEndExpr: `datetime('now')`,
      prevStartExpr: `datetime('now', '-730 days')`,
      prevEndExpr: `datetime('now', '-365 days')`,
      groupFormat: '%Y-%m',
    };
  }
  if (range === 'month') {
    return {
      currentStartExpr: `datetime('now', 'start of month')`,
      currentEndExpr: `datetime('now')`,
      prevStartExpr: `datetime('now', 'start of month', '-1 month')`,
      prevEndExpr: `datetime('now', 'start of month')`,
      groupFormat: '%Y-%m-%d',
    };
  }
  // default: today
  return {
    currentStartExpr: `datetime('now', 'start of day')`,
    currentEndExpr: `datetime('now')`,
    prevStartExpr: `datetime('now', 'start of day', '-1 day')`,
    prevEndExpr: `datetime('now', 'start of day')`,
    groupFormat: '%Y-%m-%d %H:00',
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function recordOwnerAudit(restId: string, actorId: string, action: string, targetType: string, targetId: string | null, metadata?: unknown): void {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `aud_${crypto.randomBytes(6).toString('hex')}`,
      restId,
      actorId,
      action,
      targetType,
      targetId,
      metadata ? JSON.stringify(metadata) : null
    );
  } catch {
    // non-fatal
  }
}

export function registerOwnerRoutes(app: Express): void {
  // =========================================================================
  // 1. OWNER COMMAND CENTER OVERVIEW (Strictly Tenant-Isolated)
  // =========================================================================
  app.get('/api/owner/:restaurantId/command-center', requireAuth, requireTenantRole(['OWNER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const branchIdRaw = typeof req.query.branchId === 'string' && req.query.branchId !== 'ALL' ? req.query.branchId : '';

    // Verify branch belongs to this restaurant if specified
    let activeBranchId: string | null = null;
    if (branchIdRaw) {
      const b = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(branchIdRaw, restId) as { id: string } | undefined;
      if (!b) {
        res.status(403).json({ error: 'Branch does not belong to your restaurant organization.' });
        return;
      }
      activeBranchId = b.id;
    }

    const win = resolveOwnerDateWindow(req);
    const branchFilterSql = activeBranchId ? ` AND branch_id = ?` : '';
    const branchFilterOrdersSql = activeBranchId ? ` AND o.branch_id = ?` : '';
    const bParams = activeBranchId ? [restId, activeBranchId] : [restId];

    const restaurant = db
      .prepare(
        `SELECT r.*, l.gstin, l.fssai_license, l.legal_name, l.address as legal_address, l.state_code,
                s.tax_inclusive, s.gst_rate_bps, s.charges_gst, s.service_charge_bps,
                s.require_first_order_confirm, s.require_table_code, s.primary_color_hex, s.accent_color_hex,
                s.guest_wifi_ssid, s.is_open, s.online_ordering_paused, s.qr_ordering_enabled,
                s.pos_enabled, s.kitchen_enabled, s.min_order_paise, s.menu_theme, s.receipt_footer,
                s.notification_prefs_json, s.loyalty_enabled, s.loyalty_points_per_100, s.loyalty_redeem_threshold
         FROM restaurants r
         LEFT JOIN restaurant_legal_details l ON l.restaurant_id = r.id
         LEFT JOIN restaurant_settings s ON s.restaurant_id = r.id
         WHERE r.id = ? AND r.deleted_at IS NULL`
      )
      .get(restId) as Record<string, unknown> | undefined;

    if (!restaurant) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const branches = db
      .prepare(
        `SELECT b.*, u.full_name as manager_name,
                (SELECT COUNT(*) FROM orders o WHERE o.branch_id = b.id AND datetime(o.created_at) >= datetime('now', 'start of day')) as orders_today,
                (SELECT COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN o.total_paise ELSE 0 END), 0)
                 FROM orders o WHERE o.branch_id = b.id AND datetime(o.created_at) >= datetime('now', 'start of day')) as revenue_today_paise
         FROM branches b
         LEFT JOIN users u ON u.id = b.manager_user_id
         WHERE b.restaurant_id = ?
         ORDER BY b.is_primary DESC, b.created_at ASC`
      )
      .all(restId);

    const subscription = db
      .prepare(
        `SELECT sub.*, sp.name as plan_name, sp.monthly_price_paise, sp.annual_price_paise,
                sp.max_branches, sp.max_staff, sp.features_json, sp.description as plan_description
         FROM subscriptions sub
         JOIN subscription_plans sp ON sp.code = sub.plan_code
         WHERE sub.restaurant_id = ?`
      )
      .get(restId) as Record<string, unknown> | undefined;

    const branchCount = (db.prepare(`SELECT COUNT(*) as cnt FROM branches WHERE restaurant_id = ?`).get(restId) as { cnt: number }).cnt;
    const staffCount = (db.prepare(`SELECT COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = ? AND status != 'REMOVED'`).get(restId) as { cnt: number }).cnt;

    const currOrders = db
      .prepare(
        `SELECT COUNT(*) as total_orders,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN subtotal_paise ELSE 0 END), 0) as gross_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN discount_paise ELSE 0 END), 0) as discounts_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN gst_paise ELSE 0 END), 0) as tax_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as net_paise,
                SUM(CASE WHEN status IN ('SERVED', 'COMPLETED') THEN 1 ELSE 0 END) as completed_orders,
                SUM(CASE WHEN status IN ('CREATED', 'ACCEPTED', 'PREPARING', 'READY') THEN 1 ELSE 0 END) as pending_orders,
                SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_orders,
                SUM(CASE WHEN source = 'QR' THEN 1 ELSE 0 END) as qr_orders,
                SUM(CASE WHEN source = 'POS' THEN 1 ELSE 0 END) as pos_orders
         FROM orders
         WHERE restaurant_id = ? ${branchFilterSql}
           AND datetime(created_at) >= ${win.currentStartExpr} AND datetime(created_at) <= ${win.currentEndExpr}`
      )
      .get(...bParams) as {
      total_orders: number;
      gross_paise: number;
      discounts_paise: number;
      tax_paise: number;
      net_paise: number;
      completed_orders: number;
      pending_orders: number;
      cancelled_orders: number;
      qr_orders: number;
      pos_orders: number;
    };

    const prevOrders = db
      .prepare(
        `SELECT COUNT(*) as total_orders,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as net_paise
         FROM orders
         WHERE restaurant_id = ? ${branchFilterSql}
           AND datetime(created_at) >= ${win.prevStartExpr} AND datetime(created_at) < ${win.prevEndExpr}`
      )
      .get(...bParams) as { total_orders: number; net_paise: number };

    const refundsAgg = db
      .prepare(
        `SELECT COALESCE(SUM(rf.amount_paise), 0) as refunds_paise
         FROM refunds rf
         JOIN bills b ON b.id = rf.bill_id
         WHERE rf.restaurant_id = ? ${activeBranchId ? 'AND b.branch_id = ?' : ''}
           AND datetime(rf.created_at) >= ${win.currentStartExpr} AND datetime(rf.created_at) <= ${win.currentEndExpr}`
      )
      .get(...bParams) as { refunds_paise: number };

    const collectedAgg = db
      .prepare(
        `SELECT COALESCE(SUM(p.amount_paise + p.tip_paise - p.refunded_paise), 0) as collected_paise
         FROM payments p
         JOIN bills b ON b.id = p.bill_id
         WHERE p.restaurant_id = ? ${activeBranchId ? 'AND b.branch_id = ?' : ''}
           AND p.status IN ('VERIFIED', 'PARTIALLY_REFUNDED')
           AND datetime(p.created_at) >= ${win.currentStartExpr} AND datetime(p.created_at) <= ${win.currentEndExpr}`
      )
      .get(...bParams) as { collected_paise: number };

    const activeBreakdownRows = db
      .prepare(
        `SELECT status, COUNT(*) as cnt
         FROM orders
         WHERE restaurant_id = ? ${branchFilterSql} AND status IN ('CREATED', 'ACCEPTED', 'PREPARING', 'READY')
         GROUP BY status`
      )
      .all(...bParams) as Array<{ status: string; cnt: number }>;

    const activeBreakdown: Record<string, number> = { CREATED: 0, ACCEPTED: 0, PREPARING: 0, READY: 0 };
    for (const r of activeBreakdownRows) activeBreakdown[r.status] = r.cnt;
    const activeOrdersTotal = Object.values(activeBreakdown).reduce((s, v) => s + v, 0);

    const tableSummary = db
      .prepare(
        `SELECT COUNT(*) as total_tables,
                SUM(CASE WHEN status = 'AVAILABLE' THEN 1 ELSE 0 END) as available_tables,
                SUM(CASE WHEN status != 'AVAILABLE' THEN 1 ELSE 0 END) as occupied_tables
         FROM tables
         WHERE restaurant_id = ? ${branchFilterSql}`
      )
      .get(...bParams) as { total_tables: number; available_tables: number; occupied_tables: number };

    const customerWindow = db
      .prepare(
        `SELECT COUNT(DISTINCT o.customer_id) as period_customers
         FROM orders o
         WHERE o.restaurant_id = ? ${branchFilterOrdersSql} AND o.customer_id IS NOT NULL
           AND datetime(o.created_at) >= ${win.currentStartExpr} AND datetime(o.created_at) <= ${win.currentEndExpr}`
      )
      .get(...bParams) as { period_customers: number };

    const totalCustomersAll = (
      db
        .prepare(`SELECT COUNT(DISTINCT customer_id) as cnt FROM orders WHERE restaurant_id = ? AND customer_id IS NOT NULL`)
        .get(restId) as { cnt: number }
    ).cnt;

    const newCustomersInPeriod = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM (
             SELECT customer_id, MIN(created_at) as first_order_at
             FROM orders
             WHERE restaurant_id = ? AND customer_id IS NOT NULL
             GROUP BY customer_id
           ) t
           WHERE datetime(t.first_order_at) >= ${win.currentStartExpr} AND datetime(t.first_order_at) <= ${win.currentEndExpr}`
        )
        .get(restId) as { cnt: number }
    ).cnt;

    const returningCustomersCount = Math.max(0, totalCustomersAll - newCustomersInPeriod);
    const avgCustomerSpendPaise = totalCustomersAll > 0 ? Math.round(currOrders.net_paise / Math.max(1, customerWindow.period_customers || totalCustomersAll)) : 0;

    const salesTrend = db
      .prepare(
        `SELECT strftime('${win.groupFormat}', created_at) as period,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN subtotal_paise ELSE 0 END), 0) as gross_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as net_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN discount_paise ELSE 0 END), 0) as discounts_paise,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN gst_paise ELSE 0 END), 0) as tax_paise,
                COUNT(*) as orders,
                SUM(CASE WHEN source = 'QR' THEN 1 ELSE 0 END) as qr_orders,
                SUM(CASE WHEN source = 'POS' THEN 1 ELSE 0 END) as pos_orders
         FROM orders
         WHERE restaurant_id = ? ${branchFilterSql}
           AND datetime(created_at) >= ${win.currentStartExpr} AND datetime(created_at) <= ${win.currentEndExpr}
         GROUP BY period ORDER BY period ASC`
      )
      .all(...bParams);

    const liveOrdersRaw = db
      .prepare(
        `SELECT o.*, t.code as table_code, u.full_name as waiter_name, b.name as branch_name, c.name as customer_name
         FROM orders o
         JOIN tables t ON t.id = o.table_id
         JOIN branches b ON b.id = o.branch_id
         LEFT JOIN users u ON u.id = t.assigned_waiter_id
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.restaurant_id = ? ${branchFilterOrdersSql}
         ORDER BY CASE WHEN o.status IN ('CREATED','ACCEPTED','PREPARING','READY') THEN 0 ELSE 1 END,
                  o.is_priority DESC, o.created_at DESC
         LIMIT 24`
      )
      .all(...bParams) as Array<Record<string, unknown>>;

    const liveOrders = liveOrdersRaw.map((o) => ({
      ...o,
      tableCode: o.table_code,
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id),
    }));

    const floors = db.prepare(`SELECT * FROM floors WHERE restaurant_id = ? ${branchFilterSql} ORDER BY sort_order ASC`).all(...bParams);
    const tables = db
      .prepare(
        `SELECT t.*, f.name as floor_name, u.full_name as waiter_name,
                q.id as qr_id, q.token as qr_token, q.is_active as qr_active, q.scan_count,
                (SELECT o.order_number FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED', 'CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as current_order_number,
                (SELECT o.total_paise FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED', 'CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as current_order_paise,
                (SELECT o.created_at FROM orders o WHERE o.table_id = t.id AND o.status NOT IN ('COMPLETED', 'CANCELLED') ORDER BY o.created_at DESC LIMIT 1) as occupied_since
         FROM tables t
         JOIN floors f ON f.id = t.floor_id
         LEFT JOIN users u ON u.id = t.assigned_waiter_id
         LEFT JOIN qr_codes q ON q.table_id = t.id AND q.revoked_at IS NULL
         WHERE t.restaurant_id = ? ${activeBranchId ? 'AND t.branch_id = ?' : ''}
         ORDER BY f.sort_order ASC, t.code ASC`
      )
      .all(...bParams);

    // Kitchen insights
    const delayedCount = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM orders
           WHERE restaurant_id = ? ${branchFilterSql}
             AND status IN ('CREATED', 'ACCEPTED', 'PREPARING')
             AND (julianday('now') - julianday(created_at)) * 1440 > 20`
        )
        .get(...bParams) as { cnt: number }
    ).cnt;

    const avgPrepRow = db
      .prepare(
        `SELECT COALESCE(AVG((julianday(updated_at) - julianday(created_at)) * 1440), 0) as avg_mins
         FROM orders
         WHERE restaurant_id = ? ${branchFilterSql} AND status IN ('READY', 'SERVED', 'COMPLETED')`
      )
      .get(...bParams) as { avg_mins: number };

    const stations = db.prepare(`SELECT * FROM kitchen_stations WHERE restaurant_id = ? ORDER BY created_at ASC`).all(restId);

    // Menu Insights
    const menuItemsPerf = db
      .prepare(
        `SELECT mi.id, mi.name, mi.image_url, mi.price_paise, mi.is_available, mi.is_veg, mc.name as category_name,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN oi.quantity ELSE 0 END), 0) as qty_sold,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN oi.line_total_paise ELSE 0 END), 0) as sales_paise
         FROM menu_items mi
         JOIN menu_categories mc ON mc.id = mi.category_id
         LEFT JOIN order_items oi ON oi.menu_item_id = mi.id
         LEFT JOIN orders o ON o.id = oi.order_id
         WHERE mi.restaurant_id = ?
         GROUP BY mi.id
         ORDER BY qty_sold DESC, sales_paise DESC`
      )
      .all(restId) as Array<Record<string, unknown>>;

    const lowStockCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM ingredients WHERE restaurant_id = ? AND stock_qty <= reorder_level`).get(restId) as { cnt: number }
    ).cnt;

    // Staff Snapshot
    const staffRows = db
      .prepare(
        `SELECT role, COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = ? AND status = 'ACTIVE' GROUP BY role`
      )
      .all(restId) as Array<{ role: string; cnt: number }>;
    const staffByRole: Record<string, number> = {};
    for (const s of staffRows) staffByRole[s.role] = s.cnt;

    const onShiftCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM staff_shifts WHERE restaurant_id = ? AND status = 'ACTIVE'`).get(restId) as { cnt: number }
    ).cnt;
    const presentTodayCount = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) as cnt FROM staff_attendance
           WHERE restaurant_id = ? AND shift_date = date('now') AND status IN ('PRESENT', 'WORKING', 'LATE')`
        )
        .get(restId) as { cnt: number }
    ).cnt;
    const absentTodayCount = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT user_id) as cnt FROM staff_attendance
           WHERE restaurant_id = ? AND shift_date = date('now') AND status = 'ABSENT'`
        )
        .get(restId) as { cnt: number }
    ).cnt;

    const recentActivity = db
      .prepare(
        `SELECT a.*, u.full_name as actor_name
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.restaurant_id = ?
         ORDER BY a.created_at DESC LIMIT 20`
      )
      .all(restId);

    const unreadNotifications = (
      db.prepare(`SELECT COUNT(*) as cnt FROM owner_notifications WHERE restaurant_id = ? AND is_read = 0`).get(restId) as { cnt: number }
    ).cnt;

    const openServiceRequests = (
      db.prepare(`SELECT COUNT(*) as cnt FROM service_requests WHERE restaurant_id = ? AND status != 'RESOLVED'`).get(restId) as { cnt: number }
    ).cnt;

    const nonCancelledCount = Math.max(0, currOrders.total_orders - (currOrders.cancelled_orders || 0));
    const avgOrderValuePaise = nonCancelledCount > 0 ? Math.round(currOrders.net_paise / nonCancelledCount) : 0;
    const prevAovPaise = prevOrders.total_orders > 0 ? Math.round(prevOrders.net_paise / prevOrders.total_orders) : 0;

    res.json({
      restaurant,
      branches,
      activeBranchId,
      subscription: subscription
        ? {
            ...subscription,
            features: JSON.parse(String(subscription.features_json || '[]')),
            branchCount,
            staffCount,
          }
        : null,
      liveStatus: {
        isOpen: Boolean(restaurant.is_open ?? 1),
        onlineOrderingPaused: Boolean(restaurant.online_ordering_paused ?? 0),
        qrOrderingEnabled: Boolean(restaurant.qr_ordering_enabled ?? 1),
        posEnabled: Boolean(restaurant.pos_enabled ?? 1),
        kitchenEnabled: Boolean(restaurant.kitchen_enabled ?? 1),
        openingHours: JSON.parse(String(restaurant.opening_hours_json || '{}')),
      },
      kpis: {
        grossSalesPaise: currOrders.gross_paise,
        discountsPaise: currOrders.discounts_paise,
        refundsPaise: refundsAgg.refunds_paise,
        taxPaise: currOrders.tax_paise,
        netSalesPaise: currOrders.net_paise,
        collectedCashPaise: collectedAgg.collected_paise,
        prevRevenuePaise: prevOrders.net_paise,
        totalOrders: currOrders.total_orders,
        prevOrders: prevOrders.total_orders,
        completedOrders: currOrders.completed_orders || 0,
        pendingOrders: currOrders.pending_orders || 0,
        cancelledOrders: currOrders.cancelled_orders || 0,
        qrOrders: currOrders.qr_orders || 0,
        posOrders: currOrders.pos_orders || 0,
        avgOrderValuePaise,
        prevAovPaise,
        activeOrders: activeOrdersTotal,
        activeBreakdown,
        totalCustomers: totalCustomersAll,
        periodCustomers: customerWindow.period_customers || 0,
        newCustomers: newCustomersInPeriod,
        returningCustomers: returningCustomersCount,
        avgCustomerSpendPaise,
        occupiedTables: tableSummary.occupied_tables || 0,
        availableTables: tableSummary.available_tables || 0,
        totalTables: tableSummary.total_tables || 0,
      },
      salesTrend,
      liveOrders,
      floors,
      tables,
      kitchenStats: {
        activeCount: activeOrdersTotal,
        preparingCount: activeBreakdown.PREPARING || 0,
        readyCount: activeBreakdown.READY || 0,
        delayedCount,
        avgPrepMinutes: Math.round(avgPrepRow.avg_mins || 0),
        stations,
      },
      menuInsights: {
        topDishes: menuItemsPerf.slice(0, 6),
        lowPerforming: [...menuItemsPerf].reverse().slice(0, 4),
        unavailableCount: menuItemsPerf.filter((m) => !m.is_available).length,
        lowStockCount,
        totalItems: menuItemsPerf.length,
      },
      staffSnapshot: {
        total: staffCount,
        managers: staffByRole.MANAGER || 0,
        kitchen: staffByRole.KITCHEN || 0,
        waiters: staffByRole.WAITER || 0,
        pos: staffByRole.POS || 0,
        presentToday: presentTodayCount,
        onShift: onShiftCount,
        absentToday: absentTodayCount,
      },
      recentActivity,
      unreadNotifications,
      openServiceRequests,
    });
  });

  // =========================================================================
  // 2. TENANT-ISOLATED GLOBAL RESTAURANT SEARCH
  // =========================================================================
  app.get('/api/owner/:restaurantId/search', requireAuth, requireTenantRole(['OWNER']), (req, res) => {
    const restId = req.params.restaurantId;
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ orders: [], customers: [], menuItems: [], tables: [], staff: [], transactions: [], invoices: [] });
      return;
    }
    const like = `%${q}%`;

    const orders = db
      .prepare(
        `SELECT o.id, o.order_number, o.status, o.total_paise, t.code as table_code
         FROM orders o JOIN tables t ON t.id = o.table_id
         WHERE o.restaurant_id = ? AND (o.order_number LIKE ? OR t.code LIKE ?)
         ORDER BY o.created_at DESC LIMIT 6`
      )
      .all(restId, like, like);

    const customers = db
      .prepare(
        `SELECT DISTINCT c.id, c.name, c.phone
         FROM customers c
         JOIN orders o ON o.customer_id = c.id
         WHERE o.restaurant_id = ? AND (c.name LIKE ? OR c.phone LIKE ?)
         LIMIT 6`
      )
      .all(restId, like, like);

    const menuItems = db
      .prepare(`SELECT id, name, price_paise, is_available FROM menu_items WHERE restaurant_id = ? AND name LIKE ? LIMIT 6`)
      .all(restId, like);

    const tables = db
      .prepare(`SELECT id, code, status, capacity FROM tables WHERE restaurant_id = ? AND code LIKE ? LIMIT 6`)
      .all(restId, like);

    const staff = db
      .prepare(
        `SELECT rm.id as membership_id, u.full_name, rm.role, u.email, u.username
         FROM restaurant_members rm JOIN users u ON u.id = rm.user_id
         WHERE rm.restaurant_id = ? AND rm.status != 'REMOVED' AND (u.full_name LIKE ? OR u.email LIKE ? OR u.username LIKE ?)
         LIMIT 6`
      )
      .all(restId, like, like, like);

    const transactions = db
      .prepare(
        `SELECT p.id, p.method, p.status, p.amount_paise, b.invoice_number
         FROM payments p JOIN bills b ON b.id = p.bill_id
         WHERE p.restaurant_id = ? AND (p.id LIKE ? OR b.invoice_number LIKE ? OR p.gateway_payment_id LIKE ?)
         ORDER BY p.created_at DESC LIMIT 6`
      )
      .all(restId, like, like, like);

    const invoices = db
      .prepare(`SELECT id, invoice_number, total_paise, status FROM bills WHERE restaurant_id = ? AND invoice_number LIKE ? LIMIT 6`)
      .all(restId, like);

    res.json({ orders, customers, menuItems, tables, staff, transactions, invoices });
  });

  // =========================================================================
  // 3. LIVE OPERATING STATUS & HOURS + RESTAURANT PROFILE & PUBLIC PAGE
  // =========================================================================
  app.patch('/api/owner/:restaurantId/status', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const body = req.body || {};
    db.transaction(() => {
      db.prepare(
        `UPDATE restaurant_settings SET
           is_open = COALESCE(?, is_open),
           online_ordering_paused = COALESCE(?, online_ordering_paused),
           qr_ordering_enabled = COALESCE(?, qr_ordering_enabled),
           pos_enabled = COALESCE(?, pos_enabled),
           kitchen_enabled = COALESCE(?, kitchen_enabled)
         WHERE restaurant_id = ?`
      ).run(
        typeof body.isOpen === 'boolean' ? (body.isOpen ? 1 : 0) : null,
        typeof body.onlineOrderingPaused === 'boolean' ? (body.onlineOrderingPaused ? 1 : 0) : null,
        typeof body.qrOrderingEnabled === 'boolean' ? (body.qrOrderingEnabled ? 1 : 0) : null,
        typeof body.posEnabled === 'boolean' ? (body.posEnabled ? 1 : 0) : null,
        typeof body.kitchenEnabled === 'boolean' ? (body.kitchenEnabled ? 1 : 0) : null,
        restId
      );
      if (body.openingHours && typeof body.openingHours === 'object') {
        db.prepare(`UPDATE restaurants SET opening_hours_json = ?, updated_at = datetime('now') WHERE id = ?`).run(
          JSON.stringify(body.openingHours),
          restId
        );
      }
      recordOwnerAudit(restId, req.authUser!.id, 'OPERATING_STATUS_UPDATED', 'restaurant', restId, body);
    })();
    emitRealtimeEvent(restId, `rest:${restId}:all`, 'restaurant.status.updated', body);
    res.json({ ok: true });
  });

  app.put('/api/owner/:restaurantId/profile', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      name: z.string().min(2).max(120).optional(),
      description: z.string().max(1000).optional(),
      category: z.string().max(80).optional(),
      cuisine: z.string().max(120).optional(),
      phone: z.string().max(30).optional(),
      email: z.string().email().or(z.literal('')).optional(),
      website: z.string().max(200).optional(),
      logoUrl: z.string().max(500).optional(),
      coverUrl: z.string().max(500).optional(),
      country: z.string().max(60).optional(),
      state: z.string().max(60).optional(),
      city: z.string().max(80).optional(),
      postalCode: z.string().max(20).optional(),
      latitude: z.string().max(30).optional(),
      longitude: z.string().max(30).optional(),
      capacity: z.number().int().min(1).max(2000).optional(),
      publicPageStatus: z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED']).optional(),
      socialLinks: z.record(z.string(), z.string()).optional(),
      openingHours: z.record(z.string(), z.string()).optional(),
      diningOptions: z.record(z.string(), z.boolean()).optional(),
      gallery: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
      return;
    }
    const d = parsed.data;
    db.transaction(() => {
      db.prepare(
        `UPDATE restaurants SET
           name = COALESCE(?, name),
           description = COALESCE(?, description),
           category = COALESCE(?, category),
           cuisine = COALESCE(?, cuisine),
           phone = COALESCE(?, phone),
           email = COALESCE(?, email),
           website = COALESCE(?, website),
           logo_url = COALESCE(?, logo_url),
           cover_url = COALESCE(?, cover_url),
           country = COALESCE(?, country),
           state = COALESCE(?, state),
           city = COALESCE(?, city),
           postal_code = COALESCE(?, postal_code),
           latitude = COALESCE(?, latitude),
           longitude = COALESCE(?, longitude),
           capacity = COALESCE(?, capacity),
           public_page_status = COALESCE(?, public_page_status),
           social_links_json = COALESCE(?, social_links_json),
           opening_hours_json = COALESCE(?, opening_hours_json),
           dining_options_json = COALESCE(?, dining_options_json),
           gallery_json = COALESCE(?, gallery_json),
           updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        d.name ?? null,
        d.description ?? null,
        d.category ?? null,
        d.cuisine ?? null,
        d.phone ?? null,
        d.email ?? null,
        d.website ?? null,
        d.logoUrl ?? null,
        d.coverUrl ?? null,
        d.country ?? null,
        d.state ?? null,
        d.city ?? null,
        d.postalCode ?? null,
        d.latitude ?? null,
        d.longitude ?? null,
        d.capacity ?? null,
        d.publicPageStatus ?? null,
        d.socialLinks ? JSON.stringify(d.socialLinks) : null,
        d.openingHours ? JSON.stringify(d.openingHours) : null,
        d.diningOptions ? JSON.stringify(d.diningOptions) : null,
        d.gallery ? JSON.stringify(d.gallery) : null,
        restId
      );
      recordOwnerAudit(restId, req.authUser!.id, 'RESTAURANT_PROFILE_UPDATED', 'restaurant', restId);
    })();
    res.json({ ok: true });
  });

  // =========================================================================
  // 4. BRANCHES, FLOORS, TABLES & RESERVATIONS
  // =========================================================================
  app.patch('/api/owner/:restaurantId/branches/:branchId', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const branch = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(req.params.branchId, restId);
    if (!branch) {
      res.status(404).json({ error: 'Branch not found in your restaurant.' });
      return;
    }
    const { name, address, phone, operatingStatus, managerUserId } = req.body || {};
    if (managerUserId) {
      const staffMember = db
        .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
        .get(restId, managerUserId);
      if (!staffMember) {
        res.status(400).json({ error: 'Selected manager must belong to your restaurant.' });
        return;
      }
    }
    db.prepare(
      `UPDATE branches SET
         name = COALESCE(?, name),
         address = COALESCE(?, address),
         phone = COALESCE(?, phone),
         operating_status = COALESCE(?, operating_status),
         manager_user_id = CASE WHEN ? IS NOT NULL THEN ? ELSE manager_user_id END
       WHERE id = ? AND restaurant_id = ?`
    ).run(name ?? null, address ?? null, phone ?? null, operatingStatus ?? null, managerUserId !== undefined ? 1 : null, managerUserId || null, req.params.branchId, restId);
    recordOwnerAudit(restId, req.authUser!.id, 'BRANCH_UPDATED', 'branch', req.params.branchId);
    res.json({ ok: true });
  });

  app.patch('/api/owner/:restaurantId/tables/:tableId/layout', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      code: z.string().min(1).max(16).optional(),
      capacity: z.number().int().min(1).max(30).optional(),
      floorId: z.string().optional(),
      shape: z.enum(['SQUARE', 'ROUND', 'RECT']).optional(),
      posX: z.number().int().min(0).max(2000).optional(),
      posY: z.number().int().min(0).max(2000).optional(),
      widthPx: z.number().int().min(60).max(240).optional(),
      heightPx: z.number().int().min(60).max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid table layout parameters.' });
      return;
    }
    const d = parsed.data;
    const info = db
      .prepare(
        `UPDATE tables SET
           code = COALESCE(?, code),
           capacity = COALESCE(?, capacity),
           floor_id = COALESCE(?, floor_id),
           shape = COALESCE(?, shape),
           pos_x = COALESCE(?, pos_x),
           pos_y = COALESCE(?, pos_y),
           width_px = COALESCE(?, width_px),
           height_px = COALESCE(?, height_px)
         WHERE id = ? AND restaurant_id = ?`
      )
      .run(d.code?.toUpperCase() ?? null, d.capacity ?? null, d.floorId ?? null, d.shape ?? null, d.posX ?? null, d.posY ?? null, d.widthPx ?? null, d.heightPx ?? null, req.params.tableId, restId);
    if (!info.changes) {
      res.status(404).json({ error: 'Table not found in your restaurant.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/owner/:restaurantId/tables/:tableId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const activeOrders = db
      .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE restaurant_id = ? AND table_id = ? AND status NOT IN ('COMPLETED', 'CANCELLED')`)
      .get(restId, req.params.tableId) as { cnt: number };
    if (activeOrders.cnt > 0) {
      res.status(409).json({ error: 'Cannot delete a table with active open orders.' });
      return;
    }
    const info = db.prepare(`DELETE FROM tables WHERE id = ? AND restaurant_id = ?`).run(req.params.tableId, restId);
    if (!info.changes) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    recordOwnerAudit(restId, req.authUser!.id, 'TABLE_DELETED', 'table', req.params.tableId);
    res.json({ ok: true });
  });

  // Table Reservations & Waitlist
  app.get('/api/owner/:restaurantId/reservations', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER']), (req, res) => {
    const rows = db
      .prepare(
        `SELECT tr.*, t.code as table_code, b.name as branch_name
         FROM table_reservations tr
         JOIN branches b ON b.id = tr.branch_id
         LEFT JOIN tables t ON t.id = tr.table_id
         WHERE tr.restaurant_id = ?
         ORDER BY tr.reserved_for ASC, tr.created_at DESC LIMIT 80`
      )
      .all(req.params.restaurantId);
    res.json({ reservations: rows });
  });

  app.post('/api/owner/:restaurantId/reservations', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      branchId: z.string().min(2),
      tableId: z.string().optional(),
      customerName: z.string().min(2).max(80),
      customerPhone: z.string().min(8).max(20),
      partySize: z.number().int().min(1).max(30),
      reservedFor: z.string().min(4),
      status: z.enum(['CONFIRMED', 'WAITLIST']).default('CONFIRMED'),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation details.' });
      return;
    }
    const branch = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(parsed.data.branchId, restId);
    if (!branch) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    const id = `res_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO table_reservations (id, restaurant_id, branch_id, table_id, customer_name, customer_phone, party_size, reserved_for, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      restId,
      parsed.data.branchId,
      parsed.data.tableId || null,
      parsed.data.customerName.trim(),
      parsed.data.customerPhone.trim(),
      parsed.data.partySize,
      parsed.data.reservedFor,
      parsed.data.status,
      parsed.data.notes || null
    );
    res.status(201).json({ id });
  });

  app.patch('/api/owner/:restaurantId/reservations/:resId', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER']), (req, res) => {
    const restId = req.params.restaurantId;
    const status = String(req.body?.status || '');
    if (!['CONFIRMED', 'WAITLIST', 'SEATED', 'CANCELLED', 'COMPLETED'].includes(status)) {
      res.status(400).json({ error: 'Invalid reservation status.' });
      return;
    }
    const info = db
      .prepare(`UPDATE table_reservations SET status = ? WHERE id = ? AND restaurant_id = ?`)
      .run(status, req.params.resId, restId);
    if (!info.changes) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // 5. FULL MENU CATEGORIES & ITEMS CRUD
  // =========================================================================
  app.patch('/api/owner/:restaurantId/menu/categories/:categoryId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const { name, isActive, sortOrder } = req.body || {};
    const info = db
      .prepare(
        `UPDATE menu_categories SET
           name = COALESCE(?, name),
           is_active = COALESCE(?, is_active),
           sort_order = COALESCE(?, sort_order)
         WHERE id = ? AND restaurant_id = ?`
      )
      .run(name ?? null, typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null, typeof sortOrder === 'number' ? sortOrder : null, req.params.categoryId, restId);
    if (!info.changes) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/owner/:restaurantId/menu/categories/:categoryId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const info = db
      .prepare(`DELETE FROM menu_categories WHERE id = ? AND restaurant_id = ?`)
      .run(req.params.categoryId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.put('/api/owner/:restaurantId/menu/items/:itemId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      categoryId: z.string().optional(),
      name: z.string().min(2).max(100).optional(),
      description: z.string().min(2).max(400).optional(),
      pricePaise: z.number().int().min(100).optional(),
      discountedPricePaise: z.number().int().min(0).nullable().optional(),
      foodType: z.enum(['VEG', 'NON_VEG', 'VEGAN', 'EGG', 'OTHER']).optional(),
      prepMinutes: z.number().int().min(1).max(180).optional(),
      isAvailable: z.boolean().optional(),
      isPopular: z.boolean().optional(),
      isChefSpecial: z.boolean().optional(),
      mealPeriod: z.enum(['ALL_DAY', 'BREAKFAST', 'LUNCH', 'DINNER', 'SEASONAL']).optional(),
      imageUrl: z.string().nullable().optional(),
      tags: z.array(z.string()).optional(),
      allergens: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu item payload.' });
      return;
    }
    const d = parsed.data;
    const isVeg = d.foodType ? (d.foodType === 'VEG' || d.foodType === 'VEGAN' ? 1 : 0) : null;
    const info = db
      .prepare(
        `UPDATE menu_items SET
           category_id = COALESCE(?, category_id),
           name = COALESCE(?, name),
           description = COALESCE(?, description),
           price_paise = COALESCE(?, price_paise),
           discounted_price_paise = CASE WHEN ? IS NOT NULL THEN ? ELSE discounted_price_paise END,
           food_type = COALESCE(?, food_type),
           is_veg = COALESCE(?, is_veg),
           prep_minutes = COALESCE(?, prep_minutes),
           is_available = COALESCE(?, is_available),
           is_popular = COALESCE(?, is_popular),
           is_chef_special = COALESCE(?, is_chef_special),
           meal_period = COALESCE(?, meal_period),
           image_url = CASE WHEN ? IS NOT NULL THEN ? ELSE image_url END,
           tags_json = COALESCE(?, tags_json),
           allergens_json = COALESCE(?, allergens_json)
         WHERE id = ? AND restaurant_id = ?`
      )
      .run(
        d.categoryId ?? null,
        d.name ?? null,
        d.description ?? null,
        d.pricePaise ?? null,
        d.discountedPricePaise !== undefined ? 1 : null,
        d.discountedPricePaise ?? null,
        d.foodType ?? null,
        isVeg,
        d.prepMinutes ?? null,
        typeof d.isAvailable === 'boolean' ? (d.isAvailable ? 1 : 0) : null,
        typeof d.isPopular === 'boolean' ? (d.isPopular ? 1 : 0) : null,
        typeof d.isChefSpecial === 'boolean' ? (d.isChefSpecial ? 1 : 0) : null,
        d.mealPeriod ?? null,
        d.imageUrl !== undefined ? 1 : null,
        d.imageUrl ?? null,
        d.tags ? JSON.stringify(d.tags) : null,
        d.allergens ? JSON.stringify(d.allergens) : null,
        req.params.itemId,
        restId
      );
    if (!info.changes) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    recordOwnerAudit(restId, req.authUser!.id, 'MENU_ITEM_UPDATED', 'menu_item', req.params.itemId);
    res.json({ ok: true });
  });

  app.delete('/api/owner/:restaurantId/menu/items/:itemId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const info = db.prepare(`DELETE FROM menu_items WHERE id = ? AND restaurant_id = ?`).run(req.params.itemId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    recordOwnerAudit(req.params.restaurantId, req.authUser!.id, 'MENU_ITEM_DELETED', 'menu_item', req.params.itemId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 6. KITCHEN STATIONS, STAFF LIFECYCLE, SHIFTS & ATTENDANCE
  // =========================================================================
  app.post('/api/owner/:restaurantId/kitchen/stations', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({ name: z.string().min(2).max(50), code: z.string().min(2).max(20) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Station name and code required.' });
      return;
    }
    const id = `kst_${crypto.randomBytes(6).toString('hex')}`;
    try {
      db.prepare(`INSERT INTO kitchen_stations (id, restaurant_id, name, code) VALUES (?, ?, ?, ?)`).run(
        id,
        restId,
        parsed.data.name.trim(),
        parsed.data.code.trim().toUpperCase()
      );
    } catch {
      res.status(409).json({ error: 'Station code already exists.' });
      return;
    }
    res.status(201).json({ id });
  });

  app.delete('/api/owner/:restaurantId/kitchen/stations/:stationId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    db.prepare(`DELETE FROM kitchen_stations WHERE id = ? AND restaurant_id = ?`).run(req.params.stationId, req.params.restaurantId);
    res.json({ ok: true });
  });

  app.patch('/api/owner/:restaurantId/staff/:membershipId', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const member = db
      .prepare(`SELECT id, user_id, role FROM restaurant_members WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.membershipId, restId) as { id: string; user_id: string; role: string } | undefined;
    if (!member) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (member.role === 'OWNER') {
      res.status(403).json({ error: 'Owner account role cannot be reassigned here.' });
      return;
    }
    const schema = z.object({
      role: z.enum(['MANAGER', 'KITCHEN', 'WAITER', 'POS']).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
      branchIds: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff update fields.' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      `UPDATE restaurant_members SET
         role = COALESCE(?, role),
         status = COALESCE(?, status),
         branch_ids_json = COALESCE(?, branch_ids_json)
       WHERE id = ? AND restaurant_id = ?`
    ).run(d.role ?? null, d.status ?? null, d.branchIds ? JSON.stringify(d.branchIds) : null, member.id, restId);
    if (d.status === 'SUSPENDED') {
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(member.user_id);
      disconnectUserSockets(member.user_id);
    }
    recordOwnerAudit(restId, req.authUser!.id, 'STAFF_UPDATED', 'member', member.user_id, d);
    res.json({ ok: true });
  });

  app.post('/api/owner/:restaurantId/staff/:membershipId/revoke-sessions', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const member = db
      .prepare(`SELECT user_id FROM restaurant_members WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.membershipId, restId) as { user_id: string } | undefined;
    if (!member) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(member.user_id);
    disconnectUserSockets(member.user_id);
    recordOwnerAudit(restId, req.authUser!.id, 'STAFF_SESSIONS_REVOKED', 'member', member.user_id);
    res.json({ ok: true });
  });

  // Shifts & Attendance
  app.get('/api/owner/:restaurantId/attendance', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const attendance = db
      .prepare(
        `SELECT sa.*, u.full_name, rm.role, b.name as branch_name
         FROM staff_attendance sa
         JOIN users u ON u.id = sa.user_id
         JOIN branches b ON b.id = sa.branch_id
         LEFT JOIN restaurant_members rm ON rm.user_id = sa.user_id AND rm.restaurant_id = sa.restaurant_id
         WHERE sa.restaurant_id = ?
         ORDER BY sa.shift_date DESC, sa.created_at DESC LIMIT 80`
      )
      .all(restId);

    const shifts = db
      .prepare(
        `SELECT ss.*, u.full_name, rm.role, b.name as branch_name
         FROM staff_shifts ss
         JOIN users u ON u.id = ss.user_id
         JOIN branches b ON b.id = ss.branch_id
         LEFT JOIN restaurant_members rm ON rm.user_id = ss.user_id AND rm.restaurant_id = ss.restaurant_id
         WHERE ss.restaurant_id = ?
         ORDER BY ss.started_at DESC LIMIT 60`
      )
      .all(restId);

    res.json({ attendance, shifts });
  });

  app.post('/api/owner/:restaurantId/attendance', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      userId: z.string().min(2),
      branchId: z.string().min(2),
      shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      status: z.enum(['PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'WORKING']),
      notes: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance input.' });
      return;
    }
    const validStaff = db
      .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
      .get(restId, parsed.data.userId);
    const validBranch = db.prepare(`SELECT 1 FROM branches WHERE id = ? AND restaurant_id = ?`).get(parsed.data.branchId, restId);
    if (!validStaff || !validBranch) {
      res.status(403).json({ error: 'Staff member or branch does not belong to your restaurant.' });
      return;
    }
    const id = `att_${crypto.randomBytes(6).toString('hex')}`;
    const checkIn = ['PRESENT', 'WORKING', 'LATE'].includes(parsed.data.status) ? new Date().toISOString() : null;
    db.prepare(
      `INSERT INTO staff_attendance (id, restaurant_id, branch_id, user_id, shift_date, status, check_in_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, restId, parsed.data.branchId, parsed.data.userId, parsed.data.shiftDate, parsed.data.status, checkIn, parsed.data.notes || null);
    res.status(201).json({ id });
  });

  app.post('/api/owner/:restaurantId/shifts', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      userId: z.string().min(2),
      branchId: z.string().min(2),
      shiftName: z.string().min(2).max(60),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Staff member, branch, and shift name are required.' });
      return;
    }
    const validStaff = db
      .prepare(`SELECT 1 FROM restaurant_members WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'`)
      .get(restId, parsed.data.userId);
    if (!validStaff) {
      res.status(403).json({ error: 'Staff member does not belong to this restaurant.' });
      return;
    }
    const id = `shf_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO staff_shifts (id, restaurant_id, branch_id, user_id, shift_name, status)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE')`
    ).run(id, restId, parsed.data.branchId, parsed.data.userId, parsed.data.shiftName.trim());
    res.status(201).json({ id });
  });

  app.patch('/api/owner/:restaurantId/shifts/:shiftId/end', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const info = db
      .prepare(`UPDATE staff_shifts SET status = 'ENDED', ended_at = datetime('now') WHERE id = ? AND restaurant_id = ?`)
      .run(req.params.shiftId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Shift not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // =========================================================================
  // 7. TRANSACTIONS, EXPENSES, SUPPLIERS, PURCHASE ORDERS & RECIPES
  // =========================================================================
  app.get('/api/owner/:restaurantId/transactions', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const payments = db
      .prepare(
        `SELECT p.*, b.invoice_number, b.total_paise as bill_total_paise, t.code as table_code
         FROM payments p
         JOIN bills b ON b.id = p.bill_id
         JOIN tables t ON t.id = b.table_id
         WHERE p.restaurant_id = ?
         ORDER BY p.created_at DESC LIMIT 100`
      )
      .all(restId);

    const subscriptionInvoices = db
      .prepare(
        `SELECT pt.*, sp.name as plan_name
         FROM platform_transactions pt
         LEFT JOIN subscriptions sub ON sub.id = pt.subscription_id
         LEFT JOIN subscription_plans sp ON sp.code = sub.plan_code
         WHERE pt.restaurant_id = ?
         ORDER BY pt.created_at DESC LIMIT 50`
      )
      .all(restId);

    res.json({ payments, subscriptionInvoices });
  });

  app.get('/api/owner/:restaurantId/finance', requireAuth, requireTenantRole(['OWNER']), (req, res) => {
    const restId = req.params.restaurantId;
    const expenses = db
      .prepare(`SELECT e.*, b.name as branch_name FROM expenses e LEFT JOIN branches b ON b.id = e.branch_id WHERE e.restaurant_id = ? ORDER BY e.expense_date DESC LIMIT 100`)
      .all(restId);
    const suppliers = db.prepare(`SELECT * FROM suppliers WHERE restaurant_id = ? ORDER BY name ASC`).all(restId);
    const purchaseOrders = db
      .prepare(`SELECT po.*, s.name as supplier_name FROM purchase_orders po LEFT JOIN suppliers s ON s.id = po.supplier_id WHERE po.restaurant_id = ? ORDER BY po.created_at DESC LIMIT 80`)
      .all(restId);
    res.json({ expenses, suppliers, purchaseOrders });
  });

  app.post('/api/owner/:restaurantId/expenses', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      branchId: z.string().optional(),
      name: z.string().min(2).max(100),
      category: z.enum(['RENT', 'SALARIES', 'UTILITIES', 'RAW_MATERIALS', 'MAINTENANCE', 'MARKETING', 'DELIVERY', 'OTHER']),
      amountPaise: z.number().int().min(100),
      expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      paymentMethod: z.string().min(2).max(40).default('BANK_TRANSFER'),
      vendor: z.string().max(100).optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense details.' });
      return;
    }
    const id = `exp_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO expenses (id, restaurant_id, branch_id, name, category, amount_paise, expense_date, payment_method, vendor, notes, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      restId,
      parsed.data.branchId || null,
      parsed.data.name.trim(),
      parsed.data.category,
      parsed.data.amountPaise,
      parsed.data.expenseDate,
      parsed.data.paymentMethod,
      parsed.data.vendor || null,
      parsed.data.notes || null,
      req.authUser!.id
    );
    recordOwnerAudit(restId, req.authUser!.id, 'EXPENSE_RECORDED', 'expense', id);
    res.status(201).json({ id });
  });

  app.delete('/api/owner/:restaurantId/expenses/:expenseId', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req, res) => {
    const info = db.prepare(`DELETE FROM expenses WHERE id = ? AND restaurant_id = ?`).run(req.params.expenseId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/owner/:restaurantId/suppliers', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      name: z.string().min(2).max(100),
      contactName: z.string().max(80).optional(),
      phone: z.string().max(30).optional(),
      email: z.string().email().or(z.literal('')).optional(),
      address: z.string().max(240).optional(),
      categories: z.array(z.string()).default([]),
      outstandingPaise: z.number().int().min(0).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid supplier details.' });
      return;
    }
    const id = `sup_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO suppliers (id, restaurant_id, name, contact_name, phone, email, address, categories_json, outstanding_paise)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      restId,
      parsed.data.name.trim(),
      parsed.data.contactName || null,
      parsed.data.phone || null,
      parsed.data.email || null,
      parsed.data.address || null,
      JSON.stringify(parsed.data.categories),
      parsed.data.outstandingPaise
    );
    res.status(201).json({ id });
  });

  app.post('/api/owner/:restaurantId/purchase-orders', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      branchId: z.string().optional(),
      supplierId: z.string().optional(),
      vendorName: z.string().min(2).max(100),
      itemsSummary: z.string().min(2).max(500),
      totalPaise: z.number().int().min(100),
      purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid purchase order.' });
      return;
    }
    const id = `po_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO purchase_orders (id, restaurant_id, branch_id, supplier_id, vendor_name, items_json, total_paise, purchase_date, notes, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      restId,
      parsed.data.branchId || null,
      parsed.data.supplierId || null,
      parsed.data.vendorName.trim(),
      JSON.stringify([{ summary: parsed.data.itemsSummary }]),
      parsed.data.totalPaise,
      parsed.data.purchaseDate,
      parsed.data.notes || null,
      req.authUser!.id
    );
    res.status(201).json({ id });
  });

  app.patch('/api/owner/:restaurantId/purchase-orders/:poId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const { approvalStatus, receivedStatus } = req.body || {};
    const info = db
      .prepare(
        `UPDATE purchase_orders SET
           approval_status = COALESCE(?, approval_status),
           received_status = COALESCE(?, received_status)
         WHERE id = ? AND restaurant_id = ?`
      )
      .run(approvalStatus ?? null, receivedStatus ?? null, req.params.poId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Recipes & Ingredient Mapping
  app.get('/api/owner/:restaurantId/recipes', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN']), (req, res) => {
    const rows = db
      .prepare(
        `SELECT rm.*, mi.name as dish_name, ing.name as ingredient_name, ing.stock_qty
         FROM recipe_mappings rm
         JOIN menu_items mi ON mi.id = rm.menu_item_id
         JOIN ingredients ing ON ing.id = rm.ingredient_id
         WHERE rm.restaurant_id = ?
         ORDER BY mi.name ASC`
      )
      .all(req.params.restaurantId);
    res.json({ recipes: rows });
  });

  app.post('/api/owner/:restaurantId/recipes', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      menuItemId: z.string().min(2),
      ingredientId: z.string().min(2),
      qtyPerServing: z.number().positive(),
      unit: z.string().min(1).max(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dish, ingredient, and positive quantity required.' });
      return;
    }
    const item = db.prepare(`SELECT id FROM menu_items WHERE id = ? AND restaurant_id = ?`).get(parsed.data.menuItemId, restId);
    const ing = db.prepare(`SELECT id FROM ingredients WHERE id = ? AND restaurant_id = ?`).get(parsed.data.ingredientId, restId);
    if (!item || !ing) {
      res.status(404).json({ error: 'Menu item or ingredient not found in this restaurant.' });
      return;
    }
    const id = `rcp_${crypto.randomBytes(6).toString('hex')}`;
    try {
      db.prepare(
        `INSERT INTO recipe_mappings (id, restaurant_id, menu_item_id, ingredient_id, qty_per_serving, unit)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, restId, parsed.data.menuItemId, parsed.data.ingredientId, parsed.data.qtyPerServing, parsed.data.unit);
    } catch {
      res.status(409).json({ error: 'This ingredient is already mapped to the selected dish.' });
      return;
    }
    res.status(201).json({ id });
  });

  app.delete('/api/owner/:restaurantId/recipes/:recipeId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    db.prepare(`DELETE FROM recipe_mappings WHERE id = ? AND restaurant_id = ?`).run(req.params.recipeId, req.params.restaurantId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 8. CUSTOMER CRM, REVIEWS, COUPONS & LOYALTY
  // =========================================================================
  app.get('/api/owner/:restaurantId/customers', requireAuth, requireTenantRole(['OWNER']), (req, res) => {
    const restId = req.params.restaurantId;
    const customers = db
      .prepare(
        `SELECT c.id, c.name, c.phone, c.created_at,
                u.email,
                COUNT(DISTINCT o.id) as total_orders,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN o.total_paise ELSE 0 END), 0) as total_spend_paise,
                MAX(o.created_at) as last_order_at,
                MIN(o.created_at) as first_order_at,
                COALESCE(la.points_balance, 0) as loyalty_points,
                COALESCE(la.tier, 'BRONZE') as loyalty_tier
         FROM customers c
         JOIN orders o ON o.customer_id = c.id AND o.restaurant_id = ?
         LEFT JOIN users u ON u.id = c.user_id
         LEFT JOIN loyalty_accounts la ON la.customer_id = c.id AND la.restaurant_id = ?
         WHERE c.anonymized_at IS NULL
         GROUP BY c.id
         ORDER BY total_spend_paise DESC, last_order_at DESC
         LIMIT 150`
      )
      .all(restId, restId);
    res.json({ customers });
  });

  app.post('/api/owner/:restaurantId/reviews/:reviewId/reply', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const replyText = String(req.body?.replyText || '').trim();
    if (replyText.length < 2) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }
    const info = db
      .prepare(`UPDATE reviews SET reply_text = ?, replied_at = datetime('now') WHERE id = ? AND restaurant_id = ?`)
      .run(replyText, req.params.reviewId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/owner/:restaurantId/reviews/:reviewId/report', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const info = db
      .prepare(`UPDATE reviews SET is_abused_reported = 1 WHERE id = ? AND restaurant_id = ?`)
      .run(req.params.reviewId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/owner/:restaurantId/coupons/:couponId', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const isActive = req.body?.isActive ? 1 : 0;
    const info = db
      .prepare(`UPDATE coupons SET is_active = ? WHERE id = ? AND restaurant_id = ?`)
      .run(isActive, req.params.couponId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.put('/api/owner/:restaurantId/loyalty/settings', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      loyaltyEnabled: z.boolean(),
      pointsPer100: z.number().int().min(1).max(500),
      redeemThreshold: z.number().int().min(10).max(50000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid loyalty configuration.' });
      return;
    }
    db.prepare(
      `UPDATE restaurant_settings SET
         loyalty_enabled = ?, loyalty_points_per_100 = ?, loyalty_redeem_threshold = ?
       WHERE restaurant_id = ?`
    ).run(parsed.data.loyaltyEnabled ? 1 : 0, parsed.data.pointsPer100, parsed.data.redeemThreshold, restId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 9. REPORTS & CSV EXPORTS (Tenant-Isolated)
  // =========================================================================
  app.get('/api/owner/:restaurantId/reports', requireAuth, requireTenantRole(['OWNER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const win = resolveOwnerDateWindow(req);
    const channel = typeof req.query.channel === 'string' && ['QR', 'POS'].includes(req.query.channel) ? req.query.channel : '';
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId !== 'ALL' ? req.query.branchId : '';
    if (branchId) {
      const b = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(branchId, restId);
      if (!b) {
        res.status(403).json({ error: 'Unauthorized branch scope.' });
        return;
      }
    }

    const extraSql = `${branchId ? ' AND o.branch_id = ?' : ''}${channel ? ' AND o.source = ?' : ''}`;
    const params: unknown[] = [restId];
    if (branchId) params.push(branchId);
    if (channel) params.push(channel);

    const rows = db
      .prepare(
        `SELECT o.order_number, o.source, o.status, o.subtotal_paise, o.gst_paise, o.discount_paise, o.total_paise,
                o.created_at, t.code as table_code, b.name as branch_name
         FROM orders o
         JOIN tables t ON t.id = o.table_id
         JOIN branches b ON b.id = o.branch_id
         WHERE o.restaurant_id = ? ${extraSql}
           AND datetime(o.created_at) >= ${win.currentStartExpr} AND datetime(o.created_at) <= ${win.currentEndExpr}
         ORDER BY o.created_at DESC LIMIT 500`
      )
      .all(...params) as Array<Record<string, unknown>>;

    if (String(req.query.format || '') === 'csv') {
      const header = ['Order Number', 'Branch', 'Table', 'Channel', 'Status', 'Subtotal (INR)', 'Tax (INR)', 'Discount (INR)', 'Total (INR)', 'Created At'];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.order_number,
            r.branch_name,
            r.table_code,
            r.source,
            r.status,
            (Number(r.subtotal_paise) / 100).toFixed(2),
            (Number(r.gst_paise) / 100).toFixed(2),
            (Number(r.discount_paise) / 100).toFixed(2),
            (Number(r.total_paise) / 100).toFixed(2),
            r.created_at,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="sanju-report-${restId}.csv"`);
      res.send(lines.join('\n'));
      return;
    }

    const categoryPerf = db
      .prepare(
        `SELECT mc.name as category_name,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN oi.quantity ELSE 0 END), 0) as qty_sold,
                COALESCE(SUM(CASE WHEN o.status != 'CANCELLED' THEN oi.line_total_paise ELSE 0 END), 0) as revenue_paise
         FROM menu_categories mc
         LEFT JOIN menu_items mi ON mi.category_id = mc.id
         LEFT JOIN order_items oi ON oi.menu_item_id = mi.id
         LEFT JOIN orders o ON o.id = oi.order_id AND datetime(o.created_at) >= ${win.currentStartExpr}
         WHERE mc.restaurant_id = ?
         GROUP BY mc.id`
      )
      .all(restId);

    const paymentMethods = db
      .prepare(
        `SELECT method, COUNT(*) as count, COALESCE(SUM(amount_paise), 0) as total_paise, COALESCE(SUM(refunded_paise), 0) as refunded_paise
         FROM payments
         WHERE restaurant_id = ? AND status IN ('VERIFIED', 'REFUNDED', 'PARTIALLY_REFUNDED')
           AND datetime(created_at) >= ${win.currentStartExpr} AND datetime(created_at) <= ${win.currentEndExpr}
         GROUP BY method`
      )
      .all(restId);

    res.json({ orders: rows, categoryPerf, paymentMethods });
  });

  // =========================================================================
  // 10. NOTIFICATIONS, ANNOUNCEMENTS, TICKETS & OWNER SECURITY/PROFILE
  // =========================================================================
  app.get('/api/owner/:restaurantId/notifications', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const notifications = db
      .prepare(`SELECT * FROM owner_notifications WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 80`)
      .all(restId);
    const announcements = db
      .prepare(`SELECT * FROM restaurant_announcements WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 40`)
      .all(restId);
    res.json({ notifications, announcements });
  });

  app.patch('/api/owner/:restaurantId/notifications/read-all', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    db.prepare(`UPDATE owner_notifications SET is_read = 1 WHERE restaurant_id = ?`).run(req.params.restaurantId);
    res.json({ ok: true });
  });

  app.post('/api/owner/:restaurantId/announcements', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      title: z.string().min(2).max(120),
      message: z.string().min(4).max(500),
      audience: z.enum(['ALL', 'STAFF', 'CUSTOMERS']).default('ALL'),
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
    ).run(id, restId, parsed.data.title.trim(), parsed.data.message.trim(), parsed.data.audience, req.authUser!.id);
    res.status(201).json({ id });
  });

  app.get('/api/owner/:restaurantId/tickets', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const tickets = db
      .prepare(`SELECT * FROM support_tickets WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 50`)
      .all(restId) as Array<Record<string, unknown>>;

    const withMessages = tickets.map((t) => ({
      ...t,
      messages: db
        .prepare(
          `SELECT sm.id, sm.sender_role, sm.message, sm.created_at, u.full_name as sender_name
           FROM support_messages sm JOIN users u ON u.id = sm.sender_user_id
           WHERE sm.ticket_id = ? AND sm.is_internal_note = 0
           ORDER BY sm.created_at ASC`
        )
        .all(t.id),
    }));
    res.json({ tickets: withMessages });
  });

  app.post('/api/owner/:restaurantId/tickets/:ticketId/messages', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const ticket = db
      .prepare(`SELECT id FROM support_tickets WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.ticketId, restId);
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found in your restaurant.' });
      return;
    }
    const message = String(req.body?.message || '').trim();
    if (message.length < 2) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }
    const id = `smsg_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_user_id, sender_role, message, is_internal_note)
       VALUES (?, ?, ?, 'OWNER', ?, 0)`
    ).run(id, req.params.ticketId, req.authUser!.id, message);
    db.prepare(`UPDATE support_tickets SET updated_at = datetime('now') WHERE id = ?`).run(req.params.ticketId);
    emitAdminEvent('admin.ticket.replied', { ticketId: req.params.ticketId, restaurantId: restId });
    res.status(201).json({ id });
  });

  app.get('/api/owner/:restaurantId/security', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const userRow = db
      .prepare(
        `SELECT id, full_name, email, phone, avatar_url, mfa_enabled, last_login_at, language_pref, timezone_pref, notification_prefs_json
         FROM users WHERE id = ?`
      )
      .get(userId);
    const activeSessions = db
      .prepare(
        `SELECT id, ip_address, device_label, last_seen_at, created_at, expires_at,
                CASE WHEN token_jti = ? THEN 1 ELSE 0 END as is_current
         FROM admin_sessions
         WHERE user_id = ? AND is_revoked = 0 AND datetime(expires_at) > datetime('now')
         ORDER BY last_seen_at DESC`
      )
      .all(req.tokenPayload?.sessionId || '', userId);
    const loginHistory = db
      .prepare(
        `SELECT id, event_type, severity, ip_address, user_agent, created_at
         FROM security_events WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 20`
      )
      .all(userId);
    res.json({ profile: userRow, activeSessions, loginHistory });
  });

  // Update permitted Owner profile fields ONLY (Login email/password strictly blocked here)
  app.patch('/api/owner/:restaurantId/profile', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    if (req.body?.email !== undefined || req.body?.password !== undefined || req.body?.newPassword !== undefined) {
      res.status(403).json({
        error: 'Login email and password cannot be changed independently. Submit a credential assistance request to SANJU Super Admin.',
      });
      return;
    }
    const schema = z.object({
      fullName: z.string().min(2).max(80).optional(),
      phone: z.string().max(24).optional(),
      avatarUrl: z.string().max(400).optional(),
      languagePref: z.enum(['en', 'hi', 'mr']).optional(),
      timezonePref: z.string().max(60).optional(),
      notificationPrefs: z.record(z.string(), z.boolean()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload.' });
      return;
    }
    const d = parsed.data;
    db.prepare(
      `UPDATE users SET
         full_name = COALESCE(?, full_name),
         phone = COALESCE(?, phone),
         avatar_url = COALESCE(?, avatar_url),
         language_pref = COALESCE(?, language_pref),
         timezone_pref = COALESCE(?, timezone_pref),
         notification_prefs_json = COALESCE(?, notification_prefs_json),
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      d.fullName ?? null,
      d.phone ?? null,
      d.avatarUrl ?? null,
      d.languagePref ?? null,
      d.timezonePref ?? null,
      d.notificationPrefs ? JSON.stringify(d.notificationPrefs) : null,
      req.authUser!.id
    );
    res.json({ ok: true, user: buildUserProfileResponse(req.authUser!.id) });
  });

  app.post('/api/owner/:restaurantId/security/sessions/:sessionId/revoke', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const info = db
      .prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE id = ? AND user_id = ?`)
      .run(req.params.sessionId, req.authUser!.id);
    if (!info.changes) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/owner/:restaurantId/security/credential-request', requireAuth, requireTenantRole(['OWNER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const requestType = String(req.body?.requestType || 'PASSWORD_RESET');
    const details = String(req.body?.details || '').trim();
    if (details.length < 5) {
      res.status(400).json({ error: 'Please explain the credential or plan request for SANJU Super Admin.' });
      return;
    }
    const id = `tkt_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO support_tickets (id, restaurant_id, created_by_user_id, subject, description, priority, category, updated_at)
         VALUES (?, ?, ?, ?, ?, 'HIGH', 'ACCOUNT', datetime('now'))`
      ).run(id, restId, req.authUser!.id, `Owner Credential / Account Request (${requestType})`, details);
      db.prepare(
        `INSERT INTO platform_notifications (id, category, title, message, restaurant_id, severity)
         VALUES (?, 'OWNER', 'Owner Credential Change Requested', ?, ?, 'WARNING')`
      ).run(`ntf_${crypto.randomBytes(6).toString('hex')}`, `${req.authUser!.full_name} requested ${requestType}: ${details.slice(0, 100)}`, restId);
    })();
    emitAdminEvent('admin.ticket.created', { id, restaurantId: restId });
    res.status(201).json({ id });
  });

  // =========================================================================
  // 11. OWNER-CONTROLLED MANAGER & STAFF ACCESS CONTROL CENTER
  // =========================================================================
  app.get(
    '/api/owner/:restaurantId/managers/access-control',
    requireAuth,
    requireTenantRole(['OWNER'], { requireMfaForOwner: true }),
    (req, res) => {
      const restId = req.params.restaurantId;
      const managerRows = db
        .prepare(
          `SELECT rm.id as membership_id, rm.user_id, rm.role, rm.branch_ids_json, rm.status, rm.created_at,
                  u.full_name, u.email, u.username, u.phone, u.last_login_at, u.mfa_enabled
           FROM restaurant_members rm
           JOIN users u ON u.id = rm.user_id
           WHERE rm.restaurant_id = ? AND rm.role = 'MANAGER' AND rm.status != 'REMOVED'
           ORDER BY rm.created_at DESC`
        )
        .all(restId) as Array<Record<string, unknown>>;

      const managers = managerRows.map((m) => {
        const policy = resolveEffectiveManagerPolicy(restId, String(m.user_id));
        const activeSessions = db
          .prepare(
            `SELECT id, ip_address, device_label, last_seen_at, created_at
             FROM admin_sessions
             WHERE user_id = ? AND is_revoked = 0 AND datetime(expires_at) > datetime('now')
             ORDER BY last_seen_at DESC`
          )
          .all(m.user_id);
        const loginHistory = db
          .prepare(
            `SELECT id, event_type, severity, ip_address, created_at
             FROM security_events
             WHERE user_id = ?
             ORDER BY created_at DESC LIMIT 12`
          )
          .all(m.user_id);
        const recentActivity = db
          .prepare(
            `SELECT id, action, target_type, target_id, result, reason, created_at
             FROM audit_logs
             WHERE restaurant_id = ? AND actor_user_id = ?
             ORDER BY created_at DESC LIMIT 15`
          )
          .all(restId, m.user_id);

        return {
          ...m,
          branchIds: JSON.parse(String(m.branch_ids_json || '[]')) as string[],
          policy,
          activeSessions,
          loginHistory,
          recentActivity,
        };
      });

      const branches = db
        .prepare(`SELECT id, name, address, is_primary FROM branches WHERE restaurant_id = ? ORDER BY is_primary DESC, name ASC`)
        .all(restId);

      res.json({
        managers,
        branches,
        modules: MANAGER_MODULES.map((id) => ({ id, ...MODULE_CAPABILITIES[id] })),
        defaultPreset: createDefaultRestrictedManagerPermissions(),
      });
    }
  );

  app.post(
    '/api/owner/:restaurantId/managers/invite',
    requireAuth,
    requireTenantRole(['OWNER'], { requireMfaForOwner: true }),
    (req: AuthedRequest, res) => {
      const restId = req.params.restaurantId;
      const schema = z.object({
        fullName: z.string().min(2).max(80),
        email: z.string().email().optional(),
        username: z.string().min(3).max(40).optional(),
        phone: z.string().optional(),
        tempPassword: z.string().min(8).max(64),
        branchIds: z.array(z.string()).min(1, 'Assign at least one branch to the Manager'),
        permissions: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
        financialAccess: z.boolean().default(false),
        refundLimitPaise: z.number().int().min(0).default(0),
        discountLimitBps: z.number().int().min(0).max(10000).default(0),
        maxPoLimitPaise: z.number().int().min(0).default(0),
        workHoursStart: z.string().nullable().optional(),
        workHoursEnd: z.string().nullable().optional(),
        allowedDays: z.array(z.string()).default(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']),
        canCreateStaff: z.boolean().default(false),
        canEditStaff: z.boolean().default(false),
        canCreateAnnouncements: z.boolean().default(false),
        notes: z.string().max(400).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid manager details.' });
        return;
      }
      const d = parsed.data;
      if (!d.email && !d.username) {
        res.status(400).json({ error: 'Provide either an email or username for Manager sign-in.' });
        return;
      }

      const validBranchRows = db.prepare(`SELECT id FROM branches WHERE restaurant_id = ?`).all(restId) as Array<{ id: string }>;
      const validBranchIds = new Set(validBranchRows.map((b) => b.id));
      if (d.branchIds.some((bid) => !validBranchIds.has(bid))) {
        res.status(400).json({ error: 'All assigned branches must belong to your restaurant.' });
        return;
      }

      const sub = db
        .prepare(`SELECT sp.max_staff FROM subscriptions s JOIN subscription_plans sp ON sp.code = s.plan_code WHERE s.restaurant_id = ?`)
        .get(restId) as { max_staff: number } | undefined;
      const activeCount = (
        db.prepare(`SELECT COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = ? AND status = 'ACTIVE'`).get(restId) as { cnt: number }
      ).cnt;
      if (sub && activeCount >= sub.max_staff) {
        res.status(403).json({ error: `Plan limit of ${sub.max_staff} staff accounts reached.` });
        return;
      }

      const matrix = d.permissions ? sanitizePermissionMatrix(d.permissions) : createDefaultRestrictedManagerPermissions();
      const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
      const membershipId = `mem_${crypto.randomBytes(8).toString('hex')}`;
      const permId = `mperm_${crypto.randomBytes(6).toString('hex')}`;

      try {
        db.transaction(() => {
          db.prepare(
            `INSERT INTO users (id, clerk_user_id, email, phone, username, full_name, password_hash, must_change_password)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          ).run(
            userId,
            `user_mgr_${crypto.randomBytes(6).toString('hex')}`,
            d.email ? d.email.toLowerCase().trim() : null,
            d.phone || null,
            d.username ? d.username.toLowerCase().trim() : null,
            d.fullName.trim(),
            hashPassword(d.tempPassword)
          );

          db.prepare(
            `INSERT INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
             VALUES (?, ?, ?, 'MANAGER', ?, 'ACTIVE')`
          ).run(membershipId, restId, userId, JSON.stringify(d.branchIds));

          db.prepare(
            `INSERT INTO manager_permissions (
               id, membership_id, restaurant_id, user_id, permissions_json,
               financial_access, refund_limit_paise, discount_limit_bps, max_po_limit_paise,
               work_hours_start, work_hours_end, allowed_days_json,
               can_create_staff, can_edit_staff, can_create_announcements, notes, updated_by_user_id
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            permId,
            membershipId,
            restId,
            userId,
            JSON.stringify(matrix),
            d.financialAccess ? 1 : 0,
            d.refundLimitPaise,
            d.discountLimitBps,
            d.maxPoLimitPaise,
            d.workHoursStart || null,
            d.workHoursEnd || null,
            JSON.stringify(d.allowedDays),
            d.canCreateStaff ? 1 : 0,
            d.canEditStaff ? 1 : 0,
            d.canCreateAnnouncements ? 1 : 0,
            d.notes || null,
            req.authUser!.id
          );
        })();
      } catch {
        res.status(409).json({ error: 'A user with that email, username, or phone already exists.' });
        return;
      }

      recordOwnerAudit(restId, req.authUser!.id, 'MANAGER_INVITED_WITH_PERMISSIONS', 'member', userId, {
        branchIds: d.branchIds,
        financialAccess: d.financialAccess,
        refundLimitPaise: d.refundLimitPaise,
      });
      res.status(201).json({ membershipId, userId });
    }
  );

  app.put(
    '/api/owner/:restaurantId/managers/:membershipId/permissions',
    requireAuth,
    requireTenantRole(['OWNER'], { requireMfaForOwner: true }),
    (req: AuthedRequest, res) => {
      const restId = req.params.restaurantId;
      const member = db
        .prepare(`SELECT id, user_id, role FROM restaurant_members WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.membershipId, restId) as { id: string; user_id: string; role: string } | undefined;

      if (!member || member.role === 'OWNER') {
        res.status(404).json({ error: 'Manager membership not found.' });
        return;
      }

      const schema = z.object({
        status: z.enum(['ACTIVE', 'SUSPENDED', 'REMOVED']).optional(),
        branchIds: z.array(z.string()).optional(),
        permissions: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
        financialAccess: z.boolean().optional(),
        refundLimitPaise: z.number().int().min(0).optional(),
        discountLimitBps: z.number().int().min(0).max(10000).optional(),
        maxPoLimitPaise: z.number().int().min(0).optional(),
        workHoursStart: z.string().nullable().optional(),
        workHoursEnd: z.string().nullable().optional(),
        allowedDays: z.array(z.string()).optional(),
        canCreateStaff: z.boolean().optional(),
        canEditStaff: z.boolean().optional(),
        canCreateAnnouncements: z.boolean().optional(),
        notes: z.string().max(400).nullable().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid manager permissions payload.' });
        return;
      }
      const d = parsed.data;

      if (d.branchIds) {
        const validBranchRows = db.prepare(`SELECT id FROM branches WHERE restaurant_id = ?`).all(restId) as Array<{ id: string }>;
        const validBranchIds = new Set(validBranchRows.map((b) => b.id));
        if (d.branchIds.some((bid) => !validBranchIds.has(bid))) {
          res.status(400).json({ error: 'Assigned branches must belong to your restaurant.' });
          return;
        }
      }

      const currentPolicy = resolveEffectiveManagerPolicy(restId, member.user_id);
      const nextMatrix = d.permissions
        ? sanitizePermissionMatrix(d.permissions)
        : currentPolicy?.permissions || createDefaultRestrictedManagerPermissions();

      db.transaction(() => {
        if (d.status !== undefined || d.branchIds !== undefined) {
          db.prepare(
            `UPDATE restaurant_members SET
               status = COALESCE(?, status),
               branch_ids_json = COALESCE(?, branch_ids_json)
             WHERE id = ?`
          ).run(d.status ?? null, d.branchIds ? JSON.stringify(d.branchIds) : null, member.id);
        }

        db.prepare(
          `INSERT INTO manager_permissions (
             id, membership_id, restaurant_id, user_id, permissions_json,
             financial_access, refund_limit_paise, discount_limit_bps, max_po_limit_paise,
             work_hours_start, work_hours_end, allowed_days_json,
             can_create_staff, can_edit_staff, can_create_announcements, notes, updated_by_user_id, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(membership_id) DO UPDATE SET
             permissions_json = excluded.permissions_json,
             financial_access = excluded.financial_access,
             refund_limit_paise = excluded.refund_limit_paise,
             discount_limit_bps = excluded.discount_limit_bps,
             max_po_limit_paise = excluded.max_po_limit_paise,
             work_hours_start = excluded.work_hours_start,
             work_hours_end = excluded.work_hours_end,
             allowed_days_json = excluded.allowed_days_json,
             can_create_staff = excluded.can_create_staff,
             can_edit_staff = excluded.can_edit_staff,
             can_create_announcements = excluded.can_create_announcements,
             notes = excluded.notes,
             updated_by_user_id = excluded.updated_by_user_id,
             updated_at = datetime('now')`
        ).run(
          `mperm_${crypto.randomBytes(6).toString('hex')}`,
          member.id,
          restId,
          member.user_id,
          JSON.stringify(nextMatrix),
          d.financialAccess !== undefined ? (d.financialAccess ? 1 : 0) : currentPolicy?.financialAccess ? 1 : 0,
          d.refundLimitPaise !== undefined ? d.refundLimitPaise : currentPolicy?.refundLimitPaise || 0,
          d.discountLimitBps !== undefined ? d.discountLimitBps : currentPolicy?.discountLimitBps || 0,
          d.maxPoLimitPaise !== undefined ? d.maxPoLimitPaise : currentPolicy?.maxPoLimitPaise || 0,
          d.workHoursStart !== undefined ? d.workHoursStart : currentPolicy?.workHoursStart || null,
          d.workHoursEnd !== undefined ? d.workHoursEnd : currentPolicy?.workHoursEnd || null,
          JSON.stringify(d.allowedDays || currentPolicy?.allowedDays || ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']),
          d.canCreateStaff !== undefined ? (d.canCreateStaff ? 1 : 0) : currentPolicy?.canCreateStaff ? 1 : 0,
          d.canEditStaff !== undefined ? (d.canEditStaff ? 1 : 0) : currentPolicy?.canEditStaff ? 1 : 0,
          d.canCreateAnnouncements !== undefined ? (d.canCreateAnnouncements ? 1 : 0) : currentPolicy?.canCreateAnnouncements ? 1 : 0,
          d.notes !== undefined ? d.notes : currentPolicy?.notes || null,
          req.authUser!.id
        );
      })();

      if (d.status === 'SUSPENDED' || d.status === 'REMOVED') {
        db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(member.user_id);
        disconnectUserSockets(member.user_id);
      } else {
        emitToUser(member.user_id, 'permissions.updated', { restaurantId: restId });
      }

      recordOwnerAudit(restId, req.authUser!.id, 'MANAGER_PERMISSIONS_UPDATED', 'member', member.user_id, {
        status: d.status,
        branchIds: d.branchIds,
        financialAccess: d.financialAccess,
        refundLimitPaise: d.refundLimitPaise,
      });

      res.json({ ok: true, policy: resolveEffectiveManagerPolicy(restId, member.user_id) });
    }
  );

  app.post(
    '/api/owner/:restaurantId/managers/:membershipId/revoke-sessions',
    requireAuth,
    requireTenantRole(['OWNER'], { requireMfaForOwner: true }),
    (req: AuthedRequest, res) => {
      const restId = req.params.restaurantId;
      const member = db
        .prepare(`SELECT user_id FROM restaurant_members WHERE id = ? AND restaurant_id = ? AND role = 'MANAGER'`)
        .get(req.params.membershipId, restId) as { user_id: string } | undefined;
      if (!member) {
        res.status(404).json({ error: 'Manager not found.' });
        return;
      }
      db.prepare(`UPDATE admin_sessions SET is_revoked = 1 WHERE user_id = ?`).run(member.user_id);
      disconnectUserSockets(member.user_id);
      recordOwnerAudit(restId, req.authUser!.id, 'MANAGER_SESSIONS_REVOKED', 'member', member.user_id);
      res.json({ ok: true });
    }
  );
}
