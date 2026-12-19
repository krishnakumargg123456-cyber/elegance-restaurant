import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ChefHat,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, setAuthToken } from '../lib/api';
import {
  formatInr,
  type EleganceCategory,
  type EleganceDish,
  type EleganceOffer,
  type EleganceReview,
  type OnlineOrderRecord,
  type ReservationRecord,
} from '../types/elegance';
import type { UserProfile } from '../types/sanju';

type AdminRole = 'SUPER_ADMIN' | 'OWNER' | 'MANAGER' | 'KITCHEN';
type AdminModule =
  | 'overview'
  | 'orders'
  | 'menu'
  | 'reservations'
  | 'customers'
  | 'coupons'
  | 'reviews'
  | 'staff'
  | 'reports'
  | 'settings';

interface AnalyticsPayload {
  role: AdminRole;
  metrics: {
    total_orders: number;
    total_revenue_paise: number;
    today_orders: number;
    new_orders: number;
    preparing_orders: number;
    ready_orders: number;
    out_for_delivery_orders: number;
    delivered_orders: number;
    cancelled_orders: number;
    total_reservations: number;
    pending_reservations: number;
    confirmed_reservations: number;
    customersCount: number;
  };
  lowStock: Array<{ id: string; name: string; unit: string; stock_qty: number; reorder_level: number }>;
  recentOrders: OnlineOrderRecord[];
  pendingReservations: ReservationRecord[];
  popularItems: Array<{
    id: string;
    name: string;
    cuisine_group: string;
    price_paise: number;
    image_url?: string | null;
  }>;
  dailySeries: Array<{ day: string; orders: number; revenue_paise: number }>;
}

const BENCHMARK_SERIES = [
  { day: 'Mon', orders: 14, revenue_paise: 540000 },
  { day: 'Tue', orders: 16, revenue_paise: 620000 },
  { day: 'Wed', orders: 18, revenue_paise: 690000 },
  { day: 'Thu', orders: 21, revenue_paise: 785000 },
  { day: 'Fri', orders: 27, revenue_paise: 1020000 },
  { day: 'Sat', orders: 32, revenue_paise: 1195000 },
];

