import type { DishRow } from '../dashboards/EleganceManagementPanels';

export type AdminTabId =
  | 'overview'
  | 'orders'
  | 'reservations'
  | 'tables'
  | 'kitchen'
  | 'delivery'
  | 'menu'
  | 'categories'
  | 'offers'
  | 'customers'
  | 'reviews'
  | 'feedback'
  | 'staff'
  | 'inventory'
  | 'suppliers'
  | 'stock-alerts'
  | 'analytics'
  | 'reports'
  | 'notifications'
  | 'website'
  | 'profile'
  | 'settings';

export type AdminDateRange = 'today' | '7d' | '30d' | 'all';

export const ADMIN_TAB_ROUTES: Record<AdminTabId, string> = {
  overview: '/admin',
  orders: '/admin/orders',
  reservations: '/admin/reservations',
  tables: '/admin/tables',
  kitchen: '/admin/kitchen',
  delivery: '/admin/delivery',
  menu: '/admin/menu',
  categories: '/admin/categories',
  offers: '/admin/offers',
  customers: '/admin/customers',
  reviews: '/admin/reviews',
  feedback: '/admin/feedback',
  staff: '/admin/staff',
  inventory: '/admin/inventory',
  suppliers: '/admin/suppliers',
  'stock-alerts': '/admin/stock-alerts',
  analytics: '/admin/analytics',
  reports: '/admin/reports',
  notifications: '/admin/notifications',
  website: '/admin/website',
  profile: '/admin/profile',
  settings: '/admin/settings',
};

export function resolveAdminTabFromPath(subPath?: string): AdminTabId {
  const clean = (subPath || '/admin').replace(/\/+$/, '') || '/admin';
  if (clean === '/admin') return 'overview';
  const suffix = clean.startsWith('/admin/') ? clean.slice('/admin/'.length) : '';
  if (suffix === 'availability') return 'stock-alerts';
  if (suffix === 'gallery') return 'website';
  const match = (Object.entries(ADMIN_TAB_ROUTES) as Array<[AdminTabId, string]>).find(
    ([, route]) => route === clean
  );
  return match ? match[0] : 'overview';
}

export interface AdminOverviewData {
  revenueAuthorized: boolean;
  range: AdminDateRange;
  channelFilter: string;
  stats: {
    totalOrders: number;
    todayOrders: number;
    onlineOrders: number;
    offlineOrders: number;
    pendingOrders: number;
    preparingOrders: number;
    readyOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    activeOrders: number;
    totalRevenuePaise: number | null;
    monthlyRevenuePaise: number | null;
    todayRevenuePaise: number | null;
    onlineRevenuePaise: number | null;
    offlineRevenuePaise: number | null;
    avgOrderValuePaise: number | null;
    completionRate: number;
    cancellationRate: number;
    avgPrepMinutes: number;
    revenueChangePct: number | null;
    ordersChangePct: number;
    aovChangePct: number | null;
    totalCustomers: number;
    repeatRatePct: number;
    avgRating: number;
    reviewCount: number;
    totalReservations: number;
    todayReservations: number;
    pendingReservations: number;
    activeReservations: number;
    confirmedReservations: number;
    totalDishes: number;
    availableDishes: number;
    unavailableDishesCount: number;
    lowStockCount: number;
    unreadNotifications: number;
    openFeedbackCount: number;
    pendingDeliveryCount: number;
  };
  dailySeries: Array<{
    day: string;
    orders: number;
    completedOrders: number;
    cancelledOrders: number;
    revenuePaise: number | null;
    onlineRevenuePaise: number | null;
    offlineRevenuePaise: number | null;
  }>;
  monthlySeries: Array<{
    period: string;
    orders: number;
    cancelled: number;
    revenuePaise: number | null;
  }>;
  channelPerformance: Array<{
    channel: string;
    orders: number;
    sharePct: number;
    completed: number;
    fulfillmentPct: number;
    avgOrderValuePaise: number | null;
    revenuePaise: number | null;
  }>;
  todoItems: Array<{
    id: string;
    title: string;
    detail: string;
    urgency: 'high' | 'medium' | 'normal';
    actionLabel: string;
    targetTab: AdminTabId;
  }>;
  orderStatusBreakdown: Array<{ status: string; count: number }>;
  bySource: Array<{ orderSource: string; count: number; completed?: number; revenuePaise: number | null }>;
  byOrderType: Array<{ orderType: string; count: number; completed?: number; revenuePaise: number | null }>;
  lowStockMenuItems: Array<{
    id: string;
    name: string;
    cuisine: string;
    pricePaise: number;
    stockQty: number | null;
    lowStockThreshold: number;
    isAvailable: number;
  }>;
  lowIngredients: Array<{
    id: string;
    name: string;
    unit: string;
    stockQty: number;
    reorderLevel: number;
    expiryDate: string | null;
  }>;
  popularDishes: Array<{
    id: string;
    name: string;
    cuisine: string;
    pricePaise: number;
    imageUrl: string | null;
    isAvailable: number;
    isPopular: number;
    isBestseller: number;
    stockQty: number | null;
    lowStockThreshold: number;
  }>;
  unavailableDishes: Array<{
    id: string;
    name: string;
    cuisine: string;
    pricePaise: number;
    imageUrl: string | null;
    stockQty: number | null;
  }>;
  recentOrders: Array<Record<string, unknown>>;
  upcomingReservations: Array<Record<string, unknown>>;
  recentReviews: Array<Record<string, unknown>>;
}

