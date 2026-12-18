import type { Express } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import {
  getGuestSessionIdFromReq,
  optionalAuth,
  requireAuth,
  type AuthedRequest,
} from './authRoutes.ts';
import {
  calculateGstBreakdownPaise,
  checkRateLimit,
  decryptSecret,
  hashValue,
  verifyHmacHex,
} from './security.ts';
import { emitRealtimeEvent } from './socket.ts';
import { validateAndConsumeMenuStock } from './unifiedOrderService.ts';

interface CartItemInput {
  menuItemId: string;
  quantity: number;
  variant?: string;
  spiceLevel?: string;
  addons?: string[];
  instructions?: string;
}

function repriceCartForRestaurant(restaurantId: string, rawItems: CartItemInput[], couponCode?: string | null) {
  const settings = db
    .prepare(`SELECT tax_inclusive, gst_rate_bps, charges_gst, service_charge_bps FROM restaurant_settings WHERE restaurant_id = ?`)
    .get(restaurantId) as
    | { tax_inclusive: number; gst_rate_bps: number; charges_gst: number; service_charge_bps: number }
    | undefined;

  const itemsQuery = db.prepare(
    `SELECT id, name, price_paise, is_available, addons_json, variants_json FROM menu_items WHERE id = ? AND restaurant_id = ?`
  );

  let subtotalPaise = 0;
  const pricedItems: Array<{
    menuItemId: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    addonsPricePaise: number;
    lineTotalPaise: number;
    variant: string | null;
    spiceLevel: string | null;
    addons: string[];
    instructions: string | null;
    isAvailable: boolean;
  }> = [];

  for (const item of rawItems) {
    if (!item.menuItemId || item.quantity < 1 || item.quantity > 50) continue;
    const dbItem = itemsQuery.get(item.menuItemId, restaurantId) as
      | { id: string; name: string; price_paise: number; is_available: number; addons_json: string; variants_json: string }
      | undefined;
    if (!dbItem) continue;

    const availableAddons = JSON.parse(dbItem.addons_json || '[]') as Array<{ name: string; pricePaise: number }>;
    let addonsPricePaise = 0;
    const validAddonNames: string[] = [];
    for (const addonName of item.addons || []) {
      const matched = availableAddons.find((a) => a.name === addonName);
      if (matched) {
        addonsPricePaise += matched.pricePaise;
        validAddonNames.push(matched.name);
      }
    }

    const unitPricePaise = dbItem.price_paise;
    const lineTotalPaise = (unitPricePaise + addonsPricePaise) * item.quantity;
    if (dbItem.is_available) {
      subtotalPaise += lineTotalPaise;
    }

    pricedItems.push({
      menuItemId: dbItem.id,
      name: dbItem.name,
      quantity: item.quantity,
      unitPricePaise,
      addonsPricePaise,
      lineTotalPaise,
      variant: item.variant || null,
      spiceLevel: item.spiceLevel || null,
      addons: validAddonNames,
      instructions: item.instructions ? item.instructions.slice(0, 180) : null,
      isAvailable: Boolean(dbItem.is_available),
    });
  }

  let discountPaise = 0;
  let appliedCoupon: { code: string; discountType: string; discountValue: number } | null = null;
  if (couponCode) {
    const coupon = db
      .prepare(`SELECT code, discount_type, discount_value, min_order_paise FROM coupons WHERE restaurant_id = ? AND code = ? AND is_active = 1`)
      .get(restaurantId, couponCode.toUpperCase().trim()) as
      | { code: string; discount_type: string; discount_value: number; min_order_paise: number }
      | undefined;
    if (coupon && subtotalPaise >= coupon.min_order_paise) {
      discountPaise =
        coupon.discount_type === 'PERCENT'
          ? Math.round((subtotalPaise * coupon.discount_value) / 100)
          : Math.min(subtotalPaise, coupon.discount_value);
      appliedCoupon = {
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: coupon.discount_value,
      };
    }
  }

  const gst = calculateGstBreakdownPaise(
    subtotalPaise,
    discountPaise,
    settings?.gst_rate_bps ?? 500,
    Boolean(settings?.charges_gst ?? 1),
    Boolean(settings?.tax_inclusive ?? 0),
    settings?.service_charge_bps ?? 0
  );

  return {
    items: pricedItems,
    subtotalPaise,
    discountPaise,
    appliedCoupon,
    ...gst,
  };
}

function getActiveTableSession(sessionId: string) {
  if (!sessionId) return null;
  return db
    .prepare(
      `SELECT ts.*, t.code as table_code, t.table_pin, t.status as table_status,
              b.name as branch_name, f.name as floor_name, r.name as restaurant_name, r.slug as restaurant_slug, r.status as restaurant_status
       FROM table_sessions ts
       JOIN tables t ON t.id = ts.table_id
       JOIN branches b ON b.id = ts.branch_id
       JOIN floors f ON f.id = t.floor_id
       JOIN restaurants r ON r.id = ts.restaurant_id
       WHERE ts.id = ? AND ts.status = 'ACTIVE' AND datetime('now') <= ts.expires_at`
    )
    .get(sessionId) as Record<string, unknown> | undefined;
}

