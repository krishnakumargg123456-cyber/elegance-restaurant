import crypto from 'node:crypto';
import { db } from './db.ts';

export type OrderSource = 'WEBSITE' | 'POS' | 'QR_MENU' | 'PHONE' | 'STAFF_ENTRY';
export type OrderType = 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN';

export interface UnifiedOrderLineItem {
  menuItemId: string;
  name: string;
  imageUrl?: string | null;
  quantity: number;
  unitPricePaise: number;
  addonsPricePaise?: number;
  lineTotalPaise: number;
  variant?: string | null;
  spiceLevel?: string | null;
  addons?: string[];
  instructions?: string | null;
}

export interface UnifiedOrderRecord {
  id: string;
  originTable: 'online_orders' | 'orders';
  order_number: string;
  order_source: OrderSource;
  order_type: OrderType;
  channel: 'ONLINE' | 'OFFLINE';
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: string | null;
  landmark: string | null;
  instructions: string | null;
  table_code: string | null;
  items_json: string;
  coupon_code: string | null;
  subtotal_paise: number;
  discount_paise: number;
  gst_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  payment_method: string;
  payment_status: string;
  gateway_payment_id: string | null;
  status: string;
  raw_status: string;
  rejection_reason: string | null;
  estimated_minutes: number;
  timeline_json: string;
  is_priority: boolean;
  assigned_driver_name: string | null;
  assigned_driver_phone: string | null;
  assigned_driver_user_id: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function normalizeOfflineStatus(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'CREATED':
      return 'ORDER_PLACED';
    case 'ACCEPTED':
      return 'ORDER_CONFIRMED';
    case 'PREPARING':
      return 'PREPARING';
    case 'READY':
      return 'READY_FOR_PICKUP';
    case 'SERVED':
    case 'COMPLETED':
      return 'DELIVERED';
    case 'CANCELLED':
      return 'CANCELLED';
    default:
      return status;
  }
}

export function mapUnifiedStatusToOffline(status: string): string {
  switch (String(status || '').toUpperCase()) {
    case 'ORDER_PLACED':
      return 'CREATED';
    case 'ORDER_CONFIRMED':
      return 'ACCEPTED';
    case 'PREPARING':
      return 'PREPARING';
    case 'READY_FOR_PICKUP':
      return 'READY';
    case 'OUT_FOR_DELIVERY':
      return 'SERVED';
    case 'DELIVERED':
      return 'COMPLETED';
    case 'CANCELLED':
      return 'CANCELLED';
    default:
      return 'ACCEPTED';
  }
}