export interface AdminReportsData {
  revenueAuthorized: boolean;
  range: AdminDateRange;
  summary: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    completionRate: number;
    cancellationRate: number;
    avgPrepMinutes: number;
    totalRevenuePaise: number | null;
    monthlyRevenuePaise: number | null;
    avgOrderValuePaise: number | null;
  };
  funnel: Array<{
    stage: string;
    count: number;
    pct: number;
  }>;
  dailyOrders: Array<{
    day: string;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    revenuePaise: number | null;
    onlineRevenuePaise: number | null;
    offlineRevenuePaise: number | null;
  }>;
  monthlyOrders: Array<{
    period: string;
    orders: number;
    cancelled: number;
    revenuePaise: number | null;
    onlineRevenuePaise: number | null;
    offlineRevenuePaise: number | null;
  }>;
  byOrderType: Array<{ orderType: string; count: number; revenuePaise: number | null }>;
  bySource: Array<{ orderSource: string; count: number; revenuePaise: number | null }>;
  byChannel: Array<{ channel: string; count: number; revenuePaise: number | null }>;
  reservationSummary: Array<{ status: string; count: number; guests: number }>;
  categoryPerformance: Array<{ category: string; dishCount: number; availableCount: number }>;
  lowStockMenuItems: Array<Record<string, unknown>>;
  topDishes: Array<{ name: string; quantity: number; revenuePaise: number | null }>;
  websiteEngagement?: {
    reviewCount: number;
    avgRating: number;
    fiveStarReviews: number;
    unrepliedReviews: number;
    totalSupportRequests: number;
    openSupportRequests: number;
    resolvedSupportRequests: number;
    newsletterSubscribersCount: number;
    recentSubscribers: Array<{ email: string; created_at: string }>;
    activeCouponsCount: number;
    totalCouponRedemptions: number;
    totalDiscountGivenPaise: number | null;
    couponPerformance: Array<{
      code: string;
      title: string | null;
      discount_type: string;
      discount_value: number;
      used_count: number;
      is_active: number;
    }>;
    publishedGalleryCount: number;
  };
}

export interface UnifiedOrderRow {
  id: string;
  originTable: 'online_orders' | 'orders';
  order_number: string;
  channel: 'ONLINE' | 'OFFLINE';
  order_source: string;
  order_type: 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN';
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: string | null;
  landmark: string | null;
  table_code: string | null;
  status: string;
  payment_method: string;
  payment_status: string;
  gateway_payment_id?: string | null;
  subtotal_paise: number;
  discount_paise: number;
  gst_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  estimated_minutes: number;
  is_priority: number;
  assigned_driver_name: string | null;
  assigned_driver_phone: string | null;
  assigned_driver_user_id: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  instructions: string | null;
  rejection_reason: string | null;
  items_json: string;
  timeline_json: string;
  created_at: string;
  updated_at: string;
}

export const DISH_IMAGE_PRESETS = [
  { label: 'Paneer Tikka', url: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg' },
  { label: 'Dum Biryani', url: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg' },
  { label: 'Alfredo Pasta', url: '/src/assets/images/dish_pasta_alfredo_1795843357481.jpg' },
  { label: 'Hakka & Dim Sum', url: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg' },
  { label: 'Continental Grill', url: '/src/assets/images/experience_continental_grill_1797605095682.jpg' },
  { label: 'Chocolate Lava', url: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg' },
  { label: 'Saffron Elixir', url: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg' },
  { label: 'Private Dining', url: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg' },
];

export type { DishRow };

export function safeJsonArray<T>(raw: unknown, fallback: T[]): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function formatShortTime(ts: string | null | undefined): string {
  if (!ts) return '—';
  const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts.slice(0, 16);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatElapsedMinutes(ts: string | null | undefined): string {
  if (!ts) return '0m';
  const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T') + (ts.endsWith('Z') ? '' : 'Z');
  const ms = Date.now() - Date.parse(normalized);
  if (!Number.isFinite(ms) || ms < 0) return '1m';
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  return `${Math.floor(hrs / 24)}d`;
}
