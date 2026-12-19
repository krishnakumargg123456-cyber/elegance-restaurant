import type { Express } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db } from './db.ts';
import {
  buildUserProfileResponse,
  requireAuth,
  requireTenantRole,
  type AuthedRequest,
} from './authRoutes.ts';
import {
  calculateGstBreakdownPaise,
  checkRateLimit,
  decryptSecret,
  encryptSecret,
  hashPassword,
  hashValue,
  verifyHmacHex,
} from './security.ts';
import { disconnectUserSockets, emitAdminEvent, emitRealtimeEvent } from './socket.ts';
import { hasModuleAction, resolveEffectiveManagerPolicy } from './permissions.ts';
import { restoreMenuStock, validateAndConsumeMenuStock } from './unifiedOrderService.ts';

const ALLOWED_ORDER_TRANSITIONS: Record<string, string[]> = {
  CREATED: ['ACCEPTED', 'PREPARING', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function registerOpsRoutes(app: Express): void {
  // Public plans & legal docs
  app.get('/api/plans', (_req, res) => {
    const plans = db.prepare(`SELECT * FROM subscription_plans ORDER BY monthly_price_paise ASC`).all() as Array<
      Record<string, unknown>
    >;
    res.json({
      plans: plans.map((p) => ({
        ...p,
        features: JSON.parse(String(p.features_json || '[]')),
      })),
    });
  });

  // Public list of active restaurants for landing directory / quick launch
  app.get('/api/public/restaurants', (_req, res) => {
    const restaurants = db
      .prepare(
        `SELECT r.id, r.name, r.slug, r.cuisine, r.cover_url, r.status,
                (SELECT token FROM qr_codes q WHERE q.restaurant_id = r.id AND q.is_active = 1 ORDER BY q.id DESC LIMIT 1) as sample_qr_token
         FROM restaurants r
         WHERE r.deleted_at IS NULL AND r.status IN ('ACTIVE', 'TRIAL')
         ORDER BY r.is_pilot DESC, r.created_at DESC LIMIT 12`
      )
      .all();
    res.json({ restaurants });
  });

  // Public Homepage Contact Us submission (persisted in contact_inquiries)
  app.post('/api/public/contact', (req, res) => {
    const rl = checkRateLimit(`contact:${req.ip || 'unknown'}`, 8, 300_000);
    if (!rl.allowed) {
      res.status(429).json({ error: `Please wait ${rl.retryAfterSec}s before submitting another inquiry.` });
      return;
    }

    const schema = z.object({
      name: z.string().trim().min(2, 'Please enter your full name.').max(100),
      email: z.string().trim().email('Please enter a valid work email address.').max(140),
      restaurantName: z.string().trim().min(2, 'Please enter your restaurant or hospitality group name.').max(120),
      branchCount: z.string().trim().max(30).default('1'),
      planInterest: z.string().trim().max(40).optional(),
      message: z.string().trim().min(10, 'Please share a brief note about your restaurant requirements.').max(1500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact inquiry details.' });
      return;
    }

    const id = `inq_${crypto.randomBytes(8).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO contact_inquiries (id, name, email, restaurant_name, branch_count, plan_interest, message)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        parsed.data.name,
        parsed.data.email.toLowerCase(),
        parsed.data.restaurantName,
        parsed.data.branchCount,
        parsed.data.planInterest || null,
        parsed.data.message
      );

      db.prepare(
        `INSERT INTO audit_logs (id, action, target_type, target_id, metadata_json)
         VALUES (?, 'PUBLIC_CONTACT_INQUIRY', 'contact_inquiry', ?, ?)`
      ).run(
        `aud_${crypto.randomBytes(6).toString('hex')}`,
        id,
        JSON.stringify({ restaurantName: parsed.data.restaurantName, planInterest: parsed.data.planInterest || null })
      );

      db.prepare(
        `INSERT INTO platform_notifications (id, category, title, message, severity)
         VALUES (?, 'RESTAURANT', 'New Contact Inquiry', ?, 'INFO')`
      ).run(`ntf_${crypto.randomBytes(6).toString('hex')}`, `${parsed.data.restaurantName} (${parsed.data.email}) submitted a workspace inquiry.`);

      if (parsed.data.restaurantName === 'ÉLÉGANCE Guest Inquiry') {
        const phoneMatch = (parsed.data.planInterest || '').replace(/^Phone:\s*/i, '').trim();
        const reqId = `creq_${crypto.randomBytes(6).toString('hex')}`;
        db.prepare(
          `INSERT INTO customer_requests (
            id, restaurant_id, customer_name, customer_phone, type, subject, message
          ) VALUES (?, 'rest_royal_bites', ?, ?, 'REQUEST', ?, ?)`
        ).run(
          reqId,
          parsed.data.name,
          phoneMatch || parsed.data.email.toLowerCase(),
          `Contact Inquiry · ${parsed.data.name}`,
          `${parsed.data.message}\n\nEmail: ${parsed.data.email.toLowerCase()}${phoneMatch ? ` · Phone: ${phoneMatch}` : ''}`
        );

        db.prepare(
          `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
           VALUES (?, 'rest_royal_bites', 'SYSTEM', ?, ?, ?, 'INFO')`
        ).run(
          `notif_${crypto.randomBytes(6).toString('hex')}`,
          `Contact Form Inquiry · ${parsed.data.name}`,
          parsed.data.message.slice(0, 140),
          reqId
        );
      }
    })();

    emitAdminEvent('admin.notification', { type: 'contact_inquiry', id });
    if (parsed.data.restaurantName === 'ÉLÉGANCE Guest Inquiry') {
      emitRealtimeEvent('rest_royal_bites', 'rest:rest_royal_bites:all', 'customer_request.updated', {
        inquiryId: id,
        source: 'contact_page',
      });
      emitRealtimeEvent('rest_royal_bites', 'rest:rest_royal_bites:all', 'notification.created', {
        title: `Contact Form Inquiry · ${parsed.data.name}`,
      });
    }

    res.status(201).json({
      id,
      message: 'Thank you. Our onboarding team has received your inquiry and will share workspace provisioning details shortly.',
    });
  });

  // =========================================================================
  // RESTAURANT ONBOARDING (Existing owners cannot independently add another restaurant)
  // =========================================================================
  app.post('/api/onboarding/restaurant', requireAuth, (req: AuthedRequest, res) => {
    const existingOwner = db
      .prepare(`SELECT 1 FROM restaurant_members WHERE user_id = ? AND role = 'OWNER' AND status = 'ACTIVE'`)
      .get(req.authUser!.id);
    if (existingOwner) {
      res.status(403).json({
        error: 'Restaurant owners cannot create additional restaurants independently; request provisioning via SANJU Super Admin.',
      });
      return;
    }
    const schema = z.object({
      name: z.string().min(2).max(100),
      slug: z
        .string()
        .min(3)
        .max(60)
        .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
      cuisine: z.string().min(2).max(100).optional(),
      legalName: z.string().min(2).max(120),
      gstin: z.string().max(15).optional(),
      fssaiLicense: z.string().min(10).max(20),
      address: z.string().min(5).max(250),
      stateCode: z.string().max(4).optional(),
      branchName: z.string().min(2).max(80),
      planCode: z.enum(['STARTER', 'GROWTH', 'ENTERPRISE']).default('GROWTH'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid onboarding details' });
      return;
    }

    const existingSlug = db.prepare(`SELECT id FROM restaurants WHERE slug = ?`).get(parsed.data.slug);
    if (existingSlug) {
      res.status(409).json({ error: 'This restaurant URL slug is already taken.' });
      return;
    }

    const restId = `rest_${crypto.randomBytes(8).toString('hex')}`;
    const branchId = `br_${crypto.randomBytes(6).toString('hex')}`;
    const clerkOrgId = `org_sanju_${crypto.randomBytes(8).toString('hex')}`;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO restaurants (id, clerk_org_id, name, slug, cuisine, status)
         VALUES (?, ?, ?, ?, ?, 'TRIAL')`
      ).run(restId, clerkOrgId, parsed.data.name.trim(), parsed.data.slug, parsed.data.cuisine || 'Multi-Cuisine');

      db.prepare(
        `INSERT INTO restaurant_legal_details (id, restaurant_id, gstin, fssai_license, legal_name, address, state_code)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `leg_${crypto.randomBytes(6).toString('hex')}`,
        restId,
        parsed.data.gstin || null,
        parsed.data.fssaiLicense,
        parsed.data.legalName,
        parsed.data.address,
        parsed.data.stateCode || null
      );

      db.prepare(`INSERT INTO restaurant_settings (id, restaurant_id) VALUES (?, ?)`).run(
        `set_${crypto.randomBytes(6).toString('hex')}`,
        restId
      );

      db.prepare(
        `INSERT INTO branches (id, restaurant_id, name, address, is_primary)
         VALUES (?, ?, ?, ?, 1)`
      ).run(branchId, restId, parsed.data.branchName, parsed.data.address);

      db.prepare(
        `INSERT INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
         VALUES (?, ?, ?, 'OWNER', ?, 'ACTIVE')`
      ).run(`mem_${crypto.randomBytes(6).toString('hex')}`, restId, req.authUser!.id, JSON.stringify([branchId]));

      db.prepare(
        `INSERT INTO subscriptions (id, restaurant_id, plan_code, status, trial_ends_at)
         VALUES (?, ?, ?, 'TRIAL', datetime('now', '+14 days'))`
      ).run(`sub_${crypto.randomBytes(6).toString('hex')}`, restId, parsed.data.planCode);

      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id)
         VALUES (?, ?, ?, 'RESTAURANT_ONBOARDED', 'restaurant', ?)`
      ).run(`aud_${crypto.randomBytes(6).toString('hex')}`, restId, req.authUser!.id, restId);
    })();

    res.status(201).json({
      restaurantId: restId,
      branchId,
      clerkOrgId,
      user: buildUserProfileResponse(req.authUser!.id),
    });
  });

  // =========================================================================
  // OWNER & MANAGER DASHBOARD DATA & CRUD
  // =========================================================================
  app.get('/api/restaurants/:restaurantId/dashboard', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const range = String(req.query.range || '7D');
    const days = range === '1D' ? 1 : range === '30D' ? 30 : range === '90D' ? 90 : 7;

    const restaurant = db
      .prepare(
        `SELECT r.*, l.gstin, l.fssai_license, l.legal_name, l.address as legal_address,
                s.tax_inclusive, s.gst_rate_bps, s.charges_gst, s.service_charge_bps,
                s.require_first_order_confirm, s.require_table_code, s.primary_color_hex, s.accent_color_hex, s.guest_wifi_ssid
         FROM restaurants r
         LEFT JOIN restaurant_legal_details l ON l.restaurant_id = r.id
         LEFT JOIN restaurant_settings s ON s.restaurant_id = r.id
         WHERE r.id = ?`
      )
      .get(restId);

    const subscription = db
      .prepare(
        `SELECT sub.*, sp.name as plan_name, sp.monthly_price_paise, sp.max_branches, sp.max_staff, sp.features_json
         FROM subscriptions sub
         JOIN subscription_plans sp ON sp.code = sub.plan_code
         WHERE sub.restaurant_id = ?`
      )
      .get(restId) as Record<string, unknown> | undefined;

    const orderStats = db
      .prepare(
        `SELECT COUNT(*) as total_orders,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as total_revenue_paise
         FROM orders WHERE restaurant_id = ? AND datetime(created_at) >= datetime('now', ?)`
      )
      .get(restId, `-${days} days`) as { total_orders: number; total_revenue_paise: number };

    const tableCounts = db
      .prepare(
        `SELECT COUNT(*) as total_tables,
                SUM(CASE WHEN status != 'AVAILABLE' THEN 1 ELSE 0 END) as occupied_tables
         FROM tables WHERE restaurant_id = ?`
      )
      .get(restId) as { total_tables: number; occupied_tables: number };

    const ratingStats = db
      .prepare(`SELECT COALESCE(AVG(rating), 0) as avg_rating, COUNT(*) as review_count FROM reviews WHERE restaurant_id = ?`)
      .get(restId) as { avg_rating: number; review_count: number };

    const salesSeries = db
      .prepare(
        `SELECT strftime('%Y-%m-%d', created_at) as day,
                COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as revenue_paise,
                COUNT(*) as orders
         FROM orders
         WHERE restaurant_id = ? AND datetime(created_at) >= datetime('now', ?)
         GROUP BY day ORDER BY day ASC`
      )
      .all(restId, `-${days} days`);

    const popularDishes = db
      .prepare(
        `SELECT oi.menu_item_id, oi.name, SUM(oi.quantity) as qty_sold, SUM(oi.line_total_paise) as revenue_paise
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.restaurant_id = ? AND o.status != 'CANCELLED'
         GROUP BY oi.menu_item_id, oi.name
         ORDER BY qty_sold DESC LIMIT 6`
      )
      .all(restId);

    const lowStockAlerts = db
      .prepare(`SELECT * FROM ingredients WHERE restaurant_id = ? AND stock_qty <= reorder_level`)
      .all(restId);

    const recentLogs = db
      .prepare(`SELECT * FROM audit_logs WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 15`)
      .all(restId);

    res.json({
      restaurant,
      subscription: subscription
        ? { ...subscription, features: JSON.parse(String(subscription.features_json || '[]')) }
        : null,
      kpis: {
        totalOrders: orderStats.total_orders,
        totalRevenuePaise: orderStats.total_revenue_paise,
        totalTables: tableCounts.total_tables,
        occupiedTables: tableCounts.occupied_tables || 0,
        avgRating: Number(ratingStats.avg_rating.toFixed(1)),
        reviewCount: ratingStats.review_count,
      },
      salesSeries,
      popularDishes,
      lowStockAlerts,
      recentLogs,
    });
  });

  // Branches, Floors, Tables & QR Management
  app.get('/api/restaurants/:restaurantId/structure', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER', 'POS']), (req, res) => {
    const restId = req.params.restaurantId;
    const branches = db.prepare(`SELECT * FROM branches WHERE restaurant_id = ? ORDER BY is_primary DESC`).all(restId);
    const floors = db.prepare(`SELECT * FROM floors WHERE restaurant_id = ? ORDER BY sort_order ASC`).all(restId);
    const tables = db
      .prepare(
        `SELECT t.*, q.id as qr_id, q.token as qr_token, q.is_active as qr_active, q.scan_count, q.last_scanned_at,
                u.full_name as waiter_name
         FROM tables t
         LEFT JOIN qr_codes q ON q.table_id = t.id AND q.revoked_at IS NULL
         LEFT JOIN users u ON u.id = t.assigned_waiter_id
         WHERE t.restaurant_id = ?
         ORDER BY t.code ASC`
      )
      .all(restId);
    res.json({ branches, floors, tables });
  });

  app.post('/api/restaurants/:restaurantId/branches', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const sub = db
      .prepare(`SELECT sp.max_branches FROM subscriptions s JOIN subscription_plans sp ON sp.code = s.plan_code WHERE s.restaurant_id = ?`)
      .get(restId) as { max_branches: number } | undefined;
    const currentCount = (db.prepare(`SELECT COUNT(*) as cnt FROM branches WHERE restaurant_id = ?`).get(restId) as { cnt: number }).cnt;
    if (sub && currentCount >= sub.max_branches) {
      res.status(403).json({ error: `Your plan allows up to ${sub.max_branches} branch(es). Upgrade to add more branches.` });
      return;
    }

    const schema = z.object({ name: z.string().min(2), address: z.string().min(4), phone: z.string().optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Branch name and address required' });
      return;
    }
    const id = `br_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO branches (id, restaurant_id, name, address, phone) VALUES (?, ?, ?, ?, ?)`).run(
      id,
      restId,
      parsed.data.name,
      parsed.data.address,
      parsed.data.phone || null
    );
    res.status(201).json({ id, ...parsed.data });
  });

  app.post('/api/restaurants/:restaurantId/floors', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({ branchId: z.string(), name: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Branch and floor name required' });
      return;
    }
    const branch = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(parsed.data.branchId, restId);
    if (!branch) {
      res.status(404).json({ error: 'Branch not found in this restaurant.' });
      return;
    }
    const id = `flr_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO floors (id, restaurant_id, branch_id, name) VALUES (?, ?, ?, ?)`).run(
      id,
      restId,
      parsed.data.branchId,
      parsed.data.name
    );
    res.status(201).json({ id, ...parsed.data });
  });

  app.post('/api/restaurants/:restaurantId/tables', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      branchId: z.string(),
      floorId: z.string(),
      code: z.string().min(1).max(16),
      capacity: z.number().int().min(1).max(30).default(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid table details' });
      return;
    }
    const floor = db
      .prepare(`SELECT id, branch_id FROM floors WHERE id = ? AND branch_id = ? AND restaurant_id = ?`)
      .get(parsed.data.floorId, parsed.data.branchId, restId);
    if (!floor) {
      res.status(404).json({ error: 'Floor not found in this restaurant.' });
      return;
    }

    const tableId = `tbl_${crypto.randomBytes(6).toString('hex')}`;
    const qrId = `qr_${crypto.randomBytes(6).toString('hex')}`;
    const token = `snj-${crypto.randomBytes(6).toString('hex')}`;
    const pin = String(crypto.randomInt(1000, 9999));

    try {
      db.transaction(() => {
        db.prepare(
          `INSERT INTO tables (id, restaurant_id, branch_id, floor_id, code, capacity, table_pin)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(tableId, restId, parsed.data.branchId, parsed.data.floorId, parsed.data.code.trim().toUpperCase(), parsed.data.capacity, pin);

        db.prepare(`INSERT INTO qr_codes (id, restaurant_id, branch_id, table_id, token) VALUES (?, ?, ?, ?, ?)`).run(
          qrId,
          restId,
          parsed.data.branchId,
          tableId,
          token
        );
      })();
    } catch {
      res.status(409).json({ error: 'Table code already exists in this branch.' });
      return;
    }

    res.status(201).json({ id: tableId, qrId, token, pin });
  });

  app.post('/api/restaurants/:restaurantId/qr/:qrId/regenerate', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const existing = db
      .prepare(`SELECT * FROM qr_codes WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.qrId, restId) as { id: string; branch_id: string; table_id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    const newQrId = `qr_${crypto.randomBytes(6).toString('hex')}`;
    const newToken = `snj-${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(`UPDATE qr_codes SET is_active = 0, revoked_at = datetime('now') WHERE id = ?`).run(existing.id);
      db.prepare(`INSERT INTO qr_codes (id, restaurant_id, branch_id, table_id, token, is_active) VALUES (?, ?, ?, ?, ?, 1)`).run(
        newQrId,
        restId,
        existing.branch_id,
        existing.table_id,
        newToken
      );
    })();
    res.json({ qrId: newQrId, token: newToken });
  });

  app.patch('/api/restaurants/:restaurantId/qr/:qrId/status', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const active = req.body?.isActive ? 1 : 0;
    const info = db
      .prepare(`UPDATE qr_codes SET is_active = ? WHERE id = ? AND restaurant_id = ?`)
      .run(active, req.params.qrId, req.params.restaurantId);
    if (!info.changes) {
      res.status(404).json({ error: 'QR code not found.' });
      return;
    }
    res.json({ ok: true, isActive: Boolean(active) });
  });

  app.get('/api/restaurants/:restaurantId/qr/:token/image', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), async (req, res) => {
    const qr = db
      .prepare(`SELECT token FROM qr_codes WHERE token = ? AND restaurant_id = ?`)
      .get(req.params.token, req.params.restaurantId) as { token: string } | undefined;
    if (!qr) {
      res.status(404).json({ error: 'QR not found' });
      return;
    }
    const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
    const targetUrl = `${baseUrl}/q/${qr.token}`;
    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 480,
      margin: 2,
      color: { dark: '#0B0614', light: '#FFFFFF' },
    });
    res.json({ targetUrl, dataUrl });
  });

  // Menu Categories & Items CRUD
  app.get('/api/restaurants/:restaurantId/menu', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS', 'WAITER', 'KITCHEN']), (req, res) => {
    const restId = req.params.restaurantId;
    const categories = db
      .prepare(`SELECT * FROM menu_categories WHERE restaurant_id = ? ORDER BY sort_order ASC`)
      .all(restId);
    const items = db
      .prepare(`SELECT * FROM menu_items WHERE restaurant_id = ?`)
      .all(restId) as Array<Record<string, unknown>>;
    res.json({
      categories,
      items: items.map((it) => ({
        ...it,
        isVeg: Boolean(it.is_veg),
        isAvailable: Boolean(it.is_available),
        isPopular: Boolean(it.is_popular),
        stockQty: it.stock_qty ?? null,
        lowStockThreshold: it.low_stock_threshold ?? 5,
        addons: JSON.parse(String(it.addons_json || '[]')),
        variants: JSON.parse(String(it.variants_json || '[]')),
      })),
    });
  });

  app.post('/api/restaurants/:restaurantId/menu/categories', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const schema = z.object({
      name: z.string().min(1).max(60),
      nameHi: z.string().optional(),
      nameMr: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Category name required' });
      return;
    }
    const id = `cat_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO menu_categories (id, restaurant_id, name, name_hi, name_mr) VALUES (?, ?, ?, ?, ?)`).run(
      id,
      req.params.restaurantId,
      parsed.data.name.trim(),
      parsed.data.nameHi || null,
      parsed.data.nameMr || null
    );
    res.status(201).json({ id, ...parsed.data });
  });

  app.post('/api/restaurants/:restaurantId/menu/items', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const schema = z.object({
      categoryId: z.string(),
      name: z.string().min(2).max(100),
      nameHi: z.string().optional(),
      nameMr: z.string().optional(),
      description: z.string().min(2).max(400),
      pricePaise: z.number().int().min(100),
      isVeg: z.boolean().default(true),
      prepMinutes: z.number().int().min(1).max(120).default(15),
      imageUrl: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu item' });
      return;
    }
    const cat = db
      .prepare(`SELECT id FROM menu_categories WHERE id = ? AND restaurant_id = ?`)
      .get(parsed.data.categoryId, req.params.restaurantId);
    if (!cat) {
      res.status(404).json({ error: 'Category not found in this restaurant.' });
      return;
    }
    const id = `item_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO menu_items (id, restaurant_id, category_id, name, name_hi, name_mr, description, price_paise, image_url, is_veg, prep_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.params.restaurantId,
      parsed.data.categoryId,
      parsed.data.name.trim(),
      parsed.data.nameHi || null,
      parsed.data.nameMr || null,
      parsed.data.description.trim(),
      parsed.data.pricePaise,
      parsed.data.imageUrl || null,
      parsed.data.isVeg ? 1 : 0,
      parsed.data.prepMinutes
    );
    res.status(201).json({ id, ...parsed.data });
  });

  app.patch('/api/restaurants/:restaurantId/menu/items/:itemId', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN']), (req, res) => {
    const restId = req.params.restaurantId;
    const item = db.prepare(`SELECT id FROM menu_items WHERE id = ? AND restaurant_id = ?`).get(req.params.itemId, restId);
    if (!item) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    if (typeof req.body?.isAvailable === 'boolean') {
      db.prepare(`UPDATE menu_items SET is_available = ? WHERE id = ? AND restaurant_id = ?`).run(
        req.body.isAvailable ? 1 : 0,
        req.params.itemId,
        restId
      );
    }
    if (typeof req.body?.pricePaise === 'number' && req.body.pricePaise >= 100) {
      db.prepare(`UPDATE menu_items SET price_paise = ? WHERE id = ? AND restaurant_id = ?`).run(
        Math.round(req.body.pricePaise),
        req.params.itemId,
        restId
      );
    }
    res.json({ ok: true });
  });

  // Staff Management (Invite / Create Staff without email + Instant Revocation + Shifts)
  app.get('/api/restaurants/:restaurantId/staff', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const members = db
      .prepare(
        `SELECT rm.id as membership_id, rm.role, rm.branch_ids_json, rm.status, rm.created_at,
                u.id as user_id, u.full_name, u.email, u.phone, u.username, u.mfa_enabled
         FROM restaurant_members rm
         JOIN users u ON u.id = rm.user_id
         WHERE rm.restaurant_id = ? AND rm.status != 'REMOVED'
         ORDER BY rm.created_at DESC`
      )
      .all(restId);

    const shifts = db
      .prepare(
        `SELECT ss.*, u.full_name, b.name as branch_name
         FROM staff_shifts ss
         JOIN users u ON u.id = ss.user_id
         JOIN branches b ON b.id = ss.branch_id
         WHERE ss.restaurant_id = ? ORDER BY ss.started_at DESC LIMIT 30`
      )
      .all(restId);

    const performance = db
      .prepare(
        `SELECT u.id as user_id, u.full_name,
                COUNT(sr.id) as resolved_requests
         FROM restaurant_members rm
         JOIN users u ON u.id = rm.user_id
         LEFT JOIN service_requests sr ON sr.assigned_waiter_id = u.id AND sr.status = 'RESOLVED'
         WHERE rm.restaurant_id = ? AND rm.role IN ('WAITER', 'MANAGER') AND rm.status = 'ACTIVE'
         GROUP BY u.id, u.full_name`
      )
      .all(restId);

    res.json({ members, shifts, performance });
  });

  app.post('/api/restaurants/:restaurantId/staff', requireAuth, requireTenantRole(['OWNER', 'MANAGER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const schema = z.object({
      fullName: z.string().min(2).max(80),
      role: z.enum(['MANAGER', 'KITCHEN', 'WAITER', 'POS']),
      email: z.string().email().optional(),
      username: z.string().min(3).max(40).optional(),
      phone: z.string().optional(),
      tempPassword: z.string().min(8).max(64),
      branchIds: z.array(z.string()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff details' });
      return;
    }
    if (!parsed.data.email && !parsed.data.username) {
      res.status(400).json({ error: 'Provide either an email or a username for staff sign-in.' });
      return;
    }

    const callerPolicy = resolveEffectiveManagerPolicy(restId, req.authUser!.id);
    if (callerPolicy && !callerPolicy.isOwner) {
      if (!callerPolicy.canCreateStaff || !hasModuleAction(callerPolicy, 'staff', 'create')) {
        res.status(403).json({ error: 'Staff creation is restricted by the Restaurant Owner.' });
        return;
      }
      if (parsed.data.role === 'MANAGER') {
        res.status(403).json({ error: 'Managers cannot create other Manager accounts.' });
        return;
      }
      if (parsed.data.branchIds.some((bid) => !callerPolicy.assignedBranchIds.includes(bid))) {
        res.status(403).json({ error: 'Cannot assign staff to branches outside your scope.' });
        return;
      }
    }

    const sub = db
      .prepare(`SELECT sp.max_staff FROM subscriptions s JOIN subscription_plans sp ON sp.code = s.plan_code WHERE s.restaurant_id = ?`)
      .get(restId) as { max_staff: number } | undefined;
    const activeCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM restaurant_members WHERE restaurant_id = ? AND status = 'ACTIVE'`).get(restId) as {
        cnt: number;
      }
    ).cnt;
    if (sub && activeCount >= sub.max_staff) {
      res.status(403).json({ error: `Plan limit of ${sub.max_staff} staff accounts reached.` });
      return;
    }

    const email = parsed.data.email?.toLowerCase().trim() || null;
    const username = parsed.data.username?.toLowerCase().trim() || null;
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
          email,
          parsed.data.phone || null,
          username,
          parsed.data.fullName.trim(),
          hashPassword(parsed.data.tempPassword)
        );

        db.prepare(
          `INSERT INTO restaurant_members (id, restaurant_id, user_id, role, branch_ids_json, status)
           VALUES (?, ?, ?, ?, ?, 'ACTIVE')`
        ).run(membershipId, restId, userId, parsed.data.role, JSON.stringify(parsed.data.branchIds));

        db.prepare(
          `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
           VALUES (?, ?, ?, 'STAFF_CREATED', 'member', ?, ?)`
        ).run(
          `aud_${crypto.randomBytes(6).toString('hex')}`,
          restId,
          req.authUser!.id,
          userId,
          JSON.stringify({ role: parsed.data.role })
        );
      })();
    } catch {
      res.status(409).json({ error: 'A user with that email, username, or phone already exists.' });
      return;
    }

    res.status(201).json({ membershipId, userId, role: parsed.data.role });
  });

  app.delete('/api/restaurants/:restaurantId/staff/:membershipId', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const member = db
      .prepare(`SELECT id, user_id, role FROM restaurant_members WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.membershipId, restId) as { id: string; user_id: string; role: string } | undefined;
    if (!member) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (member.role === 'OWNER' && member.user_id === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot remove your own owner membership.' });
      return;
    }
    db.prepare(`UPDATE restaurant_members SET status = 'REMOVED' WHERE id = ?`).run(member.id);
    disconnectUserSockets(member.user_id);
    res.json({ ok: true });
  });

  // Inventory & Recipe Costing
  app.get('/api/restaurants/:restaurantId/inventory', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN']), (req, res) => {
    const restId = req.params.restaurantId;
    const ingredients = db.prepare(`SELECT * FROM ingredients WHERE restaurant_id = ? ORDER BY name ASC`).all(restId);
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

  app.post('/api/restaurants/:restaurantId/inventory', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      unit: z.string().min(1),
      stockQty: z.number().min(0),
      reorderLevel: z.number().min(0),
      unitCostPaise: z.number().int().min(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ingredient details' });
      return;
    }
    const id = `ing_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO ingredients (id, restaurant_id, name, unit, stock_qty, reorder_level, unit_cost_paise)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.restaurantId, parsed.data.name, parsed.data.unit, parsed.data.stockQty, parsed.data.reorderLevel, parsed.data.unitCostPaise);
    res.status(201).json({ id, ...parsed.data });
  });

  app.post('/api/restaurants/:restaurantId/inventory/:ingredientId/adjust', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN']), (req, res) => {
    const deltaQty = Number(req.body?.deltaQty || 0);
    const reason = String(req.body?.reason || 'Manual stock adjustment');
    const ing = db
      .prepare(`SELECT id, stock_qty FROM ingredients WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.ingredientId, req.params.restaurantId) as { id: string; stock_qty: number } | undefined;
    if (!ing) {
      res.status(404).json({ error: 'Ingredient not found.' });
      return;
    }
    const nextQty = Math.max(0, Number((ing.stock_qty + deltaQty).toFixed(2)));
    db.transaction(() => {
      db.prepare(`UPDATE ingredients SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?`).run(nextQty, ing.id);
      db.prepare(
        `INSERT INTO inventory_transactions (id, restaurant_id, ingredient_id, delta_qty, reason) VALUES (?, ?, ?, ?, ?)`
      ).run(`itx_${crypto.randomBytes(6).toString('hex')}`, req.params.restaurantId, ing.id, deltaQty, reason);
    })();
    res.json({ ok: true, stockQty: nextQty });
  });

  // Coupons, Reviews & Loyalty Config
  app.get('/api/restaurants/:restaurantId/engagement', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const coupons = db.prepare(`SELECT * FROM coupons WHERE restaurant_id = ?`).all(restId);
    const reviews = db
      .prepare(
        `SELECT r.*, c.name as customer_name
         FROM reviews r LEFT JOIN customers c ON c.id = r.customer_id
         WHERE r.restaurant_id = ? ORDER BY r.created_at DESC LIMIT 30`
      )
      .all(restId);
    const loyaltyAccounts = db
      .prepare(
        `SELECT la.*, c.name as customer_name, c.phone
         FROM loyalty_accounts la JOIN customers c ON c.id = la.customer_id
         WHERE la.restaurant_id = ? ORDER BY la.points_balance DESC LIMIT 30`
      )
      .all(restId);
    res.json({ coupons, reviews, loyaltyAccounts });
  });

  app.post('/api/restaurants/:restaurantId/coupons', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const schema = z.object({
      code: z.string().min(3).max(20),
      discountType: z.enum(['PERCENT', 'FLAT_PAISE']),
      discountValue: z.number().int().min(1),
      minOrderPaise: z.number().int().min(0).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coupon parameters' });
      return;
    }
    const id = `cpn_${crypto.randomBytes(6).toString('hex')}`;
    try {
      db.prepare(
        `INSERT INTO coupons (id, restaurant_id, code, discount_type, discount_value, min_order_paise)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.params.restaurantId,
        parsed.data.code.toUpperCase().trim(),
        parsed.data.discountType,
        parsed.data.discountValue,
        parsed.data.minOrderPaise
      );
    } catch {
      res.status(409).json({ error: 'Coupon code already exists.' });
      return;
    }
    res.status(201).json({ id, ...parsed.data });
  });

  // Restaurant Settings, Tax, Branding, Custom Domain & Encrypted Gateway Credentials
  app.put('/api/restaurants/:restaurantId/settings', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const body = req.body || {};
    db.transaction(() => {
      if (body.customDomain !== undefined || body.cuisine !== undefined || body.name !== undefined) {
        db.prepare(
          `UPDATE restaurants SET
             name = COALESCE(?, name),
             cuisine = COALESCE(?, cuisine),
             custom_domain = COALESCE(?, custom_domain),
             updated_at = datetime('now')
           WHERE id = ?`
        ).run(body.name || null, body.cuisine || null, body.customDomain || null, restId);
      }

      db.prepare(
        `UPDATE restaurant_settings SET
           tax_inclusive = COALESCE(?, tax_inclusive),
           gst_rate_bps = COALESCE(?, gst_rate_bps),
           charges_gst = COALESCE(?, charges_gst),
           service_charge_bps = COALESCE(?, service_charge_bps),
           require_first_order_confirm = COALESCE(?, require_first_order_confirm),
           require_table_code = COALESCE(?, require_table_code),
           primary_color_hex = COALESCE(?, primary_color_hex),
           accent_color_hex = COALESCE(?, accent_color_hex),
           guest_wifi_ssid = COALESCE(?, guest_wifi_ssid),
           guest_wifi_password_enc = COALESCE(?, guest_wifi_password_enc)
         WHERE restaurant_id = ?`
      ).run(
        typeof body.taxInclusive === 'boolean' ? (body.taxInclusive ? 1 : 0) : null,
        typeof body.gstRateBps === 'number' ? body.gstRateBps : null,
        typeof body.chargesGst === 'boolean' ? (body.chargesGst ? 1 : 0) : null,
        typeof body.serviceChargeBps === 'number' ? body.serviceChargeBps : null,
        typeof body.requireFirstOrderConfirm === 'boolean' ? (body.requireFirstOrderConfirm ? 1 : 0) : null,
        typeof body.requireTableCode === 'boolean' ? (body.requireTableCode ? 1 : 0) : null,
        body.primaryColorHex || null,
        body.accentColorHex || null,
        body.guestWifiSsid || null,
        body.guestWifiPassword ? encryptSecret(String(body.guestWifiPassword)) : null,
        restId
      );

      if (body.gatewayProvider && body.merchantId && body.keySecret) {
        db.prepare(
          `INSERT INTO restaurant_payment_accounts (id, restaurant_id, provider, merchant_id, credentials_enc, webhook_secret_enc, is_sandbox, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)
           ON CONFLICT(restaurant_id, provider) DO UPDATE SET
             merchant_id = excluded.merchant_id,
             credentials_enc = excluded.credentials_enc,
             webhook_secret_enc = excluded.webhook_secret_enc,
             is_sandbox = excluded.is_sandbox`
        ).run(
          `pa_${crypto.randomBytes(6).toString('hex')}`,
          restId,
          body.gatewayProvider,
          body.merchantId,
          encryptSecret(JSON.stringify({ keyId: body.merchantId, keySecret: body.keySecret })),
          encryptSecret(String(body.webhookSecret || 'whsec_sandbox')),
          body.isSandbox === false ? 0 : 1
        );
      }

      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id)
         VALUES (?, ?, ?, 'SETTINGS_UPDATED', 'restaurant', ?)`
      ).run(`aud_${crypto.randomBytes(6).toString('hex')}`, restId, req.authUser!.id, restId);
    })();
    res.json({ ok: true });
  });

  app.post('/api/restaurants/:restaurantId/subscription/upgrade', requireAuth, requireTenantRole(['OWNER'], { requireMfaForOwner: true }), (req, res) => {
    const planCode = String(req.body?.planCode || '');
    if (!['STARTER', 'GROWTH', 'ENTERPRISE'].includes(planCode)) {
      res.status(400).json({ error: 'Invalid plan code' });
      return;
    }
    db.prepare(`UPDATE subscriptions SET plan_code = ?, status = 'ACTIVE', renews_at = datetime('now', '+30 days') WHERE restaurant_id = ?`).run(
      planCode,
      req.params.restaurantId
    );
    res.json({ ok: true, planCode });
  });

  // =========================================================================
  // KDS, WAITER, MANAGER FLOOR MAP & POS OPERATIONS
  // =========================================================================
  app.get('/api/ops/:restaurantId/orders', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN', 'WAITER', 'POS']), (req, res) => {
    const restId = req.params.restaurantId;
    const orders = db
      .prepare(
        `SELECT o.*, COALESCE(t.code, 'COUNTER') as table_code
         FROM orders o
         LEFT JOIN tables t ON t.id = o.table_id
         WHERE o.restaurant_id = ?
         ORDER BY o.is_priority DESC, o.created_at DESC LIMIT 80`
      )
      .all(restId) as Array<Record<string, unknown>>;

    const withItems = orders.map((o) => ({
      ...o,
      tableCode: o.table_code,
      order_type: o.order_type || 'DINE_IN',
      order_source: o.order_source || (o.source === 'POS' ? 'POS' : 'QR_MENU'),
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id),
    }));
    res.json({ orders: withItems });
  });

  // Order Lifecycle Transition (Enforces Blueprint Section 11 State Machine)
  app.patch('/api/ops/:restaurantId/orders/:orderId/status', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN', 'WAITER', 'POS']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const nextStatus = String(req.body?.status || '').toUpperCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    const order = db
      .prepare(`SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.orderId, restId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const currentStatus = String(order.status);
    const allowed = ALLOWED_ORDER_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: `Invalid order transition from ${currentStatus} to ${nextStatus}.` });
      return;
    }
    if (nextStatus === 'CANCELLED' && reason.length < 3) {
      res.status(400).json({ error: 'A rejection/cancellation reason is required before Preparing starts.' });
      return;
    }

    db.transaction(() => {
      db.prepare(`UPDATE orders SET status = ?, rejection_reason = ?, updated_at = datetime('now') WHERE id = ?`).run(
        nextStatus,
        nextStatus === 'CANCELLED' ? reason : order.rejection_reason,
        order.id
      );
      if (nextStatus === 'CANCELLED' && currentStatus !== 'CANCELLED') {
        const orderLines = db
          .prepare(`SELECT menu_item_id, quantity FROM order_items WHERE order_id = ?`)
          .all(order.id) as Array<{ menu_item_id: string; quantity: number }>;
        restoreMenuStock(
          restId,
          orderLines.map((l) => ({ menuItemId: l.menu_item_id, quantity: l.quantity })),
          `Offline order ${String(order.order_number)} cancelled`,
          req.authUser?.id || null
        );
      }
      db.prepare(
        `INSERT INTO order_status_history (id, restaurant_id, order_id, from_status, to_status, actor_user_id, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(`osh_${crypto.randomBytes(6).toString('hex')}`, restId, order.id, currentStatus, nextStatus, req.authUser?.id || null, reason || null);
    })();

    const updated = {
      ...(db.prepare(`SELECT o.*, COALESCE(t.code, 'COUNTER') as table_code FROM orders o LEFT JOIN tables t ON t.id = o.table_id WHERE o.id = ?`).get(order.id) as Record<string, unknown>),
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(order.id),
    };

    const eventMap: Record<string, string> = {
      ACCEPTED: 'order.accepted',
      PREPARING: 'order.preparing',
      READY: 'order.ready',
      SERVED: 'order.served',
      COMPLETED: 'order.completed',
      CANCELLED: 'order.cancelled',
    };
    const ev = eventMap[nextStatus] || 'order.updated';
    emitRealtimeEvent(restId, `rest:${restId}:all`, ev, updated);
    emitRealtimeEvent(restId, `rest:${restId}:kitchen`, ev, updated);
    emitRealtimeEvent(restId, `rest:${restId}:waiter`, ev, updated);
    if (order.table_session_id) {
      emitRealtimeEvent(restId, `session:${order.table_session_id}`, 'order.updated', updated);
    }

    res.json({ order: updated });
  });

  app.patch('/api/ops/:restaurantId/orders/:orderId/priority', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'KITCHEN']), (req, res) => {
    const isPriority = req.body?.isPriority ? 1 : 0;
    db.prepare(`UPDATE orders SET is_priority = ? WHERE id = ? AND restaurant_id = ?`).run(
      isPriority,
      req.params.orderId,
      req.params.restaurantId
    );
    emitRealtimeEvent(req.params.restaurantId, `rest:${req.params.restaurantId}:kitchen`, 'order.priority.changed', {
      orderId: req.params.orderId,
      isPriority: Boolean(isPriority),
    });
    res.json({ ok: true });
  });

  // Kitchen Device Pairing (Long-lived independent KDS token)
  app.get('/api/ops/:restaurantId/kitchen-devices', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const devices = db
      .prepare(`SELECT id, branch_id, device_name, pairing_code, is_active, created_at FROM kitchen_devices WHERE restaurant_id = ?`)
      .all(req.params.restaurantId);
    res.json({ devices });
  });

  app.post('/api/ops/:restaurantId/kitchen-devices', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req, res) => {
    const restId = req.params.restaurantId;
    const branchId = String(req.body?.branchId || '');
    const deviceName = String(req.body?.deviceName || 'Kitchen Screen');
    const branch = db.prepare(`SELECT id FROM branches WHERE id = ? AND restaurant_id = ?`).get(branchId, restId);
    if (!branch) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    const id = `kdev_${crypto.randomBytes(6).toString('hex')}`;
    const pairingCode = `KDS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const rawToken = `kdt_${crypto.randomBytes(16).toString('hex')}`;
    db.prepare(
      `INSERT INTO kitchen_devices (id, restaurant_id, branch_id, device_name, pairing_code, token_hash) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, restId, branchId, deviceName, pairingCode, hashValue(rawToken));
    res.status(201).json({ id, pairingCode, deviceToken: rawToken });
  });

  // Service Requests (Waiter Calls / Water Requests)
  app.get('/api/ops/:restaurantId/service-requests', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER']), (req, res) => {
    const requests = db
      .prepare(
        `SELECT sr.*, t.code as table_code, u.full_name as waiter_name
         FROM service_requests sr
         JOIN tables t ON t.id = sr.table_id
         LEFT JOIN users u ON u.id = sr.assigned_waiter_id
         WHERE sr.restaurant_id = ?
         ORDER BY CASE WHEN sr.status = 'OPEN' THEN 0 WHEN sr.status = 'ACKNOWLEDGED' THEN 1 ELSE 2 END, sr.created_at DESC LIMIT 50`
      )
      .all(req.params.restaurantId);
    res.json({ requests });
  });

  app.patch('/api/ops/:restaurantId/service-requests/:reqId', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER']), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const status = String(req.body?.status || 'RESOLVED');
    db.prepare(
      `UPDATE service_requests SET status = ?, assigned_waiter_id = ?, resolved_at = CASE WHEN ? = 'RESOLVED' THEN datetime('now') ELSE resolved_at END
       WHERE id = ? AND restaurant_id = ?`
    ).run(status, req.authUser!.id, status, req.params.reqId, restId);
    emitRealtimeEvent(restId, `rest:${restId}:waiter`, 'service_request.updated', { id: req.params.reqId, status });
    res.json({ ok: true });
  });

  // Floor Map Table Status & Waiter Assignment & Session Closing
  app.patch('/api/ops/:restaurantId/tables/:tableId', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'WAITER', 'POS']), (req, res) => {
    const restId = req.params.restaurantId;
    const { status, assignedWaiterId, closeSession } = req.body || {};
    db.transaction(() => {
      if (status) {
        db.prepare(`UPDATE tables SET status = ? WHERE id = ? AND restaurant_id = ?`).run(status, req.params.tableId, restId);
      }
      if (assignedWaiterId !== undefined) {
        db.prepare(`UPDATE tables SET assigned_waiter_id = ? WHERE id = ? AND restaurant_id = ?`).run(
          assignedWaiterId || null,
          req.params.tableId,
          restId
        );
      }
      if (closeSession) {
        db.prepare(`UPDATE table_sessions SET status = 'CLOSED', updated_at = datetime('now') WHERE table_id = ? AND restaurant_id = ? AND status = 'ACTIVE'`).run(
          req.params.tableId,
          restId
        );
        db.prepare(`UPDATE tables SET status = 'AVAILABLE' WHERE id = ? AND restaurant_id = ?`).run(req.params.tableId, restId);
      }
    })();
    emitRealtimeEvent(restId, `rest:${restId}:floor`, 'table.status.changed', { tableId: req.params.tableId, status });
    res.json({ ok: true });
  });

  // POS Manual Order & Table Billing & Refunds & Cash Reconciliation
  app.post('/api/ops/:restaurantId/pos/orders', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const headerIdem = (req.headers['idempotency-key'] as string | undefined)?.trim();
    if (headerIdem) {
      const existingIdem = db
        .prepare(`SELECT response_json FROM idempotency_keys WHERE key = ? AND restaurant_id = ?`)
        .get(headerIdem, restId) as { response_json: string } | undefined;
      if (existingIdem) {
        res.json(JSON.parse(existingIdem.response_json));
        return;
      }
    }

    const schema = z.object({
      tableId: z.string().optional(),
      orderType: z.enum(['DINE_IN', 'TAKEAWAY', 'DELIVERY']).default('DINE_IN'),
      orderSource: z.enum(['POS', 'PHONE', 'STAFF_ENTRY']).default('POS'),
      customerName: z.string().max(100).optional(),
      customerPhone: z.string().max(24).optional(),
      items: z.array(z.object({ menuItemId: z.string(), quantity: z.number().int().min(1).max(50), instructions: z.string().optional() })).min(1),
      notes: z.string().max(260).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'At least one menu item is required.' });
      return;
    }

    let table: { id: string; branch_id: string; code: string } | undefined;
    if (parsed.data.tableId) {
      table = db
        .prepare(`SELECT id, branch_id, code FROM tables WHERE id = ? AND restaurant_id = ?`)
        .get(parsed.data.tableId, restId) as { id: string; branch_id: string; code: string } | undefined;
      if (!table) {
        res.status(404).json({ error: 'Table not found.' });
        return;
      }
    } else if (parsed.data.orderType === 'DINE_IN') {
      res.status(400).json({ error: 'Please select a table for Dine-In POS orders.' });
      return;
    } else {
      table = db
        .prepare(`SELECT id, branch_id, code FROM tables WHERE restaurant_id = ? AND code = 'COUNTER' LIMIT 1`)
        .get(restId) as { id: string; branch_id: string; code: string } | undefined;
      if (!table) {
        const primaryBranch = db
          .prepare(`SELECT id FROM branches WHERE restaurant_id = ? ORDER BY is_primary DESC LIMIT 1`)
          .get(restId) as { id: string } | undefined;
        if (!primaryBranch) {
          res.status(400).json({ error: 'No active branch configured for counter orders.' });
          return;
        }
        let floor = db
          .prepare(`SELECT id FROM floors WHERE restaurant_id = ? AND branch_id = ? ORDER BY sort_order ASC LIMIT 1`)
          .get(restId, primaryBranch.id) as { id: string } | undefined;
        if (!floor) {
          const floorId = `flr_${crypto.randomBytes(6).toString('hex')}`;
          db.prepare(`INSERT INTO floors (id, restaurant_id, branch_id, name, sort_order) VALUES (?, ?, ?, 'Counter & Takeaway', 99)`).run(
            floorId,
            restId,
            primaryBranch.id
          );
          floor = { id: floorId };
        }
        const counterTableId = `tbl_cnt_${crypto.randomBytes(4).toString('hex')}`;
        db.prepare(
          `INSERT INTO tables (id, restaurant_id, branch_id, floor_id, code, capacity, status, table_pin)
           VALUES (?, ?, ?, ?, 'COUNTER', 1, 'AVAILABLE', '0000')`
        ).run(counterTableId, restId, primaryBranch.id, floor.id);
        table = { id: counterTableId, branch_id: primaryBranch.id, code: 'COUNTER' };
      }
    }

    const settings = db
      .prepare(`SELECT gst_rate_bps, charges_gst, tax_inclusive, service_charge_bps FROM restaurant_settings WHERE restaurant_id = ?`)
      .get(restId) as { gst_rate_bps: number; charges_gst: number; tax_inclusive: number; service_charge_bps: number } | undefined;

    let subtotalPaise = 0;
    const resolvedLines: Array<{ menuItemId: string; name: string; quantity: number; unitPricePaise: number; lineTotalPaise: number; instructions: string | null }> = [];
    for (const line of parsed.data.items) {
      const item = db.prepare(`SELECT id, name, price_paise FROM menu_items WHERE id = ? AND restaurant_id = ?`).get(line.menuItemId, restId) as
        | { id: string; name: string; price_paise: number }
        | undefined;
      if (!item) continue;
      const lineTotal = item.price_paise * line.quantity;
      subtotalPaise += lineTotal;
      resolvedLines.push({
        menuItemId: item.id,
        name: item.name,
        quantity: line.quantity,
        unitPricePaise: item.price_paise,
        lineTotalPaise: lineTotal,
        instructions: line.instructions || null,
      });
    }
    if (resolvedLines.length === 0) {
      res.status(400).json({ error: 'No valid menu items selected.' });
      return;
    }

    const gst = calculateGstBreakdownPaise(
      subtotalPaise,
      0,
      settings?.gst_rate_bps ?? 500,
      Boolean(settings?.charges_gst ?? 1),
      Boolean(settings?.tax_inclusive ?? 0),
      settings?.service_charge_bps ?? 0
    );

    const orderId = `ord_${crypto.randomBytes(8).toString('hex')}`;
    const cnt = (db.prepare(`SELECT COUNT(*) as cnt FROM orders WHERE restaurant_id = ?`).get(restId) as { cnt: number }).cnt;
    const prefix = parsed.data.orderSource === 'PHONE' ? 'PHN' : 'POS';
    const orderNumber = `#${prefix}${1001 + cnt}`;
    const idemKey = headerIdem || `pos_${crypto.randomBytes(8).toString('hex')}`;

    try {
      db.transaction(() => {
        validateAndConsumeMenuStock(
          restId,
          resolvedLines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
          `${parsed.data.orderSource} Order ${orderNumber}`,
          req.authUser?.id || null
        );

        db.prepare(
          `INSERT INTO orders (
             id, restaurant_id, branch_id, table_id, order_number, source, order_type, order_source,
             customer_name, customer_phone, status, notes, subtotal_paise, gst_paise, total_paise, idempotency_key
           ) VALUES (?, ?, ?, ?, ?, 'POS', ?, ?, ?, ?, 'ACCEPTED', ?, ?, ?, ?, ?)`
        ).run(
          orderId,
          restId,
          table!.branch_id,
          table!.id,
          orderNumber,
          parsed.data.orderType,
          parsed.data.orderSource,
          parsed.data.customerName?.trim() || null,
          parsed.data.customerPhone?.trim() || null,
          parsed.data.notes?.trim() || null,
          subtotalPaise,
          gst.gstPaise,
          gst.totalPaise,
          idemKey
        );

        const insItem = db.prepare(
          `INSERT INTO order_items (id, restaurant_id, order_id, menu_item_id, name, quantity, unit_price_paise, line_total_paise, instructions)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const l of resolvedLines) {
          insItem.run(`oi_${crypto.randomBytes(6).toString('hex')}`, restId, orderId, l.menuItemId, l.name, l.quantity, l.unitPricePaise, l.lineTotalPaise, l.instructions);
        }

        if (table!.code !== 'COUNTER' && parsed.data.orderType === 'DINE_IN') {
          db.prepare(`UPDATE tables SET status = 'OCCUPIED' WHERE id = ?`).run(table!.id);
        }
      })();
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 409).json({ error: e.message || 'Unable to place POS order due to stock constraint.' });
      return;
    }

    const created = {
      ...(db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as Record<string, unknown>),
      tableCode: table.code,
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId),
    };
    const responsePayload = { order: created };

    if (headerIdem) {
      db.prepare(`INSERT OR IGNORE INTO idempotency_keys (id, restaurant_id, key, response_json) VALUES (?, ?, ?, ?)`).run(
        `ik_${crypto.randomBytes(6).toString('hex')}`,
        restId,
        headerIdem,
        JSON.stringify(responsePayload)
      );
    }

    emitRealtimeEvent(restId, `rest:${restId}:kitchen`, 'order.created', created);
    emitRealtimeEvent(restId, `rest:${restId}:all`, 'order.created', created);
    res.status(201).json(responsePayload);
  });

  app.get('/api/ops/:restaurantId/pos/bills', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const bills = db
      .prepare(
        `SELECT b.*, COALESCE(t.code, 'COUNTER') as table_code
         FROM bills b LEFT JOIN tables t ON t.id = b.table_id
         WHERE b.restaurant_id = ? ORDER BY b.created_at DESC LIMIT 40`
      )
      .all(restId) as Array<Record<string, unknown>>;

    const withPayments = bills.map((b) => ({
      ...b,
      payments: db.prepare(`SELECT * FROM payments WHERE bill_id = ? ORDER BY created_at DESC`).all(b.id),
      refunds: db.prepare(`SELECT * FROM refunds WHERE bill_id = ? ORDER BY created_at DESC`).all(b.id),
    }));

    const reconciliation = db
      .prepare(
        `SELECT method,
                COUNT(*) as tx_count,
                COALESCE(SUM(amount_paise), 0) as collected_paise,
                COALESCE(SUM(refunded_paise), 0) as refunded_paise
         FROM payments
         WHERE restaurant_id = ? AND status IN ('VERIFIED', 'REFUNDED', 'PARTIALLY_REFUNDED')
         GROUP BY method`
      )
      .all(restId);

    res.json({ bills: withPayments, reconciliation });
  });

  app.post('/api/ops/:restaurantId/pos/bills/generate', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS'], { requireMfaForOwner: true }), (req, res) => {
    const restId = req.params.restaurantId;
    const tableId = String(req.body?.tableId || '');
    const discountPaise = Math.max(0, Math.round(Number(req.body?.discountPaise || 0)));

    const table = db.prepare(`SELECT id, branch_id FROM tables WHERE id = ? AND restaurant_id = ?`).get(tableId, restId) as
      | { id: string; branch_id: string }
      | undefined;
    if (!table) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }

    const orders = db
      .prepare(`SELECT * FROM orders WHERE restaurant_id = ? AND table_id = ? AND status NOT IN ('CANCELLED', 'COMPLETED')`)
      .all(restId, tableId) as Array<{ subtotal_paise: number; gst_paise: number; total_paise: number }>;
    if (orders.length === 0) {
      res.status(400).json({ error: 'No unbilled active orders for this table.' });
      return;
    }

    const subtotalPaise = orders.reduce((s, o) => s + o.subtotal_paise, 0);
    const callerReq = req as AuthedRequest;
    if (callerReq.authUser) {
      const policy = resolveEffectiveManagerPolicy(restId, callerReq.authUser.id);
      if (policy && !policy.isOwner) {
        if (!hasModuleAction(policy, 'pos', 'create') || !policy.assignedBranchIds.includes(table.branch_id)) {
          res.status(403).json({ error: 'POS billing is restricted for your Manager account or branch.' });
          return;
        }
        const maxDiscount = Math.floor((subtotalPaise * policy.discountLimitBps) / 10000);
        if (discountPaise > maxDiscount) {
          res.status(403).json({ error: 'Discount exceeds your Owner-assigned discount limit.' });
          return;
        }
      }
    }
    const settings = db
      .prepare(`SELECT gst_rate_bps, charges_gst, tax_inclusive, service_charge_bps FROM restaurant_settings WHERE restaurant_id = ?`)
      .get(restId) as { gst_rate_bps: number; charges_gst: number; tax_inclusive: number; service_charge_bps: number } | undefined;

    const gst = calculateGstBreakdownPaise(
      subtotalPaise,
      discountPaise,
      settings?.gst_rate_bps ?? 500,
      Boolean(settings?.charges_gst ?? 1),
      Boolean(settings?.tax_inclusive ?? 0),
      settings?.service_charge_bps ?? 0
    );

    const billId = `bill_${crypto.randomBytes(8).toString('hex')}`;
    const fy = '2627';
    db.transaction(() => {
      db.prepare(`INSERT OR IGNORE INTO invoice_sequences (id, restaurant_id, financial_year, last_number) VALUES (?, ?, ?, 0)`).run(
        `seq_${crypto.randomBytes(6).toString('hex')}`,
        restId,
        fy
      );
      db.prepare(`UPDATE invoice_sequences SET last_number = last_number + 1 WHERE restaurant_id = ? AND financial_year = ?`).run(restId, fy);
      const seq = db
        .prepare(`SELECT last_number FROM invoice_sequences WHERE restaurant_id = ? AND financial_year = ?`)
        .get(restId, fy) as { last_number: number };
      const invoiceNumber = `INV-${fy}-${String(seq.last_number).padStart(4, '0')}`;

      db.prepare(
        `INSERT INTO bills (id, restaurant_id, branch_id, table_id, invoice_number, subtotal_paise, cgst_paise, sgst_paise, service_paise, discount_paise, total_paise)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        billId,
        restId,
        table.branch_id,
        table.id,
        invoiceNumber,
        subtotalPaise,
        gst.cgstPaise,
        gst.sgstPaise,
        gst.servicePaise,
        discountPaise,
        gst.totalPaise
      );
    })();

    const bill = db.prepare(`SELECT * FROM bills WHERE id = ?`).get(billId);
    res.status(201).json({ bill });
  });

  app.post('/api/ops/:restaurantId/pos/bills/:billId/pay', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const method = String(req.body?.method || 'CASH');
    const amountPaise = Math.round(Number(req.body?.amountPaise || 0));
    const tipPaise = Math.max(0, Math.round(Number(req.body?.tipPaise || 0)));

    if (!['CASH', 'UPI', 'CARD'].includes(method) || amountPaise <= 0) {
      res.status(400).json({ error: 'Valid payment method and positive amount required.' });
      return;
    }

    const bill = db
      .prepare(`SELECT * FROM bills WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.billId, restId) as Record<string, unknown> | undefined;
    if (!bill) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }

    const paymentId = `pay_${crypto.randomBytes(8).toString('hex')}`;
    const idemKey = (req.headers['idempotency-key'] as string | undefined) || `pospay_${crypto.randomBytes(8).toString('hex')}`;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO payments (id, restaurant_id, bill_id, method, status, amount_paise, tip_paise, idempotency_key)
         VALUES (?, ?, ?, ?, 'VERIFIED', ?, ?, ?)`
      ).run(paymentId, restId, bill.id, method, amountPaise, tipPaise, idemKey);

      db.prepare(`UPDATE bills SET paid_paise = paid_paise + ?, tip_paise = tip_paise + ?, total_paise = total_paise + ? WHERE id = ?`).run(
        amountPaise + tipPaise,
        tipPaise,
        tipPaise,
        bill.id
      );

      const updated = db.prepare(`SELECT total_paise, paid_paise, table_id FROM bills WHERE id = ?`).get(bill.id) as {
        total_paise: number;
        paid_paise: number;
        table_id: string;
      };
      const newStatus = updated.paid_paise >= updated.total_paise ? 'PAID' : 'PARTIALLY_PAID';
      db.prepare(`UPDATE bills SET status = ? WHERE id = ?`).run(newStatus, bill.id);
      if (newStatus === 'PAID') {
        db.prepare(`UPDATE orders SET status = 'COMPLETED', updated_at = datetime('now') WHERE restaurant_id = ? AND table_id = ? AND status IN ('SERVED', 'READY', 'ACCEPTED', 'PREPARING')`).run(
          restId,
          updated.table_id
        );
        db.prepare(`UPDATE tables SET status = 'AVAILABLE' WHERE id = ? AND restaurant_id = ?`).run(updated.table_id, restId);
      }

      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
         VALUES (?, ?, ?, 'POS_PAYMENT_RECORDED', 'payment', ?, ?)`
      ).run(`aud_${crypto.randomBytes(6).toString('hex')}`, restId, req.authUser!.id, paymentId, JSON.stringify({ method, amountPaise, tipPaise }));
    })();

    emitRealtimeEvent(restId, `rest:${restId}:all`, 'payment.completed', { billId: bill.id, paymentId });
    res.json({ ok: true, paymentId });
  });

  app.post('/api/ops/:restaurantId/pos/bills/:billId/refund', requireAuth, requireTenantRole(['OWNER', 'MANAGER', 'POS'], { requireMfaForOwner: true }), (req: AuthedRequest, res) => {
    const restId = req.params.restaurantId;
    const paymentId = String(req.body?.paymentId || '');
    const amountPaise = Math.round(Number(req.body?.amountPaise || 0));
    const reason = String(req.body?.reason || '').trim();

    if (!paymentId || amountPaise <= 0 || reason.length < 3) {
      res.status(400).json({ error: 'Payment ID, positive refund amount, and reason are required.' });
      return;
    }

    const pay = db
      .prepare(
        `SELECT p.*, b.branch_id FROM payments p JOIN bills b ON b.id = p.bill_id
         WHERE p.id = ? AND p.bill_id = ? AND p.restaurant_id = ?`
      )
      .get(paymentId, req.params.billId, restId) as { id: string; amount_paise: number; refunded_paise: number; branch_id: string } | undefined;
    if (!pay) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    const callerPolicy = resolveEffectiveManagerPolicy(restId, req.authUser!.id);
    if (callerPolicy && !callerPolicy.isOwner) {
      if (
        !hasModuleAction(callerPolicy, 'pos', 'approve') ||
        !callerPolicy.assignedBranchIds.includes(pay.branch_id) ||
        callerPolicy.refundLimitPaise <= 0 ||
        amountPaise > callerPolicy.refundLimitPaise
      ) {
        res.status(403).json({
          error: `Refund exceeds your Owner-assigned limit (₹${(callerPolicy.refundLimitPaise / 100).toFixed(2)}) or lacks approval permission.`,
          code: 'REFUND_LIMIT_EXCEEDED',
        });
        return;
      }
    }
    if (pay.refunded_paise + amountPaise > pay.amount_paise) {
      res.status(400).json({ error: 'Refund amount exceeds remaining captured payment.' });
      return;
    }

    const refundId = `ref_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(`INSERT INTO refunds (id, restaurant_id, payment_id, bill_id, amount_paise, reason, actor_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        refundId,
        restId,
        pay.id,
        req.params.billId,
        amountPaise,
        reason,
        req.authUser!.id
      );

      const nextRefunded = pay.refunded_paise + amountPaise;
      const payStatus = nextRefunded >= pay.amount_paise ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      db.prepare(`UPDATE payments SET refunded_paise = ?, status = ? WHERE id = ?`).run(nextRefunded, payStatus, pay.id);

      const billSums = db
        .prepare(`SELECT COALESCE(SUM(amount_paise),0) as paid, COALESCE(SUM(refunded_paise),0) as refunded FROM payments WHERE bill_id = ?`)
        .get(req.params.billId) as { paid: number; refunded: number };
      const billStatus = billSums.refunded >= billSums.paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      db.prepare(`UPDATE bills SET status = ? WHERE id = ?`).run(billStatus, req.params.billId);

      // Note: Per Blueprint v2.0 Section 11, refunds are payment records and NEVER change order state!
      db.prepare(
        `INSERT INTO audit_logs (id, restaurant_id, actor_user_id, action, target_type, target_id, metadata_json)
         VALUES (?, ?, ?, 'PAYMENT_REFUNDED', 'refund', ?, ?)`
      ).run(`aud_${crypto.randomBytes(6).toString('hex')}`, restId, req.authUser!.id, refundId, JSON.stringify({ amountPaise, reason }));
    })();

    res.json({ ok: true, refundId });
  });

  // Support Tickets (Restaurant Owner -> Super Admin)
  app.post('/api/restaurants/:restaurantId/tickets', requireAuth, requireTenantRole(['OWNER', 'MANAGER']), (req: AuthedRequest, res) => {
    const schema = z.object({
      subject: z.string().min(3),
      description: z.string().min(5),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
      category: z.enum(['ACCOUNT', 'SUBSCRIPTION', 'BILLING', 'TECHNICAL', 'RESTAURANT_OPERATIONS', 'SECURITY', 'OTHER']).default('TECHNICAL'),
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
      ).run(id, req.params.restaurantId, req.authUser!.id, parsed.data.subject, parsed.data.description, parsed.data.priority, parsed.data.category);

      db.prepare(
        `INSERT INTO platform_notifications (id, category, title, message, restaurant_id, severity)
         VALUES (?, 'SUPPORT', 'New Support Ticket', ?, ?, ?)`
      ).run(
        `ntf_${crypto.randomBytes(6).toString('hex')}`,
        `${parsed.data.subject} (${parsed.data.priority})`,
        req.params.restaurantId,
        parsed.data.priority === 'HIGH' ? 'WARNING' : 'INFO'
      );
    })();
    emitAdminEvent('admin.ticket.created', { id, restaurantId: req.params.restaurantId, subject: parsed.data.subject });
    res.status(201).json({ id });
  });

  // Payment Webhook (HMAC Verified + Idempotent + Auto-Captures Matching Order)
  app.post('/api/webhooks/payments', (req, res) => {
    const dbAcct = db
      .prepare(`SELECT webhook_secret_enc FROM restaurant_payment_accounts WHERE restaurant_id = 'rest_royal_bites' AND is_active = 1 LIMIT 1`)
      .get() as { webhook_secret_enc: string | null } | undefined;
    const dbWebhookSecret = dbAcct?.webhook_secret_enc ? decryptSecret(dbAcct.webhook_secret_enc).trim() : '';
    const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim() || dbWebhookSecret;
    const signature = (req.headers['x-razorpay-signature'] as string | undefined) || '';
    if (secret && !secret.includes('sandbox') && !verifyHmacHex(JSON.stringify(req.body), signature, secret)) {
      res.status(401).json({ error: 'Invalid payment webhook signature' });
      return;
    }
    const eventId = (req.body?.event_id as string | undefined) || (req.headers['x-razorpay-event-id'] as string | undefined);
    const eventType = String(req.body?.event || 'payment.captured');
    if (!eventId) {
      res.status(400).json({ error: 'Missing webhook event id' });
      return;
    }
    const existing = db.prepare(`SELECT id FROM webhook_events WHERE event_id = ?`).get(eventId);
    if (existing) {
      res.json({ ok: true, deduplicated: true });
      return;
    }

    db.transaction(() => {
      db.prepare(`INSERT INTO webhook_events (id, provider, event_id, event_type) VALUES (?, 'payment_gateway', ?, ?)`).run(
        `wh_${crypto.randomBytes(8).toString('hex')}`,
        eventId,
        eventType
      );

      if (eventType === 'payment.captured') {
        const payEntity = (req.body?.payload as { payment?: { entity?: { id?: string; order_id?: string } } } | undefined)?.payment?.entity;
        if (payEntity?.order_id && payEntity?.id) {
          const ord = db
            .prepare(`SELECT id, timeline_json, payment_status FROM online_orders WHERE gateway_order_id = ?`)
            .get(payEntity.order_id) as { id: string; timeline_json: string; payment_status: string } | undefined;
          if (ord && ord.payment_status !== 'VERIFIED') {
            let timeline: Array<{ status: string; label: string; at: string }> = [];
            try {
              timeline = JSON.parse(ord.timeline_json || '[]');
            } catch {
              timeline = [];
            }
            timeline.push({
              status: 'ORDER_CONFIRMED',
              label: `Payment Captured via Razorpay Webhook (${payEntity.id})`,
              at: new Date().toISOString(),
            });
            db.prepare(
              `UPDATE online_orders
               SET payment_status = 'VERIFIED',
                   gateway_payment_id = ?,
                   status = 'ORDER_CONFIRMED',
                   timeline_json = ?,
                   updated_at = datetime('now')
               WHERE id = ?`
            ).run(payEntity.id, JSON.stringify(timeline), ord.id);
          }
        }
      }
    })();

    res.json({ ok: true });
  });
}