export function registerGuestRoutes(app: Express): void {
  // 1. Scan Table QR (Opaque Token -> Server resolves Restaurant/Branch/Floor/Table & creates Guest Table Session)
  app.get('/api/q/:token', (req, res) => {
    const token = req.params.token.trim();
    const qr = db
      .prepare(
        `SELECT q.id as qr_id, q.restaurant_id, q.branch_id, q.table_id, q.is_active, q.revoked_at,
                t.code as table_code, t.capacity, t.table_pin,
                b.name as branch_name, f.name as floor_name,
                r.name as restaurant_name, r.slug as restaurant_slug, r.cuisine, r.cover_url, r.status as restaurant_status
         FROM qr_codes q
         JOIN tables t ON t.id = q.table_id
         JOIN branches b ON b.id = q.branch_id
         JOIN floors f ON f.id = t.floor_id
         JOIN restaurants r ON r.id = q.restaurant_id
         WHERE q.token = ?`
      )
      .get(token) as Record<string, unknown> | undefined;

    if (!qr || !qr.is_active || qr.revoked_at) {
      res.status(404).json({
        error: 'This table QR code is expired or deactivated. Please scan the updated standee or call a staff member.',
        code: 'QR_INVALID_OR_REVOKED',
      });
      return;
    }

    if (qr.restaurant_status === 'SUSPENDED') {
      res.status(403).json({ error: 'This restaurant is currently unavailable.' });
      return;
    }

    const existingId = getGuestSessionIdFromReq(req);
    let session = existingId ? getActiveTableSession(existingId) : null;

    if (!session || session.table_id !== qr.table_id) {
      const newSessionId = `ts_${crypto.randomBytes(12).toString('hex')}`;
      db.transaction(() => {
        db.prepare(
          `INSERT INTO table_sessions (id, restaurant_id, branch_id, table_id, qr_token, ip_hash, status, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', datetime('now', '+4 hours'))`
        ).run(newSessionId, qr.restaurant_id, qr.branch_id, qr.table_id, token, hashValue(req.ip || 'unknown'));

        db.prepare(`UPDATE qr_codes SET scan_count = scan_count + 1, last_scanned_at = datetime('now') WHERE id = ?`).run(
          qr.qr_id
        );
      })();
      session = getActiveTableSession(newSessionId);
    } else {
      db.prepare(`UPDATE qr_codes SET scan_count = scan_count + 1, last_scanned_at = datetime('now') WHERE id = ?`).run(
        qr.qr_id
      );
    }

    const sid = String(session!.id);
    res.cookie('sanju_guest_session', sid, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      maxAge: 4 * 60 * 60 * 1000,
    });

    const settings = db
      .prepare(
        `SELECT require_table_code, require_first_order_confirm, primary_color_hex, accent_color_hex, gst_rate_bps, charges_gst, tax_inclusive, guest_wifi_ssid
         FROM restaurant_settings WHERE restaurant_id = ?`
      )
      .get(qr.restaurant_id) as Record<string, unknown> | undefined;

    res.json({
      tableSessionId: sid,
      restaurant: {
        id: qr.restaurant_id,
        name: qr.restaurant_name,
        slug: qr.restaurant_slug,
        cuisine: qr.cuisine,
        coverUrl: qr.cover_url,
        status: qr.restaurant_status,
      },
      branch: { id: qr.branch_id, name: qr.branch_name },
      floor: { name: qr.floor_name },
      table: { id: qr.table_id, code: qr.table_code, capacity: qr.capacity },
      requireTableCode: Boolean(settings?.require_table_code),
      settings,
    });
  });

  // 2. Load Guest Menu (Public, Zero Login Popup!)
  app.get('/api/guest/menu/:slug', optionalAuth, (req: AuthedRequest, res) => {
    const slug = req.params.slug.trim();
    const restaurant = db
      .prepare(
        `SELECT r.id, r.name, r.slug, r.cuisine, r.logo_url, r.cover_url, r.status,
                s.tax_inclusive, s.gst_rate_bps, s.charges_gst, s.service_charge_bps,
                s.require_table_code, s.require_first_order_confirm, s.primary_color_hex, s.accent_color_hex, s.guest_wifi_ssid,
                l.gstin, l.fssai_license, l.address
         FROM restaurants r
         LEFT JOIN restaurant_settings s ON s.restaurant_id = r.id
         LEFT JOIN restaurant_legal_details l ON l.restaurant_id = r.id
         WHERE r.slug = ? AND r.deleted_at IS NULL`
      )
      .get(slug) as Record<string, unknown> | undefined;

    if (!restaurant) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }

    const categories = db
      .prepare(`SELECT id, name, name_hi, name_mr, sort_order FROM menu_categories WHERE restaurant_id = ? ORDER BY sort_order ASC`)
      .all(restaurant.id);

    const items = db
      .prepare(
        `SELECT id, category_id, name, name_hi, name_mr, description, price_paise, image_url, is_veg, is_available, is_popular, prep_minutes, stock_qty, low_stock_threshold, spice_levels_json, addons_json, variants_json
         FROM menu_items WHERE restaurant_id = ?`
      )
      .all(restaurant.id) as Array<Record<string, unknown>>;

    const activeCoupons = db
      .prepare(`SELECT code, discount_type, discount_value, min_order_paise FROM coupons WHERE restaurant_id = ? AND is_active = 1`)
      .all(restaurant.id);

    // Resolve or attach table session
    let sessionId = getGuestSessionIdFromReq(req);
    let session = sessionId ? getActiveTableSession(sessionId) : null;

    // If customer navigated directly to /menu/:slug without scanning a QR yet, bind cleanly to a fallback session or let QR token take precedence
    if (!session || session.restaurant_id !== restaurant.id) {
      const firstQr = db
        .prepare(`SELECT q.token, q.branch_id, q.table_id FROM qr_codes q WHERE q.restaurant_id = ? AND q.is_active = 1 ORDER BY q.id DESC LIMIT 1`)
        .get(restaurant.id) as { token: string; branch_id: string; table_id: string } | undefined;
      if (firstQr) {
        sessionId = `ts_${crypto.randomBytes(12).toString('hex')}`;
        db.prepare(
          `INSERT INTO table_sessions (id, restaurant_id, branch_id, table_id, qr_token, ip_hash, status, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', datetime('now', '+4 hours'))`
        ).run(sessionId, restaurant.id, firstQr.branch_id, firstQr.table_id, firstQr.token, hashValue(req.ip || 'unknown'));
        session = getActiveTableSession(sessionId);
        res.cookie('sanju_guest_session', sessionId, {
          httpOnly: true,
          secure: true,
          sameSite: 'none',
          partitioned: true,
          maxAge: 4 * 60 * 60 * 1000,
        });
      }
    }

    const cartRaw = session ? (JSON.parse(String(session.cart_json || '[]')) as CartItemInput[]) : [];
    const repricedCart = repriceCartForRestaurant(
      String(restaurant.id),
      cartRaw,
      session?.applied_coupon_code ? String(session.applied_coupon_code) : null
    );

    // Fetch existing orders & bill for this table session
    const orders = session
      ? (db
          .prepare(`SELECT * FROM orders WHERE table_session_id = ? ORDER BY created_at DESC`)
          .all(session.id) as Array<Record<string, unknown>>).map((o) => ({
          ...o,
          items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id),
        }))
      : [];

    const activeBill = session
      ? db.prepare(`SELECT * FROM bills WHERE table_session_id = ? ORDER BY created_at DESC LIMIT 1`).get(session.id)
      : null;

    res.json({
      restaurant,
      categories,
      items: items.map((it) => ({
        ...it,
        isVeg: Boolean(it.is_veg),
        isAvailable: Boolean(it.is_available),
        isPopular: Boolean(it.is_popular),
        stockQty: it.stock_qty ?? null,
        lowStockThreshold: it.low_stock_threshold ?? 5,
        spiceLevels: JSON.parse(String(it.spice_levels_json || '["Mild","Medium","Hot"]')),
        addons: JSON.parse(String(it.addons_json || '[]')),
        variants: JSON.parse(String(it.variants_json || '[]')),
      })),
      coupons: activeCoupons,
      tableSession: session
        ? {
            id: session.id,
            tableId: session.table_id,
            tableCode: session.table_code,
            branchName: session.branch_name,
            floorName: session.floor_name,
            customerId: session.customer_id,
          }
        : null,
      cart: repricedCart,
      orders,
      bill: activeBill,
    });
  });

  // 3. Verify optional 4-digit Table Code (Anti-remote prank order control)
  app.post('/api/guest/session/verify-table-code', (req, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session expired. Please scan the table QR again.' });
      return;
    }
    const pin = String(req.body?.pin || '').trim();
    if (pin !== String(session.table_pin)) {
      res.status(400).json({ error: 'Incorrect 4-digit table stand code.' });
      return;
    }
    res.json({ verified: true });
  });

  // 4. Persist Guest Cart Server-Side (Survives page refreshes & OAuth redirects)
  app.put('/api/guest/session/cart', (req, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Active table session not found. Scan table QR.' });
      return;
    }

    const schema = z.object({
      items: z.array(
        z.object({
          menuItemId: z.string(),
          quantity: z.number().int().min(1).max(50),
          variant: z.string().optional(),
          spiceLevel: z.string().optional(),
          addons: z.array(z.string()).optional(),
          instructions: z.string().optional(),
        })
      ),
      couponCode: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart items' });
      return;
    }

    const repriced = repriceCartForRestaurant(
      String(session.restaurant_id),
      parsed.data.items,
      parsed.data.couponCode === undefined ? (session.applied_coupon_code as string | null) : parsed.data.couponCode
    );

    const sanitizedCart = repriced.items.map((it) => ({
      menuItemId: it.menuItemId,
      quantity: it.quantity,
      variant: it.variant || undefined,
      spiceLevel: it.spiceLevel || undefined,
      addons: it.addons,
      instructions: it.instructions || undefined,
    }));

    db.prepare(`UPDATE table_sessions SET cart_json = ?, applied_coupon_code = ?, updated_at = datetime('now') WHERE id = ?`).run(
      JSON.stringify(sanitizedCart),
      repriced.appliedCoupon ? repriced.appliedCoupon.code : null,
      session.id
    );

    res.json({ cart: repriced });
  });

  // 5. Waiter Call / Water Request (Allowed for guest session without account, rate-limited!)
  app.post('/api/guest/service-request', (req, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session expired. Please scan the QR code again.' });
      return;
    }

    const rl = checkRateLimit(`srvreq:${session.id}`, 5, 120_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Request already sent. Please wait ${rl.retryAfterSec}s before sending another.` });
      return;
    }

    const schema = z.object({
      type: z.enum(['WAITER_CALL', 'WATER_REQUEST', 'BILL_REQUEST', 'ASSISTANCE']),
      note: z.string().max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request type' });
      return;
    }

    const reqId = `sr_${crypto.randomBytes(8).toString('hex')}`;
    const restId = String(session.restaurant_id);
    db.transaction(() => {
      db.prepare(
        `INSERT INTO service_requests (id, restaurant_id, branch_id, table_id, table_session_id, type, note, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN')`
      ).run(reqId, restId, session.branch_id, session.table_id, session.id, parsed.data.type, parsed.data.note || null);

      if (parsed.data.type === 'WAITER_CALL') {
        db.prepare(`UPDATE tables SET status = 'IN_SERVICE' WHERE id = ? AND status = 'AVAILABLE'`).run(session.table_id);
      }
    })();

    const eventName = parsed.data.type === 'WATER_REQUEST' ? 'water.requested' : 'waiter.called';
    const payload = {
      id: reqId,
      type: parsed.data.type,
      tableId: session.table_id,
      tableCode: session.table_code,
      note: parsed.data.note || null,
      createdAt: new Date().toISOString(),
    };
    emitRealtimeEvent(restId, `rest:${restId}:waiter`, eventName, payload);
    emitRealtimeEvent(restId, `rest:${restId}:all`, eventName, payload);
    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'table.status.changed', {
      tableId: session.table_id,
      tableCode: session.table_code,
    });

    res.status(201).json({ serviceRequest: payload });
  });

  // 6. Place Order (Requires Clerk/Verified Account + Guest Table Session + Idempotency-Key)
  app.post('/api/guest/orders', requireAuth, (req: AuthedRequest, res) => {
    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined)?.trim();
    if (!idempotencyKey) {
      res.status(400).json({ error: 'Idempotency-Key header is required to prevent duplicate orders.' });
      return;
    }

    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Active table session missing or expired. Scan table QR.' });
      return;
    }

    const restId = String(session.restaurant_id);
    const existingIdem = db
      .prepare(`SELECT response_json FROM idempotency_keys WHERE key = ? AND restaurant_id = ?`)
      .get(idempotencyKey, restId) as { response_json: string } | undefined;
    if (existingIdem) {
      res.json(JSON.parse(existingIdem.response_json));
      return;
    }

    const rlSession = checkRateLimit(`order:sess:${session.id}`, 6, 300_000);
    const rlIp = checkRateLimit(`order:ip:${req.ip}`, 20, 300_000);
    if (!rlSession.allowed || !rlIp.allowed) {
      res.status(429).json({ error: 'Order rate limit reached for this table session. Please wait briefly.' });
      return;
    }

    const cartRaw = JSON.parse(String(session.cart_json || '[]')) as CartItemInput[];
    if (cartRaw.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    const repriced = repriceCartForRestaurant(restId, cartRaw, session.applied_coupon_code as string | null);
    const unavailable = repriced.items.filter((i) => !i.isAvailable);
    if (unavailable.length > 0) {
      res.status(409).json({
        error: `${unavailable.map((u) => u.name).join(', ')} just went out of stock. Please update your cart.`,
        unavailableIds: unavailable.map((u) => u.menuItemId),
      });
      return;
    }
    if (repriced.items.length === 0) {
      res.status(400).json({ error: 'No valid menu items in cart.' });
      return;
    }

    // Ensure customer row exists for verified user
    let customer = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(req.authUser!.id) as { id: string } | undefined;
    if (!customer) {
      const custId = `cus_${crypto.randomBytes(8).toString('hex')}`;
      db.prepare(`INSERT INTO customers (id, user_id, phone, name) VALUES (?, ?, ?, ?)`).run(
        custId,
        req.authUser!.id,
        req.authUser!.phone || null,
        req.authUser!.full_name
      );
      customer = { id: custId };
    }

    const settings = db
      .prepare(`SELECT require_first_order_confirm FROM restaurant_settings WHERE restaurant_id = ?`)
      .get(restId) as { require_first_order_confirm: number } | undefined;
    const priorOrderCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM orders WHERE table_session_id = ?`).get(session.id) as { cnt: number }
    ).cnt;
    const requiresStaffConfirm = Boolean(settings?.require_first_order_confirm) && priorOrderCount === 0 ? 1 : 0;

    const orderId = `ord_${crypto.randomBytes(8).toString('hex')}`;
    const orderNumCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM orders WHERE restaurant_id = ?`).get(restId) as { cnt: number }
    ).cnt;
    const orderNumber = `#SNJ${1001 + orderNumCount}`;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 240) : null;

    try {
      db.transaction(() => {
        validateAndConsumeMenuStock(
          restId,
          repriced.items.map((line) => ({ menuItemId: line.menuItemId, quantity: line.quantity })),
          `QR Menu Order ${orderNumber}`,
          req.authUser!.id
        );

        db.prepare(
          `INSERT INTO orders (
            id, restaurant_id, branch_id, table_id, table_session_id, customer_id, order_number,
            source, order_type, order_source, customer_name, customer_phone,
            status, requires_staff_confirm, notes, subtotal_paise, gst_paise, discount_paise, total_paise, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'QR', 'DINE_IN', 'QR_MENU', ?, ?, 'CREATED', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          orderId,
          restId,
          session.branch_id,
          session.table_id,
          session.id,
          customer!.id,
          orderNumber,
          req.authUser!.full_name,
          req.authUser!.phone || null,
          requiresStaffConfirm,
          notes,
          repriced.subtotalPaise,
          repriced.gstPaise,
          repriced.discountPaise,
          repriced.totalPaise,
          idempotencyKey
        );

        const insertOrderItem = db.prepare(
          `INSERT INTO order_items (
            id, restaurant_id, order_id, menu_item_id, name, quantity, unit_price_paise, addons_price_paise, line_total_paise,
            variant, spice_level, addons_json, instructions
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const line of repriced.items) {
          insertOrderItem.run(
            `oi_${crypto.randomBytes(6).toString('hex')}`,
            restId,
            orderId,
            line.menuItemId,
            line.name,
            line.quantity,
            line.unitPricePaise,
            line.addonsPricePaise,
            line.lineTotalPaise,
            line.variant,
            line.spiceLevel,
            JSON.stringify(line.addons),
            line.instructions
          );
        }

        db.prepare(
          `INSERT INTO order_status_history (id, restaurant_id, order_id, from_status, to_status, actor_user_id)
           VALUES (?, ?, ?, NULL, 'CREATED', ?)`
        ).run(`osh_${crypto.randomBytes(6).toString('hex')}`, restId, orderId, req.authUser!.id);

        db.prepare(`UPDATE tables SET status = 'OCCUPIED' WHERE id = ?`).run(session.table_id);
        db.prepare(`UPDATE table_sessions SET cart_json = '[]', applied_coupon_code = NULL, customer_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
          customer!.id,
          session.id
        );

        if (repriced.appliedCoupon) {
          db.prepare(`UPDATE coupons SET used_count = used_count + 1 WHERE restaurant_id = ? AND code = ?`).run(
            restId,
            repriced.appliedCoupon.code
          );
        }

        // Award Loyalty Points (1 pt per ₹10 = 1000 paise)
        const earnedPts = Math.floor(repriced.totalPaise / 1000);
        if (earnedPts > 0) {
          let acct = db
            .prepare(`SELECT id, lifetime_points FROM loyalty_accounts WHERE restaurant_id = ? AND customer_id = ?`)
            .get(restId, customer!.id) as { id: string; lifetime_points: number } | undefined;
          if (!acct) {
            const acctId = `loy_${crypto.randomBytes(6).toString('hex')}`;
            db.prepare(`INSERT INTO loyalty_accounts (id, restaurant_id, customer_id, points_balance, lifetime_points, tier) VALUES (?, ?, ?, ?, ?, 'BRONZE')`).run(
              acctId,
              restId,
              customer!.id,
              earnedPts,
              earnedPts
            );
            acct = { id: acctId, lifetime_points: earnedPts };
          } else {
            const newLifetime = acct.lifetime_points + earnedPts;
            const newTier = newLifetime >= 1000 ? 'GOLD' : newLifetime >= 400 ? 'SILVER' : 'BRONZE';
            db.prepare(`UPDATE loyalty_accounts SET points_balance = points_balance + ?, lifetime_points = ?, tier = ? WHERE id = ?`).run(
              earnedPts,
              newLifetime,
              newTier,
              acct.id
            );
          }
          db.prepare(
            `INSERT INTO loyalty_transactions (id, restaurant_id, loyalty_account_id, delta_points, description) VALUES (?, ?, ?, ?, ?)`
          ).run(`ltx_${crypto.randomBytes(6).toString('hex')}`, restId, acct.id, earnedPts, `Order ${orderNumber}`);
        }
      })();
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 409).json({ error: e.message || 'One or more dishes are out of stock.' });
      return;
    }

    const createdOrder = {
      ...(db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as Record<string, unknown>),
      tableCode: session.table_code,
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId),
    };
    const responsePayload = { order: createdOrder };

    db.prepare(`INSERT INTO idempotency_keys (id, restaurant_id, key, response_json) VALUES (?, ?, ?, ?)`).run(
      `ik_${crypto.randomBytes(6).toString('hex')}`,
      restId,
      idempotencyKey,
      JSON.stringify(responsePayload)
    );

    emitRealtimeEvent(restId, `rest:${restId}:kitchen`, 'order.created', createdOrder);
    emitRealtimeEvent(restId, `rest:${restId}:all`, 'order.created', createdOrder);
    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'table.status.changed', {
      tableId: session.table_id,
      tableCode: session.table_code,
      status: 'OCCUPIED',
    });
    emitRealtimeEvent(restId, `session:${session.id}`, 'order.updated', createdOrder);

    res.status(201).json(responsePayload);
  });

  // 7. Generate / Get Session Bill + Split + Tip + Payment Initiation & Cryptographic Verification
  app.post('/api/guest/bill/prepare', requireAuth, (req: AuthedRequest, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session expired.' });
      return;
    }

    const restId = String(session.restaurant_id);
    const tipPaise = Math.max(0, Math.min(500000, Math.round(Number(req.body?.tipPaise || 0))));
    const splits = Array.isArray(req.body?.splits) ? req.body.splits : [];

    const activeOrders = db
      .prepare(`SELECT * FROM orders WHERE table_session_id = ? AND status != 'CANCELLED'`)
      .all(session.id) as Array<{ subtotal_paise: number; gst_paise: number; discount_paise: number; total_paise: number }>;

    if (activeOrders.length === 0) {
      res.status(400).json({ error: 'No active orders on this table yet.' });
      return;
    }

    const subtotalPaise = activeOrders.reduce((s, o) => s + o.subtotal_paise, 0);
    const gstPaise = activeOrders.reduce((s, o) => s + o.gst_paise, 0);
    const discountPaise = activeOrders.reduce((s, o) => s + o.discount_paise, 0);
    const cgstPaise = Math.floor(gstPaise / 2);
    const sgstPaise = gstPaise - cgstPaise;
    const totalPaise = activeOrders.reduce((s, o) => s + o.total_paise, 0) + tipPaise;

    let bill = db
      .prepare(`SELECT * FROM bills WHERE table_session_id = ? ORDER BY created_at DESC LIMIT 1`)
      .get(session.id) as Record<string, unknown> | undefined;

    if (!bill) {
      const billId = `bill_${crypto.randomBytes(8).toString('hex')}`;
      const fy = '2627';
      db.transaction(() => {
        db.prepare(`INSERT OR IGNORE INTO invoice_sequences (id, restaurant_id, financial_year, last_number) VALUES (?, ?, ?, 0)`).run(
          `seq_${crypto.randomBytes(6).toString('hex')}`,
          restId,
          fy
        );
        db.prepare(`UPDATE invoice_sequences SET last_number = last_number + 1 WHERE restaurant_id = ? AND financial_year = ?`).run(
          restId,
          fy
        );
        const seqRow = db
          .prepare(`SELECT last_number FROM invoice_sequences WHERE restaurant_id = ? AND financial_year = ?`)
          .get(restId, fy) as { last_number: number };
        const invoiceNumber = `INV-${fy}-${String(seqRow.last_number).padStart(4, '0')}`;

        db.prepare(
          `INSERT INTO bills (
            id, restaurant_id, branch_id, table_id, table_session_id, invoice_number,
            subtotal_paise, cgst_paise, sgst_paise, discount_paise, tip_paise, total_paise, splits_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          billId,
          restId,
          session.branch_id,
          session.table_id,
          session.id,
          invoiceNumber,
          subtotalPaise,
          cgstPaise,
          sgstPaise,
          discountPaise,
          tipPaise,
          totalPaise,
          JSON.stringify(splits)
        );
      })();
      bill = db.prepare(`SELECT * FROM bills WHERE id = ?`).get(billId) as Record<string, unknown>;
    } else if (bill.status !== 'PAID') {
      db.prepare(
        `UPDATE bills SET subtotal_paise = ?, cgst_paise = ?, sgst_paise = ?, discount_paise = ?, tip_paise = ?, total_paise = ?, splits_json = ? WHERE id = ?`
      ).run(subtotalPaise, cgstPaise, sgstPaise, discountPaise, tipPaise, totalPaise, JSON.stringify(splits), bill.id);
      bill = db.prepare(`SELECT * FROM bills WHERE id = ?`).get(bill.id) as Record<string, unknown>;
    }

    res.json({ bill });
  });

  // Initiate Sandbox Gateway Order (returns signed gateway order challenge for restaurant's own merchant account)
  app.post('/api/guest/bill/pay/initiate', requireAuth, (req: AuthedRequest, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session expired.' });
      return;
    }

    const billId = String(req.body?.billId || '');
    const method = (req.body?.method as string) || 'UPI';
    const amountPaise = Math.round(Number(req.body?.amountPaise || 0));

    const bill = db
      .prepare(`SELECT * FROM bills WHERE id = ? AND restaurant_id = ?`)
      .get(billId, session.restaurant_id) as Record<string, unknown> | undefined;
    if (!bill) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }

    const remaining = Number(bill.total_paise) - Number(bill.paid_paise);
    const payAmount = amountPaise > 0 && amountPaise <= remaining ? amountPaise : remaining;
    if (payAmount <= 0) {
      res.status(400).json({ error: 'Bill is already settled.' });
      return;
    }

    const payAcct = db
      .prepare(`SELECT * FROM restaurant_payment_accounts WHERE restaurant_id = ? AND is_active = 1 LIMIT 1`)
      .get(session.restaurant_id) as { provider: string; merchant_id: string; credentials_enc: string; is_sandbox: number } | undefined;

    if (!payAcct) {
      res.status(400).json({ error: 'Restaurant has not connected a payment gateway account yet. Please pay at POS counter.' });
      return;
    }

    const gatewayOrderId = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
    const paymentId = `pay_${crypto.randomBytes(8).toString('hex')}`;
    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined) || `payidem_${crypto.randomBytes(8).toString('hex')}`;

    db.prepare(
      `INSERT INTO payments (id, restaurant_id, bill_id, method, status, amount_paise, gateway_order_id, idempotency_key)
       VALUES (?, ?, ?, ?, 'PENDING', ?, ?, ?)`
    ).run(paymentId, session.restaurant_id, bill.id, method, payAmount, gatewayOrderId, idempotencyKey);

    // For sandbox verification testing only: derive HMAC signature on gateway_order_id|gateway_payment_id if is_sandbox = 1
    let sandboxChallenge: { gatewayPaymentId: string; signature: string } | undefined;
    if (payAcct.is_sandbox) {
      const creds = JSON.parse(decryptSecret(payAcct.credentials_enc) || '{}') as { keySecret?: string };
      const gatewayPaymentId = `pay_sbx_${crypto.randomBytes(6).toString('hex')}`;
      const sig = crypto
        .createHmac('sha256', creds.keySecret || 'sandbox_secret_placeholder')
        .update(`${gatewayOrderId}|${gatewayPaymentId}`)
        .digest('hex');
      sandboxChallenge = { gatewayPaymentId, signature: sig };
    }

    res.json({
      paymentId,
      provider: payAcct.provider,
      merchantId: payAcct.merchant_id,
      gatewayOrderId,
      amountPaise: payAmount,
      isSandbox: Boolean(payAcct.is_sandbox),
      sandboxChallenge,
    });
  });

  // Server-Side Payment Verification (Never trusts redirect alone; verifies HMAC signature!)
  app.post('/api/guest/bill/pay/verify', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      paymentId: z.string(),
      gatewayOrderId: z.string(),
      gatewayPaymentId: z.string(),
      signature: z.string(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing payment verification signature parameters.' });
      return;
    }

    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session expired.' });
      return;
    }

    const payment = db
      .prepare(
        `SELECT p.* FROM payments p
         JOIN bills b ON b.id = p.bill_id
         WHERE p.id = ? AND p.restaurant_id = ? AND b.table_session_id = ?`
      )
      .get(parsed.data.paymentId, session.restaurant_id, session.id) as Record<string, unknown> | undefined;
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    if (payment.status === 'VERIFIED') {
      res.json({ verified: true, payment });
      return;
    }

    const payAcct = db
      .prepare(`SELECT credentials_enc FROM restaurant_payment_accounts WHERE restaurant_id = ? AND is_active = 1 LIMIT 1`)
      .get(payment.restaurant_id) as { credentials_enc: string } | undefined;
    const creds = JSON.parse(decryptSecret(payAcct?.credentials_enc || '') || '{}') as { keySecret?: string };

    const valid = verifyHmacHex(
      `${parsed.data.gatewayOrderId}|${parsed.data.gatewayPaymentId}`,
      parsed.data.signature,
      creds.keySecret || 'sandbox_secret_placeholder'
    );
    if (!valid) {
      db.prepare(`UPDATE payments SET status = 'FAILED' WHERE id = ?`).run(payment.id);
      res.status(400).json({ error: 'Cryptographic payment signature verification failed.' });
      return;
    }

    const restId = String(payment.restaurant_id);
    db.transaction(() => {
      db.prepare(`UPDATE payments SET status = 'VERIFIED', gateway_payment_id = ? WHERE id = ?`).run(
        parsed.data.gatewayPaymentId,
        payment.id
      );
      db.prepare(`UPDATE bills SET paid_paise = paid_paise + ? WHERE id = ?`).run(payment.amount_paise, payment.bill_id);

      const updatedBill = db.prepare(`SELECT total_paise, paid_paise, table_session_id FROM bills WHERE id = ?`).get(payment.bill_id) as {
        total_paise: number;
        paid_paise: number;
        table_session_id: string | null;
      };
      const newBillStatus = updatedBill.paid_paise >= updatedBill.total_paise ? 'PAID' : 'PARTIALLY_PAID';
      db.prepare(`UPDATE bills SET status = ? WHERE id = ?`).run(newBillStatus, payment.bill_id);

      if (newBillStatus === 'PAID' && updatedBill.table_session_id) {
        db.prepare(`UPDATE orders SET status = 'COMPLETED', updated_at = datetime('now') WHERE table_session_id = ? AND status = 'SERVED'`).run(
          updatedBill.table_session_id
        );
      }

      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
         VALUES (?, ?, ?, 'PAYMENT_VERIFIED', 'payment', ?, ?)`
      ).run(
        `aud_${crypto.randomBytes(8).toString('hex')}`,
        restId,
        req.authUser!.id,
        payment.id,
        JSON.stringify({ amountPaise: payment.amount_paise, method: payment.method })
      );
    })();

    const finalBill = db.prepare(`SELECT * FROM bills WHERE id = ?`).get(payment.bill_id);
    emitRealtimeEvent(restId, `rest:${restId}:all`, 'payment.completed', {
      bill: finalBill,
      paymentId: payment.id,
    });
    res.json({ verified: true, bill: finalBill });
  });

  // 8. Customer Feedback, Loyalty, Dining Mini-Game & Guest Wi-Fi
  app.post('/api/guest/feedback', requireAuth, (req: AuthedRequest, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Table session required.' });
      return;
    }
    const schema = z.object({
      rating: z.number().int().min(1).max(5),
      foodRating: z.number().int().min(1).max(5).optional(),
      serviceRating: z.number().int().min(1).max(5).optional(),
      comment: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Rating between 1 and 5 is required.' });
      return;
    }

    const cust = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(req.authUser!.id) as { id: string } | undefined;
    const revId = `rev_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare(
      `INSERT INTO reviews (id, restaurant_id, customer_id, rating, food_rating, service_rating, comment)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      revId,
      session.restaurant_id,
      cust?.id || null,
      parsed.data.rating,
      parsed.data.foodRating || parsed.data.rating,
      parsed.data.serviceRating || parsed.data.rating,
      parsed.data.comment || null
    );
    res.status(201).json({ ok: true, id: revId });
  });

  app.get('/api/guest/loyalty', requireAuth, (req: AuthedRequest, res) => {
    const restaurantId = String(req.query.restaurantId || '');
    const cust = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(req.authUser!.id) as { id: string } | undefined;
    if (!cust || !restaurantId) {
      res.json({ account: null, transactions: [] });
      return;
    }
    const account = db
      .prepare(`SELECT * FROM loyalty_accounts WHERE restaurant_id = ? AND customer_id = ?`)
      .get(restaurantId, cust.id) as { id: string } | undefined;
    const transactions = account
      ? db.prepare(`SELECT * FROM loyalty_transactions WHERE loyalty_account_id = ? ORDER BY created_at DESC LIMIT 20`).all(account.id)
      : [];
    res.json({ account: account || null, transactions });
  });

  app.post('/api/guest/game', (req, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Active table session required.' });
      return;
    }
    const score = Math.max(0, Math.min(1000, Math.round(Number(req.body?.score || 0))));
    const badge = score >= 80 ? 'Culinary Maestro' : score >= 40 ? 'Table Explorer' : 'Guest Challenger';
    const id = `gm_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO game_sessions (id, restaurant_id, table_session_id, game_name, score, badge_earned)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, session.restaurant_id, session.id, String(req.body?.gameName || 'Culinary Trivia'), score, badge);
    res.status(201).json({ id, score, badge });
  });

  app.get('/api/guest/wifi', (req, res) => {
    const sessionId = getGuestSessionIdFromReq(req);
    const session = getActiveTableSession(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Scan table QR first to view guest Wi-Fi.' });
      return;
    }
    const settings = db
      .prepare(`SELECT guest_wifi_ssid, guest_wifi_password_enc FROM restaurant_settings WHERE restaurant_id = ?`)
      .get(session.restaurant_id) as { guest_wifi_ssid: string | null; guest_wifi_password_enc: string | null } | undefined;
    res.json({
      ssid: settings?.guest_wifi_ssid || null,
      password: (settings?.guest_wifi_password_enc && decryptSecret(settings.guest_wifi_password_enc)) || null,
    });
  });
}