export function AdminRestaurantDashboard({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [module, setModule] = useState<AdminModule>('overview');
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [orders, setOrders] = useState<OnlineOrderRecord[]>([]);
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [menuItems, setMenuItems] = useState<EleganceDish[]>([]);
  const [categories, setCategories] = useState<EleganceCategory[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [tables, setTables] = useState<Array<{ id: string; code: string; capacity: number }>>([]);
  const [customers, setCustomers] = useState<
    Array<{ phone: string; name: string; email?: string; total_orders: number; total_spent_paise: number }>
  >([]);
  const [coupons, setCoupons] = useState<EleganceOffer[]>([]);
  const [reviews, setReviews] = useState<EleganceReview[]>([]);
  const [staff, setStaff] = useState<
    Array<{ id: string; role: string; status: string; full_name: string; email?: string; phone?: string }>
  >([]);
  const [settingsRow, setSettingsRow] = useState<Record<string, unknown> | null>(null);
  const [newsletterCount, setNewsletterCount] = useState(0);

  const [useBenchmarkDemo, setUseBenchmarkDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Add Dish Form
  const [newDishName, setNewDishName] = useState('');
  const [newDishCat, setNewDishCat] = useState('');
  const [newDishCuisine, setNewDishCuisine] = useState('Indian');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishPriceInr, setNewDishPriceInr] = useState('420');
  const [newDishVeg, setNewDishVeg] = useState(true);

  // Add Category Form
  const [newCatName, setNewCatName] = useState('');

  // Add Coupon Form
  const [newCpnCode, setNewCpnCode] = useState('');
  const [newCpnType, setNewCpnType] = useState<'PERCENT' | 'FLAT_PAISE'>('PERCENT');
  const [newCpnValue, setNewCpnValue] = useState('15');
  const [newCpnMinOrder, setNewCpnMinOrder] = useState('600');

  // Review reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Website Settings Form
  const [setRestName, setSetRestName] = useState('');
  const [setTagline, setSetTagline] = useState('');
  const [setAddress, setSetAddress] = useState('');
  const [setPhone, setSetPhone] = useState('');
  const [setEmail, setSetEmail] = useState('');
  const [setDelivFee, setSetDelivFee] = useState('49');
  const [setFreeAbove, setSetFreeAbove] = useState('799');
  const [setMaxGuests, setSetMaxGuests] = useState('48');

  async function loadAll(targetRole?: AdminRole) {
    setLoading(true);
    setAccessDeniedMsg('');
    try {
      const a = await apiRequest<AnalyticsPayload>('/api/admin/restaurant/analytics');
      setAnalytics(a);
      const role = targetRole || a.role;

      const [ordRes, menuRes] = await Promise.all([
        apiRequest<{ orders: OnlineOrderRecord[] }>('/api/admin/restaurant/orders'),
        apiRequest<{ categories: EleganceCategory[]; items: EleganceDish[] }>(
          '/api/admin/restaurant/menu'
        ),
      ]);
      setOrders(ordRes.orders || []);
      setMenuItems(menuRes.items || []);
      setCategories(menuRes.categories || []);
      if (!newDishCat && menuRes.categories?.length) {
        setNewDishCat(menuRes.categories[0].id);
      }

      if (role !== 'KITCHEN') {
        const [resRes, custRes, cpnRes, revRes, staffRes, setRes] = await Promise.all([
          apiRequest<{ reservations: ReservationRecord[]; tables: Array<{ id: string; code: string; capacity: number }> }>(
            '/api/admin/restaurant/reservations'
          ),
          apiRequest<{ customers: typeof customers }>('/api/admin/restaurant/customers'),
          apiRequest<{ coupons: EleganceOffer[] }>('/api/admin/restaurant/coupons'),
          apiRequest<{ reviews: EleganceReview[] }>('/api/admin/restaurant/reviews'),
          apiRequest<{ staff: typeof staff }>('/api/admin/restaurant/staff'),
          apiRequest<{ settings: Record<string, unknown>; newsletterSubscribers: number }>(
            '/api/admin/restaurant/settings'
          ),
        ]);
        setReservations(resRes.reservations || []);
        setTables(resRes.tables || []);
        setCustomers(custRes.customers || []);
        setCoupons(cpnRes.coupons || []);
        setReviews(revRes.reviews || []);
        setStaff(staffRes.staff || []);
        if (setRes.settings) {
          setSettingsRow(setRes.settings);
          setSetRestName(String(setRes.settings.restaurant_name || 'ÉLÉGANCE RESTAURANT'));
          setSetTagline(String(setRes.settings.tagline || ''));
          setSetAddress(String(setRes.settings.address || ''));
          setSetPhone(String(setRes.settings.phone || ''));
          setSetEmail(String(setRes.settings.email || ''));
          setSetDelivFee(String(Math.round(Number(setRes.settings.delivery_fee_paise || 4900) / 100)));
          setSetFreeAbove(String(Math.round(Number(setRes.settings.free_delivery_above_paise || 79900) / 100)));
          setSetMaxGuests(String(Number(setRes.settings.max_guests_per_slot || 48)));
        }
        setNewsletterCount(setRes.newsletterSubscribers || 0);
      }
    } catch (err) {
      setAccessDeniedMsg(
        err instanceof Error ? err.message : 'Management authentication required.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      loadAll();
    } else {
      setLoading(false);
    }
  }, [user?.id]);

  const role: AdminRole | null = analytics?.role || null;
  const isKitchen = role === 'KITCHEN';

  async function handleOrderStatus(orderId: string, status: string) {
    setFeedbackMsg('');
    try {
      const res = await apiRequest<{ order: OnlineOrderRecord }>(
        `/api/orders/${encodeURIComponent(orderId)}/status`,
        { method: 'PATCH', body: { status } }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setFeedbackMsg(`Order ${res.order.order_number} moved to ${status}.`);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Unable to update status.');
    }
  }

  async function handleRefundOrder(orderId: string) {
    setFeedbackMsg('');
    try {
      const res = await apiRequest<{ order: OnlineOrderRecord }>(
        `/api/admin/restaurant/orders/${encodeURIComponent(orderId)}/refund`,
        { method: 'POST', body: { reason: 'Refunded via ÉLÉGANCE Admin Panel' } }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setFeedbackMsg(`Order ${res.order.order_number} refunded.`);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Unable to refund order.');
    }
  }

  async function handleToggleDishField(
    dish: EleganceDish,
    field: 'isAvailable' | 'isPopular' | 'isChefSpecial'
  ) {
    try {
      const res = await apiRequest<{ item: EleganceDish }>(
        `/api/admin/restaurant/menu/${encodeURIComponent(dish.id)}`,
        { method: 'PATCH', body: { [field]: !dish[field] } }
      );
      setMenuItems((prev) => prev.map((d) => (d.id === dish.id ? res.item : d)));
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function handleCreateDish(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ item: EleganceDish }>('/api/admin/restaurant/menu', {
        method: 'POST',
        body: {
          name: newDishName.trim(),
          categoryId: newDishCat || categories[0]?.id || 'cat_rb_mains',
          cuisine: newDishCuisine,
          description: newDishDesc.trim(),
          priceInr: Number(newDishPriceInr) || 400,
          isVeg: newDishVeg,
          isAvailable: true,
        },
      });
      setMenuItems((prev) => [res.item, ...prev]);
      setNewDishName('');
      setNewDishDesc('');
      setFeedbackMsg(`Added "${res.item.name}" to ÉLÉGANCE menu.`);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not add dish.');
    }
  }

  async function handleDeleteDish(id: string) {
    await apiRequest(`/api/admin/restaurant/menu/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setMenuItems((prev) => prev.filter((d) => d.id !== id));
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await apiRequest<{ category: EleganceCategory }>(
      '/api/admin/restaurant/categories',
      { method: 'POST', body: { name: newCatName.trim() } }
    );
    setCategories((prev) => [...prev, res.category]);
    setNewCatName('');
  }

  async function handleReservationUpdate(
    resId: string,
    payload: { status?: string; tableCode?: string }
  ) {
    setFeedbackMsg('');
    try {
      const res = await apiRequest<{ reservation: ReservationRecord }>(
        `/api/admin/restaurant/reservations/${encodeURIComponent(resId)}`,
        { method: 'PATCH', body: payload }
      );
      setReservations((prev) => prev.map((r) => (r.id === resId ? res.reservation : r)));
      setFeedbackMsg('Reservation updated.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Table conflict or update failed.');
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ coupon: EleganceOffer }>('/api/admin/restaurant/coupons', {
        method: 'POST',
        body: {
          code: newCpnCode.trim().toUpperCase(),
          discountType: newCpnType,
          discountValue: Number(newCpnValue) || 10,
          minOrderInr: Number(newCpnMinOrder) || 0,
        },
      });
      setCoupons((prev) => [res.coupon, ...prev]);
      setNewCpnCode('');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Unable to create coupon.');
    }
  }

  async function handleReviewAction(
    revId: string,
    payload: { replyText?: string; status?: 'PUBLISHED' | 'HIDDEN'; isFeatured?: boolean }
  ) {
    const res = await apiRequest<{ review: EleganceReview }>(
      `/api/admin/restaurant/reviews/${encodeURIComponent(revId)}`,
      { method: 'PATCH', body: payload }
    );
    setReviews((prev) => prev.map((r) => (r.id === revId ? res.review : r)));
    setFeedbackMsg('Review updated.');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ settings: Record<string, unknown> }>(
        '/api/admin/restaurant/settings',
        {
          method: 'PATCH',
          body: {
            restaurantName: setRestName,
            tagline: setTagline,
            address: setAddress,
            phone: setPhone,
            email: setEmail,
            deliveryFeeInr: Number(setDelivFee),
            freeDeliveryAboveInr: Number(setFreeAbove),
            maxGuestsPerSlot: Number(setMaxGuests),
          },
        }
      );
      setSettingsRow(res.settings);
      setFeedbackMsg('Website & delivery settings saved.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Only Owners or Super Admins may update settings.');
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    onUserChange(null);
    onNavigate('/');
  }

  // Unauthorized or unauthenticated gate
  if (!user || (!loading && (!analytics || accessDeniedMsg))) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="soft-card max-w-md w-full rounded-3xl p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#2B1710] text-[#E6B15C]">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              ÉLÉGANCE Private Management
            </p>
            <h1 className="mt-2 font-editorial text-3xl text-[#2B1710]">
              Authorized Access Only
            </h1>
            <p className="mt-2 text-sm text-[#2B1710]/75">
              {accessDeniedMsg ||
                'Sign in with an Owner, Manager, Kitchen, or Platform Admin account to open the private ÉLÉGANCE operations console.'}
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/auth')}
              className="w-full rounded-full bg-[#B4532A] py-3 text-sm font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
            >
              Sign In to Management Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="w-full rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] py-3 text-sm font-semibold text-[#2B1710] cursor-pointer"
            >
              Return to Public Website
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminModule; label: string; icon: typeof LayoutDashboard; hideKitchen?: boolean }> = [
    { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Order Management', icon: ShoppingBag },
    { id: 'menu', label: 'Menu & Categories', icon: UtensilsCrossed },
    { id: 'reservations', label: 'Reservations', icon: CalendarDays, hideKitchen: true },
    { id: 'customers', label: 'Customers CRM', icon: Users, hideKitchen: true },
    { id: 'coupons', label: 'Coupons & Offers', icon: Tag, hideKitchen: true },
    { id: 'reviews', label: 'Reviews Moderation', icon: MessageSquare, hideKitchen: true },
    { id: 'staff', label: 'Staff Directory', icon: ChefHat, hideKitchen: true },
    { id: 'reports', label: 'Reports & Export', icon: BarChart3, hideKitchen: true },
    { id: 'settings', label: 'Website Settings', icon: Settings, hideKitchen: true },
  ];

  const visibleNav = navItems.filter((n) => !(isKitchen && n.hideKitchen));

  const m = analytics?.metrics;
  const kpiOrders = useBenchmarkDemo ? 128 : m?.total_orders ?? 0;
  const kpiRevenuePaise = useBenchmarkDemo ? 4850000 : m?.total_revenue_paise ?? 0;
  const kpiCustomers = useBenchmarkDemo ? 86 : m?.customersCount ?? 0;
  const kpiReservations = useBenchmarkDemo ? 24 : m?.total_reservations ?? 0;
  const chartSeries =
    useBenchmarkDemo || !analytics?.dailySeries?.length ? BENCHMARK_SERIES : analytics.dailySeries;

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'ALL' && o.status !== orderFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col lg:flex-row">
      {/* Espresso Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-[#2B1710] text-[#F6EFE4] p-5 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-[#F6EFE4]/12 pb-4">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-left cursor-pointer"
            >
              <div className="font-editorial text-xl tracking-wider text-[#F6EFE4]">ÉLÉGANCE</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[#E6B15C]">
                Admin · {role}
              </div>
            </button>
          </div>

          <nav aria-label="Admin sections" className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = module === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setModule(item.id)}
                  className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B4532A] text-[#F6EFE4]'
                      : 'text-[#F6EFE4]/75 hover:bg-[#F6EFE4]/10 hover:text-[#E6B15C]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 space-y-2 border-t border-[#F6EFE4]/12 pt-4 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full rounded-full border border-[#F6EFE4]/20 py-2 text-center hover:border-[#E6B15C] hover:text-[#E6B15C] cursor-pointer"
          >
            View Live Website
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#22130D] py-2 text-[#F6EFE4]/80 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 p-5 sm:p-8 space-y-6 overflow-x-hidden">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B1710]/10 pb-5">
          <div>
            <h1 className="font-editorial text-3xl text-[#2B1710]">
              {visibleNav.find((n) => n.id === module)?.label}
            </h1>
            <p className="text-xs text-[#2B1710]/65 mt-0.5">
              Signed in as {user.full_name} ({role}) · NH-19 Chaumuhan, Mathura Flagship
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {module === 'overview' && (
              <button
                type="button"
                onClick={() => setUseBenchmarkDemo((p) => !p)}
                className={`rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  useBenchmarkDemo
                    ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4]'
                    : 'border-[#2B1710]/20 bg-[#FAF5ED] text-[#2B1710]'
                }`}
              >
                {useBenchmarkDemo ? 'Showing Showcase Sample' : 'View Showcase Sample'}
              </button>
            )}
            <button
              type="button"
              onClick={() => loadAll()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold hover:border-[#B4532A] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync Data</span>
            </button>
          </div>
        </div>

        {isKitchen && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              Kitchen Role Scope: You may manage kitchen prep stages and dish availability. Cancellations, refunds, coupons, and website financial settings are restricted to Owners &amp; Managers.
            </span>
          </div>
        )}

        {feedbackMsg && (
          <div className="rounded-2xl border border-[#B4532A]/35 bg-[#FAF5ED] px-4 py-3 text-xs font-semibold text-[#B4532A]">
            {feedbackMsg}
          </div>
        )}

        {/* 1. OVERVIEW */}
        {module === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Total Orders', value: String(kpiOrders), sub: `${m?.new_orders || 0} awaiting prep` },
                { label: 'Total Revenue', value: formatInr(kpiRevenuePaise), sub: 'Net non-cancelled sales' },
                { label: 'Active Customers', value: String(kpiCustomers), sub: 'Unique guest phones' },
                { label: 'Reservations', value: String(kpiReservations), sub: `${m?.pending_reservations || 0} pending confirm` },
              ].map((card) => (
                <div key={card.label} className="soft-card rounded-3xl p-5">
                  <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#B4532A]">
                    {card.label}
                  </div>
                  <div className="mt-2 font-editorial text-3xl text-[#2B1710] tabular-nums">
                    {card.value}
                  </div>
                  <div className="mt-1 text-xs text-[#2B1710]/65">{card.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8 soft-card rounded-3xl p-6">
                <h2 className="font-editorial text-xl text-[#2B1710] mb-4">
                  Revenue Trend (₹)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartSeries.map((c) => ({
                        day: c.day,
                        revenueInr: Math.round(c.revenue_paise / 100),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#2B171022" />
                      <XAxis dataKey="day" stroke="#2B1710" fontSize={12} />
                      <YAxis stroke="#2B1710" fontSize={12} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="revenueInr"
                        stroke="#B4532A"
                        fill="#E6B15C"
                        fillOpacity={0.35}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 soft-card rounded-3xl p-6 space-y-4">
                <h2 className="font-editorial text-xl text-[#2B1710]">
                  Pantry Stock Alerts
                </h2>
                {analytics?.lowStock?.length ? (
                  <div className="space-y-2.5">
                    {analytics.lowStock.map((ls) => (
                      <div
                        key={ls.id}
                        className="flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {ls.name}
                        </span>
                        <span className="font-mono font-bold text-amber-900">
                          {ls.stock_qty} {ls.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#2B1710]/65">All kitchen pantry ingredients are well stocked.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. ORDER MANAGEMENT */}
        {module === 'orders' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'ALL',
                  'ORDER_PLACED',
                  'ORDER_CONFIRMED',
                  'PREPARING',
                  'READY_FOR_PICKUP',
                  'OUT_FOR_DELIVERY',
                  'DELIVERED',
                  'CANCELLED',
                ].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                      orderFilter === st
                        ? 'bg-[#B4532A] text-[#F6EFE4]'
                        : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710]'
                    }`}
                  >
                    {st.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search EL-XXXXXX or guest..."
                className="rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-xs"
              />
            </div>

            <div className="space-y-3">
              {filteredOrders.length === 0 ? (
                <div className="soft-card rounded-3xl p-8 text-center text-sm text-[#2B1710]/65">
                  No orders matching this filter.
                </div>
              ) : (
                filteredOrders.map((o) => {
                  const statusOptions = isKitchen
                    ? ['ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP']
                    : [
                        'ORDER_PLACED',
                        'ORDER_CONFIRMED',
                        'PREPARING',
                        'READY_FOR_PICKUP',
                        'OUT_FOR_DELIVERY',
                        'DELIVERED',
                        'CANCELLED',
                      ];
                  return (
                    <div key={o.id} className="soft-card rounded-3xl p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-base font-bold">{o.order_number}</span>
                            <span className="rounded-full bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#B4532A]">
                              {o.order_type}
                            </span>
                            <span className="text-xs font-semibold text-[#2B1710]/70">
                              {o.customer_name} ({o.customer_phone})
                            </span>
                          </div>
                          {o.delivery_address && (
                            <p className="text-xs text-[#2B1710]/65 mt-1">
                              Delivery: {o.delivery_address}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-[#B4532A]">
                            {formatInr(o.total_paise)}
                          </span>
                          <select
                            value={o.status}
                            onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                            className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-3 py-1.5 text-xs font-semibold"
                          >
                            {statusOptions.map((st) => (
                              <option key={st} value={st}>
                                {st.replace(/_/g, ' ')}
                              </option>
                            ))}
                          </select>
                          {!isKitchen && o.payment_status === 'VERIFIED' && (
                            <button
                              type="button"
                              onClick={() => handleRefundOrder(o.id)}
                              className="rounded-full border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 3. MENU & CATEGORIES */}
        {module === 'menu' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-3">
              {menuItems.map((dish) => (
                <div
                  key={dish.id}
                  className="soft-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{dish.name}</span>
                      <span className="rounded-full bg-[#EFE5D5] px-2 py-0.5 text-[10px] font-semibold">
                        {dish.cuisine}
                      </span>
                    </div>
                    <div className="text-xs text-[#2B1710]/65 mt-0.5">
                      {formatInr(dish.pricePaise)} · {dish.isVeg ? 'Veg' : 'Non-Veg'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDishField(dish, 'isAvailable')}
                      className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                        dish.isAvailable
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {dish.isAvailable ? 'In Stock' : 'Sold Out'}
                    </button>
                    {!isKitchen && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleDishField(dish, 'isPopular')}
                          className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                            dish.isPopular
                              ? 'bg-[#E6B15C]/40 text-[#2B1710]'
                              : 'border border-[#2B1710]/15 text-[#2B1710]/60'
                          }`}
                        >
                          Popular
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDish(dish.id)}
                          aria-label={`Delete ${dish.name}`}
                          className="p-1.5 text-[#2B1710]/50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {!isKitchen && (
              <div className="lg:col-span-4 space-y-5">
                <form onSubmit={handleCreateDish} className="soft-card rounded-3xl p-5 space-y-3">
                  <h3 className="font-editorial text-xl">Add New Dish</h3>
                  <input
                    type="text"
                    required
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    placeholder="Dish Name"
                    className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newDishCuisine}
                      onChange={(e) => setNewDishCuisine(e.target.value)}
                      className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-xs"
                    >
                      {['Indian', 'Chinese', 'Italian', 'Continental', 'Mexican', 'Desserts', 'Beverages'].map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        )
                      )}
                    </select>
                    <input
                      type="number"
                      required
                      min={10}
                      value={newDishPriceInr}
                      onChange={(e) => setNewDishPriceInr(e.target.value)}
                      placeholder="Price INR"
                      className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    value={newDishCat}
                    onChange={(e) => setNewDishCat(e.target.value)}
                    className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-xs"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <textarea
                    required
                    rows={2}
                    value={newDishDesc}
                    onChange={(e) => setNewDishDesc(e.target.value)}
                    placeholder="Chef tasting description..."
                    className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                  />
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={newDishVeg}
                      onChange={(e) => setNewDishVeg(e.target.checked)}
                    />
                    <span>Pure Vegetarian Dish</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B4532A] py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Dish to Menu</span>
                  </button>
                </form>

                <form onSubmit={handleAddCategory} className="soft-card rounded-3xl p-5 space-y-3">
                  <h3 className="font-editorial text-lg">Add Category</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Seasonal Specials"
                      className="flex-1 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* 4. RESERVATIONS */}
        {module === 'reservations' && !isKitchen && (
          <div className="space-y-3">
            {reservations.length === 0 ? (
              <div className="soft-card rounded-3xl p-8 text-center text-sm text-[#2B1710]/65">
                No table bookings found yet.
              </div>
            ) : (
              reservations.map((r) => (
                <div
                  key={r.id}
                  className="soft-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base">{r.customer_name}</span>
                      <span className="text-xs font-mono text-[#2B1710]/70">{r.customer_phone}</span>
                      <span className="rounded-full bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#B4532A]">
                        {r.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#2B1710]/75 mt-1">
                      {r.reserved_for} · {r.party_size} Guests · {r.seating_zone || 'Main Hall'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={r.table_code || ''}
                      onChange={(e) =>
                        handleReservationUpdate(r.id, { tableCode: e.target.value || undefined })
                      }
                      className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-3 py-1.5 text-xs"
                    >
                      <option value="">Assign Table</option>
                      {(tables.length ? tables.map((t) => t.code) : ['T-01', 'T-02', 'T-03', 'T-04', 'T-08', 'T-12']).map(
                        (code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        )
                      )}
                    </select>
                    {['CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleReservationUpdate(r.id, { status: st })}
                        className="rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-1 text-[11px] font-semibold hover:border-[#B4532A] cursor-pointer"
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 5. CUSTOMERS */}
        {module === 'customers' && !isKitchen && (
          <div className="soft-card rounded-3xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EFE5D5] text-[#2B1710] uppercase tracking-wider">
                <tr>
                  <th className="p-4">Guest Name</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4">Orders</th>
                  <th className="p-4">Total Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B1710]/10">
                {customers.map((c) => (
                  <tr key={c.phone}>
                    <td className="p-4 font-semibold">{c.name}</td>
                    <td className="p-4 font-mono">{c.phone}</td>
                    <td className="p-4">{c.total_orders}</td>
                    <td className="p-4 font-mono font-bold text-[#B4532A]">
                      {formatInr(c.total_spent_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. COUPONS */}
        {module === 'coupons' && !isKitchen && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-3">
              {coupons.map((cpn) => (
                <div
                  key={cpn.id}
                  className="soft-card rounded-2xl p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono text-base font-bold text-[#B4532A]">{cpn.code}</div>
                    <div className="text-xs text-[#2B1710]/70">
                      {cpn.discount_type === 'PERCENT'
                        ? `${cpn.discount_value}% off`
                        : `${formatInr(cpn.discount_value)} off`}{' '}
                      · Min {formatInr(cpn.min_order_paise)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/restaurant/coupons/${cpn.id}`, {
                        method: 'PATCH',
                        body: { isActive: !(cpn as unknown as { is_active?: number }).is_active },
                      });
                      loadAll();
                    }}
                    className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {(cpn as unknown as { is_active?: number }).is_active ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateCoupon} className="lg:col-span-5 soft-card rounded-3xl p-5 space-y-3">
              <h3 className="font-editorial text-xl">Create Promo Coupon</h3>
              <input
                type="text"
                required
                value={newCpnCode}
                onChange={(e) => setNewCpnCode(e.target.value.toUpperCase())}
                placeholder="CODE (e.g. CHEF20)"
                className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm font-mono uppercase"
              />
              <select
                value={newCpnType}
                onChange={(e) => setNewCpnType(e.target.value as 'PERCENT' | 'FLAT_PAISE')}
                className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
              >
                <option value="PERCENT">Percentage Off (%)</option>
                <option value="FLAT_PAISE">Flat Discount (₹)</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  value={newCpnValue}
                  onChange={(e) => setNewCpnValue(e.target.value)}
                  placeholder="Value"
                  className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={newCpnMinOrder}
                  onChange={(e) => setNewCpnMinOrder(e.target.value)}
                  placeholder="Min Order INR"
                  className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-full bg-[#B4532A] py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
              >
                Publish Coupon
              </button>
            </form>
          </div>
        )}

        {/* 7. REVIEWS */}
        {module === 'reviews' && !isKitchen && (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div key={rev.id} className="soft-card rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">
                      {rev.reviewer_name || 'Guest'} ·{' '}
                      <span className="text-[#E6B15C]">
                        <Star className="inline h-3.5 w-3.5 fill-current" /> {rev.rating}/5
                      </span>
                    </div>
                    <p className="text-xs text-[#2B1710]/75 mt-1">{rev.comment}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewAction(rev.id, { isFeatured: true })}
                      className="rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-1 text-xs font-semibold cursor-pointer"
                    >
                      Feature
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewAction(rev.id, { status: 'HIDDEN' })}
                      className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyDrafts[rev.id] ?? rev.reply_text ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    placeholder="Write official concierge reply..."
                    className="flex-1 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleReviewAction(rev.id, { replyText: replyDrafts[rev.id] || '' })
                    }
                    className="rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    Reply
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 8. STAFF */}
        {module === 'staff' && !isKitchen && (
          <div className="soft-card rounded-3xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EFE5D5] uppercase tracking-wider">
                <tr>
                  <th className="p-4">Team Member</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Contact</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B1710]/10">
                {staff.map((st) => (
                  <tr key={st.id}>
                    <td className="p-4 font-semibold">{st.full_name}</td>
                    <td className="p-4 font-bold text-[#B4532A]">{st.role}</td>
                    <td className="p-4">{st.email || st.phone || '—'}</td>
                    <td className="p-4">{st.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 9. REPORTS & EXPORT */}
        {module === 'reports' && !isKitchen && (
          <div className="soft-card rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-2xl">Sales &amp; Settlement Reports</h2>
                <p className="text-xs text-[#2B1710]/65">
                  Formula-safe CSV export and printable financial summary for ÉLÉGANCE Flagship.
                </p>
              </div>
              <div className="flex gap-2.5">
                <a
                  href="/api/admin/restaurant/reports/export"
                  download="elegance-sales-report.csv"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Summary</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-[#EFE5D5] p-4">
                <FileSpreadsheet className="h-5 w-5 text-[#B4532A] mb-2" />
                <div className="text-xs text-[#2B1710]/65">Delivered Orders</div>
                <div className="font-editorial text-2xl">{m?.delivered_orders || 0}</div>
              </div>
              <div className="rounded-2xl bg-[#EFE5D5] p-4">
                <div className="text-xs text-[#2B1710]/65">Cancelled Orders</div>
                <div className="font-editorial text-2xl">{m?.cancelled_orders || 0}</div>
              </div>
              <div className="rounded-2xl bg-[#EFE5D5] p-4">
                <div className="text-xs text-[#2B1710]/65">Newsletter Subscribers</div>
                <div className="font-editorial text-2xl">{newsletterCount}</div>
              </div>
            </div>
          </div>
        )}

        {/* 10. WEBSITE SETTINGS */}
        {module === 'settings' && !isKitchen && (
          <form onSubmit={handleSaveSettings} className="soft-card max-w-2xl rounded-3xl p-6 space-y-4">
            <h2 className="font-editorial text-2xl">Website &amp; Delivery Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Restaurant Name</label>
                <input
                  type="text"
                  value={setRestName}
                  onChange={(e) => setSetRestName(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Brand Tagline</label>
                <input
                  type="text"
                  value={setTagline}
                  onChange={(e) => setSetTagline(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={setAddress}
                  onChange={(e) => setSetAddress(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input
                  type="text"
                  value={setPhone}
                  onChange={(e) => setSetPhone(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  value={setEmail}
                  onChange={(e) => setSetEmail(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Delivery Fee (₹)</label>
                <input
                  type="number"
                  value={setDelivFee}
                  onChange={(e) => setSetDelivFee(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Free Delivery Above (₹)</label>
                <input
                  type="number"
                  value={setFreeAbove}
                  onChange={(e) => setSetFreeAbove(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Max Guests Per Slot</label>
                <input
                  type="number"
                  value={setMaxGuests}
                  onChange={(e) => setSetMaxGuests(e.target.value)}
                  className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                />
              </div>
            </div>
            {settingsRow && (
              <p className="text-[11px] text-[#2B1710]/55">
                Last updated: {String(settingsRow.updated_at || 'Recently')}
              </p>
            )}
            <button
              type="submit"
              className="rounded-full bg-[#B4532A] px-6 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
            >
              Save Website Settings
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
