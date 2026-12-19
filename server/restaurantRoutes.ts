import type { Express, NextFunction, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './db.ts';
import { optionalAuth, requireAuth, type AuthedRequest } from './authRoutes.ts';
import { checkRateLimit, decryptSecret, encryptSecret, verifyHmacHex } from './security.ts';
import { emitRealtimeEvent } from './socket.ts';
import {
  requireEleganceStrictRole,
  resolveTrustedRoleAndPerms,
  writeEleganceAudit,
  type EleganceAuthedRequest,
} from './eleganceAuthRoutes.ts';
import {
  getUnifiedAnalytics,
  listUnifiedOrders,
  mapUnifiedStatusToOffline,
  normalizeOfflineStatus,
  restoreMenuStock,
  validateAndConsumeMenuStock,
} from './unifiedOrderService.ts';
import {
  dispatchWhatsAppAlert,
  getWhatsAppAlertStatus,
  saveWhatsAppAlertConfig,
} from './whatsappNotify.ts';

const DEFAULT_RESTAURANT_ID = 'rest_royal_bites';
const DEFAULT_BRANCH_ID = 'branch_rb_main';

export interface EleganceRoleRequest extends AuthedRequest {
  eleganceAdminRole?: 'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'MANAGER' | 'KITCHEN';
}

const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  ORDER_PLACED: ['ORDER_CONFIRMED', 'PREPARING', 'CANCELLED'],
  ORDER_CONFIRMED: ['PREPARING', 'READY_FOR_PICKUP', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_PICKUP: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

function sanitizeAssetUrl(url: string | undefined | null): string | null {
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

function resolveRazorpayConfig(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isSandbox: boolean;
  liveConfigured: boolean;
  source: 'ENV' | 'DATABASE' | 'SANDBOX_FALLBACK';
} {
  const payAcct = db
    .prepare(
      `SELECT provider, merchant_id, credentials_enc, webhook_secret_enc, is_sandbox
       FROM restaurant_payment_accounts
       WHERE restaurant_id = ? AND is_active = 1
       LIMIT 1`
    )
    .get(DEFAULT_RESTAURANT_ID) as
    | {
        provider: string;
        merchant_id: string;
        credentials_enc: string;
        webhook_secret_enc: string | null;
        is_sandbox: number;
      }
    | undefined;

  const dbCreds = safeJsonParse<{ keyId?: string; keySecret?: string }>(
    decryptSecret(payAcct?.credentials_enc || ''),
    {}
  );
  const dbWebhookSecret = decryptSecret(payAcct?.webhook_secret_enc || '').trim();

  const envKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const envKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const envWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  const isRealKeyPair = (id: string, sec: string) =>
    Boolean(
      id &&
        sec &&
        (id.startsWith('rzp_test_') || id.startsWith('rzp_live_')) &&
        !id.includes('royalbites') &&
        !id.includes('placeholder') &&
        sec !== 'sandbox_secret_placeholder' &&
        sec.length >= 10
    );

  if (isRealKeyPair(envKeyId, envKeySecret)) {
    return {
      keyId: envKeyId,
      keySecret: envKeySecret,
      webhookSecret: envWebhookSecret || dbWebhookSecret || '',
      isSandbox: envKeyId.startsWith('rzp_test_'),
      liveConfigured: true,
      source: 'ENV',
    };
  }

  const dbKeyId = (dbCreds.keyId || payAcct?.merchant_id || '').trim();
  const dbKeySecret = (dbCreds.keySecret || '').trim();
  if (isRealKeyPair(dbKeyId, dbKeySecret)) {
    return {
      keyId: dbKeyId,
      keySecret: dbKeySecret,
      webhookSecret: envWebhookSecret || dbWebhookSecret || '',
      isSandbox: Boolean(payAcct?.is_sandbox) || dbKeyId.startsWith('rzp_test_'),
      liveConfigured: true,
      source: 'DATABASE',
    };
  }

  return {
    keyId: dbKeyId || 'rzp_test_elegance',
    keySecret: dbKeySecret || 'sandbox_secret_placeholder',
    webhookSecret: envWebhookSecret || dbWebhookSecret || 'rzp_whsec_sandbox_royalbites',
    isSandbox: true,
    liveConfigured: false,
    source: 'SANDBOX_FALLBACK',
  };
}

function getClientIp(req: AuthedRequest): string {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function csvSafeCell(val: unknown): string {
  const s = String(val ?? '');
  const trimmed = s.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

function resolveEleganceAdminRole(userId: string): 'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'MANAGER' | 'KITCHEN' | null {
  const plat = db
    .prepare(`SELECT role FROM platform_roles WHERE user_id = ? AND role = 'SUPER_ADMIN' AND status = 'ACTIVE'`)
    .get(userId) as { role: string } | undefined;
  if (plat) return 'SUPER_ADMIN';

  const userRow = db
    .prepare(`SELECT COALESCE(role, 'CUSTOMER') as role, COALESCE(is_active, 1) as is_active FROM users WHERE id = ?`)
    .get(userId) as { role: string; is_active: number } | undefined;
  if (!userRow || !userRow.is_active) return null;

  if (userRow.role === 'OWNER' || userRow.role === 'ADMIN' || userRow.role === 'MANAGER') {
    return userRow.role;
  }

  const member = db
    .prepare(
      `SELECT role FROM restaurant_members
       WHERE restaurant_id = ? AND user_id = ? AND status = 'ACTIVE'
       AND role IN ('OWNER', 'ADMIN', 'MANAGER', 'KITCHEN')`
    )
    .get(DEFAULT_RESTAURANT_ID, userId) as { role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'KITCHEN' } | undefined;

  return member?.role || null;
}

function requireEleganceRole(allowed: Array<'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'MANAGER' | 'KITCHEN'>) {
  return (req: EleganceRoleRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required for management access.' });
      return;
    }
    const role = resolveEleganceAdminRole(req.authUser.id);
    if (!role || !allowed.includes(role)) {
      res.status(403).json({
        error: 'Access denied. Management or authorized kitchen credentials required.',
        code: 'ROLE_FORBIDDEN',
      });
      return;
    }
    req.eleganceAdminRole = role;
    next();
  };
}

function hasUserPermission(req: EleganceRoleRequest, permKey: string): boolean {
  if (!req.authUser) return false;
  if (req.eleganceAdminRole === 'SUPER_ADMIN' || req.eleganceAdminRole === 'OWNER') return true;
  const resolved = resolveTrustedRoleAndPerms(req.authUser.id);
  return resolved.permissions.includes('*') || resolved.permissions.includes(permKey);
}

function requireAdminPerm(permKey: string) {
  return (req: EleganceRoleRequest, res: Response, next: NextFunction): void => {
    if (req.eleganceAdminRole === 'ADMIN' && !hasUserPermission(req, permKey)) {
      writeEleganceAudit({
        actorUserId: req.authUser?.id,
        actorRole: 'ADMIN',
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

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatDishRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    categoryId: String(row.category_id),
    categoryName: row.category_name ? String(row.category_name) : 'Chef Curated',
    cuisine: String(row.cuisine_group || 'Indian'),
    name: String(row.name),
    description: String(row.description || ''),
    pricePaise: Number(row.price_paise || 0),
    discountedPricePaise: row.discounted_price_paise ? Number(row.discounted_price_paise) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    isVeg: Boolean(row.is_veg),
    isAvailable: Boolean(row.is_available),
    isPopular: Boolean(row.is_popular),
    isChefSpecial: Boolean(row.is_chef_special),
    isBestseller: Boolean(row.is_bestseller),
    prepMinutes: Number(row.prep_minutes || 15),
    allergens: safeJsonParse<string[]>(row.allergens_json as string, []),
    ingredients: safeJsonParse<string[]>(row.ingredients_json as string, []),
    addons: safeJsonParse<Array<{ name: string; pricePaise: number }>>(row.addons_json as string, []),
    variants: safeJsonParse<string[]>(row.variants_json as string, []),
    spiceLevels: safeJsonParse<string[]>(row.spice_levels_json as string, ['Mild', 'Medium', 'Hot']),
    stockQty: row.stock_qty !== null && row.stock_qty !== undefined ? Number(row.stock_qty) : null,
    lowStockThreshold: Number(row.low_stock_threshold ?? 5),
  };
}

interface OnlineOrderItemInput {
  menuItemId: string;
  quantity: number;
  variant?: string | null;
  spiceLevel?: string | null;
  addons?: string[];
  instructions?: string | null;
}

function isCouponExpired(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false;
  const trimmed = expiresAt.trim();
  if (!trimmed) return false;
  // Date-only strings (e.g. from <input type="date">) remain valid through the end of that day.
  const targetMs = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T23:59:59.999`).getTime()
    : new Date(trimmed).getTime();
  return Number.isFinite(targetMs) && targetMs < Date.now();
}

function repriceOnlineOrder(
  rawItems: OnlineOrderItemInput[],
  orderType: 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN',
  couponCode?: string | null
) {
  const settings = db
    .prepare(
      `SELECT delivery_fee_paise, free_delivery_above_paise, gst_rate_bps
       FROM website_settings WHERE restaurant_id = ?`
    )
    .get(DEFAULT_RESTAURANT_ID) as
    | { delivery_fee_paise: number; free_delivery_above_paise: number; gst_rate_bps: number }
    | undefined;

  const gstBps = settings?.gst_rate_bps ?? 500;
  const baseDeliveryPaise = settings?.delivery_fee_paise ?? 4900;
  const freeAbovePaise = settings?.free_delivery_above_paise ?? 79900;

  const itemStmt = db.prepare(
    `SELECT id, name, price_paise, is_available, image_url, addons_json
     FROM menu_items WHERE id = ? AND restaurant_id = ?`
  );

  let subtotalPaise = 0;
  const lineItems: Array<{
    menuItemId: string;
    name: string;
    imageUrl: string | null;
    quantity: number;
    unitPricePaise: number;
    addonsPricePaise: number;
    lineTotalPaise: number;
    variant: string | null;
    spiceLevel: string | null;
    addons: string[];
    instructions: string | null;
  }> = [];

  for (const raw of rawItems) {
    if (!raw.menuItemId || raw.quantity < 1 || raw.quantity > 30) continue;
    const dbItem = itemStmt.get(raw.menuItemId, DEFAULT_RESTAURANT_ID) as
      | {
          id: string;
          name: string;
          price_paise: number;
          is_available: number;
          image_url: string | null;
          addons_json: string;
        }
      | undefined;

    if (!dbItem || !dbItem.is_available) continue;

    const validAddonsList = safeJsonParse<Array<{ name: string; pricePaise: number }>>(dbItem.addons_json, []);
    let addonsPricePaise = 0;
    const chosenAddons: string[] = [];
    for (const aName of raw.addons || []) {
      const found = validAddonsList.find((a) => a.name === aName);
      if (found) {
        addonsPricePaise += found.pricePaise;
        chosenAddons.push(found.name);
      }
    }

    const unitPricePaise = dbItem.price_paise;
    const lineTotalPaise = (unitPricePaise + addonsPricePaise) * raw.quantity;
    subtotalPaise += lineTotalPaise;

    lineItems.push({
      menuItemId: dbItem.id,
      name: dbItem.name,
      imageUrl: dbItem.image_url,
      quantity: raw.quantity,
      unitPricePaise,
      addonsPricePaise,
      lineTotalPaise,
      variant: raw.variant || null,
      spiceLevel: raw.spiceLevel || null,
      addons: chosenAddons,
      instructions: raw.instructions ? raw.instructions.slice(0, 180) : null,
    });
  }

  let discountPaise = 0;
  let appliedCoupon: { code: string; discountType: string; discountValue: number } | null = null;
  let couponError: string | null = null;

  if (couponCode && couponCode.trim()) {
    const cleanCode = couponCode.trim().toUpperCase();
    const coupon = db
      .prepare(
        `SELECT code, discount_type, discount_value, min_order_paise, max_discount_paise, is_active, usage_limit, used_count, expires_at
         FROM coupons WHERE restaurant_id = ? AND code = ?`
      )
      .get(DEFAULT_RESTAURANT_ID, cleanCode) as
      | {
          code: string;
          discount_type: string;
          discount_value: number;
          min_order_paise: number;
          max_discount_paise: number | null;
          is_active: number;
          usage_limit: number | null;
          used_count: number;
          expires_at: string | null;
        }
      | undefined;

    if (!coupon || !coupon.is_active) {
      couponError = 'Coupon code is invalid or inactive.';
    } else if (isCouponExpired(coupon.expires_at)) {
      couponError = 'This coupon has expired.';
    } else if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
      couponError = 'Coupon redemption limit reached.';
    } else if (subtotalPaise < coupon.min_order_paise) {
      couponError = `Minimum order of ₹${Math.round(coupon.min_order_paise / 100)} required for ${coupon.code}.`;
    } else {
      let computed =
        coupon.discount_type === 'PERCENT'
          ? Math.round((subtotalPaise * coupon.discount_value) / 100)
          : Math.min(subtotalPaise, coupon.discount_value);
      if (coupon.max_discount_paise && computed > coupon.max_discount_paise) {
        computed = coupon.max_discount_paise;
      }
      discountPaise = Math.min(subtotalPaise, computed);
      appliedCoupon = {
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: coupon.discount_value,
      };
    }
  }

  const netFood = Math.max(0, subtotalPaise - discountPaise);
  const gstPaise = Math.round((netFood * gstBps) / 10000);
  const deliveryFeePaise =
    orderType === 'DELIVERY' && subtotalPaise > 0 && subtotalPaise < freeAbovePaise ? baseDeliveryPaise : 0;
  const totalPaise = netFood + gstPaise + deliveryFeePaise;

  return {
    items: lineItems,
    subtotalPaise,
    discountPaise,
    gstPaise,
    deliveryFeePaise,
    totalPaise,
    appliedCoupon,
    couponError,
    freeDeliveryThresholdPaise: freeAbovePaise,
  };
}

const CHEFS_PROFILE_LIST = [
  {
    id: 'chef_arjun',
    name: 'Chef Arjun Kapoor',
    role: 'Executive Culinary Director',
    experience: '19 Years · Delhi, Mumbai & Milan',
    specialty: 'Coal-Fired Tandoor, Awadhi Dum Pukht & Modern Indian Craft',
    bio: 'Trained under heritage khansamas and European hearth masters, Chef Arjun oversees spice roasting, overnight dal reductions, and ÉLÉGANCE’s seasonal tasting plates.',
    signatureDish: 'Royal Saffron Dum Biryani & 18-Hour Dal Makhani',
    imageUrl: '/src/assets/images/chef_arjun_kapoor_portrait_1797187276535.jpg',
  },
  {
    id: 'chef_meera',
    name: 'Chef Meera Desai',
    role: 'Head of Pastry & Artisanal Mithai',
    experience: '14 Years · Paris & Bengaluru',
    specialty: 'Contemporary Indian Desserts, Single-Origin Chocolate & Botanical Infusions',
    bio: 'Chef Meera pairs Kashmiri saffron, wild cardamom, and Madagascar vanilla with French patisserie precision to craft balanced, warm-to-chilled finishes.',
    signatureDish: 'Molten Belgian Chocolate Fondant & Pistachio Saffron Rasmalai',
    imageUrl: '/src/assets/images/chef_meera_desai_portrait_1797187277150.jpg',
  },
  {
    id: 'chef_vikram',
    name: 'Chef Vikramaditya Nair',
    role: 'World Grill & Wok Chef',
    experience: '16 Years · Singapore, Naples & Mumbai',
    specialty: 'Neapolitan Wood-Fired Sourdough, High-Flame Wok & Charred Tacos',
    bio: 'Bridging blazing cast-iron woks, 72-hour sourdough fermentation, and heirloom masa, Chef Vikram shapes the vibrant global flavours of ÉLÉGANCE.',
    signatureDish: 'Neapolitan Margherita Pizza & Wok-Tossed Hakka Noodles',
    imageUrl: '/src/assets/images/chef_vikram_nair_portrait_1797605412418.jpg',
  },
];

const GALLERY_SHOWCASE = [
  {
    id: 'gal_1',
    category: 'Restaurant Interior',
    title: 'Candlelight Evening Dining Hall',
    caption: 'Warm brass candlelight, sculpted stone arches, and an open hearth kitchen pass.',
    imageUrl: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
  },
  {
    id: 'gal_2',
    category: 'Food',
    title: 'Royal Saffron Dum Biryani',
    caption: 'Sealed pastry earthen pot opened tableside with mint & roasted garlic raita.',
    imageUrl: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
  },
  {
    id: 'gal_3',
    category: 'Food',
    title: 'Neapolitan Sourdough Margherita',
    caption: '72-hour fermented blistered crust with sweet basil and buffalo mozzarella.',
    imageUrl: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
  },
  {
    id: 'gal_4',
    category: 'Kitchen',
    title: 'Wok-Fired Hakka & Manchurian',
    caption: 'High-flame heirloom wok tossed crisp with charred scallions and garlic soy.',
    imageUrl: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg',
  },
  {
    id: 'gal_5',
    category: 'Food',
    title: 'Charred Corn Tacos & Crema',
    caption: 'Fresh pressed corn tortillas layered with chipotle glaze and hass avocado.',
    imageUrl: '/src/assets/images/dish_artisan_tacos_mexican_1797187276363.jpg',
  },
  {
    id: 'gal_6',
    category: 'Special Moments',
    title: 'Sunlit Hospitality Spread',
    caption: 'Brass thalis, hand-simmered gravies, and welcoming afternoon tastings.',
    imageUrl: '/src/assets/images/sanju_warm_hospitality_dining_1797089002551.jpg',
  },
  {
    id: 'gal_7',
    category: 'Events',
    title: 'Signature Grand Banquet',
    caption: 'Private chef’s table tastings curated for anniversaries & executive gatherings.',
    imageUrl: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
  },
  {
    id: 'gal_8',
    category: 'Food',
    title: 'Amber Saffron Botanical Spritz',
    caption: 'Signature house-steeped Kashmiri saffron cordial & Seville citrus.',
    imageUrl: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg',
  },
  {
    id: 'gal_9',
    category: 'Restaurant Interior',
    title: 'Rosewood Private Dining Salon',
    caption: 'Sound-insulated carved rosewood suite hosting up to 24 guests by reservation.',
    imageUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
  },
  {
    id: 'gal_10',
    category: 'Restaurant Interior',
    title: 'Rooftop Jasmine Terrace',
    caption: 'Open-sky BKC evening seating illuminated by hammered brass lanterns.',
    imageUrl: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
  },
  {
    id: 'gal_11',
    category: 'Kitchen',
    title: 'Charcoal Clay Tandoor Craft',
    caption: 'Live white-hot sheesham embers searing hand-stretched naan and spiced skewers.',
    imageUrl: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
  },
  {
    id: 'gal_12',
    category: 'Kitchen',
    title: 'Stone-Ground Spice Mill',
    caption: 'Daily 6:00 AM dry-roasting of Tellicherry pepper, green cardamom, and Kashmiri saffron.',
    imageUrl: '/src/assets/images/hero_spice_stone_grind_1796827591276.jpg',
  },
  {
    id: 'gal_13',
    category: 'Food',
    title: 'Pan-Seared Salmon & Mushroom Risotto',
    caption: 'Crisp herb-crusted salmon over carnaroli rice steeped in wild truffle jus.',
    imageUrl: '/src/assets/images/experience_continental_grill_1797605095682.jpg',
  },
  {
    id: 'gal_14',
    category: 'Events',
    title: 'Evening Salon Candlelight Gala',
    caption: 'Bespoke five-course tasting evenings paired with calligraphed keepsake menus.',
    imageUrl: '/src/assets/images/experience_evening_salon_hero_1797605095878.jpg',
  },
  {
    id: 'gal_15',
    category: 'Special Moments',
    title: 'Botanical Elixir & Sommelier Pour',
    caption: 'Tableside zero-proof infusion rituals crafted by our apothecary bar stewards.',
    imageUrl: '/src/assets/images/auth_sommelier_pour_1797519722856.jpg',
  },
  {
    id: 'gal_16',
    category: 'Kitchen',
    title: 'Wood-Fired Stone Hearth Pull',
    caption: 'Long-fermented flatbreads blistered to order over seasoned oak embers.',
    imageUrl: '/src/assets/images/flatbread_stone_finish_1797182576621.jpg',
  },
  {
    id: 'gal_17',
    category: 'Restaurant Interior',
    title: 'Candlelit Brass Table for Two',
    caption: 'Intimate corner alcoves dressed in warm linen and hand-hammered copperware.',
    imageUrl: '/src/assets/images/auth_candlelit_table_1797519718293.jpg',
  },
  {
    id: 'gal_18',
    category: 'Food',
    title: 'Belgian Dark Chocolate Fondant',
    caption: '70% single-origin molten centre served warm beside Madagascar vanilla bean gelato.',
    imageUrl: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
  },
];

export function registerRestaurantRoutes(app: Express): void {
  // 1. Public Catalog, Categories, Settings, Chefs, Gallery, Offers, Reviews
  app.get('/api/menu', (req, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const cuisine = typeof req.query.cuisine === 'string' ? req.query.cuisine.trim() : '';
    const dietary = typeof req.query.dietary === 'string' ? req.query.dietary.trim().toUpperCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'popular';

    const categories = db
      .prepare(
        `SELECT id, name, name_hi, name_mr, sort_order, is_active
         FROM menu_categories WHERE restaurant_id = ? AND is_active = 1
         ORDER BY sort_order ASC, name ASC`
      )
      .all(DEFAULT_RESTAURANT_ID);

    const rawItems = db
      .prepare(
        `SELECT mi.*, mc.name as category_name
         FROM menu_items mi
         LEFT JOIN menu_categories mc ON mc.id = mi.category_id
         WHERE mi.restaurant_id = ?`
      )
      .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

    let items = rawItems.map(formatDishRow).filter((d) => d.isAvailable);

    if (search) {
      items = items.filter(
        (d) =>
          d.name.toLowerCase().includes(search) ||
          d.description.toLowerCase().includes(search) ||
          d.cuisine.toLowerCase().includes(search) ||
          d.ingredients.some((ing) => ing.toLowerCase().includes(search))
      );
    }
    if (cuisine && cuisine !== 'All') {
      items = items.filter((d) => d.cuisine.toLowerCase() === cuisine.toLowerCase());
    }
    if (dietary === 'VEG') items = items.filter((d) => d.isVeg);
    if (dietary === 'NON_VEG') items = items.filter((d) => !d.isVeg);

    if (sort === 'price_asc') {
      items.sort((a, b) => a.pricePaise - b.pricePaise);
    } else if (sort === 'price_desc') {
      items.sort((a, b) => b.pricePaise - a.pricePaise);
    } else {
      items.sort((a, b) => Number(b.isPopular) - Number(a.isPopular) || Number(b.isChefSpecial) - Number(a.isChefSpecial));
    }

    const settings = db
      .prepare(`SELECT * FROM website_settings WHERE restaurant_id = ?`)
      .get(DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    const rawOffers = db
      .prepare(
        `SELECT id, code, title, description, discount_type, discount_value, min_order_paise, max_discount_paise, usage_limit, used_count, expires_at
         FROM coupons WHERE restaurant_id = ? AND is_active = 1 ORDER BY min_order_paise ASC`
      )
      .all(DEFAULT_RESTAURANT_ID) as Array<{
        id: string;
        code: string;
        title: string | null;
        description: string | null;
        discount_type: string;
        discount_value: number;
        min_order_paise: number;
        max_discount_paise: number | null;
        usage_limit: number | null;
        used_count: number;
        expires_at: string | null;
      }>;

    const offers = rawOffers.filter(
      (c) => !isCouponExpired(c.expires_at) && (!c.usage_limit || c.used_count < c.usage_limit)
    );

    const reviews = db
      .prepare(
        `SELECT id, reviewer_name, dish_name, rating, food_rating, service_rating, comment, reply_text, created_at
         FROM reviews WHERE restaurant_id = ? AND COALESCE(status, 'PUBLISHED') = 'PUBLISHED'
         ORDER BY is_featured DESC, created_at DESC LIMIT 24`
      )
      .all(DEFAULT_RESTAURANT_ID);

    const galleryRows = db
      .prepare(
        `SELECT id, category, title, caption, image_url as imageUrl
         FROM elegance_gallery
         WHERE restaurant_id = ? AND is_active = 1
         ORDER BY sort_order ASC, created_at DESC`
      )
      .all(DEFAULT_RESTAURANT_ID) as Array<{ id: string; category: string; title: string; caption: string; imageUrl: string }>;

    res.json({
      categories,
      items,
      cuisines: ['Indian', 'Chinese', 'Italian', 'Continental', 'Mexican', 'Desserts', 'Beverages'],
      settings: settings
        ? {
            restaurantName: settings.restaurant_name,
            tagline: settings.tagline,
            address: settings.address,
            phone: settings.phone,
            email: settings.email,
            whatsapp: settings.whatsapp,
            openingHours: safeJsonParse(settings.opening_hours_json as string, {
              monThu: '12:00 PM - 11:00 PM',
              friSun: '12:00 PM - 12:00 AM',
            }),
            deliveryFeePaise: Number(settings.delivery_fee_paise || 4900),
            freeDeliveryAbovePaise: Number(settings.free_delivery_above_paise || 79900),
            gstRateBps: Number(settings.gst_rate_bps || 500),
            heroHeadline: settings.hero_headline,
            heroSubtext: settings.hero_subtext,
            aboutStory: settings.about_story || null,
            aboutMission: settings.about_mission || null,
            aboutVision: settings.about_vision || null,
            seoTitle: settings.seo_title || null,
            seoDescription: settings.seo_description || null,
            ogImageUrl: settings.og_image_url || null,
          }
        : null,
      offers,
      reviews,
      chefs: CHEFS_PROFILE_LIST,
      gallery: galleryRows.length > 0 ? galleryRows : GALLERY_SHOWCASE,
    });
  });

  app.get('/api/menu/:id', (req, res) => {
    const row = db
      .prepare(
        `SELECT mi.*, mc.name as category_name
         FROM menu_items mi
         LEFT JOIN menu_categories mc ON mc.id = mi.category_id
         WHERE mi.id = ? AND mi.restaurant_id = ?`
      )
      .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Dish not found.' });
      return;
    }

    const dish = formatDishRow(row);
    const recommendedRows = db
      .prepare(
        `SELECT mi.*, mc.name as category_name
         FROM menu_items mi
         LEFT JOIN menu_categories mc ON mc.id = mi.category_id
         WHERE mi.restaurant_id = ? AND mi.id != ? AND mi.is_available = 1
         ORDER BY (mi.cuisine_group = ?) DESC, mi.is_popular DESC
         LIMIT 4`
      )
      .all(DEFAULT_RESTAURANT_ID, dish.id, dish.cuisine) as Array<Record<string, unknown>>;

    res.json({
      dish,
      recommended: recommendedRows.map(formatDishRow),
    });
  });

  // 2. Cart Repricing & Coupon Validation
  app.post('/api/cart/preview', (req, res) => {
    const schema = z.object({
      items: z
        .array(
          z.object({
            menuItemId: z.string(),
            quantity: z.number().int().min(1).max(30),
            variant: z.string().nullable().optional(),
            spiceLevel: z.string().nullable().optional(),
            addons: z.array(z.string()).optional(),
            instructions: z.string().max(180).nullable().optional(),
          })
        )
        .max(40),
      orderType: z.enum(['DELIVERY', 'TAKEAWAY', 'DINE_IN']).default('DELIVERY'),
      couponCode: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart payload.' });
      return;
    }
    const repriced = repriceOnlineOrder(parsed.data.items, parsed.data.orderType, parsed.data.couponCode);
    res.json(repriced);
  });

  // 3. Place Online / Channel Order (Server Authoritative Totals, GST, Idempotency & Live Stock Sync)
  app.post('/api/orders', optionalAuth, (req: AuthedRequest, res) => {
    const rl = checkRateLimit(`online-order:${getClientIp(req)}`, 25, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many order attempts. Please wait a moment.' });
      return;
    }

    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined)?.trim() || null;
    if (idempotencyKey) {
      const existingIdem = db
        .prepare(`SELECT response_json FROM idempotency_keys WHERE key = ? AND restaurant_id = ?`)
        .get(idempotencyKey, DEFAULT_RESTAURANT_ID) as { response_json: string } | undefined;
      if (existingIdem) {
        res.json(JSON.parse(existingIdem.response_json));
        return;
      }
    }

    const schema = z.object({
      customerName: z.string().min(2).max(90),
      customerPhone: z.string().min(8).max(20),
      customerEmail: z.string().email().optional().or(z.literal('')),
      deliveryAddress: z.string().max(260).optional(),
      landmark: z.string().max(120).optional(),
      instructions: z.string().max(240).optional(),
      orderType: z.enum(['DELIVERY', 'TAKEAWAY', 'DINE_IN']).default('DELIVERY'),
      orderSource: z.enum(['WEBSITE', 'PHONE', 'STAFF_ENTRY']).optional(),
      tableCode: z.string().max(20).optional(),
      paymentMethod: z.enum(['UPI', 'CARD', 'NET_BANKING', 'WALLET', 'RAZORPAY', 'COD', 'PAY_AT_RESTAURANT', 'CASH']).default('UPI'),
      couponCode: z.string().nullable().optional(),
      items: z
        .array(
          z.object({
            menuItemId: z.string(),
            quantity: z.number().int().min(1).max(30),
            variant: z.string().nullable().optional(),
            spiceLevel: z.string().nullable().optional(),
            addons: z.array(z.string()).optional(),
            instructions: z.string().max(180).nullable().optional(),
          })
        )
        .min(1)
        .max(40),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete required customer details and cart items.' });
      return;
    }

    const data = parsed.data;
    if (data.orderType === 'DELIVERY' && (!data.deliveryAddress || data.deliveryAddress.trim().length < 6)) {
      res.status(400).json({ error: 'Delivery address is required for doorstep delivery.' });
      return;
    }

    const isStaff = req.authUser ? resolveEleganceAdminRole(req.authUser.id) !== null : false;
    const resolvedSource =
      isStaff && (data.orderSource === 'PHONE' || data.orderSource === 'STAFF_ENTRY')
        ? data.orderSource
        : 'WEBSITE';

    const repriced = repriceOnlineOrder(data.items, data.orderType, data.couponCode);
    if (repriced.items.length === 0) {
      res.status(400).json({ error: 'Selected dishes are currently unavailable or sold out.' });
      return;
    }

    const orderId = `ord_el_${crypto.randomBytes(8).toString('hex')}`;
    const orderNumber = `EL-${Math.floor(100000 + crypto.randomInt(899999))}`;
    const isDeferredPay =
      data.paymentMethod === 'COD' ||
      data.paymentMethod === 'PAY_AT_RESTAURANT' ||
      (isStaff && data.paymentMethod === 'CASH');
    const initialStatus = isDeferredPay ? 'ORDER_CONFIRMED' : 'ORDER_PLACED';
    const payStatus = isStaff && data.paymentMethod === 'CASH' ? 'VERIFIED' : 'PENDING';
    const initLabel =
      data.paymentMethod === 'COD'
        ? 'Order Confirmed (Cash on Delivery)'
        : data.paymentMethod === 'PAY_AT_RESTAURANT'
        ? 'Order Confirmed (Pay at Restaurant Counter)'
        : isStaff && data.paymentMethod === 'CASH'
        ? `Order Confirmed (${resolvedSource.replace(/_/g, ' ')} · Cash Collected)`
        : 'Order Placed · Awaiting Payment Verification';

    const timeline = [
      {
        status: initialStatus,
        label: initLabel,
        at: new Date().toISOString(),
      },
    ];

    let custId: string | null = null;
    if (req.authUser) {
      const c = db.prepare(`SELECT id FROM customers WHERE user_id = ?`).get(req.authUser.id) as { id: string } | undefined;
      custId = c?.id || null;
    }

    try {
      db.transaction(() => {
        validateAndConsumeMenuStock(
          DEFAULT_RESTAURANT_ID,
          repriced.items.map((it) => ({ menuItemId: it.menuItemId, quantity: it.quantity })),
          `${resolvedSource} Order ${orderNumber}`,
          req.authUser?.id || null
        );

        db.prepare(
          `INSERT INTO online_orders (
            id, restaurant_id, order_number, customer_user_id, customer_id,
            customer_name, customer_phone, customer_email, delivery_address, landmark, instructions,
            order_source, order_type, table_code, idempotency_key,
            items_json, coupon_code, subtotal_paise, discount_paise, gst_paise, delivery_fee_paise, total_paise,
            payment_method, payment_status, status, estimated_minutes, timeline_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 32, ?)`
        ).run(
          orderId,
          DEFAULT_RESTAURANT_ID,
          orderNumber,
          req.authUser?.id || null,
          custId,
          data.customerName.trim(),
          data.customerPhone.trim(),
          data.customerEmail || null,
          data.deliveryAddress?.trim() || null,
          data.landmark?.trim() || null,
          data.instructions?.trim() || null,
          resolvedSource,
          data.orderType,
          data.tableCode?.trim() || null,
          idempotencyKey,
          JSON.stringify(repriced.items),
          repriced.appliedCoupon?.code || null,
          repriced.subtotalPaise,
          repriced.discountPaise,
          repriced.gstPaise,
          repriced.deliveryFeePaise,
          repriced.totalPaise,
          data.paymentMethod,
          payStatus,
          initialStatus,
          JSON.stringify(timeline)
        );

        if (repriced.appliedCoupon) {
          db.prepare(`UPDATE coupons SET used_count = used_count + 1 WHERE restaurant_id = ? AND code = ?`).run(
            DEFAULT_RESTAURANT_ID,
            repriced.appliedCoupon.code
          );
        }

        db.prepare(
          `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
           VALUES (?, ?, 'ORDER', ?, ?, ?, 'INFO')`
        ).run(
          `notif_${crypto.randomBytes(6).toString('hex')}`,
          DEFAULT_RESTAURANT_ID,
          `New ${resolvedSource} · ${data.orderType} Order ${orderNumber}`,
          `${data.customerName.trim()} placed an order for ₹${Math.round(repriced.totalPaise / 100)}.`,
          orderId
        );
      })();
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
      return;
    }

    const created = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(orderId);
    const responsePayload = { order: created };

    if (idempotencyKey) {
      db.prepare(`INSERT OR IGNORE INTO idempotency_keys (id, restaurant_id, key, response_json) VALUES (?, ?, ?, ?)`).run(
        `ik_${crypto.randomBytes(6).toString('hex')}`,
        DEFAULT_RESTAURANT_ID,
        idempotencyKey,
        JSON.stringify(responsePayload)
      );
    }

    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.created', {
      order: created,
    });

    res.status(201).json(responsePayload);
  });

  // 4. Online Payment Creation & Real Razorpay / Cryptographic HMAC Signature Verification
  app.get('/api/payment/config-status', (_req, res) => {
    const cfg = resolveRazorpayConfig();
    res.json({
      provider: 'RAZORPAY',
      liveConfigured: cfg.liveConfigured,
      mode: !cfg.liveConfigured ? 'SANDBOX_FALLBACK' : cfg.keyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST',
      keyIdPrefix: cfg.keyId.slice(0, 12),
      source: cfg.source,
    });
  });

  app.get(
    '/api/admin/restaurant/payment-gateway',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (_req: EleganceAuthedRequest, res) => {
      const cfg = resolveRazorpayConfig();
      const maskedKeyId =
        cfg.keyId.length > 12 ? `${cfg.keyId.slice(0, 9)}****${cfg.keyId.slice(-4)}` : cfg.keyId;
      res.json({
        provider: 'RAZORPAY',
        liveConfigured: cfg.liveConfigured,
        mode: !cfg.liveConfigured ? 'SANDBOX_FALLBACK' : cfg.keyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST',
        source: cfg.source,
        keyId: cfg.liveConfigured ? maskedKeyId : '',
        rawKeyIdPreview: cfg.keyId,
        hasSecret: cfg.liveConfigured,
        hasWebhookSecret: Boolean(cfg.webhookSecret && !cfg.webhookSecret.includes('sandbox')),
        isSandbox: cfg.isSandbox,
      });
    }
  );

  app.patch(
    '/api/admin/restaurant/payment-gateway',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        keyId: z.string().trim().min(10).max(120),
        keySecret: z.string().trim().min(10).max(180).optional().or(z.literal('')),
        webhookSecret: z.string().trim().max(180).optional().or(z.literal('')),
        isSandbox: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please enter a valid Razorpay Key ID and Key Secret.' });
        return;
      }

      const keyId = parsed.data.keyId.trim();
      if (!keyId.startsWith('rzp_test_') && !keyId.startsWith('rzp_live_')) {
        res.status(400).json({ error: 'Razorpay Key ID must begin with rzp_test_ or rzp_live_.' });
        return;
      }

      const current = resolveRazorpayConfig();
      const resolvedSecret = parsed.data.keySecret?.trim() || (current.liveConfigured ? current.keySecret : '');
      if (!resolvedSecret || resolvedSecret === 'sandbox_secret_placeholder') {
        res.status(400).json({ error: 'Razorpay Key Secret is required to activate live/test checkout.' });
        return;
      }

      const resolvedWebhook = parsed.data.webhookSecret?.trim() || current.webhookSecret || '';
      const isSandbox = parsed.data.isSandbox ?? keyId.startsWith('rzp_test_');
      const credsEnc = encryptSecret(JSON.stringify({ keyId, keySecret: resolvedSecret }));
      const webhookEnc = resolvedWebhook ? encryptSecret(resolvedWebhook) : null;

      const existingAcct = db
        .prepare(`SELECT id FROM restaurant_payment_accounts WHERE restaurant_id = ? AND is_active = 1 LIMIT 1`)
        .get(DEFAULT_RESTAURANT_ID) as { id: string } | undefined;

      if (existingAcct) {
        db.prepare(
          `UPDATE restaurant_payment_accounts
           SET provider = 'RAZORPAY',
               merchant_id = ?,
               credentials_enc = ?,
               webhook_secret_enc = COALESCE(?, webhook_secret_enc),
               is_sandbox = ?
           WHERE id = ?`
        ).run(keyId, credsEnc, webhookEnc, isSandbox ? 1 : 0, existingAcct.id);
      } else {
        db.prepare(
          `INSERT INTO restaurant_payment_accounts (
            id, restaurant_id, provider, merchant_id, credentials_enc, webhook_secret_enc, is_sandbox, is_active
          ) VALUES (?, ?, 'RAZORPAY', ?, ?, ?, ?, 1)`
        ).run(`payacct_${crypto.randomBytes(6).toString('hex')}`, DEFAULT_RESTAURANT_ID, keyId, credsEnc, webhookEnc, isSandbox ? 1 : 0);
      }

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'RAZORPAY_GATEWAY_UPDATED',
        targetType: 'restaurant_payment_accounts',
        metadata: { keyIdPrefix: keyId.slice(0, 12), isSandbox },
        req,
      });

      const updated = resolveRazorpayConfig();
      res.json({
        ok: true,
        liveConfigured: updated.liveConfigured,
        mode: updated.keyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST',
        keyIdPrefix: updated.keyId.slice(0, 12),
      });
    }
  );

  app.get(
    '/api/admin/restaurant/whatsapp-alerts',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (_req: EleganceAuthedRequest, res) => {
      res.json(getWhatsAppAlertStatus(DEFAULT_RESTAURANT_ID));
    }
  );

  app.patch(
    '/api/admin/restaurant/whatsapp-alerts',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    (req: EleganceAuthedRequest, res) => {
      const schema = z.object({
        isEnabled: z.boolean().optional(),
        provider: z.enum(['CALLMEBOT', 'TEXTMEBOT', 'TELEGRAM', 'WEBHOOK', 'META_CLOUD']).optional(),
        ownerPhone: z.string().trim().min(8).max(20).optional(),
        callmebotApiKey: z.string().trim().max(180).optional(),
        telegramBotToken: z.string().trim().max(180).optional(),
        telegramChatId: z.string().trim().max(80).optional(),
        webhookUrl: z.string().trim().max(500).optional(),
        metaToken: z.string().trim().max(400).optional(),
        metaPhoneId: z.string().trim().max(80).optional(),
        notifyOnSignup: z.boolean().optional(),
        notifyOnLogin: z.boolean().optional(),
        notifyOnOrder: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid WhatsApp alert settings.' });
        return;
      }
      if (parsed.data.webhookUrl && !/^https?:\/\//i.test(parsed.data.webhookUrl)) {
        res.status(400).json({ error: 'Webhook URL must begin with http:// or https://.' });
        return;
      }

      const nextStatus = saveWhatsAppAlertConfig(parsed.data, DEFAULT_RESTAURANT_ID);
      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceRole,
        action: 'WHATSAPP_ALERT_SETTINGS_UPDATED',
        targetType: 'whatsapp_alert_config',
        metadata: { provider: nextStatus.provider, ownerPhone: nextStatus.ownerPhone },
        req,
      });
      res.json({ ok: true, config: nextStatus });
    }
  );

  app.post(
    '/api/admin/restaurant/whatsapp-alerts/test',
    requireAuth,
    requireEleganceStrictRole(['OWNER', 'ADMIN']),
    async (req: EleganceAuthedRequest, res) => {
      const result = await dispatchWhatsAppAlert({
        kind: 'TEST',
        title: 'WhatsApp Auth Alerts Test',
        message: [
          '*ÉLÉGANCE RESTAURANT · Test Alert*',
          `Admin ${req.authUser?.full_name || 'Krishna'} triggered a live WhatsApp verification alert.`,
          `Time (IST): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
        ].join('\n'),
        referenceId: req.authUser?.id || null,
      });
      res.json(result);
    }
  );

  app.post('/api/payment/create', async (req, res) => {
    const schema = z.object({
      orderId: z.string(),
      method: z.enum(['UPI', 'CARD', 'NET_BANKING', 'WALLET', 'RAZORPAY']).default('UPI'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Order ID is required to initialize payment.' });
      return;
    }

    const order = db
      .prepare(
        `SELECT id, order_number, total_paise, payment_status, status, order_type,
                customer_name, customer_email, customer_phone
         FROM online_orders
         WHERE id = ? AND restaurant_id = ?`
      )
      .get(parsed.data.orderId, DEFAULT_RESTAURANT_ID) as
      | {
          id: string;
          order_number: string;
          total_paise: number;
          payment_status: string;
          status: string;
          order_type: string;
          customer_name: string;
          customer_email: string | null;
          customer_phone: string | null;
        }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status === 'VERIFIED') {
      res.status(400).json({ error: 'This order is already paid and verified.' });
      return;
    }
    if (order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cannot pay for a cancelled order.' });
      return;
    }
    if (order.total_paise <= 0) {
      res.status(400).json({ error: 'Invalid payable amount for this order.' });
      return;
    }

    const cfg = resolveRazorpayConfig();

    if (cfg.liveConfigured) {
      try {
        const basicAuth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: order.total_paise,
            currency: 'INR',
            receipt: order.order_number,
            notes: {
              orderId: order.id,
              orderNumber: order.order_number,
              orderType: order.order_type,
            },
          }),
        });
        const rzpJson = (await rzpRes.json().catch(() => ({}))) as {
          id?: string;
          error?: { description?: string; reason?: string };
        };

        if (!rzpRes.ok || !rzpJson.id) {
          res.status(502).json({
            error:
              rzpJson.error?.description ||
              rzpJson.error?.reason ||
              'Razorpay gateway could not initialize this payment order. Check your Razorpay API credentials.',
          });
          return;
        }

        const gatewayOrderId = rzpJson.id;
        db.prepare(
          `UPDATE online_orders
           SET gateway_order_id = ?, payment_method = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(gatewayOrderId, parsed.data.method, order.id);

        res.json({
          mode: 'razorpay_checkout',
          orderId: order.id,
          orderNumber: order.order_number,
          amountPaise: order.total_paise,
          currency: 'INR',
          provider: 'RAZORPAY',
          keyId: cfg.keyId,
          merchantId: cfg.keyId,
          gatewayOrderId,
          razorpayOrderId: gatewayOrderId,
          isSandbox: cfg.isSandbox,
          prefill: {
            name: order.customer_name,
            email: order.customer_email || undefined,
            contact: order.customer_phone || undefined,
          },
        });
        return;
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? `Unable to reach Razorpay API: ${err.message}`
              : 'Unable to reach Razorpay payment gateway.',
        });
        return;
      }
    }

    const gatewayOrderId = `gw_el_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `UPDATE online_orders
       SET gateway_order_id = ?, payment_method = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(gatewayOrderId, parsed.data.method, order.id);

    const gatewayPaymentId = `pay_el_${crypto.randomBytes(6).toString('hex')}`;
    const sandboxSignature = crypto
      .createHmac('sha256', cfg.keySecret)
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');

    res.json({
      mode: 'hmac_simulated',
      orderId: order.id,
      orderNumber: order.order_number,
      amountPaise: order.total_paise,
      currency: 'INR',
      provider: 'RAZORPAY',
      keyId: cfg.keyId,
      merchantId: cfg.keyId,
      gatewayOrderId,
      isSandbox: true,
      prefill: {
        name: order.customer_name,
        email: order.customer_email || undefined,
        contact: order.customer_phone || undefined,
      },
      sandboxChallenge: {
        gatewayPaymentId,
        signature: sandboxSignature,
      },
    });
  });

  app.post('/api/payment/verify', (req, res) => {
    const schema = z
      .object({
        orderId: z.string(),
        gatewayOrderId: z.string().optional(),
        gatewayPaymentId: z.string().optional(),
        signature: z.string().optional(),
        razorpay_order_id: z.string().optional(),
        razorpay_payment_id: z.string().optional(),
        razorpay_signature: z.string().optional(),
      })
      .refine(
        (v) =>
          Boolean(
            (v.gatewayOrderId || v.razorpay_order_id) &&
              (v.gatewayPaymentId || v.razorpay_payment_id) &&
              (v.signature || v.razorpay_signature)
          ),
        { message: 'Missing cryptographic payment verification fields.' }
      );

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing cryptographic payment verification fields.' });
      return;
    }

    const gwOrderId = (parsed.data.razorpay_order_id || parsed.data.gatewayOrderId || '').trim();
    const gwPaymentId = (parsed.data.razorpay_payment_id || parsed.data.gatewayPaymentId || '').trim();
    const gwSignature = (parsed.data.razorpay_signature || parsed.data.signature || '').trim();

    const order = db
      .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
      .get(parsed.data.orderId, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order record not found.' });
      return;
    }
    if (order.payment_status === 'VERIFIED') {
      res.json({ verified: true, order });
      return;
    }
    if (order.gateway_order_id && order.gateway_order_id !== gwOrderId) {
      res.status(400).json({ error: 'Gateway order mismatch detected.' });
      return;
    }

    const cfg = resolveRazorpayConfig();
    const valid = verifyHmacHex(`${gwOrderId}|${gwPaymentId}`, gwSignature, cfg.keySecret);
    if (!valid) {
      db.prepare(
        `UPDATE online_orders SET payment_status = 'FAILED', updated_at = datetime('now') WHERE id = ?`
      ).run(order.id);
      res.status(400).json({ error: 'Payment signature verification failed. Order remains unpaid.' });
      return;
    }

    const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
      order.timeline_json as string,
      []
    );
    timeline.push({
      status: 'ORDER_CONFIRMED',
      label: `Payment Verified (${gwPaymentId}) · Sent to ÉLÉGANCE Kitchen`,
      at: new Date().toISOString(),
    });

    const notifId = `notif_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `UPDATE online_orders
         SET payment_status = 'VERIFIED',
             gateway_order_id = ?,
             gateway_payment_id = ?,
             status = 'ORDER_CONFIRMED',
             timeline_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(gwOrderId, gwPaymentId, JSON.stringify(timeline), order.id);

      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'PAYMENT', ?, ?, ?, 'INFO')`
      ).run(
        notifId,
        DEFAULT_RESTAURANT_ID,
        `Payment Verified · ${String(order.order_number)}`,
        `₹${Math.round(Number(order.total_paise || 0) / 100)} verified via Razorpay (${gwPaymentId}).`,
        String(order.id)
      );
    })();

    const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
      order: updated,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      id: notifId,
      category: 'PAYMENT',
      title: `Payment Verified · ${String(order.order_number)}`,
    });

    res.json({ verified: true, order: updated });
  });

  app.post('/api/payment/fail', (req, res) => {
    const schema = z.object({
      orderId: z.string(),
      reason: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Order ID is required.' });
      return;
    }

    const order = db
      .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
      .get(parsed.data.orderId, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
    if (!order || order.payment_status === 'VERIFIED') {
      res.json({ ok: true });
      return;
    }

    const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
      order.timeline_json as string,
      []
    );
    const reasonText = (parsed.data.reason || 'Payment cancelled by guest').trim();
    timeline.push({
      status: String(order.status || 'ORDER_PLACED'),
      label: `Payment Incomplete (${reasonText}) — Retry Ready`,
      at: new Date().toISOString(),
    });

    db.prepare(
      `UPDATE online_orders
       SET payment_status = CASE WHEN payment_status = 'VERIFIED' THEN 'VERIFIED' ELSE 'PENDING' END,
           timeline_json = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(JSON.stringify(timeline), order.id);

    const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
    res.json({ ok: true, order: updated });
  });

  app.post('/api/payment/submit-utr', (req, res) => {
    const schema = z.object({
      orderId: z.string(),
      utrNumber: z.string().trim().min(10).max(28),
      payerUpiId: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a valid 12-digit UPI UTR / Transaction Reference after scanning the QR code.',
      });
      return;
    }

    const cleanUtr = parsed.data.utrNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const digitCount = (cleanUtr.match(/\d/g) || []).length;
    const isAllSameChar = /^(.)\1+$/.test(cleanUtr);
    const hasLowVariety = new Set(cleanUtr).size < 4;
    const isTrivialSequence = /^(0123456789|1234567890|9876543210)/.test(cleanUtr);
    if (
      cleanUtr.length < 10 ||
      cleanUtr.length > 20 ||
      digitCount < 8 ||
      isAllSameChar ||
      hasLowVariety ||
      isTrivialSequence
    ) {
      res.status(400).json({
        error:
          'Invalid UPI UTR reference. Enter the real 12-digit UTR / Ref No. shown in your Google Pay, PhonePe, or Paytm receipt (test/repeated digits like 888888888888 are not valid).',
      });
      return;
    }

    const order = db
      .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
      .get(parsed.data.orderId, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order record not found.' });
      return;
    }
    if (order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cancelled orders cannot accept payment.' });
      return;
    }
    if (order.payment_status === 'VERIFIED') {
      res.json({ verified: true, awaitingVerification: false, order });
      return;
    }

    const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
      order.timeline_json as string,
      []
    );
    const utRef = `UTR:${cleanUtr}`;
    const payerNote = parsed.data.payerUpiId ? ` from ${parsed.data.payerUpiId}` : '';
    timeline.push({
      status: String(order.status || 'ORDER_PLACED'),
      label: `UPI QR Payment Reference ${cleanUtr}${payerNote} submitted · Verifying with Krishna Kumar`,
      at: new Date().toISOString(),
    });

    const notifId = `notif_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `UPDATE online_orders
         SET payment_method = 'UPI',
             payment_status = 'PENDING',
             gateway_payment_id = ?,
             timeline_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(utRef, JSON.stringify(timeline), order.id);

      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'PAYMENT', ?, ?, ?, 'WARNING')`
      ).run(
        notifId,
        DEFAULT_RESTAURANT_ID,
        `Verify UPI QR Payment · ${String(order.order_number)}`,
        `Guest submitted UTR ${cleanUtr} for ₹${Math.round(Number(order.total_paise || 0) / 100)}. Open Orders Console to verify & confirm.`,
        String(order.id)
      );
    })();

    const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
      order: updated,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      id: notifId,
      category: 'PAYMENT',
      title: `Verify UPI QR Payment · ${String(order.order_number)}`,
    });

    res.json({
      submitted: true,
      verified: false,
      awaitingVerification: true,
      utrNumber: cleanUtr,
      order: updated,
    });
  });

  app.patch('/api/orders/:id/payment-method', (req, res) => {
    const schema = z.object({
      paymentMethod: z.enum(['UPI', 'CARD', 'NET_BANKING', 'WALLET', 'COD', 'PAY_AT_RESTAURANT']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid payment method required.' });
      return;
    }

    const order = db
      .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
      .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status === 'CANCELLED') {
      res.status(400).json({ error: 'Cancelled orders cannot change payment method.' });
      return;
    }
    if (order.payment_status === 'VERIFIED') {
      res.status(400).json({ error: 'Paid orders cannot change payment method.' });
      return;
    }

    const nextMethod = parsed.data.paymentMethod;
    const isOffline = nextMethod === 'COD' || nextMethod === 'PAY_AT_RESTAURANT';
    const nextStatus =
      isOffline && order.status === 'ORDER_PLACED' ? 'ORDER_CONFIRMED' : String(order.status || 'ORDER_PLACED');

    const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
      order.timeline_json as string,
      []
    );
    timeline.push({
      status: nextStatus,
      label: `Payment method updated to ${nextMethod.replace(/_/g, ' ')}`,
      at: new Date().toISOString(),
    });

    db.prepare(
      `UPDATE online_orders
       SET payment_method = ?,
           status = ?,
           timeline_json = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextMethod, nextStatus, JSON.stringify(timeline), order.id);

    const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
      order: updated,
    });
    res.json({ ok: true, order: updated });
  });

  app.post(
    '/api/admin/restaurant/orders/:id/verify-payment',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_orders'),
    (req: EleganceRoleRequest, res) => {
      const order = db
        .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.status === 'CANCELLED') {
        res.status(400).json({ error: 'Cannot verify payment for a cancelled order.' });
        return;
      }

      const txRef =
        String(order.gateway_payment_id || '').trim() ||
        `UPI-VERIFIED-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
        order.timeline_json as string,
        []
      );
      const nextStatus = order.status === 'ORDER_PLACED' ? 'ORDER_CONFIRMED' : String(order.status);
      timeline.push({
        status: nextStatus,
        label: `UPI QR Payment Confirmed (${txRef}) · Order Sent to Kitchen`,
        at: new Date().toISOString(),
      });

      db.prepare(
        `UPDATE online_orders
         SET payment_status = 'VERIFIED',
             gateway_payment_id = ?,
             status = ?,
             timeline_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(txRef, nextStatus, JSON.stringify(timeline), order.id);

      writeEleganceAudit({
        actorUserId: req.authUser!.id,
        actorRole: req.eleganceAdminRole || req.authUser!.role,
        action: 'ADMIN_UPI_PAYMENT_VERIFIED',
        targetType: 'online_orders',
        targetId: String(order.id),
        metadata: { orderNumber: order.order_number, txRef },
        req,
      });

      const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
        order: updated,
      });

      res.json({ verified: true, order: updated });
    }
  );

  // 5. Public Order Lookup & Tracking (Across both online_orders & offline orders)
  app.get('/api/orders/:orderNumber', optionalAuth, (req: AuthedRequest, res) => {
    const key = req.params.orderNumber.trim().toUpperCase();
    const rawKey = req.params.orderNumber.trim();
    const phoneQuery = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '').slice(-4) : '';

    const order = db
      .prepare(`SELECT * FROM online_orders WHERE (UPPER(order_number) = ? OR id = ?) AND restaurant_id = ?`)
      .get(key, rawKey, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

    if (!order) {
      // Fallback lookup in offline POS/QR orders
      const offline = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 200 }).find(
        (o) => o.originTable === 'orders' && (o.order_number.toUpperCase() === key || o.id === rawKey)
      );
      if (!offline) {
        res.status(404).json({ error: 'Order number not found. Check your confirmation receipt.' });
        return;
      }
      res.json({ order: offline });
      return;
    }

    const isOwnerOrStaff = req.authUser && resolveEleganceAdminRole(req.authUser.id) !== null;
    const isOrderOwner = req.authUser && order.customer_user_id === req.authUser.id;
    const orderLast4 = String(order.customer_phone || '').replace(/\D/g, '').slice(-4);
    const phoneMatches = phoneQuery.length === 4 && phoneQuery === orderLast4;

    if (!isOwnerOrStaff && !isOrderOwner && !phoneMatches) {
      res.json({
        order: {
          id: order.id,
          order_number: order.order_number,
          order_source: order.order_source || 'WEBSITE',
          order_type: order.order_type,
          table_code: order.table_code || null,
          status: order.status,
          payment_status: order.payment_status,
          payment_method: order.payment_method,
          subtotal_paise: order.subtotal_paise,
          discount_paise: order.discount_paise,
          gst_paise: order.gst_paise,
          delivery_fee_paise: order.delivery_fee_paise,
          total_paise: order.total_paise,
          estimated_minutes: order.estimated_minutes,
          items_json: order.items_json,
          timeline_json: order.timeline_json,
          created_at: order.created_at,
          updated_at: order.updated_at,
          customer_name: String(order.customer_name || '').split(' ')[0],
        },
      });
      return;
    }

    res.json({ order });
  });

  // 6. Table Reservations & Real-Time Availability Check (No Double-Bookings)
  app.get('/api/reservations/availability', (req, res) => {
    const dateStr = typeof req.query.date === 'string' ? req.query.date.trim() : new Date().toISOString().slice(0, 10);
    const partySize = Math.max(1, Math.min(20, Number(req.query.guests || 2)));

    const settings = db
      .prepare(`SELECT max_guests_per_slot FROM website_settings WHERE restaurant_id = ?`)
      .get(DEFAULT_RESTAURANT_ID) as { max_guests_per_slot: number } | undefined;
    const maxCapacity = settings?.max_guests_per_slot ?? 48;

    const slots = [
      '12:30 PM',
      '01:30 PM',
      '02:30 PM',
      '06:30 PM',
      '07:30 PM',
      '08:30 PM',
      '09:30 PM',
      '10:30 PM',
    ];

    const existing = db
      .prepare(
        `SELECT reserved_for, COALESCE(SUM(party_size), 0) as booked_guests, COUNT(*) as bookings
         FROM table_reservations
         WHERE restaurant_id = ? AND reserved_for LIKE ? AND status NOT IN ('CANCELLED', 'NO_SHOW')
         GROUP BY reserved_for`
      )
      .all(DEFAULT_RESTAURANT_ID, `${dateStr}%`) as Array<{ reserved_for: string; booked_guests: number; bookings: number }>;

    const slotDetails = slots.map((time) => {
      const slotKey = `${dateStr} ${time}`;
      const match = existing.find((e) => e.reserved_for === slotKey);
      const bookedGuests = match?.booked_guests || 0;
      const remainingSeats = Math.max(0, maxCapacity - bookedGuests);
      return {
        time,
        slotKey,
        bookedGuests,
        remainingSeats,
        available: remainingSeats >= partySize,
      };
    });

    res.json({ date: dateStr, partySize, maxCapacity, slots: slotDetails });
  });

  app.post('/api/reservations', optionalAuth, (req: AuthedRequest, res) => {
    const rl = checkRateLimit(`reserve:${getClientIp(req)}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many reservation requests. Please wait a minute.' });
      return;
    }

    const schema = z.object({
      customerName: z.string().min(2).max(90),
      customerPhone: z.string().min(8).max(20),
      customerEmail: z.string().email().optional().or(z.literal('')),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().min(4).max(20),
      partySize: z.number().int().min(1).max(20),
      seatingZone: z.string().max(60).optional(),
      occasion: z.string().max(60).optional(),
      specialRequests: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid guest details, date, time, and party size.' });
      return;
    }

    const d = parsed.data;
    const slotKey = `${d.date} ${d.time}`;

    const settings = db
      .prepare(`SELECT max_guests_per_slot FROM website_settings WHERE restaurant_id = ?`)
      .get(DEFAULT_RESTAURANT_ID) as { max_guests_per_slot: number } | undefined;
    const maxCapacity = settings?.max_guests_per_slot ?? 48;

    try {
      const created = db.transaction(() => {
        const dupPhone = db
          .prepare(
            `SELECT id FROM table_reservations
             WHERE restaurant_id = ? AND customer_phone = ? AND reserved_for = ? AND status NOT IN ('CANCELLED', 'NO_SHOW')`
          )
          .get(DEFAULT_RESTAURANT_ID, d.customerPhone.trim(), slotKey);
        if (dupPhone) {
          throw Object.assign(new Error('You already have a reservation for this date and time slot.'), { status: 409 });
        }

        const slotUsage = db
          .prepare(
            `SELECT COALESCE(SUM(party_size), 0) as total
             FROM table_reservations
             WHERE restaurant_id = ? AND reserved_for = ? AND status NOT IN ('CANCELLED', 'NO_SHOW')`
          )
          .get(DEFAULT_RESTAURANT_ID, slotKey) as { total: number };

        if (slotUsage.total + d.partySize > maxCapacity) {
          throw Object.assign(
            new Error(`This time slot has only ${Math.max(0, maxCapacity - slotUsage.total)} seats remaining. Please select another time.`),
            { status: 409 }
          );
        }

        const resId = `res_el_${crypto.randomBytes(6).toString('hex')}`;
        db.prepare(
          `INSERT INTO table_reservations (
            id, restaurant_id, branch_id, customer_name, customer_phone, customer_email,
            party_size, reserved_for, status, occasion, seating_zone, special_requests, customer_user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?)`
        ).run(
          resId,
          DEFAULT_RESTAURANT_ID,
          DEFAULT_BRANCH_ID,
          d.customerName.trim(),
          d.customerPhone.trim(),
          d.customerEmail || null,
          d.partySize,
          slotKey,
          d.occasion || 'Evening Dining',
          d.seatingZone || 'Main Dining Hall',
          d.specialRequests?.trim() || null,
          req.authUser?.id || null
        );

        db.prepare(
          `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
           VALUES (?, ?, 'ORDER', ?, ?, ?, 'INFO')`
        ).run(
          `notif_${crypto.randomBytes(6).toString('hex')}`,
          DEFAULT_RESTAURANT_ID,
          `Table Reservation Request (${d.partySize} Guests)`,
          `${d.customerName.trim()} requested a table for ${slotKey}.`,
          resId
        );

        return db.prepare(`SELECT * FROM table_reservations WHERE id = ?`).get(resId);
      })();

      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'reservation.created', {
        reservation: created,
      });
      res.status(201).json({ reservation: created });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Unable to book table.' });
    }
  });

  // 7. Public Guest Reviews & Newsletter
  app.post('/api/reviews', optionalAuth, (req: AuthedRequest, res) => {
    const rl = checkRateLimit(`review:${getClientIp(req)}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Please wait before submitting another review.' });
      return;
    }

    const schema = z.object({
      reviewerName: z.string().min(2).max(80),
      dishName: z.string().max(90).optional(),
      rating: z.number().int().min(1).max(5),
      foodRating: z.number().int().min(1).max(5).optional(),
      serviceRating: z.number().int().min(1).max(5).optional(),
      comment: z.string().min(6).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include your name, rating (1-5), and a short review.' });
      return;
    }

    const revId = `rev_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO reviews (id, restaurant_id, reviewer_name, dish_name, rating, food_rating, service_rating, comment, is_featured, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'PUBLISHED')`
      ).run(
        revId,
        DEFAULT_RESTAURANT_ID,
        parsed.data.reviewerName.trim(),
        parsed.data.dishName?.trim() || 'Dining Experience',
        parsed.data.rating,
        parsed.data.foodRating || parsed.data.rating,
        parsed.data.serviceRating || parsed.data.rating,
        parsed.data.comment.trim()
      );
      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'REVIEW', ?, ?, ?, ?)`
      ).run(
        `notif_${crypto.randomBytes(6).toString('hex')}`,
        DEFAULT_RESTAURANT_ID,
        `New ${parsed.data.rating}★ Guest Review`,
        `${parsed.data.reviewerName.trim()} reviewed ${parsed.data.dishName?.trim() || 'Dining Experience'}.`,
        revId,
        parsed.data.rating <= 2 ? 'WARNING' : 'INFO'
      );
    })();
    const created = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(revId);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'review.updated', {
      review: created,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      title: `New ${parsed.data.rating}★ Guest Review`,
    });
    res.status(201).json({ review: created });
  });

  app.post('/api/newsletter', (req, res) => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const subId = `sub_${crypto.randomBytes(6).toString('hex')}`;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO newsletter_subscribers (id, email, status)
         VALUES (?, ?, 'ACTIVE')
         ON CONFLICT(email) DO UPDATE SET status = 'ACTIVE'`
      ).run(subId, email);

      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'SYSTEM', 'New Newsletter Subscriber', ?, ?, 'INFO')`
      ).run(`notif_${crypto.randomBytes(6).toString('hex')}`, DEFAULT_RESTAURANT_ID, `${email} subscribed to seasonal tasting invitations.`, subId);
    })();

    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'newsletter.updated', { email });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      title: 'New Newsletter Subscriber',
    });

    res.status(201).json({ ok: true, message: 'Welcome to ÉLÉGANCE. Seasonal chef tasting notes will arrive in your inbox.' });
  });

  // 8. Authenticated Customer Account Dashboard
  app.get('/api/customer/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const phone = req.authUser!.phone || '';

    const orders = db
      .prepare(
        `SELECT * FROM online_orders
         WHERE restaurant_id = ? AND (customer_user_id = ? OR (? != '' AND customer_phone = ?))
         ORDER BY created_at DESC LIMIT 30`
      )
      .all(DEFAULT_RESTAURANT_ID, userId, phone, phone);

    const reservations = db
      .prepare(
        `SELECT * FROM table_reservations
         WHERE restaurant_id = ? AND (customer_user_id = ? OR (? != '' AND customer_phone = ?))
         ORDER BY reserved_for DESC LIMIT 20`
      )
      .all(DEFAULT_RESTAURANT_ID, userId, phone, phone);

    const wishlistRows = db
      .prepare(
        `SELECT cw.id as wishlist_id, mi.*, mc.name as category_name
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

    const offers = db
      .prepare(`SELECT id, code, discount_type, discount_value, min_order_paise, expires_at FROM coupons WHERE restaurant_id = ? AND is_active = 1`)
      .all(DEFAULT_RESTAURANT_ID);

    res.json({
      orders,
      reservations,
      wishlist: wishlistRows.map(formatDishRow),
      addresses,
      offers,
    });
  });

  app.patch('/api/customer/profile', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(90),
      phone: z.string().min(8).max(20).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid full name is required.' });
      return;
    }
    db.prepare(`UPDATE users SET full_name = ?, phone = COALESCE(NULLIF(?, ''), phone), updated_at = datetime('now') WHERE id = ?`).run(
      parsed.data.fullName.trim(),
      parsed.data.phone?.trim() || '',
      req.authUser!.id
    );
    res.json({ ok: true });
  });

  app.post('/api/customer/wishlist/toggle', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({ menuItemId: z.string() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dish ID required.' });
      return;
    }
    const existing = db
      .prepare(`SELECT id FROM customer_wishlist WHERE user_id = ? AND menu_item_id = ?`)
      .get(req.authUser!.id, parsed.data.menuItemId) as { id: string } | undefined;

    if (existing) {
      db.prepare(`DELETE FROM customer_wishlist WHERE id = ?`).run(existing.id);
      res.json({ saved: false });
      return;
    }

    db.prepare(`INSERT INTO customer_wishlist (id, user_id, menu_item_id) VALUES (?, ?, ?)`).run(
      `wsh_${crypto.randomBytes(6).toString('hex')}`,
      req.authUser!.id,
      parsed.data.menuItemId
    );
    res.json({ saved: true });
  });

  app.post('/api/customer/addresses', requireAuth, (req: AuthedRequest, res) => {
    const schema = z.object({
      label: z.string().min(2).max(40).default('Home'),
      recipientName: z.string().min(2).max(80),
      phone: z.string().min(8).max(20),
      addressLine: z.string().min(6).max(240),
      landmark: z.string().max(120).optional(),
      city: z.string().min(2).max(60).default('Mathura'),
      postalCode: z.string().max(16).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete recipient name, phone, and address.' });
      return;
    }
    const id = `addr_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO customer_addresses (id, user_id, label, recipient_name, phone, address_line, landmark, city, postal_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.authUser!.id,
      parsed.data.label,
      parsed.data.recipientName,
      parsed.data.phone,
      parsed.data.addressLine,
      parsed.data.landmark || null,
      parsed.data.city,
      parsed.data.postalCode || null
    );
    res.status(201).json({ address: db.prepare(`SELECT * FROM customer_addresses WHERE id = ?`).get(id) });
  });

  app.delete('/api/customer/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM customer_addresses WHERE id = ? AND user_id = ?`).run(req.params.id, req.authUser!.id);
    res.json({ ok: true });
  });

  // 9. Protected Private Admin & Kitchen Management Routes
  app.get(
    '/api/admin/restaurant/analytics',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (req: EleganceRoleRequest, res) => {
      const onlineStats = db
        .prepare(
          `SELECT
             COUNT(*) as total_orders,
             COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as total_revenue_paise,
             COALESCE(SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END), 0) as today_orders,
             COALESCE(SUM(CASE WHEN status IN ('ORDER_PLACED', 'ORDER_CONFIRMED') THEN 1 ELSE 0 END), 0) as new_orders,
             COALESCE(SUM(CASE WHEN status = 'PREPARING' THEN 1 ELSE 0 END), 0) as preparing_orders,
             COALESCE(SUM(CASE WHEN status = 'READY_FOR_PICKUP' THEN 1 ELSE 0 END), 0) as ready_orders,
             COALESCE(SUM(CASE WHEN status = 'OUT_FOR_DELIVERY' THEN 1 ELSE 0 END), 0) as out_for_delivery_orders,
             COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END), 0) as delivered_orders,
             COALESCE(SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END), 0) as cancelled_orders
           FROM online_orders WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as Record<string, number>;

      const resStats = db
        .prepare(
          `SELECT
             COUNT(*) as total_reservations,
             COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) as pending_reservations,
             COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END), 0) as confirmed_reservations
           FROM table_reservations WHERE restaurant_id = ?`
        )
        .get(DEFAULT_RESTAURANT_ID) as Record<string, number>;

      const custCount = db
        .prepare(`SELECT COUNT(DISTINCT customer_phone) as cnt FROM online_orders WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID) as { cnt: number };

      const lowStock = db
        .prepare(`SELECT id, name, unit, stock_qty, reorder_level FROM ingredients WHERE restaurant_id = ? AND stock_qty <= reorder_level`)
        .all(DEFAULT_RESTAURANT_ID);

      const recentOrders = db
        .prepare(`SELECT * FROM online_orders WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 8`)
        .all(DEFAULT_RESTAURANT_ID);

      const pendingReservations = db
        .prepare(`SELECT * FROM table_reservations WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 8`)
        .all(DEFAULT_RESTAURANT_ID);

      const popularItems = db
        .prepare(
          `SELECT id, name, cuisine_group, price_paise, image_url, is_popular
           FROM menu_items WHERE restaurant_id = ? AND is_available = 1
           ORDER BY is_popular DESC, is_chef_special DESC LIMIT 6`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const dailySeries = db
        .prepare(
          `SELECT date(created_at) as day, COUNT(*) as orders, COALESCE(SUM(total_paise), 0) as revenue_paise
           FROM online_orders
           WHERE restaurant_id = ? AND status != 'CANCELLED'
           GROUP BY date(created_at)
           ORDER BY day DESC LIMIT 7`
        )
        .all(DEFAULT_RESTAURANT_ID);

      res.json({
        role: req.eleganceAdminRole,
        metrics: {
          ...onlineStats,
          ...resStats,
          customersCount: custCount?.cnt || 0,
        },
        lowStock,
        recentOrders,
        pendingReservations,
        popularItems,
        dailySeries: dailySeries.reverse(),
      });
    }
  );

  app.get(
    '/api/admin/restaurant/orders',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    requireAdminPerm('manage_orders'),
    (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'ALL';
      const channel = typeof req.query.channel === 'string' ? req.query.channel.trim() : 'ALL';
      const orderSource = typeof req.query.orderSource === 'string' ? req.query.orderSource.trim() : 'ALL';
      const orderType = typeof req.query.orderType === 'string' ? req.query.orderType.trim() : 'ALL';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const orders = listUnifiedOrders(DEFAULT_RESTAURANT_ID, {
        status,
        channel,
        orderSource,
        orderType,
        q,
        limit: 180,
      });
      res.json({ orders });
    }
  );

  // Order Status Update across BOTH Online Orders & Offline POS/QR Orders
  app.patch(
    '/api/orders/:id/status',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    requireAdminPerm('manage_orders'),
    (req: EleganceRoleRequest, res) => {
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

      if (req.eleganceAdminRole === 'KITCHEN' && parsed.data.status === 'CANCELLED') {
        res.status(403).json({ error: 'Kitchen staff cannot cancel orders. Escalate to Manager or Admin.' });
        return;
      }

      const order = db
        .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

      if (order) {
        const currentStatus = String(order.status || 'ORDER_PLACED');
        if (currentStatus !== parsed.data.status) {
          const allowedNext = VALID_ORDER_TRANSITIONS[currentStatus] || [];
          if (!allowedNext.includes(parsed.data.status)) {
            res.status(400).json({
              error: `Cannot transition order directly from ${currentStatus.replace(/_/g, ' ')} to ${parsed.data.status.replace(/_/g, ' ')}.`,
            });
            return;
          }
        }

        const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
          order.timeline_json as string,
          []
        );
        const labelMap: Record<string, string> = {
          ORDER_PLACED: 'Order Placed',
          ORDER_CONFIRMED: 'Order Confirmed by Restaurant',
          PREPARING: 'Chefs Preparing Your Courses',
          READY_FOR_PICKUP: 'Ready at Kitchen Pass',
          OUT_FOR_DELIVERY: 'Out for Doorstep Delivery',
          DELIVERED: 'Delivered — Enjoy Your Meal',
          CANCELLED: parsed.data.reason ? `Cancelled (${parsed.data.reason})` : 'Order Cancelled',
        };
        timeline.push({
          status: parsed.data.status,
          label: labelMap[parsed.data.status] || parsed.data.status,
          at: new Date().toISOString(),
        });

        db.transaction(() => {
          db.prepare(
            `UPDATE online_orders
             SET status = ?, rejection_reason = COALESCE(?, rejection_reason), timeline_json = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(parsed.data.status, parsed.data.reason || null, JSON.stringify(timeline), order.id);

          if (parsed.data.status === 'CANCELLED' && currentStatus !== 'CANCELLED') {
            const lineItems = safeJsonParse<Array<{ menuItemId?: string; quantity?: number }>>(
              order.items_json as string,
              []
            );
            restoreMenuStock(
              DEFAULT_RESTAURANT_ID,
              lineItems,
              `Cancelled Order ${order.order_number}`,
              req.authUser?.id || null
            );
          }
        })();

        const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id);
        emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
          order: updated,
        });
        res.json({ order: updated });
        return;
      }

      // Check offline orders table (POS / QR_MENU)
      const offlineOrder = db
        .prepare(`SELECT * FROM orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!offlineOrder) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const prevUnified = normalizeOfflineStatus(String(offlineOrder.status));
      if (prevUnified !== parsed.data.status) {
        const allowedNext = VALID_ORDER_TRANSITIONS[prevUnified] || [];
        if (!allowedNext.includes(parsed.data.status)) {
          res.status(400).json({
            error: `Cannot transition order directly from ${prevUnified.replace(/_/g, ' ')} to ${parsed.data.status.replace(/_/g, ' ')}.`,
          });
          return;
        }
      }

      const nextOfflineStatus = mapUnifiedStatusToOffline(parsed.data.status);
      db.transaction(() => {
        db.prepare(
          `UPDATE orders SET status = ?, rejection_reason = COALESCE(?, rejection_reason), updated_at = datetime('now') WHERE id = ?`
        ).run(nextOfflineStatus, parsed.data.reason || null, offlineOrder.id);

        db.prepare(
          `INSERT INTO order_status_history (id, restaurant_id, order_id, from_status, to_status, actor_user_id, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `osh_${crypto.randomBytes(6).toString('hex')}`,
          DEFAULT_RESTAURANT_ID,
          offlineOrder.id,
          offlineOrder.status,
          nextOfflineStatus,
          req.authUser?.id || null,
          parsed.data.reason || null
        );

        if (nextOfflineStatus === 'CANCELLED' && offlineOrder.status !== 'CANCELLED') {
          const lineItems = db
            .prepare(`SELECT menu_item_id as menuItemId, quantity FROM order_items WHERE order_id = ?`)
            .all(offlineOrder.id) as Array<{ menuItemId?: string; quantity?: number }>;
          restoreMenuStock(
            DEFAULT_RESTAURANT_ID,
            lineItems,
            `Cancelled Offline Order ${offlineOrder.order_number}`,
            req.authUser?.id || null
          );
        }
      })();

      const updatedUnified = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 200 }).find(
        (u) => u.id === offlineOrder.id
      );
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'order.updated', {
        order: updatedUnified,
      });
      res.json({ order: updatedUnified });
    }
  );

  // Refund Online Order (Restricted from Kitchen!)
  app.post(
    '/api/admin/restaurant/orders/:id/refund',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_orders'),
    (req: EleganceRoleRequest, res) => {
      const order = db
        .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      db.prepare(
        `UPDATE online_orders SET payment_status = 'REFUNDED', status = 'CANCELLED', rejection_reason = COALESCE(?, 'Refunded by admin'), updated_at = datetime('now') WHERE id = ?`
      ).run(typeof req.body?.reason === 'string' ? req.body.reason : null, order.id);
      res.json({ order: db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(order.id) });
    }
  );

  // Menu & Category CRUD
  app.get(
    '/api/admin/restaurant/menu',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (_req, res) => {
      const categories = db
        .prepare(`SELECT * FROM menu_categories WHERE restaurant_id = ? ORDER BY sort_order ASC, name ASC`)
        .all(DEFAULT_RESTAURANT_ID);
      const rows = db
        .prepare(
          `SELECT mi.*, mc.name as category_name
           FROM menu_items mi
           LEFT JOIN menu_categories mc ON mc.id = mi.category_id
           WHERE mi.restaurant_id = ?
           ORDER BY mi.is_bestseller DESC, mi.is_popular DESC, mi.name ASC`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;
      res.json({ categories, items: rows.map(formatDishRow) });
    }
  );

  app.post(
    '/api/admin/restaurant/menu',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_menu'),
    (req: EleganceRoleRequest, res) => {
      const schema = z.object({
        name: z.string().min(2).max(100),
        categoryId: z.string(),
        cuisine: z.string().min(2).max(40).default('Indian'),
        description: z.string().min(4).max(500),
        priceInr: z.number().min(10).max(50000),
        imageUrl: z.string().max(500).optional(),
        isVeg: z.boolean().default(true),
        isAvailable: z.boolean().default(true),
        isPopular: z.boolean().default(false),
        isChefSpecial: z.boolean().default(false),
        isBestseller: z.boolean().default(false),
        prepMinutes: z.number().int().min(1).max(120).default(15),
        ingredients: z.array(z.string()).optional(),
        allergens: z.array(z.string()).optional(),
        stockQty: z.number().int().min(0).max(99999).nullable().optional(),
        lowStockThreshold: z.number().int().min(1).max(500).default(5),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please complete dish name, category, description, and price.' });
        return;
      }
      const d = parsed.data;
      const validCat = db
        .prepare(`SELECT id FROM menu_categories WHERE id = ? AND restaurant_id = ?`)
        .get(d.categoryId, DEFAULT_RESTAURANT_ID);
      if (!validCat) {
        res.status(400).json({ error: 'Selected menu category was not found.' });
        return;
      }
      const safeImg = sanitizeAssetUrl(d.imageUrl) || '/src/assets/images/dish_paneer_tikka_1795843356754.jpg';
      const id = `item_el_${crypto.randomBytes(6).toString('hex')}`;
      const effectiveAvail = d.stockQty === 0 ? 0 : d.isAvailable ? 1 : 0;
      db.prepare(
        `INSERT INTO menu_items (
          id, restaurant_id, category_id, name, description, price_paise, image_url,
          is_veg, food_type, is_available, is_popular, is_chef_special, is_bestseller, prep_minutes,
          cuisine_group, allergens_json, ingredients_json, stock_qty, low_stock_threshold, addons_json, variants_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '["Regular"]')`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        d.categoryId,
        d.name.trim(),
        d.description.trim(),
        Math.round(d.priceInr * 100),
        safeImg,
        d.isVeg ? 1 : 0,
        d.isVeg ? 'VEG' : 'NON_VEG',
        effectiveAvail,
        d.isPopular ? 1 : 0,
        d.isChefSpecial ? 1 : 0,
        d.isBestseller ? 1 : 0,
        d.prepMinutes,
        d.cuisine,
        JSON.stringify(d.allergens || []),
        JSON.stringify(d.ingredients || []),
        d.stockQty ?? null,
        d.lowStockThreshold
      );
      if (typeof d.stockQty === 'number') {
        db.prepare(
          `INSERT INTO menu_inventory_logs (id, restaurant_id, menu_item_id, delta_qty, resulting_qty, reason, actor_user_id)
           VALUES (?, ?, ?, ?, ?, 'Initial Dish Stock', ?)`
        ).run(`mil_${crypto.randomBytes(6).toString('hex')}`, DEFAULT_RESTAURANT_ID, id, d.stockQty, d.stockQty, req.authUser?.id || null);
      }
      const created = db
        .prepare(`SELECT mi.*, mc.name as category_name FROM menu_items mi LEFT JOIN menu_categories mc ON mc.id = mi.category_id WHERE mi.id = ?`)
        .get(id) as Record<string, unknown>;
      const formatted = formatDishRow(created);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', { item: formatted });
      res.status(201).json({ item: formatted });
    }
  );

  app.patch(
    '/api/admin/restaurant/menu/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    requireAdminPerm('manage_menu'),
    (req: EleganceRoleRequest, res) => {
      const existing = db
        .prepare(`SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Dish not found.' });
        return;
      }

      if (req.eleganceAdminRole === 'KITCHEN') {
        if (typeof req.body?.isAvailable === 'boolean') {
          db.prepare(`UPDATE menu_items SET is_available = ? WHERE id = ?`).run(req.body.isAvailable ? 1 : 0, existing.id);
        }
        const row = db
          .prepare(`SELECT mi.*, mc.name as category_name FROM menu_items mi LEFT JOIN menu_categories mc ON mc.id = mi.category_id WHERE mi.id = ?`)
          .get(existing.id) as Record<string, unknown>;
        res.json({ item: formatDishRow(row) });
        return;
      }

      const b = req.body as Record<string, unknown>;
      if (typeof b.categoryId === 'string') {
        const validCat = db
          .prepare(`SELECT id FROM menu_categories WHERE id = ? AND restaurant_id = ?`)
          .get(b.categoryId, DEFAULT_RESTAURANT_ID);
        if (!validCat) {
          res.status(400).json({ error: 'Selected menu category was not found.' });
          return;
        }
      }
      const pricePaise = typeof b.priceInr === 'number' ? Math.round(b.priceInr * 100) : Number(existing.price_paise);
      const nextImg = typeof b.imageUrl === 'string' ? sanitizeAssetUrl(b.imageUrl) || existing.image_url : existing.image_url;
      const nextStockQty =
        b.stockQty === null
          ? null
          : typeof b.stockQty === 'number'
          ? Math.max(0, Math.round(b.stockQty))
          : (existing.stock_qty as number | null);

      const nextAvail =
        nextStockQty === 0
          ? 0
          : typeof b.isAvailable === 'boolean'
          ? b.isAvailable
            ? 1
            : 0
          : typeof nextStockQty === 'number' && nextStockQty > 0 && existing.stock_qty === 0
          ? 1
          : Number(existing.is_available);

      const nextLowThresh =
        typeof b.lowStockThreshold === 'number'
          ? Math.max(1, Math.round(b.lowStockThreshold))
          : Number(existing.low_stock_threshold ?? 5);

      db.prepare(
        `UPDATE menu_items
         SET name = ?, description = ?, price_paise = ?, is_available = ?, is_popular = ?, is_chef_special = ?,
             is_bestseller = ?, is_veg = ?, food_type = ?, cuisine_group = ?, category_id = ?, image_url = ?,
             prep_minutes = ?, ingredients_json = ?, allergens_json = ?, stock_qty = ?, low_stock_threshold = ?
         WHERE id = ?`
      ).run(
        typeof b.name === 'string' && b.name.trim() ? b.name.trim() : existing.name,
        typeof b.description === 'string' ? b.description.trim() : existing.description,
        pricePaise,
        nextAvail,
        typeof b.isPopular === 'boolean' ? (b.isPopular ? 1 : 0) : existing.is_popular,
        typeof b.isChefSpecial === 'boolean' ? (b.isChefSpecial ? 1 : 0) : existing.is_chef_special,
        typeof b.isBestseller === 'boolean' ? (b.isBestseller ? 1 : 0) : existing.is_bestseller,
        typeof b.isVeg === 'boolean' ? (b.isVeg ? 1 : 0) : existing.is_veg,
        typeof b.isVeg === 'boolean' ? (b.isVeg ? 'VEG' : 'NON_VEG') : existing.food_type,
        typeof b.cuisine === 'string' ? b.cuisine : existing.cuisine_group,
        typeof b.categoryId === 'string' ? b.categoryId : existing.category_id,
        nextImg,
        typeof b.prepMinutes === 'number' ? Math.max(1, Math.round(b.prepMinutes)) : existing.prep_minutes,
        Array.isArray(b.ingredients) ? JSON.stringify(b.ingredients.map(String)) : existing.ingredients_json,
        Array.isArray(b.allergens) ? JSON.stringify(b.allergens.map(String)) : existing.allergens_json,
        nextStockQty,
        nextLowThresh,
        existing.id
      );

      if (b.stockQty !== undefined && nextStockQty !== existing.stock_qty) {
        const prev = typeof existing.stock_qty === 'number' ? existing.stock_qty : 0;
        const delta = typeof nextStockQty === 'number' ? nextStockQty - prev : 0;
        db.prepare(
          `INSERT INTO menu_inventory_logs (id, restaurant_id, menu_item_id, delta_qty, resulting_qty, reason, actor_user_id)
           VALUES (?, ?, ?, ?, ?, 'Manual Stock Update', ?)`
        ).run(
          `mil_${crypto.randomBytes(6).toString('hex')}`,
          DEFAULT_RESTAURANT_ID,
          existing.id,
          delta,
          nextStockQty,
          req.authUser?.id || null
        );
      }

      const updated = db
        .prepare(`SELECT mi.*, mc.name as category_name FROM menu_items mi LEFT JOIN menu_categories mc ON mc.id = mi.category_id WHERE mi.id = ?`)
        .get(existing.id) as Record<string, unknown>;
      const formatted = formatDishRow(updated);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', { item: formatted });
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'inventory.updated', { menuItemId: existing.id });
      res.json({ item: formatted });
    }
  );

  app.get(
    '/api/admin/restaurant/inventory-logs',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (_req, res) => {
      const logs = db
        .prepare(
          `SELECT l.*, mi.name as dish_name
           FROM menu_inventory_logs l
           LEFT JOIN menu_items mi ON mi.id = l.menu_item_id
           WHERE l.restaurant_id = ?
           ORDER BY l.created_at DESC LIMIT 60`
        )
        .all(DEFAULT_RESTAURANT_ID);
      const analytics = getUnifiedAnalytics(DEFAULT_RESTAURANT_ID);
      res.json({ logs, lowStockMenuItems: analytics.lowStockMenuItems });
    }
  );

  app.delete(
    '/api/admin/restaurant/menu/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('delete_food'),
    (req, res) => {
      db.prepare(`DELETE FROM menu_items WHERE id = ? AND restaurant_id = ?`).run(req.params.id, DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', {
        deletedId: req.params.id,
      });
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/admin/restaurant/categories',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_categories'),
    (req, res) => {
      const schema = z.object({
        name: z.string().min(2).max(60),
        description: z.string().max(240).optional(),
        imageUrl: z.string().max(500).optional(),
        sortOrder: z.number().int().default(20),
        isActive: z.boolean().default(true),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const id = `cat_el_${crypto.randomBytes(5).toString('hex')}`;
      const safeImg = sanitizeAssetUrl(parsed.data.imageUrl);
      db.prepare(
        `INSERT INTO menu_categories (id, restaurant_id, name, description, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        parsed.data.name.trim(),
        parsed.data.description?.trim() || null,
        safeImg,
        parsed.data.sortOrder,
        parsed.data.isActive ? 1 : 0
      );
      const createdCat = db.prepare(`SELECT * FROM menu_categories WHERE id = ?`).get(id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', {
        category: createdCat,
      });
      res.status(201).json({ category: createdCat });
    }
  );

  app.patch(
    '/api/admin/restaurant/categories/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_categories'),
    (req, res) => {
      const schema = z.object({
        name: z.string().min(2).max(60).optional(),
        description: z.string().max(240).optional(),
        imageUrl: z.string().max(500).optional().or(z.literal('')),
        sortOrder: z.number().int().min(0).max(999).optional(),
        isActive: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid category update payload.' });
        return;
      }
      const b = parsed.data;
      const safeImg = b.imageUrl ? sanitizeAssetUrl(b.imageUrl) : null;
      db.prepare(
        `UPDATE menu_categories
         SET name = COALESCE(?, name),
             description = COALESCE(?, description),
             image_url = COALESCE(?, image_url),
             sort_order = COALESCE(?, sort_order),
             is_active = COALESCE(?, is_active)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        b.name?.trim() || null,
        b.description !== undefined ? b.description.trim() : null,
        safeImg,
        b.sortOrder ?? null,
        typeof b.isActive === 'boolean' ? (b.isActive ? 1 : 0) : null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      const updatedCat = db.prepare(`SELECT * FROM menu_categories WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', {
        category: updatedCat,
      });
      res.json({ category: updatedCat });
    }
  );

  app.delete(
    '/api/admin/restaurant/categories/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_categories'),
    (req, res) => {
      const dep = db
        .prepare(`SELECT COUNT(*) as cnt FROM menu_items WHERE category_id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as { cnt: number };
      if (dep && dep.cnt > 0) {
        res.status(409).json({
          error: `Cannot delete category with ${dep.cnt} linked dish(es). Reassign or remove dishes first.`,
        });
        return;
      }
      db.prepare(`DELETE FROM menu_categories WHERE id = ? AND restaurant_id = ?`).run(req.params.id, DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'menu.updated', {
        deletedCategoryId: req.params.id,
      });
      res.json({ ok: true });
    }
  );

  // Reservations Management
  app.get(
    '/api/admin/restaurant/reservations',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_reservations'),
    (_req, res) => {
      const reservations = db
        .prepare(`SELECT * FROM table_reservations WHERE restaurant_id = ? ORDER BY reserved_for DESC, created_at DESC LIMIT 120`)
        .all(DEFAULT_RESTAURANT_ID);
      const tables = db
        .prepare(`SELECT id, code, capacity, status FROM tables WHERE restaurant_id = ? ORDER BY code ASC`)
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ reservations, tables });
    }
  );

  app.patch(
    '/api/admin/restaurant/reservations/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_reservations'),
    (req, res) => {
      const schema = z.object({
        status: z.enum(['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
        tableCode: z.string().max(20).optional(),
        partySize: z.number().int().min(1).max(30).optional(),
        reservedFor: z.string().max(60).optional(),
        seatingZone: z.string().max(60).optional(),
        occasion: z.string().max(80).optional(),
        specialRequests: z.string().max(300).optional(),
        notes: z.string().max(300).optional(),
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

      const targetSlot = parsed.data.reservedFor || String(existing.reserved_for);
      const targetTable = parsed.data.tableCode || (existing.table_code ? String(existing.table_code) : '');

      // Prevent assigning the same physical table to two overlapping confirmed reservations
      if (parsed.data.tableCode && targetTable) {
        const conflict = db
          .prepare(
            `SELECT id, customer_name FROM table_reservations
             WHERE restaurant_id = ? AND id != ? AND reserved_for = ? AND table_code = ? AND status IN ('CONFIRMED', 'ARRIVED', 'SEATED')`
          )
          .get(DEFAULT_RESTAURANT_ID, existing.id, targetSlot, targetTable) as
          | { id: string; customer_name: string }
          | undefined;
        if (conflict) {
          res.status(409).json({
            error: `Table ${targetTable} is already assigned to ${conflict.customer_name} for ${targetSlot}.`,
          });
          return;
        }
      }

      db.prepare(
        `UPDATE table_reservations
         SET status = COALESCE(?, status),
             table_code = COALESCE(?, table_code),
             party_size = COALESCE(?, party_size),
             reserved_for = COALESCE(?, reserved_for),
             seating_zone = COALESCE(?, seating_zone),
             occasion = COALESCE(?, occasion),
             special_requests = COALESCE(?, special_requests),
             notes = COALESCE(?, notes),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        parsed.data.status || null,
        parsed.data.tableCode || null,
        parsed.data.partySize ?? null,
        parsed.data.reservedFor || null,
        parsed.data.seatingZone || null,
        parsed.data.occasion !== undefined ? parsed.data.occasion : null,
        parsed.data.specialRequests !== undefined ? parsed.data.specialRequests : null,
        parsed.data.notes !== undefined ? parsed.data.notes : null,
        existing.id
      );

      const updatedRes = db.prepare(`SELECT * FROM table_reservations WHERE id = ?`).get(existing.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'reservation.updated', {
        reservation: updatedRes,
      });
      res.json({ reservation: updatedRes });
    }
  );

  // Customers CRM (Revenue totals strictly gated for Admin unless view_revenue permission is granted)
  app.get(
    '/api/admin/restaurant/customers',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_customers'),
    (req: EleganceRoleRequest, res) => {
      const revenueAuthorized = hasUserPermission(req, 'view_revenue') || req.eleganceAdminRole === 'MANAGER';
      const orderCustomers = db
        .prepare(
          `SELECT
             customer_phone as phone,
             MAX(customer_name) as name,
             MAX(customer_email) as email,
             COUNT(*) as total_orders,
             COALESCE(SUM(CASE WHEN status != 'CANCELLED' THEN total_paise ELSE 0 END), 0) as total_spent_paise,
             MAX(created_at) as last_order_at,
             MIN(created_at) as first_order_at
           FROM online_orders
           WHERE restaurant_id = ?
           GROUP BY customer_phone
           ORDER BY last_order_at DESC
           LIMIT 200`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      const resCounts = db
        .prepare(
          `SELECT customer_phone as phone, COUNT(*) as total_reservations
           FROM table_reservations
           WHERE restaurant_id = ? AND customer_phone IS NOT NULL
           GROUP BY customer_phone`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<{ phone: string; total_reservations: number }>;
      const resMap = new Map(resCounts.map((r) => [r.phone, Number(r.total_reservations || 0)]));

      const registeredUsers = db
        .prepare(
          `SELECT id, full_name as name, email, phone, COALESCE(is_active, 1) as is_active, created_at
           FROM users
           WHERE COALESCE(role, 'CUSTOMER') = 'CUSTOMER' AND anonymized_at IS NULL
           ORDER BY created_at DESC LIMIT 200`
        )
        .all() as Array<Record<string, unknown>>;

      const computeSegment = (ordersCount: number, spentPaise: number, lastOrderAt: unknown): 'VIP' | 'LOYAL' | 'NEW' | 'AT_RISK' => {
        const lastMs = lastOrderAt ? Date.parse(String(lastOrderAt).replace(' ', 'T')) : 0;
        const daysAgo = lastMs ? Math.floor((Date.now() - lastMs) / 86_400_000) : 999;
        if (ordersCount >= 3 || spentPaise >= 300000) return 'VIP';
        if (ordersCount >= 1 && daysAgo > 30) return 'AT_RISK';
        if (ordersCount >= 2) return 'LOYAL';
        return 'NEW';
      };

      const byPhoneOrEmail = new Map<string, Record<string, unknown>>();
      for (const oc of orderCustomers) {
        const key = String(oc.phone || oc.email || oc.name);
        const ordersCount = Number(oc.total_orders || 0);
        const spentPaise = Number(oc.total_spent_paise || 0);
        const seg = computeSegment(ordersCount, spentPaise, oc.last_order_at);
        byPhoneOrEmail.set(key, {
          customerKey: key,
          userId: null,
          name: oc.name,
          email: oc.email,
          phone: oc.phone,
          total_orders: ordersCount,
          total_reservations: resMap.get(String(oc.phone || '')) || 0,
          total_spent_paise: revenueAuthorized ? spentPaise : null,
          _rawSpentPaise: spentPaise,
          segment: seg,
          last_order_at: oc.last_order_at,
          created_at: oc.first_order_at || oc.last_order_at,
          is_active: 1,
        });
      }

      for (const u of registeredUsers) {
        const phone = u.phone ? String(u.phone) : '';
        const existing = phone ? byPhoneOrEmail.get(phone) : undefined;
        if (existing) {
          existing.userId = u.id;
          existing.customerKey = String(u.id);
          existing.name = u.name || existing.name;
          existing.email = u.email || existing.email;
          existing.created_at = u.created_at;
          existing.is_active = u.is_active;
        } else {
          const totalRes = phone ? resMap.get(phone) || 0 : 0;
          byPhoneOrEmail.set(String(u.id), {
            customerKey: String(u.id),
            userId: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone || '—',
            total_orders: 0,
            total_reservations: totalRes,
            total_spent_paise: revenueAuthorized ? 0 : null,
            _rawSpentPaise: 0,
            segment: 'NEW',
            last_order_at: null,
            created_at: u.created_at,
            is_active: u.is_active,
          });
        }
      }

      const list = Array.from(byPhoneOrEmail.values()).map((c) => {
        const { _rawSpentPaise, ...clean } = c;
        return clean;
      });
      const segments = {
        all: list.length,
        VIP: list.filter((c) => c.segment === 'VIP').length,
        LOYAL: list.filter((c) => c.segment === 'LOYAL').length,
        NEW: list.filter((c) => c.segment === 'NEW').length,
        AT_RISK: list.filter((c) => c.segment === 'AT_RISK').length,
      };

      res.json({ revenueAuthorized, customers: list, segments });
    }
  );

  // Coupons & Offers Management (Restricted from Kitchen!)
  app.get(
    '/api/admin/restaurant/coupons',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_coupons'),
    (_req, res) => {
      const coupons = db
        .prepare(`SELECT * FROM coupons WHERE restaurant_id = ? ORDER BY is_active DESC, code ASC`)
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ coupons });
    }
  );

  app.post(
    '/api/admin/restaurant/coupons',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_coupons'),
    (req, res) => {
      const schema = z.object({
        code: z.string().min(3).max(24),
        title: z.string().max(80).optional(),
        description: z.string().max(240).optional(),
        discountType: z.enum(['PERCENT', 'FLAT_PAISE']),
        discountValue: z.number().int().min(1).max(500000),
        minOrderInr: z.number().min(0).default(0),
        maxDiscountInr: z.number().min(0).optional(),
        usageLimit: z.number().int().min(1).optional(),
        startsAt: z.string().optional(),
        expiresAt: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid coupon code and discount value are required.' });
        return;
      }
      const d = parsed.data;
      const normalizedCode = d.code.trim().toUpperCase();
      const dup = db
        .prepare(`SELECT id FROM coupons WHERE restaurant_id = ? AND code = ?`)
        .get(DEFAULT_RESTAURANT_ID, normalizedCode);
      if (dup) {
        res.status(409).json({ error: `Promo code ${normalizedCode} already exists.` });
        return;
      }

      const id = `cpn_el_${crypto.randomBytes(5).toString('hex')}`;
      const val = d.discountType === 'FLAT_PAISE' ? d.discountValue * 100 : Math.min(80, d.discountValue);
      db.prepare(
        `INSERT INTO coupons (
          id, restaurant_id, code, title, description, discount_type, discount_value,
          min_order_paise, max_discount_paise, usage_limit, starts_at, expires_at, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        normalizedCode,
        d.title?.trim() || null,
        d.description?.trim() || null,
        d.discountType,
        val,
        Math.round(d.minOrderInr * 100),
        d.maxDiscountInr ? Math.round(d.maxDiscountInr * 100) : null,
        d.usageLimit || null,
        d.startsAt || null,
        d.expiresAt || null
      );
      const createdCoupon = db.prepare(`SELECT * FROM coupons WHERE id = ?`).get(id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'offers.updated', {
        coupon: createdCoupon,
      });
      res.status(201).json({ coupon: createdCoupon });
    }
  );

  app.patch(
    '/api/admin/restaurant/coupons/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_coupons'),
    (req, res) => {
      const b = req.body as Record<string, unknown>;
      const existing = db
        .prepare(`SELECT * FROM coupons WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }

      const nextType = b.discountType === 'PERCENT' || b.discountType === 'FLAT_PAISE' ? b.discountType : String(existing.discount_type);
      const nextVal =
        typeof b.discountValue === 'number'
          ? nextType === 'FLAT_PAISE'
            ? Math.round(b.discountValue * 100)
            : Math.min(80, Math.round(b.discountValue))
          : Number(existing.discount_value);

      const nextMaxDiscountPaise =
        b.maxDiscountInr === null || b.maxDiscountInr === ''
          ? null
          : typeof b.maxDiscountInr === 'number'
          ? Math.max(0, Math.round(b.maxDiscountInr * 100))
          : (existing.max_discount_paise as number | null);
      const nextUsageLimit =
        b.usageLimit === null || b.usageLimit === ''
          ? null
          : typeof b.usageLimit === 'number'
          ? Math.max(1, Math.round(b.usageLimit))
          : (existing.usage_limit as number | null);
      const nextExpiresAt =
        b.expiresAt === null || b.expiresAt === ''
          ? null
          : typeof b.expiresAt === 'string'
          ? b.expiresAt.trim()
          : (existing.expires_at as string | null);

      db.prepare(
        `UPDATE coupons
         SET code = COALESCE(?, code),
             title = ?,
             description = ?,
             discount_type = ?,
             discount_value = ?,
             min_order_paise = COALESCE(?, min_order_paise),
             max_discount_paise = ?,
             usage_limit = ?,
             expires_at = ?,
             is_active = COALESCE(?, is_active)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        typeof b.code === 'string' && b.code.trim() ? b.code.trim().toUpperCase() : null,
        typeof b.title === 'string' ? b.title.trim() || null : (existing.title as string | null),
        typeof b.description === 'string' ? b.description.trim() || null : (existing.description as string | null),
        nextType,
        nextVal,
        typeof b.minOrderInr === 'number' ? Math.round(b.minOrderInr * 100) : null,
        nextMaxDiscountPaise,
        nextUsageLimit,
        nextExpiresAt,
        typeof b.isActive === 'boolean' ? (b.isActive ? 1 : 0) : null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      const updatedCoupon = db.prepare(`SELECT * FROM coupons WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'offers.updated', {
        coupon: updatedCoupon,
      });
      res.json({ coupon: updatedCoupon });
    }
  );

  app.delete(
    '/api/admin/restaurant/coupons/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_coupons'),
    (req, res) => {
      db.prepare(`DELETE FROM coupons WHERE id = ? AND restaurant_id = ?`).run(req.params.id, DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'offers.updated', {
        deletedCouponId: req.params.id,
      });
      res.json({ ok: true });
    }
  );

  // Reviews Moderation
  app.get(
    '/api/admin/restaurant/reviews',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_reviews'),
    (_req, res) => {
      const reviews = db
        .prepare(`SELECT * FROM reviews WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 100`)
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ reviews });
    }
  );

  app.patch(
    '/api/admin/restaurant/reviews/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_reviews'),
    (req, res) => {
      const b = req.body as {
        replyText?: string;
        status?: 'PUBLISHED' | 'HIDDEN';
        isFeatured?: boolean;
        isAbusedReported?: boolean;
      };
      db.prepare(
        `UPDATE reviews
         SET reply_text = COALESCE(?, reply_text),
             replied_at = CASE WHEN ? IS NOT NULL THEN datetime('now') ELSE replied_at END,
             status = COALESCE(?, status),
             is_featured = COALESCE(?, is_featured),
             is_abused_reported = COALESCE(?, is_abused_reported)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        b.replyText?.trim() || null,
        b.replyText?.trim() || null,
        b.status || null,
        typeof b.isFeatured === 'boolean' ? (b.isFeatured ? 1 : 0) : null,
        typeof b.isAbusedReported === 'boolean' ? (b.isAbusedReported ? 1 : 0) : null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      const updatedRev = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'review.updated', {
        review: updatedRev,
      });
      res.json({ review: updatedRev });
    }
  );

  // Staff Management
  app.get(
    '/api/admin/restaurant/staff',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const staff = db
        .prepare(
          `SELECT rm.id, rm.user_id, rm.role, rm.status, u.full_name, u.email, u.phone,
                  COALESCE(u.is_active, 1) as is_active, COALESCE(u.permissions_json, '[]') as permissions_json,
                  u.last_login_at, rm.created_at
           FROM restaurant_members rm
           JOIN users u ON u.id = rm.user_id
           WHERE rm.restaurant_id = ? AND rm.status != 'REMOVED'
           ORDER BY CASE rm.role WHEN 'OWNER' THEN 1 WHEN 'ADMIN' THEN 2 WHEN 'MANAGER' THEN 3 ELSE 4 END, rm.created_at DESC`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      const activeShifts = db
        .prepare(
          `SELECT user_id, shift_name, started_at FROM staff_shifts WHERE restaurant_id = ? AND status = 'ACTIVE'`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<{ user_id: string; shift_name: string; started_at: string }>;
      const shiftMap = new Map(activeShifts.map((s) => [s.user_id, s]));

      res.json({
        staff: staff.map((s) => ({
          ...s,
          isActive: Boolean(s.is_active),
          permissions: safeJsonParse<string[]>(String(s.permissions_json || '[]'), []),
          activeShift: shiftMap.get(String(s.user_id)) || null,
        })),
      });
    }
  );

  // Website & Financial Settings (STRICTLY Blocked for Kitchen!)
  app.get(
    '/api/admin/restaurant/settings',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const settings = db
        .prepare(`SELECT * FROM website_settings WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID);
      const subscribers = db
        .prepare(`SELECT COUNT(*) as cnt FROM newsletter_subscribers WHERE status = 'ACTIVE'`)
        .get() as { cnt: number };
      res.json({ settings, newsletterSubscribers: subscribers?.cnt || 0 });
    }
  );

  app.patch(
    '/api/admin/restaurant/settings',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER']),
    (req, res) => {
      const b = req.body as Record<string, unknown>;
      db.prepare(
        `UPDATE website_settings
         SET restaurant_name = COALESCE(?, restaurant_name),
             tagline = COALESCE(?, tagline),
             address = COALESCE(?, address),
             phone = COALESCE(?, phone),
             email = COALESCE(?, email),
             whatsapp = COALESCE(?, whatsapp),
             delivery_fee_paise = COALESCE(?, delivery_fee_paise),
             free_delivery_above_paise = COALESCE(?, free_delivery_above_paise),
             gst_rate_bps = COALESCE(?, gst_rate_bps),
             max_guests_per_slot = COALESCE(?, max_guests_per_slot),
             updated_at = datetime('now')
         WHERE restaurant_id = ?`
      ).run(
        typeof b.restaurantName === 'string' ? b.restaurantName : null,
        typeof b.tagline === 'string' ? b.tagline : null,
        typeof b.address === 'string' ? b.address : null,
        typeof b.phone === 'string' ? b.phone : null,
        typeof b.email === 'string' ? b.email : null,
        typeof b.whatsapp === 'string' ? b.whatsapp : null,
        typeof b.deliveryFeeInr === 'number' ? Math.round(b.deliveryFeeInr * 100) : null,
        typeof b.freeDeliveryAboveInr === 'number' ? Math.round(b.freeDeliveryAboveInr * 100) : null,
        typeof b.gstRatePercent === 'number' ? Math.round(b.gstRatePercent * 100) : null,
        typeof b.maxGuestsPerSlot === 'number' ? Math.round(b.maxGuestsPerSlot) : null,
        DEFAULT_RESTAURANT_ID
      );
      const updatedSettings = db.prepare(`SELECT * FROM website_settings WHERE restaurant_id = ?`).get(DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'website.updated', {
        settings: updatedSettings,
      });
      res.json({ settings: updatedSettings });
    }
  );

  // Public Online Support Inquiry Endpoint (works for both Guests and Signed-in Customers)
  app.post('/api/public/support', optionalAuth, (req: AuthedRequest, res) => {
    const rl = checkRateLimit(`support:${getClientIp(req)}`, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Too many support submissions. Please wait a minute.' });
      return;
    }

    const schema = z.object({
      customerName: z.string().min(2).max(90).optional(),
      name: z.string().min(2).max(90).optional(),
      customerPhone: z.string().max(25).optional(),
      phone: z.string().max(25).optional(),
      email: z.string().email().max(120).optional().or(z.literal('')),
      type: z.enum(['REQUEST', 'COMPLAINT']).default('REQUEST'),
      subject: z.string().min(3).max(120),
      message: z.string().min(6).max(600),
      orderNumber: z.string().max(40).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include your subject and support message.' });
      return;
    }

    const name =
      req.authUser?.full_name ||
      parsed.data.customerName?.trim() ||
      parsed.data.name?.trim() ||
      'Guest Diner';
    const phone =
      req.authUser?.phone ||
      parsed.data.customerPhone?.trim() ||
      parsed.data.phone?.trim() ||
      null;
    const email = req.authUser?.email || parsed.data.email?.trim() || null;
    const trimmedMessage = email
      ? `${parsed.data.message.trim()}\n[Guest Email: ${email}]`.slice(0, 600)
      : parsed.data.message.trim();
    const id = `creq_${crypto.randomBytes(6).toString('hex')}`;
    const notifId = `notif_${crypto.randomBytes(6).toString('hex')}`;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO customer_requests (
          id, restaurant_id, customer_user_id, customer_name, customer_phone, type, subject, message, order_number
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        req.authUser?.id || null,
        name,
        phone,
        parsed.data.type,
        parsed.data.subject.trim(),
        trimmedMessage,
        parsed.data.orderNumber?.trim() || null
      );

      db.prepare(
        `INSERT INTO owner_notifications (id, restaurant_id, category, title, message, reference_id, severity)
         VALUES (?, ?, 'ORDER', ?, ?, ?, ?)`
      ).run(
        notifId,
        DEFAULT_RESTAURANT_ID,
        `Online Support: ${parsed.data.subject.trim()}`,
        `${name} submitted a ${parsed.data.type.toLowerCase()} inquiry.`,
        id,
        parsed.data.type === 'COMPLAINT' ? 'WARNING' : 'INFO'
      );
    })();

    const createdReq = db.prepare(`SELECT * FROM customer_requests WHERE id = ?`).get(id);
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'customer_request.updated', {
      request: createdReq,
    });
    emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'notification.created', {
      id: notifId,
      category: 'ORDER',
      title: `Online Support: ${parsed.data.subject.trim()}`,
    });
    res.status(201).json({
      request: createdReq,
      message: 'Thank you. Our duty concierge has received your inquiry and will respond shortly.',
    });
  });

  // Sales CSV Report Export (Unified Online + Offline Orders with Source, Type & CSV Injection Defense)
  app.get(
    '/api/admin/restaurant/reports/export',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('view_reports'),
    (req: EleganceRoleRequest, res) => {
      const revenueAuthorized = hasUserPermission(req, 'view_revenue') || req.eleganceAdminRole === 'MANAGER';
      const orders = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 500 });

      const headers = revenueAuthorized
        ? [
            'Order Number',
            'Channel',
            'Order Source',
            'Order Type',
            'Customer Name',
            'Phone / Table',
            'Payment Method',
            'Payment Status',
            'Order Status',
            'Subtotal (INR)',
            'Discount (INR)',
            'GST (INR)',
            'Delivery (INR)',
            'Total (INR)',
            'Created At',
          ]
        : [
            'Order Number',
            'Channel',
            'Order Source',
            'Order Type',
            'Customer Name',
            'Phone / Table',
            'Payment Status',
            'Order Status',
            'Created At',
          ];

      const lines = [headers.map(csvSafeCell).join(',')];
      for (const o of orders) {
        const row = revenueAuthorized
          ? [
              o.order_number,
              o.channel,
              o.order_source,
              o.order_type,
              o.customer_name,
              o.customer_phone,
              o.payment_method,
              o.payment_status,
              o.status,
              (Number(o.subtotal_paise || 0) / 100).toFixed(2),
              (Number(o.discount_paise || 0) / 100).toFixed(2),
              (Number(o.gst_paise || 0) / 100).toFixed(2),
              (Number(o.delivery_fee_paise || 0) / 100).toFixed(2),
              (Number(o.total_paise || 0) / 100).toFixed(2),
              o.created_at,
            ]
          : [
              o.order_number,
              o.channel,
              o.order_source,
              o.order_type,
              o.customer_name,
              o.customer_phone,
              o.payment_status,
              o.status,
              o.created_at,
            ];
        lines.push(row.map(csvSafeCell).join(','));
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="elegance-operations-report.csv"');
      res.send(lines.join('\n'));
    }
  );

  // =========================================================================
  // 10. EXTENDED ADMIN OPERATIONS: INVOICE, DELIVERY, PRIORITY, TABLES, INVENTORY, SUPPLIERS, FEEDBACK
  // =========================================================================
  app.get(
    '/api/orders/:id/invoice',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_orders'),
    (req: EleganceRoleRequest, res) => {
      const revenueAuthorized = hasUserPermission(req, 'view_revenue') || req.eleganceAdminRole === 'MANAGER';
      const order = listUnifiedOrders(DEFAULT_RESTAURANT_ID, { limit: 500 }).find(
        (o) => o.id === req.params.id || o.order_number === req.params.id
      );
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const legal = db
        .prepare(`SELECT legal_name, gstin, fssai_license, address FROM restaurant_legal_details WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID) as Record<string, string> | undefined;
      const ws = db
        .prepare(`SELECT restaurant_name, phone, email, address FROM website_settings WHERE restaurant_id = ?`)
        .get(DEFAULT_RESTAURANT_ID) as Record<string, string> | undefined;

      const items = safeJsonParse<Array<Record<string, unknown>>>(order.items_json, []);
      const cgstPaise = Math.floor(order.gst_paise / 2);
      const sgstPaise = order.gst_paise - cgstPaise;

      res.json({
        revenueAuthorized,
        invoice: {
          invoiceNumber: `INV-${order.order_number}`,
          issuedAt: order.created_at,
          brandName: ws?.restaurant_name || 'ÉLÉGANCE RESTAURANT',
          legalName: legal?.legal_name || 'ÉLÉGANCE Hospitality Pvt. Ltd.',
          gstin: legal?.gstin || '27AABCR1234F1Z5',
          fssai: legal?.fssai_license || '11524001000482',
          address: ws?.address || legal?.address || '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
          phone: ws?.phone || '+91 96935 33817',
          email: ws?.email || 'kumark04906@gmail.com',
          orderNumber: order.order_number,
          orderType: order.order_type,
          orderSource: order.order_source,
          status: order.status,
          customerName: order.customer_name,
          customerPhone: order.customer_phone,
          deliveryAddress: order.delivery_address,
          tableCode: order.table_code,
          paymentMethod: order.payment_method,
          paymentStatus: order.payment_status,
          items,
          subtotalPaise: revenueAuthorized ? order.subtotal_paise : null,
          discountPaise: revenueAuthorized ? order.discount_paise : null,
          cgstPaise: revenueAuthorized ? cgstPaise : null,
          sgstPaise: revenueAuthorized ? sgstPaise : null,
          gstPaise: revenueAuthorized ? order.gst_paise : null,
          deliveryFeePaise: revenueAuthorized ? order.delivery_fee_paise : null,
          totalPaise: revenueAuthorized ? order.total_paise : null,
        },
      });
    }
  );

  app.patch(
    '/api/orders/:id/assign-delivery',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_orders'),
    (req: EleganceRoleRequest, res) => {
      const schema = z.object({
        driverName: z.string().min(2).max(80),
        driverPhone: z.string().min(6).max(24).optional(),
        driverUserId: z.string().optional(),
        markOutForDelivery: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Delivery partner name is required.' });
        return;
      }

      const online = db
        .prepare(`SELECT * FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;

      if (!online) {
        res.status(404).json({ error: 'Delivery order not found.' });
        return;
      }

      const d = parsed.data;
      const timeline = safeJsonParse<Array<{ status: string; label: string; at: string }>>(
        String(online.timeline_json || '[]'),
        []
      );
      const nextStatus = d.markOutForDelivery ? 'OUT_FOR_DELIVERY' : String(online.status);
      timeline.push({
        status: nextStatus,
        label: `Courier ${d.driverName.trim()} assigned${d.markOutForDelivery ? ' · Dispatched for Delivery' : ''}`,
        at: new Date().toISOString(),
      });

      db.prepare(
        `UPDATE online_orders
         SET assigned_driver_name = ?,
             assigned_driver_phone = ?,
             assigned_driver_user_id = ?,
             status = ?,
             dispatched_at = CASE WHEN ? = 'OUT_FOR_DELIVERY' THEN COALESCE(dispatched_at, datetime('now')) ELSE dispatched_at END,
             timeline_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        d.driverName.trim(),
        d.driverPhone?.trim() || null,
        d.driverUserId || null,
        nextStatus,
        nextStatus,
        JSON.stringify(timeline),
        online.id
      );

      writeEleganceAudit({
        actorUserId: req.authUser?.id,
        actorRole: req.eleganceAdminRole,
        action: 'DELIVERY_DRIVER_ASSIGNED',
        targetType: 'online_order',
        targetId: String(online.id),
        metadata: { driverName: d.driverName, status: nextStatus },
        req,
      });

      const updated = db.prepare(`SELECT * FROM online_orders WHERE id = ?`).get(online.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'delivery.updated', {
        order: updated,
      });
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'online_order.updated', {
        order: updated,
      });
      res.json({ order: updated });
    }
  );

  app.patch(
    '/api/admin/restaurant/orders/:id/priority',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (req, res) => {
      const isPriority = req.body?.isPriority ? 1 : 0;
      const online = db
        .prepare(`SELECT id FROM online_orders WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as { id: string } | undefined;

      if (online) {
        db.prepare(`UPDATE online_orders SET is_priority = ?, updated_at = datetime('now') WHERE id = ?`).run(
          isPriority,
          online.id
        );
      } else {
        db.prepare(`UPDATE orders SET is_priority = ?, updated_at = datetime('now') WHERE id = ? AND restaurant_id = ?`).run(
          isPriority,
          req.params.id,
          DEFAULT_RESTAURANT_ID
        );
      }

      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'order.priority.changed', {
        orderId: req.params.id,
        isPriority: Boolean(isPriority),
      });
      res.json({ ok: true, isPriority: Boolean(isPriority) });
    }
  );

  // Tables Floor & Capacity CRUD for Admin Portal
  app.get(
    '/api/admin/restaurant/tables',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const floors = db
        .prepare(`SELECT * FROM floors WHERE restaurant_id = ? ORDER BY sort_order ASC`)
        .all(DEFAULT_RESTAURANT_ID);
      const tables = db
        .prepare(
          `SELECT t.*, f.name as floor_name, q.token as qr_token, q.is_active as qr_active
           FROM tables t
           LEFT JOIN floors f ON f.id = t.floor_id
           LEFT JOIN qr_codes q ON q.table_id = t.id AND q.revoked_at IS NULL
           WHERE t.restaurant_id = ?
           ORDER BY t.code ASC`
        )
        .all(DEFAULT_RESTAURANT_ID);
      const todayReservations = db
        .prepare(
          `SELECT id, customer_name, party_size, reserved_for, table_code, status
           FROM table_reservations
           WHERE restaurant_id = ? AND status IN ('PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED')
           ORDER BY reserved_for ASC LIMIT 40`
        )
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ floors, tables, activeReservations: todayReservations });
    }
  );

  app.post(
    '/api/admin/restaurant/tables',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    requireAdminPerm('manage_reservations'),
    (req, res) => {
      const schema = z.object({
        floorId: z.string().min(2),
        code: z.string().min(1).max(16),
        capacity: z.number().int().min(1).max(24).default(4),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Floor, table code, and capacity are required.' });
        return;
      }

      const tableId = `tbl_${crypto.randomBytes(6).toString('hex')}`;
      const qrId = `qr_${crypto.randomBytes(6).toString('hex')}`;
      const token = `el-${parsed.data.code.trim().toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`;
      const pin = String(crypto.randomInt(1000, 9999));

      try {
        db.transaction(() => {
          db.prepare(
            `INSERT INTO tables (id, restaurant_id, branch_id, floor_id, code, capacity, table_pin, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'AVAILABLE')`
          ).run(
            tableId,
            DEFAULT_RESTAURANT_ID,
            DEFAULT_BRANCH_ID,
            parsed.data.floorId,
            parsed.data.code.trim().toUpperCase(),
            parsed.data.capacity,
            pin
          );
          db.prepare(
            `INSERT INTO qr_codes (id, restaurant_id, branch_id, table_id, token, is_active) VALUES (?, ?, ?, ?, ?, 1)`
          ).run(qrId, DEFAULT_RESTAURANT_ID, DEFAULT_BRANCH_ID, tableId, token);
        })();
      } catch {
        res.status(409).json({ error: 'A table with this code already exists.' });
        return;
      }

      const table = db
        .prepare(`SELECT t.*, f.name as floor_name FROM tables t LEFT JOIN floors f ON f.id = t.floor_id WHERE t.id = ?`)
        .get(tableId);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'table.status.changed', { table });
      res.status(201).json({ table });
    }
  );

  app.patch(
    '/api/admin/restaurant/tables/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      const schema = z.object({
        status: z.enum(['AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING']).optional(),
        capacity: z.number().int().min(1).max(24).optional(),
        guestCount: z.number().int().min(0).max(24).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid table update payload.' });
        return;
      }
      db.prepare(
        `UPDATE tables
         SET status = COALESCE(?, status),
             capacity = COALESCE(?, capacity),
             guest_count = COALESCE(?, guest_count)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        parsed.data.status || null,
        parsed.data.capacity ?? null,
        parsed.data.guestCount ?? null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      const updated = db
        .prepare(`SELECT t.*, f.name as floor_name FROM tables t LEFT JOIN floors f ON f.id = t.floor_id WHERE t.id = ?`)
        .get(req.params.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'table.status.changed', {
        table: updated,
      });
      res.json({ table: updated });
    }
  );

  // Inventory, Expiry Tracking, Stock History, Suppliers & Stock Alerts
  app.get(
    '/api/admin/restaurant/inventory',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (_req, res) => {
      const ingredients = db
        .prepare(
          `SELECT i.*, s.name as linked_supplier_name, s.phone as linked_supplier_phone
           FROM ingredients i
           LEFT JOIN suppliers s ON s.id = i.supplier_id
           WHERE i.restaurant_id = ?
           ORDER BY (i.stock_qty <= i.reorder_level) DESC, i.name ASC`
        )
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      const suppliers = db
        .prepare(`SELECT * FROM suppliers WHERE restaurant_id = ? ORDER BY status ASC, name ASC`)
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;

      const transactions = db
        .prepare(
          `SELECT it.*, i.name as ingredient_name, i.unit
           FROM inventory_transactions it
           JOIN ingredients i ON i.id = it.ingredient_id
           WHERE it.restaurant_id = ?
           ORDER BY it.created_at DESC LIMIT 60`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const menuStockLogs = db
        .prepare(
          `SELECT l.*, mi.name as dish_name
           FROM menu_inventory_logs l
           LEFT JOIN menu_items mi ON mi.id = l.menu_item_id
           WHERE l.restaurant_id = ?
           ORDER BY l.created_at DESC LIMIT 60`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const lowStockDishes = db
        .prepare(
          `SELECT id, name, cuisine_group as cuisine, price_paise as pricePaise, is_available as isAvailable,
                  stock_qty as stockQty, low_stock_threshold as lowStockThreshold, image_url as imageUrl
           FROM menu_items
           WHERE restaurant_id = ?
             AND (is_available = 0 OR (stock_qty IS NOT NULL AND stock_qty <= low_stock_threshold))
           ORDER BY COALESCE(stock_qty, 0) ASC, name ASC`
        )
        .all(DEFAULT_RESTAURANT_ID);

      const nowMs = Date.now();
      const soonMs = nowMs + 7 * 86_400_000;
      const ingredientAlerts = ingredients.filter((ing) => {
        const low = Number(ing.stock_qty || 0) <= Number(ing.reorder_level || 0);
        const expMs = ing.expiry_date ? Date.parse(String(ing.expiry_date)) : NaN;
        const expiringSoon = Number.isFinite(expMs) && expMs <= soonMs;
        return low || expiringSoon;
      });

      res.json({
        ingredients,
        suppliers: suppliers.map((s) => ({
          ...s,
          categories: safeJsonParse<string[]>(String(s.categories_json || '[]'), []),
        })),
        transactions,
        menuStockLogs,
        lowStockDishes,
        ingredientAlerts,
      });
    }
  );

  app.post(
    '/api/admin/restaurant/inventory',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      const schema = z.object({
        name: z.string().min(2).max(80),
        category: z.string().min(2).max(40).default('Produce'),
        unit: z.string().min(1).max(20),
        stockQty: z.number().min(0),
        reorderLevel: z.number().min(0),
        maxStock: z.number().min(1).default(100),
        unitCostInr: z.number().min(0).default(0),
        supplierId: z.string().optional().nullable(),
        supplierName: z.string().max(80).optional().nullable(),
        expiryDate: z.string().max(30).optional().nullable(),
        storageLocation: z.string().max(60).optional().nullable(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Ingredient name, unit, and stock level are required.' });
        return;
      }

      const d = parsed.data;
      const id = `ing_${crypto.randomBytes(6).toString('hex')}`;
      let supName = d.supplierName?.trim() || null;
      if (d.supplierId && !supName) {
        const sup = db.prepare(`SELECT name FROM suppliers WHERE id = ?`).get(d.supplierId) as { name: string } | undefined;
        supName = sup?.name || null;
      }

      db.transaction(() => {
        db.prepare(
          `INSERT INTO ingredients (
            id, restaurant_id, name, category, unit, stock_qty, reorder_level, max_stock,
            unit_cost_paise, supplier_id, supplier_name, expiry_date, storage_location
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          DEFAULT_RESTAURANT_ID,
          d.name.trim(),
          d.category.trim(),
          d.unit.trim(),
          d.stockQty,
          d.reorderLevel,
          d.maxStock,
          Math.round(d.unitCostInr * 100),
          d.supplierId || null,
          supName,
          d.expiryDate || null,
          d.storageLocation?.trim() || null
        );
        db.prepare(
          `INSERT INTO inventory_transactions (id, restaurant_id, ingredient_id, delta_qty, reason) VALUES (?, ?, ?, ?, ?)`
        ).run(`itx_${crypto.randomBytes(6).toString('hex')}`, DEFAULT_RESTAURANT_ID, id, d.stockQty, 'Initial stock entry');
      })();

      const created = db.prepare(`SELECT * FROM ingredients WHERE id = ?`).get(id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'inventory.updated', {
        ingredient: created,
      });
      res.status(201).json({ ingredient: created });
    }
  );

  app.patch(
    '/api/admin/restaurant/inventory/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'KITCHEN']),
    (req, res) => {
      const existing = db
        .prepare(`SELECT * FROM ingredients WHERE id = ? AND restaurant_id = ?`)
        .get(req.params.id, DEFAULT_RESTAURANT_ID) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Ingredient not found.' });
        return;
      }

      const b = req.body as Record<string, unknown>;
      const deltaQty = typeof b.deltaQty === 'number' ? b.deltaQty : null;
      const explicitQty = typeof b.stockQty === 'number' ? Math.max(0, b.stockQty) : null;
      const curQty = Number(existing.stock_qty || 0);
      const nextQty =
        deltaQty !== null
          ? Math.max(0, Number((curQty + deltaQty).toFixed(2)))
          : explicitQty !== null
          ? explicitQty
          : curQty;

      const supId = typeof b.supplierId === 'string' ? b.supplierId : (existing.supplier_id as string | null);
      let supName = typeof b.supplierName === 'string' ? b.supplierName.trim() : (existing.supplier_name as string | null);
      if (typeof b.supplierId === 'string' && b.supplierId) {
        const sup = db.prepare(`SELECT name FROM suppliers WHERE id = ?`).get(b.supplierId) as { name: string } | undefined;
        if (sup) supName = sup.name;
      }

      db.transaction(() => {
        db.prepare(
          `UPDATE ingredients
           SET name = COALESCE(?, name),
               category = COALESCE(?, category),
               unit = COALESCE(?, unit),
               stock_qty = ?,
               reorder_level = COALESCE(?, reorder_level),
               max_stock = COALESCE(?, max_stock),
               unit_cost_paise = COALESCE(?, unit_cost_paise),
               supplier_id = ?,
               supplier_name = ?,
               expiry_date = ?,
               storage_location = ?,
               updated_at = datetime('now')
           WHERE id = ? AND restaurant_id = ?`
        ).run(
          typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
          typeof b.category === 'string' && b.category.trim() ? b.category.trim() : null,
          typeof b.unit === 'string' && b.unit.trim() ? b.unit.trim() : null,
          nextQty,
          typeof b.reorderLevel === 'number' ? b.reorderLevel : null,
          typeof b.maxStock === 'number' ? b.maxStock : null,
          typeof b.unitCostInr === 'number' ? Math.round(b.unitCostInr * 100) : null,
          supId || null,
          supName || null,
          b.expiryDate !== undefined ? (b.expiryDate ? String(b.expiryDate) : null) : existing.expiry_date,
          b.storageLocation !== undefined
            ? b.storageLocation
              ? String(b.storageLocation)
              : null
            : existing.storage_location,
          existing.id,
          DEFAULT_RESTAURANT_ID
        );

        const actualDelta = Number((nextQty - curQty).toFixed(2));
        if (actualDelta !== 0) {
          db.prepare(
            `INSERT INTO inventory_transactions (id, restaurant_id, ingredient_id, delta_qty, reason) VALUES (?, ?, ?, ?, ?)`
          ).run(
            `itx_${crypto.randomBytes(6).toString('hex')}`,
            DEFAULT_RESTAURANT_ID,
            existing.id,
            actualDelta,
            typeof b.reason === 'string' && b.reason.trim() ? b.reason.trim() : 'Admin stock adjustment'
          );
        }
      })();

      const updated = db.prepare(`SELECT * FROM ingredients WHERE id = ?`).get(existing.id);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'inventory.updated', {
        ingredient: updated,
      });
      res.json({ ingredient: updated });
    }
  );

  app.delete(
    '/api/admin/restaurant/inventory/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      db.prepare(`DELETE FROM ingredients WHERE id = ? AND restaurant_id = ?`).run(req.params.id, DEFAULT_RESTAURANT_ID);
      emitRealtimeEvent(DEFAULT_RESTAURANT_ID, `rest:${DEFAULT_RESTAURANT_ID}:all`, 'inventory.updated', {
        deletedId: req.params.id,
      });
      res.json({ ok: true });
    }
  );

  // Suppliers CRUD
  app.get(
    '/api/admin/restaurant/suppliers',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const suppliers = db
        .prepare(`SELECT * FROM suppliers WHERE restaurant_id = ? ORDER BY status ASC, name ASC`)
        .all(DEFAULT_RESTAURANT_ID) as Array<Record<string, unknown>>;
      res.json({
        suppliers: suppliers.map((s) => ({
          ...s,
          categories: safeJsonParse<string[]>(String(s.categories_json || '[]'), []),
        })),
      });
    }
  );

  app.post(
    '/api/admin/restaurant/suppliers',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      const schema = z.object({
        name: z.string().min(2).max(90),
        contactName: z.string().max(80).optional(),
        phone: z.string().max(30).optional(),
        email: z.string().email().optional().or(z.literal('')),
        address: z.string().max(240).optional(),
        categories: z.array(z.string()).default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Supplier company name is required.' });
        return;
      }
      const id = `sup_${crypto.randomBytes(6).toString('hex')}`;
      const d = parsed.data;
      db.prepare(
        `INSERT INTO suppliers (id, restaurant_id, name, contact_name, phone, email, address, categories_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
      ).run(
        id,
        DEFAULT_RESTAURANT_ID,
        d.name.trim(),
        d.contactName?.trim() || null,
        d.phone?.trim() || null,
        d.email?.trim() || null,
        d.address?.trim() || null,
        JSON.stringify(d.categories)
      );
      const created = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id) as Record<string, unknown>;
      res.status(201).json({
        supplier: { ...created, categories: safeJsonParse<string[]>(String(created.categories_json || '[]'), []) },
      });
    }
  );

  app.patch(
    '/api/admin/restaurant/suppliers/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      const b = req.body as Record<string, unknown>;
      db.prepare(
        `UPDATE suppliers
         SET name = COALESCE(?, name),
             contact_name = COALESCE(?, contact_name),
             phone = COALESCE(?, phone),
             email = COALESCE(?, email),
             address = COALESCE(?, address),
             categories_json = COALESCE(?, categories_json),
             status = COALESCE(?, status)
         WHERE id = ? AND restaurant_id = ?`
      ).run(
        typeof b.name === 'string' && b.name.trim() ? b.name.trim() : null,
        typeof b.contactName === 'string' ? b.contactName.trim() : null,
        typeof b.phone === 'string' ? b.phone.trim() : null,
        typeof b.email === 'string' ? b.email.trim() : null,
        typeof b.address === 'string' ? b.address.trim() : null,
        Array.isArray(b.categories) ? JSON.stringify(b.categories.map(String)) : null,
        b.status === 'ACTIVE' || b.status === 'INACTIVE' ? b.status : null,
        req.params.id,
        DEFAULT_RESTAURANT_ID
      );
      const updated = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
      res.json({
        supplier: updated
          ? { ...updated, categories: safeJsonParse<string[]>(String(updated.categories_json || '[]'), []) }
          : null,
      });
    }
  );

  app.delete(
    '/api/admin/restaurant/suppliers/:id',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (req, res) => {
      db.prepare(`DELETE FROM suppliers WHERE id = ? AND restaurant_id = ?`).run(req.params.id, DEFAULT_RESTAURANT_ID);
      res.json({ ok: true });
    }
  );

  // Customer Feedback & Support Requests Desk
  app.get(
    '/api/admin/restaurant/feedback',
    requireAuth,
    requireEleganceRole(['SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER']),
    (_req, res) => {
      const requests = db
        .prepare(
          `SELECT * FROM customer_requests
           WHERE restaurant_id = ?
           ORDER BY CASE status WHEN 'OPEN' THEN 1 WHEN 'IN_PROGRESS' THEN 2 ELSE 3 END, created_at DESC LIMIT 120`
        )
        .all(DEFAULT_RESTAURANT_ID);
      res.json({ requests });
    }
  );
}