export function validateAndConsumeMenuStock(
  restaurantId: string,
  items: Array<{ menuItemId: string; quantity: number }>,
  reason: string,
  actorUserId?: string | null
): void {
  const agg = new Map<string, number>();
  for (const line of items) {
    if (!line.menuItemId || line.quantity <= 0) continue;
    agg.set(line.menuItemId, (agg.get(line.menuItemId) || 0) + line.quantity);
  }

  const selectItem = db.prepare(
    `SELECT id, name, is_available, stock_qty FROM menu_items WHERE id = ? AND restaurant_id = ?`
  );
  const updateItem = db.prepare(
    `UPDATE menu_items
     SET stock_qty = ?,
         is_available = CASE WHEN ? <= 0 THEN 0 ELSE is_available END
     WHERE id = ? AND restaurant_id = ?`
  );
  const insertLog = db.prepare(
    `INSERT INTO menu_inventory_logs (id, restaurant_id, menu_item_id, delta_qty, resulting_qty, reason, actor_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const [menuItemId, qty] of agg.entries()) {
    const row = selectItem.get(menuItemId, restaurantId) as
      | { id: string; name: string; is_available: number; stock_qty: number | null }
      | undefined;
    if (!row) {
      throw Object.assign(new Error('One or more selected menu items no longer exist.'), { status: 400 });
    }
    if (!row.is_available) {
      throw Object.assign(new Error(`${row.name} is currently unavailable or sold out.`), { status: 409 });
    }
    if (typeof row.stock_qty === 'number') {
      if (row.stock_qty < qty) {
        throw Object.assign(
          new Error(
            row.stock_qty <= 0
              ? `${row.name} is sold out right now.`
              : `Only ${row.stock_qty} portion(s) of ${row.name} remaining today.`
          ),
          { status: 409 }
        );
      }
      const nextQty = Math.max(0, row.stock_qty - qty);
      updateItem.run(nextQty, nextQty, row.id, restaurantId);
      insertLog.run(
        `mil_${crypto.randomBytes(6).toString('hex')}`,
        restaurantId,
        row.id,
        -qty,
        nextQty,
        reason,
        actorUserId || null
      );
    }
  }
}

export function restoreMenuStock(
  restaurantId: string,
  items: Array<{ menuItemId?: string; quantity?: number }>,
  reason: string,
  actorUserId?: string | null
): void {
  const agg = new Map<string, number>();
  for (const line of items) {
    if (!line.menuItemId || !line.quantity || line.quantity <= 0) continue;
    agg.set(line.menuItemId, (agg.get(line.menuItemId) || 0) + line.quantity);
  }

  const selectItem = db.prepare(
    `SELECT id, stock_qty, is_available FROM menu_items WHERE id = ? AND restaurant_id = ?`
  );
  const updateItem = db.prepare(
    `UPDATE menu_items
     SET stock_qty = ?,
         is_available = CASE WHEN ? > 0 THEN 1 ELSE is_available END
     WHERE id = ? AND restaurant_id = ?`
  );
  const insertLog = db.prepare(
    `INSERT INTO menu_inventory_logs (id, restaurant_id, menu_item_id, delta_qty, resulting_qty, reason, actor_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const [menuItemId, qty] of agg.entries()) {
    const row = selectItem.get(menuItemId, restaurantId) as
      | { id: string; stock_qty: number | null; is_available: number }
      | undefined;
    if (!row || typeof row.stock_qty !== 'number') continue;
    const nextQty = row.stock_qty + qty;
    updateItem.run(nextQty, nextQty, row.id, restaurantId);
    insertLog.run(
      `mil_${crypto.randomBytes(6).toString('hex')}`,
      restaurantId,
      row.id,
      qty,
      nextQty,
      reason,
      actorUserId || null
    );
  }
}

export function listUnifiedOrders(
  restaurantId: string,
  filters?: {
    status?: string;
    channel?: string;
    orderSource?: string;
    orderType?: string;
    q?: string;
    limit?: number;
  }
): UnifiedOrderRecord[] {
  const onlineRows = db
    .prepare(`SELECT * FROM online_orders WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 200`)
    .all(restaurantId) as Array<Record<string, unknown>>;

  const offlineRows = db
    .prepare(
      `SELECT o.*,
              t.code as table_code,
              c.name as linked_cust_name,
              c.phone as linked_cust_phone,
              (SELECT b.status FROM bills b WHERE b.table_session_id = o.table_session_id ORDER BY b.created_at DESC LIMIT 1) as session_bill_status,
              (SELECT p.method FROM bills b JOIN payments p ON p.bill_id = b.id WHERE b.table_session_id = o.table_session_id AND p.status IN ('VERIFIED','REFUNDED','PARTIALLY_REFUNDED') ORDER BY p.created_at DESC LIMIT 1) as session_pay_method,
              (SELECT b.status FROM bills b WHERE b.table_id = o.table_id AND date(b.created_at) = date(o.created_at) ORDER BY b.created_at DESC LIMIT 1) as table_bill_status,
              (SELECT p.method FROM bills b JOIN payments p ON p.bill_id = b.id WHERE b.table_id = o.table_id AND date(b.created_at) = date(o.created_at) AND p.status IN ('VERIFIED','REFUNDED','PARTIALLY_REFUNDED') ORDER BY p.created_at DESC LIMIT 1) as table_pay_method
       FROM orders o
       LEFT JOIN tables t ON t.id = o.table_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.restaurant_id = ?
       ORDER BY o.created_at DESC LIMIT 200`
    )
    .all(restaurantId) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`);

  const unified: UnifiedOrderRecord[] = [];

  for (const r of onlineRows) {
    const src = (String(r.order_source || 'WEBSITE') as OrderSource);
    const channel: 'ONLINE' | 'OFFLINE' = src === 'WEBSITE' ? 'ONLINE' : 'OFFLINE';
    unified.push({
      id: String(r.id),
      originTable: 'online_orders',
      order_number: String(r.order_number),
      order_source: src,
      order_type: (String(r.order_type || 'DELIVERY') as OrderType),
      channel,
      customer_name: String(r.customer_name || 'Online Guest'),
      customer_phone: String(r.customer_phone || '—'),
      customer_email: r.customer_email ? String(r.customer_email) : null,
      delivery_address: r.delivery_address ? String(r.delivery_address) : null,
      landmark: r.landmark ? String(r.landmark) : null,
      instructions: r.instructions ? String(r.instructions) : null,
      table_code: r.table_code ? String(r.table_code) : null,
      items_json: String(r.items_json || '[]'),
      coupon_code: r.coupon_code ? String(r.coupon_code) : null,
      subtotal_paise: Number(r.subtotal_paise || 0),
      discount_paise: Number(r.discount_paise || 0),
      gst_paise: Number(r.gst_paise || 0),
      delivery_fee_paise: Number(r.delivery_fee_paise || 0),
      total_paise: Number(r.total_paise || 0),
      payment_method: String(r.payment_method || 'UPI'),
      payment_status: String(r.payment_status || 'PENDING'),
      gateway_payment_id: r.gateway_payment_id ? String(r.gateway_payment_id) : null,
      status: String(r.status || 'ORDER_PLACED'),
      raw_status: String(r.status || 'ORDER_PLACED'),
      rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
      estimated_minutes: Number(r.estimated_minutes || 32),
      timeline_json: String(r.timeline_json || '[]'),
      is_priority: Boolean(r.is_priority),
      assigned_driver_name: r.assigned_driver_name ? String(r.assigned_driver_name) : null,
      assigned_driver_phone: r.assigned_driver_phone ? String(r.assigned_driver_phone) : null,
      assigned_driver_user_id: r.assigned_driver_user_id ? String(r.assigned_driver_user_id) : null,
      dispatched_at: r.dispatched_at ? String(r.dispatched_at) : null,
      delivered_at: r.delivered_at ? String(r.delivered_at) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at || r.created_at),
    });
  }

  for (const r of offlineRows) {
    const lines = itemStmt.all(r.id) as Array<Record<string, unknown>>;
    const formattedItems: UnifiedOrderLineItem[] = lines.map((li) => ({
      menuItemId: String(li.menu_item_id),
      name: String(li.name),
      quantity: Number(li.quantity || 1),
      unitPricePaise: Number(li.unit_price_paise || 0),
      addonsPricePaise: Number(li.addons_price_paise || 0),
      lineTotalPaise: Number(li.line_total_paise || 0),
      variant: li.variant ? String(li.variant) : null,
      spiceLevel: li.spice_level ? String(li.spice_level) : null,
      addons: safeJson<string[]>(li.addons_json, []),
      instructions: li.instructions ? String(li.instructions) : null,
    }));

    const rawSrc = String(r.order_source || (r.source === 'POS' ? 'POS' : 'QR_MENU'));
    const orderSource: OrderSource =
      rawSrc === 'POS' || rawSrc === 'QR_MENU' || rawSrc === 'PHONE' || rawSrc === 'STAFF_ENTRY'
        ? rawSrc
        : r.source === 'POS'
        ? 'POS'
        : 'QR_MENU';
    const orderType: OrderType =
      r.order_type === 'TAKEAWAY' || r.order_type === 'DELIVERY' ? (r.order_type as OrderType) : 'DINE_IN';

    const billStatus = String(r.session_bill_status || r.table_bill_status || 'UNPAID');
    const payMethod = String(r.session_pay_method || r.table_pay_method || 'PAY_AT_RESTAURANT');
    const paymentStatus =
      billStatus === 'PAID'
        ? 'VERIFIED'
        : billStatus === 'REFUNDED'
        ? 'REFUNDED'
        : 'PENDING';

    const tableLabel = r.table_code ? `Table ${r.table_code}` : 'Counter Walk-In';
    const guestName = r.customer_name
      ? String(r.customer_name)
      : r.linked_cust_name
      ? String(r.linked_cust_name)
      : `${tableLabel} Guest`;

    unified.push({
      id: String(r.id),
      originTable: 'orders',
      order_number: String(r.order_number),
      order_source: orderSource,
      order_type: orderType,
      channel: 'OFFLINE',
      customer_name: guestName,
      customer_phone: String(r.customer_phone || r.linked_cust_phone || tableLabel),
      customer_email: null,
      delivery_address: null,
      landmark: null,
      instructions: r.notes ? String(r.notes) : null,
      table_code: r.table_code ? String(r.table_code) : null,
      items_json: JSON.stringify(formattedItems),
      coupon_code: null,
      subtotal_paise: Number(r.subtotal_paise || 0),
      discount_paise: Number(r.discount_paise || 0),
      gst_paise: Number(r.gst_paise || 0),
      delivery_fee_paise: 0,
      total_paise: Number(r.total_paise || 0),
      payment_method: payMethod,
      payment_status: paymentStatus,
      gateway_payment_id: null,
      status: normalizeOfflineStatus(String(r.status || 'CREATED')),
      raw_status: String(r.status || 'CREATED'),
      rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
      estimated_minutes: 20,
      timeline_json: JSON.stringify([
        {
          status: normalizeOfflineStatus(String(r.status || 'CREATED')),
          label: `${orderSource.replace(/_/g, ' ')} · ${tableLabel}`,
          at: String(r.updated_at || r.created_at),
        },
      ]),
      is_priority: Boolean(r.is_priority),
      assigned_driver_name: r.assigned_driver_name ? String(r.assigned_driver_name) : null,
      assigned_driver_phone: r.assigned_driver_phone ? String(r.assigned_driver_phone) : null,
      assigned_driver_user_id: r.assigned_driver_user_id ? String(r.assigned_driver_user_id) : null,
      dispatched_at: null,
      delivered_at: null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at || r.created_at),
    });
  }

  unified.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));

  let result = unified;
  if (filters?.status && filters.status !== 'ALL') {
    result = result.filter((o) => o.status === filters.status);
  }
  if (filters?.channel && filters.channel !== 'ALL') {
    result = result.filter((o) => o.channel === filters.channel);
  }
  if (filters?.orderSource && filters.orderSource !== 'ALL') {
    result = result.filter((o) => o.order_source === filters.orderSource);
  }
  if (filters?.orderType && filters.orderType !== 'ALL') {
    result = result.filter((o) => o.order_type === filters.orderType);
  }
  if (filters?.q && filters.q.trim()) {
    const q = filters.q.trim().toLowerCase();
    result = result.filter(
      (o) =>
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q) ||
        (o.table_code && o.table_code.toLowerCase().includes(q)) ||
        o.order_source.toLowerCase().includes(q)
    );
  }

  return result.slice(0, filters?.limit ?? 150);
}

export function getUnifiedAnalytics(
  restaurantId: string,
  opts?: { range?: 'today' | '7d' | '30d' | 'all'; channelFilter?: string }
) {
  const allOrdersRaw = listUnifiedOrders(restaurantId, { limit: 600 });
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const currentMonthStr = now.toISOString().slice(0, 7);
  const range = opts?.range || 'all';
  const channelFilter = (opts?.channelFilter || 'ALL').toUpperCase();

  const parseCreatedMs = (s: string) => {
    const normalized = s.includes('T') ? s : `${s.replace(' ', 'T')}Z`;
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : Date.now();
  };

  const dayMs = 86_400_000;
  const startOfTodayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const windowDays = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : 0;
  const windowStartMs =
    range === 'today'
      ? startOfTodayMs
      : windowDays > 0
      ? now.getTime() - windowDays * dayMs
      : 0;
  const prevWindowStartMs =
    range === 'today'
      ? startOfTodayMs - dayMs
      : windowDays > 0
      ? windowStartMs - windowDays * dayMs
      : 0;

  const matchesChannel = (o: UnifiedOrderRecord) => {
    if (channelFilter === 'ALL') return true;
    if (channelFilter === 'WEBSITE') return o.order_source === 'WEBSITE';
    if (channelFilter === 'TAKEAWAY') return o.order_type === 'TAKEAWAY';
    if (channelFilter === 'DELIVERY') return o.order_type === 'DELIVERY';
    if (channelFilter === 'DINE_IN') return o.order_type === 'DINE_IN';
    if (channelFilter === 'POS') return o.order_source === 'POS';
    if (channelFilter === 'QR_MENU') return o.order_source === 'QR_MENU';
    return o.channel === channelFilter;
  };

  const channelOrders = allOrdersRaw.filter(matchesChannel);
  const allOrders =
    range === 'all'
      ? channelOrders
      : channelOrders.filter((o) => parseCreatedMs(o.created_at) >= windowStartMs);

  const prevOrders =
    range === 'all'
      ? []
      : channelOrders.filter((o) => {
          const ms = parseCreatedMs(o.created_at);
          return ms >= prevWindowStartMs && ms < windowStartMs;
        });

  let totalRevenuePaise = 0;
  let monthlyRevenuePaise = 0;
  let todayRevenuePaise = 0;
  let onlineRevenuePaise = 0;
  let offlineRevenuePaise = 0;
  let onlineOrders = 0;
  let offlineOrders = 0;
  let todayOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let refundedPaise = 0;
  let pendingOrders = 0;
  let preparingOrders = 0;
  let readyOrders = 0;
  let activeOrders = 0;
  let estimatedPrepSum = 0;
  let estimatedPrepCount = 0;

  const sourceMap = new Map<string, { orderSource: string; count: number; revenuePaise: number; completed: number }>();
  const typeMap = new Map<string, { orderType: string; count: number; revenuePaise: number; completed: number }>();
  const paymentMap = new Map<string, { payment_method: string; count: number; revenuePaise: number; refundedPaise: number }>();
  const statusMap = new Map<string, number>();
  const dailyMap = new Map<string, { day: string; orders: number; completedOrders: number; cancelledOrders: number; revenuePaise: number; onlineRevenuePaise: number; offlineRevenuePaise: number }>();
  const monthlyMap = new Map<string, { period: string; orders: number; cancelled: number; revenuePaise: number; onlineRevenuePaise: number; offlineRevenuePaise: number }>();
  const dishMap = new Map<string, { name: string; quantity: number; revenuePaise: number }>();

  // Compute global monthly revenue even if range is 'today' or '7d'
  for (const o of channelOrders) {
    if (o.status !== 'CANCELLED' && o.created_at.slice(0, 7) === currentMonthStr) {
      monthlyRevenuePaise += o.total_paise;
    }
  }

  for (const o of allOrders) {
    const isCancelled = o.status === 'CANCELLED';
    const isRefunded = o.payment_status === 'REFUNDED';
    const dayKey = o.created_at.slice(0, 10);
    const monthKey = o.created_at.slice(0, 7);

    statusMap.set(o.status, (statusMap.get(o.status) || 0) + 1);
    if (['ORDER_PLACED', 'ORDER_CONFIRMED'].includes(o.status)) pendingOrders += 1;
    if (o.status === 'PREPARING') preparingOrders += 1;
    if (['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.status)) readyOrders += 1;
    if (['ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(o.status)) {
      activeOrders += 1;
    }
    if (o.status === 'DELIVERED') completedOrders += 1;
    if (isCancelled) cancelledOrders += 1;
    if (isRefunded) refundedPaise += o.total_paise;
    if (dayKey === todayStr) todayOrders += 1;

    if (!isCancelled && o.estimated_minutes) {
      estimatedPrepSum += Number(o.estimated_minutes || 22);
      estimatedPrepCount += 1;
    }

    if (o.channel === 'ONLINE') onlineOrders += 1;
    else offlineOrders += 1;

    const rev = isCancelled ? 0 : o.total_paise;
    totalRevenuePaise += rev;
    if (dayKey === todayStr) todayRevenuePaise += rev;
    if (o.channel === 'ONLINE') onlineRevenuePaise += rev;
    else offlineRevenuePaise += rev;

    const sCur = sourceMap.get(o.order_source) || { orderSource: o.order_source, count: 0, revenuePaise: 0, completed: 0 };
    sCur.count += 1;
    sCur.revenuePaise += rev;
    if (o.status === 'DELIVERED') sCur.completed += 1;
    sourceMap.set(o.order_source, sCur);

    const tCur = typeMap.get(o.order_type) || { orderType: o.order_type, count: 0, revenuePaise: 0, completed: 0 };
    tCur.count += 1;
    tCur.revenuePaise += rev;
    if (o.status === 'DELIVERED') tCur.completed += 1;
    typeMap.set(o.order_type, tCur);

    const pmKey = o.payment_method || 'PAY_AT_RESTAURANT';
    const pCur = paymentMap.get(pmKey) || { payment_method: pmKey, count: 0, revenuePaise: 0, refundedPaise: 0 };
    pCur.count += 1;
    pCur.revenuePaise += rev;
    if (isRefunded) pCur.refundedPaise += o.total_paise;
    paymentMap.set(pmKey, pCur);

    const dCur = dailyMap.get(dayKey) || {
      day: dayKey,
      orders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      revenuePaise: 0,
      onlineRevenuePaise: 0,
      offlineRevenuePaise: 0,
    };
    dCur.orders += 1;
    if (o.status === 'DELIVERED') dCur.completedOrders += 1;
    if (isCancelled) dCur.cancelledOrders += 1;
    dCur.revenuePaise += rev;
    if (o.channel === 'ONLINE') dCur.onlineRevenuePaise += rev;
    else dCur.offlineRevenuePaise += rev;
    dailyMap.set(dayKey, dCur);

    const mCur = monthlyMap.get(monthKey) || {
      period: monthKey,
      orders: 0,
      cancelled: 0,
      revenuePaise: 0,
      onlineRevenuePaise: 0,
      offlineRevenuePaise: 0,
    };
    mCur.orders += 1;
    if (isCancelled) mCur.cancelled += 1;
    mCur.revenuePaise += rev;
    if (o.channel === 'ONLINE') mCur.onlineRevenuePaise += rev;
    else mCur.offlineRevenuePaise += rev;
    monthlyMap.set(monthKey, mCur);

    if (!isCancelled) {
      const items = safeJson<UnifiedOrderLineItem[]>(o.items_json, []);
      for (const it of items) {
        const name = String(it.name || 'Dish');
        const qty = Number(it.quantity || 1);
        const lineRev = Number(it.lineTotalPaise || Number(it.unitPricePaise || 0) * qty);
        const cur = dishMap.get(name) || { name, quantity: 0, revenuePaise: 0 };
        cur.quantity += qty;
        cur.revenuePaise += lineRev;
        dishMap.set(name, cur);
      }
    }
  }

  const dailySeries = Array.from(dailyMap.values())
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-(range === '30d' ? 30 : 14));
  const monthlySeries = Array.from(monthlyMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .slice(-12);

  const lowStockMenuItems = db
    .prepare(
      `SELECT id, name, cuisine_group as cuisine, price_paise as pricePaise, is_available as isAvailable,
              stock_qty as stockQty, low_stock_threshold as lowStockThreshold, image_url as imageUrl
       FROM menu_items
       WHERE restaurant_id = ?
         AND (is_available = 0 OR (stock_qty IS NOT NULL AND stock_qty <= low_stock_threshold))
       ORDER BY COALESCE(stock_qty, 0) ASC, name ASC LIMIT 12`
    )
    .all(restaurantId);

  const totalOrders = allOrders.length;
  const nonCancelledCount = Math.max(1, totalOrders - cancelledOrders);
  const avgOrderValuePaise = totalOrders > 0 ? Math.round(totalRevenuePaise / nonCancelledCount) : 0;
  const completionRate = totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;
  const cancellationRate = totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(1)) : 0;
  const avgPrepMinutes = estimatedPrepCount > 0 ? Math.round(estimatedPrepSum / estimatedPrepCount) : 22;

  // Previous period deltas when windowed
  const prevRevenuePaise = prevOrders.reduce((acc, o) => acc + (o.status !== 'CANCELLED' ? o.total_paise : 0), 0);
  const prevNonCancelled = prevOrders.filter((o) => o.status !== 'CANCELLED').length;
  const prevAovPaise = prevNonCancelled > 0 ? Math.round(prevRevenuePaise / prevNonCancelled) : 0;
  const pctDelta = (cur: number, prev: number): number | null => {
    if (range === 'all' || prev === 0) return null;
    return Number((((cur - prev) / prev) * 100).toFixed(1));
  };

  // Funnel stages
  const placedCount = totalOrders;
  const confirmedCount = allOrders.filter((o) =>
    ['ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(o.status)
  ).length;
  const preparingPlusCount = allOrders.filter((o) =>
    ['PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(o.status)
  ).length;
  const readyPlusCount = allOrders.filter((o) =>
    ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(o.status)
  ).length;
  const deliveredCount = completedOrders;

  return {
    allOrders,
    summary: {
      totalOrders,
      todayOrders,
      onlineOrders,
      offlineOrders,
      pendingOrders,
      preparingOrders,
      readyOrders,
      activeOrders,
      completedOrders,
      cancelledOrders,
      totalRevenuePaise,
      monthlyRevenuePaise,
      todayRevenuePaise,
      onlineRevenuePaise,
      offlineRevenuePaise,
      refundedPaise,
      avgOrderValuePaise,
      completionRate,
      cancellationRate,
      avgPrepMinutes,
      revenueChangePct: pctDelta(totalRevenuePaise, prevRevenuePaise),
      ordersChangePct: pctDelta(totalOrders, prevOrders.length),
      aovChangePct: pctDelta(avgOrderValuePaise, prevAovPaise),
    },
    funnel: [
      { stage: 'Orders Placed', count: placedCount },
      { stage: 'Confirmed', count: confirmedCount },
      { stage: 'In Kitchen', count: preparingPlusCount },
      { stage: 'Ready / Dispatched', count: readyPlusCount },
      { stage: 'Delivered / Completed', count: deliveredCount },
    ],
    bySource: Array.from(sourceMap.values()),
    byOrderType: Array.from(typeMap.values()),
    byPaymentMethod: Array.from(paymentMap.values()),
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    dailySeries,
    monthlySeries,
    topDishes: Array.from(dishMap.values()).sort((a, b) => b.quantity - a.quantity).slice(0, 8),
    lowStockMenuItems,
  };
}
