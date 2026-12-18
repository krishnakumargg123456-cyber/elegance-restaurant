import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Crown,
  Download,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Settings,
  ShieldAlert,
  ShoppingBag,
  TrendingUp,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EleganceDashboardShell,
  LuxuryConfirmDialog,
  LuxuryLoadingSkeleton,
  LuxuryStatCard,
  type DashboardNavItem,
} from '../../components/dashboards/EleganceDashboardShell';
import {
  CouponsPanel,
  CustomersPanel,
  GalleryPanel,
  MenuManagementPanel,
  OrdersManagementPanel,
  ReservationsPanel,
  ReviewsPanel,
  WebsiteContentPanel,
} from '../../components/dashboards/EleganceManagementPanels';
import { apiRequest, getAuthToken } from '../../lib/api';
import { formatPaise, type UserProfile } from '../../types/sanju';

interface OwnerOverviewData {
  metrics: {
    totalRevenuePaise: number;
    todayRevenuePaise: number;
    onlineRevenuePaise?: number;
    offlineRevenuePaise?: number;
    totalOrders: number;
    todayOrders: number;
    onlineOrders?: number;
    offlineOrders?: number;
    totalCustomers: number;
    activeReservations: number;
    refundedPaise: number;
    avgOrderValuePaise: number;
    completionRate: number;
  };
  monthlyRevenue: Array<{
    period: string;
    orders: number;
    revenuePaise: number;
    onlineRevenuePaise?: number;
    offlineRevenuePaise?: number;
  }>;
  weeklySales: Array<{ day: string; orders: number; revenuePaise: number }>;
  bySource?: Array<{ orderSource: string; count: number; revenuePaise: number }>;
  byOrderType?: Array<{ orderType: string; count: number; revenuePaise: number }>;
  byPaymentMethod?: Array<{ payment_method: string; count: number; revenuePaise: number; refundedPaise: number }>;
  lowStockMenuItems?: Array<{
    id: string;
    name: string;
    cuisine: string;
    stockQty: number | null;
    lowStockThreshold: number;
    isAvailable: number;
  }>;
  popularDishes: Array<{
    id: string;
    name: string;
    cuisine: string;
    pricePaise: number;
    imageUrl: string | null;
    isAvailable: number;
  }>;
  recentOrders: Array<Record<string, unknown>>;
}

interface StaffUser {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: 'OWNER' | 'ADMIN' | 'MANAGER';
  permissions: string[];
  isActive: boolean;
  emailVerified: boolean;
  last_login_at?: string | null;
}

interface StaffInvite {
  id: string;
  email: string;
  full_name: string;
  role: 'ADMIN' | 'MANAGER';
  status: string;
  expires_at: string;
}

export function EleganceOwnerDashboard({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [tab, setTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OwnerOverviewData | null>(null);

  // Staff / RBAC state
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [invitations, setInvitations] = useState<StaffInvite[]>([]);
  const [adminPermsPool, setAdminPermsPool] = useState<string[]>([]);
  const [managerPermsPool, setManagerPermsPool] = useState<string[]>([]);
  const [inviteForm, setInviteForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'ADMIN' as 'ADMIN' | 'MANAGER',
  });
  const [createdInviteLink, setCreatedInviteLink] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  // Financial Reports state
  const [reports, setReports] = useState<{
    byMethod: Array<{ payment_method: string; count: number; revenuePaise: number; refundedPaise: number }>;
    bySource?: Array<{ orderSource: string; count: number; revenuePaise: number }>;
    byOrderType?: Array<{ orderType: string; count: number; revenuePaise: number }>;
    refunds: Array<Record<string, unknown>>;
  } | null>(null);

  // Restaurant Settings state
  const [settingsForm, setSettingsForm] = useState({
    restaurantName: 'ÉLÉGANCE',
    deliveryFeeInr: 49,
    freeDeliveryAboveInr: 799,
    gstRatePercent: 5,
    maxGuestsPerSlot: 48,
  });

  // Security & Audit Logs state
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [securityEvents, setSecurityEvents] = useState<Array<Record<string, unknown>>>([]);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  const loadOverview = useCallback(() => {
    if (!user || user.role !== 'OWNER') return;
    setLoading(true);
    apiRequest<OwnerOverviewData>('/api/elegance/owner/overview')
      .then(setOverview)
      .catch((err) => notify('error', err instanceof Error ? err.message : 'Unable to load owner metrics.'))
      .finally(() => setLoading(false));
  }, [user, notify]);

  const loadStaff = useCallback(() => {
    if (!user || user.role !== 'OWNER') return;
    apiRequest<{
      staff: StaffUser[];
      invitations: StaffInvite[];
      availableAdminPermissions: string[];
      availableManagerPermissions: string[];
    }>('/api/elegance/owner/staff')
      .then((res) => {
        setStaffList(res.staff || []);
        setInvitations(res.invitations || []);
        setAdminPermsPool(res.availableAdminPermissions || []);
        setManagerPermsPool(res.availableManagerPermissions || []);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    loadOverview();
    loadStaff();
  }, [loadOverview, loadStaff]);

  useEffect(() => {
    if (!user || user.role !== 'OWNER') return;
    if (tab === 'reports') {
      apiRequest<{
        byMethod: Array<{ payment_method: string; count: number; revenuePaise: number; refundedPaise: number }>;
        refunds: Array<Record<string, unknown>>;
      }>('/api/elegance/owner/reports')
        .then(setReports)
        .catch(() => {});
    }
    if (tab === 'security') {
      apiRequest<{
        auditLogs: Array<Record<string, unknown>>;
        securityEvents: Array<Record<string, unknown>>;
      }>('/api/elegance/owner/audit-logs')
        .then((res) => {
          setAuditLogs(res.auditLogs || []);
          setSecurityEvents(res.securityEvents || []);
        })
        .catch(() => {});
    }
    if (tab === 'settings') {
      apiRequest<{ settings: Record<string, unknown> }>('/api/admin/restaurant/settings')
        .then((res) => {
          const s = res.settings || {};
          setSettingsForm({
            restaurantName: String(s.restaurant_name || 'ÉLÉGANCE'),
            deliveryFeeInr: Math.round(Number(s.delivery_fee_paise || 4900) / 100),
            freeDeliveryAboveInr: Math.round(Number(s.free_delivery_above_paise || 79900) / 100),
            gstRatePercent: Number(s.gst_rate_bps || 500) / 100,
            maxGuestsPerSlot: Number(s.max_guests_per_slot || 48),
          });
        })
        .catch(() => {});
    }
  }, [tab, user]);

  // Strict Route Guard: OWNER only
  if (!user) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <Crown className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Owner Authentication Required</h1>
          <p className="text-xs text-[#F8F5EF]/70 leading-relaxed">
            Sign in with your Restaurant Owner credentials to open ÉLÉGANCE Executive Governance.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Sign In to Owner Desk
          </button>
        </div>
      </div>
    );
  }

  if (user.role !== 'OWNER') {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <Lock className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Owner Access Restricted</h1>
          <p className="text-xs text-[#F8F5EF]/70 leading-relaxed">
            Your active role (<span className="text-[#C6A15B] font-semibold">{user.role}</span>) does not hold Owner authority.
          </p>
          <button
            type="button"
            onClick={() => onNavigate(user.redirectTo || '/dashboard')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Open My Authorized Dashboard
          </button>
        </div>
      </div>
    );
  }

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'staff', label: 'Staff, Admin & Roles', icon: <UserCheck className="h-4 w-4" /> },
    { id: 'orders', label: 'Orders', icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'menu', label: 'Menu & Categories', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'reservations', label: 'Reservations', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
    { id: 'offers', label: 'Offers & Coupons', icon: <Award className="h-4 w-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'gallery', label: 'Gallery', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'website', label: 'Website Content', icon: <Globe className="h-4 w-4" /> },
    { id: 'reports', label: 'Financial Reports', icon: <FileText className="h-4 w-4" /> },
    { id: 'settings', label: 'Restaurant Settings', icon: <Settings className="h-4 w-4" /> },
    { id: 'security', label: 'Security & Audit Logs', icon: <ShieldAlert className="h-4 w-4" /> },
    { id: 'profile', label: 'Owner Profile', icon: <User className="h-4 w-4" /> },
  ];

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ inviteToken: string; invitePath: string }>(
        '/api/elegance/owner/invitations',
        { method: 'POST', body: inviteForm }
      );
      setCreatedInviteLink(`${window.location.origin}${res.invitePath}`);
      setInviteForm({ fullName: '', email: '', phone: '', role: 'ADMIN' });
      notify('success', `${inviteForm.role} invitation issued.`);
      loadStaff();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to send invitation.');
    }
  }

  async function togglePermission(staff: StaffUser, perm: string) {
    const exists = staff.permissions.includes(perm);
    const next = exists ? staff.permissions.filter((p) => p !== perm) : [...staff.permissions, perm];
    await apiRequest(`/api/elegance/owner/staff/${staff.id}`, {
      method: 'PATCH',
      body: { permissions: next },
    });
    notify('success', `Updated permissions for ${staff.full_name}.`);
    loadStaff();
  }

  async function updateStaffMember(userId: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/elegance/owner/staff/${userId}`, { method: 'PATCH', body });
      notify('success', 'Staff access updated.');
      loadStaff();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function confirmRevokeInvite() {
    if (!revokeId) return;
    await apiRequest(`/api/elegance/owner/invitations/${revokeId}`, { method: 'DELETE' });
    setRevokeId(null);
    notify('success', 'Invitation revoked.');
    loadStaff();
  }

  async function saveOwnerSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/restaurant/settings', {
        method: 'PATCH',
        body: settingsForm,
      });
      notify('success', 'Restaurant financial and tax settings saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to save settings.');
    }
  }

  async function downloadCsv() {
    const token = getAuthToken();
    const res = await fetch('/api/admin/restaurant/reports/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      notify('error', 'Unable to export CSV report.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'elegance-financial-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <EleganceDashboardShell
      roleTitle="Owner Executive Suite"
      roleSubtitle="Full authority across revenue, staff access, culinary operations, and audit security"
      user={user}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      onNavigate={onNavigate}
      onUserChange={onUserChange}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {tab === 'overview' && (
        <div className="space-y-6">
          {loading || !overview ? (
            <LuxuryLoadingSkeleton />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C6A15B]/25 bg-white px-5 py-4 shadow-[0_12px_32px_-16px_rgba(17,17,17,0.12)]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
                    Executive Switch
                  </p>
                  <p className="text-xs text-[#74785A] mt-0.5">
                    Full Owner authority includes direct access to daily Admin Operations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#111111] border border-[#C6A15B]/45 px-4 py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] cursor-pointer"
                >
                  <span>Open Admin Control Panel</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <LuxuryStatCard
                  label="Total Revenue"
                  value={formatPaise(overview.metrics.totalRevenuePaise)}
                  hint="Net gross sales"
                  icon={<TrendingUp className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Today's Revenue"
                  value={formatPaise(overview.metrics.todayRevenuePaise)}
                  hint={`${overview.metrics.todayOrders} orders today`}
                  icon={<CreditCard className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Total Orders"
                  value={overview.metrics.totalOrders}
                  hint={`${overview.metrics.completionRate}% completion rate`}
                  icon={<ShoppingBag className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Avg Order Value"
                  value={formatPaise(overview.metrics.avgOrderValuePaise)}
                  hint="Per dining receipt"
                  icon={<Award className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Total Customers"
                  value={overview.metrics.totalCustomers}
                  hint="Registered guests"
                  icon={<Users className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Active Reservations"
                  value={overview.metrics.activeReservations}
                  hint="Upcoming tables"
                  icon={<CalendarDays className="h-4 w-4" />}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-luxury text-lg text-[#111111]">Monthly Revenue Trajectory</h3>
                      <p className="text-[11px] text-[#74785A]">INR revenue across recent months</p>
                    </div>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={overview.monthlyRevenue.map((m) => ({
                          period: m.period,
                          revenueInr: Math.round(m.revenuePaise / 100),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DFD5" />
                        <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#74785A' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#74785A' }} />
                        <Tooltip />
                        <Bar dataKey="revenueInr" fill="#C6A15B" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-luxury text-lg text-[#111111]">Weekly Sales Pulse</h3>
                      <p className="text-[11px] text-[#74785A]">Daily sales volume over the last 7 days</p>
                    </div>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={overview.weeklySales.map((w) => ({
                          day: w.day.slice(5),
                          revenueInr: Math.round(w.revenuePaise / 100),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DFD5" />
                        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#74785A' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#74785A' }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="revenueInr"
                          stroke="#111111"
                          fill="#C6A15B"
                          fillOpacity={0.28}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Online vs Offline Channel Revenue & Order Sources */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                  <h3 className="font-luxury text-lg text-[#111111]">Channel Revenue Split</h3>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F5EF] px-3.5 py-2.5">
                      <div>
                        <p className="font-semibold text-[#111111]">Online (Website)</p>
                        <p className="text-[11px] text-[#74785A]">
                          {overview.metrics.onlineOrders || 0} orders
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#111111] tabular-nums">
                        {formatPaise(overview.metrics.onlineRevenuePaise || 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-[#F8F5EF] px-3.5 py-2.5">
                      <div>
                        <p className="font-semibold text-[#111111]">Offline (POS / QR / Phone)</p>
                        <p className="text-[11px] text-[#74785A]">
                          {overview.metrics.offlineOrders || 0} orders
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#111111] tabular-nums">
                        {formatPaise(overview.metrics.offlineRevenuePaise || 0)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                  <h3 className="font-luxury text-lg text-[#111111]">Order Source Mix</h3>
                  <div className="space-y-2 text-xs">
                    {(overview.bySource || []).length === 0 ? (
                      <p className="text-[#74785A]">No orders logged yet.</p>
                    ) : (
                      (overview.bySource || []).map((s) => (
                        <div key={s.orderSource} className="flex items-center justify-between py-1.5 border-b border-[#242424]/8 last:border-0">
                          <span className="font-medium text-[#111111]">
                            {s.orderSource.replace(/_/g, ' ')} ({s.count})
                          </span>
                          <span className="font-mono font-semibold text-[#C6A15B] tabular-nums">
                            {formatPaise(s.revenuePaise)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-luxury text-lg text-[#111111]">Menu Stock Alerts</h3>
                    <button
                      type="button"
                      onClick={() => setTab('menu')}
                      className="text-xs font-medium text-[#C6A15B] hover:text-[#111111] cursor-pointer"
                    >
                      Restock →
                    </button>
                  </div>
                  {(overview.lowStockMenuItems || []).length === 0 ? (
                    <p className="text-xs text-[#74785A] py-2">All tracked dishes are sufficiently stocked.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {(overview.lowStockMenuItems || []).slice(0, 5).map((item) => (
                        <div key={item.id} className="flex items-center justify-between rounded-xl bg-[#F8F5EF] px-3 py-2">
                          <span className="font-medium text-[#111111] truncate pr-2">{item.name}</span>
                          <span className="font-mono text-[11px] font-semibold text-[#9E2A2B] shrink-0">
                            {!item.isAvailable || item.stockQty === 0 ? 'Sold Out' : `${item.stockQty} left`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
                  <h3 className="font-luxury text-lg text-[#111111] mb-3">Popular Signature Dishes</h3>
                  <div className="divide-y divide-[#242424]/8">
                    {overview.popularDishes.map((d) => (
                      <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {d.imageUrl && (
                            <img src={d.imageUrl} alt={d.name} className="h-10 w-10 rounded-lg object-cover" />
                          )}
                          <div>
                            <p className="text-xs font-semibold text-[#111111]">{d.name}</p>
                            <p className="text-[11px] text-[#74785A]">{d.cuisine}</p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#111111]">
                          {formatPaise(d.pricePaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
                  <h3 className="font-luxury text-lg text-[#111111] mb-3">Recent Unified Orders</h3>
                  <div className="divide-y divide-[#242424]/8">
                    {overview.recentOrders.map((o) => (
                      <div key={String(o.id)} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-[#111111]">
                            {String(o.order_number)}{' '}
                            <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[#C6A15B] ml-1">
                              {String(o.order_source || 'WEBSITE').replace(/_/g, ' ')}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#74785A]">
                            {String(o.customer_name)} · {String(o.order_type || 'DELIVERY')} · {String(o.status).replace(/_/g, ' ')}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#111111] tabular-nums">
                          {formatPaise(Number(o.total_paise || 0))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="space-y-6">
          <form onSubmit={sendInvite} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#C6A15B]" />
              <h3 className="font-luxury text-lg text-[#111111]">Invite Admin or Manager</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={inviteForm.fullName}
                onChange={(e) => setInviteForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Full Name"
                className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
              <input
                type="email"
                required
                value={inviteForm.email}
                onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="staff@elegance.dining"
                className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
              <input
                type="tel"
                value={inviteForm.phone}
                onChange={(e) => setInviteForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Mobile Number"
                className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
              <select
                value={inviteForm.role}
                onChange={(e) => setInviteForm((f) => ({ ...f, role: e.target.value as 'ADMIN' | 'MANAGER' }))}
                className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs font-medium"
              >
                <option value="ADMIN">ADMIN (Website &amp; Catalog)</option>
                <option value="MANAGER">MANAGER (Daily Operations)</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                Issue Invitation
              </button>
            </div>
            {createdInviteLink && (
              <div className="rounded-xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate font-mono text-[#111111]">{createdInviteLink}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdInviteLink);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1 text-[#C6A15B] cursor-pointer"
                >
                  {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedInvite ? 'Copied' : 'Copy Invite Link'}</span>
                </button>
              </div>
            )}
          </form>

          <div className="space-y-4">
            <h3 className="font-luxury text-lg text-[#111111]">Staff, Admin &amp; Manager Permission Matrix</h3>
            {staffList.map((s) => {
              const pool = s.role === 'ADMIN' ? adminPermsPool : s.role === 'MANAGER' ? managerPermsPool : [];
              return (
                <div key={s.id} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#111111]">
                        {s.full_name} · <span className="text-[#C6A15B]">{s.role}</span>
                      </p>
                      <p className="text-xs text-[#74785A]">
                        {s.email} {s.phone ? `· ${s.phone}` : ''} · {s.isActive ? 'Active' : 'Suspended'}
                      </p>
                    </div>
                    {s.role !== 'OWNER' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={s.role}
                          onChange={(e) => updateStaffMember(s.id, { role: e.target.value })}
                          className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-xs"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="MANAGER">MANAGER</option>
                          <option value="CUSTOMER">Demote to CUSTOMER</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => updateStaffMember(s.id, { isActive: !s.isActive })}
                          className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                            s.isActive
                              ? 'border border-[#9E2A2B]/30 text-[#9E2A2B]'
                              : 'bg-[#74785A] text-white'
                          }`}
                        >
                          {s.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>
                    )}
                  </div>
                  {pool.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#242424]/8">
                      {pool.map((perm) => {
                        const granted = s.permissions.includes(perm);
                        return (
                          <button
                            key={perm}
                            type="button"
                            onClick={() => togglePermission(s, perm)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                              granted
                                ? 'bg-[#111111] text-[#C6A15B]'
                                : 'bg-[#F8F5EF] text-[#74785A] line-through'
                            }`}
                          >
                            {perm.replace(/_/g, ' ')}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {invitations.length > 0 && (
            <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
              <h4 className="font-luxury text-base text-[#111111] mb-3">Issued Invitations</h4>
              <div className="divide-y divide-[#242424]/8 text-xs">
                {invitations.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-medium text-[#111111]">{inv.full_name}</span> ({inv.email}) ·{' '}
                      <span className="text-[#C6A15B] font-semibold">{inv.role}</span> · {inv.status}
                    </div>
                    {inv.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => setRevokeId(inv.id)}
                        className="text-[#9E2A2B] font-medium cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <LuxuryConfirmDialog
            open={Boolean(revokeId)}
            title="Revoke Staff Invitation?"
            message="The invitation link will immediately become unusable."
            confirmLabel="Revoke Invite"
            onConfirm={confirmRevokeInvite}
            onCancel={() => setRevokeId(null)}
          />
        </div>
      )}

      {tab === 'orders' && <OrdersManagementPanel searchQuery={searchQuery} onNotify={notify} />}
      {tab === 'menu' && (
        <div className="space-y-8">
          <MenuManagementPanel mode="full" searchQuery={searchQuery} onNotify={notify} />
          <div className="pt-4 border-t border-[#242424]/10">
            <h3 className="font-luxury text-xl text-[#111111] mb-4">Category Management</h3>
            <MenuManagementPanel mode="categories" onNotify={notify} />
          </div>
        </div>
      )}
      {tab === 'reservations' && <ReservationsPanel onNotify={notify} />}
      {tab === 'customers' && <CustomersPanel searchQuery={searchQuery} />}
      {tab === 'offers' && <CouponsPanel onNotify={notify} />}
      {tab === 'reviews' && <ReviewsPanel onNotify={notify} />}
      {tab === 'gallery' && <GalleryPanel onNotify={notify} />}
      {tab === 'website' && <WebsiteContentPanel onNotify={notify} />}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-luxury text-xl text-[#111111]">Financial, Payment &amp; Refund Reports</h3>
              <p className="text-xs text-[#74785A]">Owner-only settlement ledger across UPI, cards, and refunds</p>
            </div>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>Export CSV Ledger</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(reports?.byMethod || []).map((m) => (
              <div key={m.payment_method} className="rounded-2xl border border-[#242424]/10 bg-white p-5">
                <p className="text-xs font-semibold text-[#C6A15B] uppercase tracking-wider">
                  {m.payment_method}
                </p>
                <p className="font-luxury text-2xl text-[#111111] mt-2 tabular-nums">
                  {formatPaise(m.revenuePaise)}
                </p>
                <p className="text-xs text-[#74785A] mt-1">
                  {m.count} transactions · Refunded {formatPaise(m.refundedPaise)}
                </p>
              </div>
            ))}
          </div>

          {((reports?.bySource || []).length > 0 || (reports?.byOrderType || []).length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-2.5">
                <h4 className="font-luxury text-base text-[#111111]">Revenue by Customer Channel</h4>
                {(reports?.bySource || []).map((s) => (
                  <div key={s.orderSource} className="flex justify-between text-xs py-1 border-b border-[#242424]/8 last:border-0">
                    <span className="font-medium text-[#242424]">{s.orderSource.replace(/_/g, ' ')} ({s.count})</span>
                    <span className="font-mono font-semibold text-[#111111] tabular-nums">{formatPaise(s.revenuePaise)}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-2.5">
                <h4 className="font-luxury text-base text-[#111111]">Revenue by Order Type</h4>
                {(reports?.byOrderType || []).map((t) => (
                  <div key={t.orderType} className="flex justify-between text-xs py-1 border-b border-[#242424]/8 last:border-0">
                    <span className="font-medium text-[#242424]">{t.orderType.replace(/_/g, ' ')} ({t.count})</span>
                    <span className="font-mono font-semibold text-[#111111] tabular-nums">{formatPaise(t.revenuePaise)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
            <h4 className="font-luxury text-base text-[#111111] mb-3">Recent Refund Ledger</h4>
            {(reports?.refunds || []).length === 0 ? (
              <p className="text-xs text-[#74785A]">No refunds recorded.</p>
            ) : (
              <div className="divide-y divide-[#242424]/8 text-xs">
                {reports?.refunds.map((rf) => (
                  <div key={String(rf.id)} className="py-2.5 flex justify-between gap-2">
                    <span>
                      <strong className="font-mono">{String(rf.order_number)}</strong> · {String(rf.customer_name)} (
                      {String(rf.rejection_reason || 'Refund')})
                    </span>
                    <span className="font-mono font-semibold text-[#9E2A2B]">
                      {formatPaise(Number(rf.total_paise || 0))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={saveOwnerSettings} className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4 max-w-2xl">
          <h3 className="font-luxury text-xl text-[#111111]">Restaurant Tax &amp; Operations Settings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">GST Rate (%)</label>
              <input
                type="number"
                step="0.5"
                value={settingsForm.gstRatePercent}
                onChange={(e) => setSettingsForm((s) => ({ ...s, gstRatePercent: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Delivery Fee (INR)</label>
              <input
                type="number"
                value={settingsForm.deliveryFeeInr}
                onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryFeeInr: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Free Delivery Threshold (INR)</label>
              <input
                type="number"
                value={settingsForm.freeDeliveryAboveInr}
                onChange={(e) => setSettingsForm((s) => ({ ...s, freeDeliveryAboveInr: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Max Reservation Guests / Slot</label>
              <input
                type="number"
                value={settingsForm.maxGuestsPerSlot}
                onChange={(e) => setSettingsForm((s) => ({ ...s, maxGuestsPerSlot: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
          >
            Save Owner Governance Settings
          </button>
        </form>
      )}

      {tab === 'security' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="h-4 w-4 text-[#C6A15B]" />
              <h3 className="font-luxury text-lg text-[#111111]">Role-Based Audit Trail</h3>
            </div>
            <div className="divide-y divide-[#242424]/8 text-xs max-h-96 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={String(log.id)} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#111111]">{String(log.action)}</span> ·{' '}
                    <span className="text-[#74785A]">
                      {String(log.actor_name || log.actor_role || 'System')} · {String(log.target_type)}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#74785A]">
                    {String(log.result)} · {String(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#242424]/10 bg-white p-5">
            <h3 className="font-luxury text-lg text-[#111111] mb-3">Authentication Security Events</h3>
            <div className="divide-y divide-[#242424]/8 text-xs max-h-72 overflow-y-auto">
              {securityEvents.map((ev) => (
                <div key={String(ev.id)} className="py-2 flex justify-between gap-2">
                  <span>
                    <strong className="text-[#111111]">{String(ev.event_type)}</strong> · {String(ev.email || 'anonymous')}
                  </span>
                  <span className="font-mono text-[11px] text-[#74785A]">{String(ev.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4 max-w-xl">
          <h3 className="font-luxury text-xl text-[#111111]">Owner Profile &amp; Governance</h3>
          <p className="text-xs text-[#74785A]">
            Signed in as <strong className="text-[#111111]">{user.full_name}</strong> ({user.email}) · Role:{' '}
            <strong className="text-[#C6A15B]">{user.role}</strong>
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/profile-setup')}
              className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
            >
              Edit Profile Details
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/sanju-owner')}
              className="rounded-xl border border-[#C6A15B] px-4 py-2.5 text-xs font-semibold text-[#111111] cursor-pointer"
            >
              Open SANJU Multi-Branch Console
            </button>
          </div>
        </div>
      )}
    </EleganceDashboardShell>
  );
}
