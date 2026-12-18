import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  IndianRupee,
  LifeBuoy,
  Plus,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  ShoppingBag,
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
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPaise } from '../../types/sanju';
import {
  StatusBadge,
  type AdminModuleId,
  type AdminOverviewPayload,
  type SecuritySnapshotPayload,
  type SystemHealthPayload,
} from './adminTypes';

const PLAN_COLORS = ['#B4532A', '#E6B15C', '#22C55E', '#D97706', '#F4D08A'];

type ActivityFilter = 'ALL' | 'RESTAURANTS' | 'ACCOUNTS' | 'BILLING' | 'SECURITY';

function calcDelta(current: number, previous: number): { label: string; positive: boolean | null } {
  if (previous === 0 && current === 0) return { label: '0% vs previous period', positive: null };
  if (previous === 0) return { label: `+${current} in selected period`, positive: true };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { label: `${pct >= 0 ? '+' : ''}${pct}% vs previous period`, positive: pct >= 0 };
}

function formatActivityTitle(action: string): string {
  const map: Record<string, string> = {
    RESTAURANT_PROVISIONED: 'Restaurant Created',
    RESTAURANT_UPDATED: 'Restaurant Updated',
    RESTAURANT_ACTIVE: 'Restaurant Activated',
    RESTAURANT_SUSPENDED: 'Restaurant Suspended',
    RESTAURANT_INACTIVE: 'Restaurant Deactivated',
    BULK_RESTAURANT_ACTIVE: 'Bulk Restaurant Activation',
    BULK_RESTAURANT_SUSPENDED: 'Bulk Restaurant Suspension',
    OWNER_PROVISIONED: 'Owner Account Provisioned',
    OWNER_PROFILE_UPDATED: 'Owner Account Updated',
    OWNER_ACTIVATION_COMPLETED: 'Owner Account Activated',
    OWNER_PASSWORD_RESET_INITIATED: 'Owner Password Reset Issued',
    OWNER_EMAIL_CHANGE_INITIATED: 'Owner Email Change Issued',
    OWNER_SUSPENDED: 'Owner Account Suspended',
    OWNER_ACTIVE: 'Owner Account Reactivated',
    SUBSCRIPTION_UPDATED: 'Subscription Updated',
    PLAN_UPDATED: 'Subscription Plan Updated',
    PLATFORM_TRANSACTION_RECORDED: 'Payment Verified / Recorded',
    GLOBAL_CONFIG_UPDATED: 'Platform Configuration Changed',
    PLATFORM_USER_CREATED: 'Platform User Added',
    PLATFORM_USER_UPDATED: 'Platform User Updated',
    SESSION_REVOKED: 'Session Revoked',
    USER_SESSIONS_REVOKED: 'All User Sessions Revoked',
    ACCOUNT_UNLOCKED: 'Account Unlocked',
    CROSS_TENANT_ACCESS_DENIED: 'Cross-Tenant Access Blocked',
    SUPER_ADMIN_CLAIMED: 'Super Admin Initialized',
    SUPPORT_TICKET_UPDATED: 'Support Ticket Updated',
  };
  return (
    map[action] ||
    action
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function classifyActivity(action: string): ActivityFilter {
  if (action.includes('RESTAURANT')) return 'RESTAURANTS';
  if (action.includes('OWNER') || action.includes('PLATFORM_USER') || action.includes('ADMIN_PROFILE')) return 'ACCOUNTS';
  if (action.includes('SUBSCRIPTION') || action.includes('PLAN') || action.includes('TRANSACTION')) return 'BILLING';
  if (
    action.includes('SESSION') ||
    action.includes('UNLOCK') ||
    action.includes('MFA') ||
    action.includes('PW') ||
    action.includes('CROSS_TENANT') ||
    action.includes('SUPER_ADMIN_CLAIMED') ||
    action.includes('CONFIG')
  ) {
    return 'SECURITY';
  }
  return 'RESTAURANTS';
}

export function AdminOverviewTab({
  overview,
  systemHealth,
  securitySnapshot,
  range,
  customStart,
  customEnd,
  onCustomDatesChange,
  onRangeChange,
  onRefresh,
  refreshing,
  lastRefreshedAt,
  onSelectTab,
  onInspectRestaurant,
  onOpenWizard,
  onOpenAddOwner,
}: {
  overview: AdminOverviewPayload;
  systemHealth: SystemHealthPayload | null;
  securitySnapshot: SecuritySnapshotPayload | null;
  range: string;
  customStart: string;
  customEnd: string;
  onCustomDatesChange: (start: string, end: string) => void;
  onRangeChange: (r: string) => void;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  lastRefreshedAt: string | null;
  onSelectTab: (tab: AdminModuleId) => void;
  onInspectRestaurant: (restaurantId: string) => void;
  onOpenWizard: () => void;
  onOpenAddOwner: () => void;
}) {
  const { kpis, charts, recentActivities, restaurants, tickets } = overview;

  // Portfolio Table Interactive State
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatus, setTableStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'TRIAL'>('ALL');
  const [tableSort, setTableSort] = useState<'created_at' | 'name' | 'last_active_at'>('created_at');
  const [tablePage, setTablePage] = useState(1);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('ALL');

  const restDelta = calcDelta(kpis.periodComparisons.newRestaurants.current, kpis.periodComparisons.newRestaurants.previous);
  const ordDelta = calcDelta(kpis.periodComparisons.orders.current, kpis.periodComparisons.orders.previous);
  const revDelta = calcDelta(
    kpis.periodComparisons.subscriptionRevenuePaise.current,
    kpis.periodComparisons.subscriptionRevenuePaise.previous
  );

  // Health strip mapped strictly to real /api/admin/system-health services
  const healthMap = useMemo(() => {
    const services = systemHealth?.services || [];
    const findSvc = (prefix: string) => services.find((s) => s.name.toLowerCase().includes(prefix));
    return [
      { key: 'api', label: 'API', svc: findSvc('api') },
      { key: 'db', label: 'Database', svc: findSvc('database') },
      { key: 'auth', label: 'Authentication', svc: findSvc('authentication') },
      { key: 'realtime', label: 'Real-time Services', svc: findSvc('socket') },
      { key: 'gateway', label: 'Payment Gateway', svc: findSvc('payment') },
    ];
  }, [systemHealth]);

  // Portfolio metrics & counts
  const pendingInactiveCount = kpis.inactiveRestaurants;
  const pctOf = (n: number) => (kpis.totalRestaurants > 0 ? Math.round((n / kpis.totalRestaurants) * 100) : 0);

  // Filtered & paginated portfolio rows
  const filteredPortfolio = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return restaurants
      .filter((r) => {
        const matchesQ =
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.slug.toLowerCase().includes(q) ||
          (r.owner_name || '').toLowerCase().includes(q) ||
          (r.owner_email || '').toLowerCase().includes(q);
        const matchesStatus =
          tableStatus === 'ALL' ||
          (tableStatus === 'INACTIVE' && (r.operational_state === 'INACTIVE' || r.status === 'PENDING_VERIFICATION')) ||
          (tableStatus === 'ACTIVE' && r.status === 'ACTIVE' && r.operational_state !== 'INACTIVE') ||
          r.status === tableStatus;
        return matchesQ && matchesStatus;
      })
      .sort((a, b) => {
        if (tableSort === 'name') return a.name.localeCompare(b.name);
        if (tableSort === 'last_active_at') {
          return String(b.last_active_at || '').localeCompare(String(a.last_active_at || ''));
        }
        return String(b.created_at).localeCompare(String(a.created_at));
      });
  }, [restaurants, tableSearch, tableStatus, tableSort]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filteredPortfolio.length / pageSize));
  const safePage = Math.min(tablePage, totalPages);
  const visiblePortfolio = filteredPortfolio.slice((safePage - 1) * pageSize, safePage * pageSize);

  // Real Onboarding workflow state counts (never treating unactivated owner as fully provisioned)
  const onboardingMetrics = useMemo(() => {
    const cutoff30 = Date.now() - 30 * 86_400_000;
    const recentRestaurants = restaurants.filter((r) => {
      const ts = new Date(r.created_at.replace(' ', 'T') + 'Z').getTime();
      return !Number.isNaN(ts) && ts >= cutoff30;
    });
    const awaitingActivation = restaurants.filter((r) => r.owner_id && (!r.owner_activated || r.owner_status === 'INVITED'));
    const incompleteProvisioning = restaurants.filter(
      (r) => !r.owner_id || !r.subscription_id || !r.owner_activated || r.status === 'PENDING_VERIFICATION'
    );
    const recentlyActivated = restaurants.filter(
      (r) => r.status === 'ACTIVE' && r.owner_activated === 1 && r.owner_status === 'ACTIVE'
    );
    return {
      recentCount: recentRestaurants.length,
      awaitingActivationCount: awaitingActivation.length,
      incompleteCount: incompleteProvisioning.length,
      recentlyActivatedCount: recentlyActivated.length,
    };
  }, [restaurants]);

  // Activity filtering (skip claim/login clutter in business "All Activity", keep visible in "Security")
  const filteredActivities = useMemo(() => {
    return recentActivities.filter((act) => {
      const cat = classifyActivity(act.action);
      if (activityFilter === 'ALL') {
        return act.action !== 'SUPER_ADMIN_CLAIMED';
      }
      return cat === activityFilter;
    });
  }, [recentActivities, activityFilter]);

  const totalPlanSubs = charts.planDistribution.reduce((sum, p) => sum + p.value, 0);
  const collectedTotalPaise = kpis.collectedRevenueTotalPaise ?? 0;
  const pendingPaymentsPaise = kpis.pendingPaymentsPaise ?? 0;
  const failedPaymentsPaise = kpis.failedPaymentsPaise ?? 0;

  const orderSummary = kpis.orderBreakdown || {
    total: kpis.periodComparisons.orders.current,
    qr: 0,
    pos: 0,
    completed: 0,
    cancelled: 0,
  };

  // Support snapshot stats
  const openTickets = tickets.filter((t) => t.status === 'OPEN').length;
  const inProgressTickets = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
  const highPriorityTickets = tickets.filter((t) => t.priority === 'HIGH' && t.status !== 'RESOLVED').length;
  const resolvedToday = kpis.resolvedTodayTickets ?? 0;

  const mfaPercent =
    securitySnapshot && securitySnapshot.mfaAdoption.total > 0
      ? Math.round((securitySnapshot.mfaAdoption.enabled / securitySnapshot.mfaAdoption.total) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* =================================================================== */}
      {/* A. PAGE HEADER & CONSISTENT TIME RANGE CONTROLS                     */}
      {/* =================================================================== */}
      <section className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-5 border-b border-[#4E2F23]">
        <div className="space-y-2">
          <h1 className="font-editorial text-2xl sm:text-3xl font-normal text-[#F6EFE4] tracking-tight text-balance">
            Platform Command Center
          </h1>
          <p className="text-sm text-[#D8C7B4] max-w-2xl">
            Your central view of restaurant growth, subscription performance, platform operations and security.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#D8C7B4] pt-1">
            <span>{new Date().toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {lastRefreshedAt ? `Last refreshed ${new Date(lastRefreshedAt).toLocaleTimeString()}` : 'Refreshing telemetry'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={refreshing ? 'text-[#F59E0B] font-medium' : 'text-[#22C55E] font-medium'}>
              {refreshing ? 'Syncing data...' : 'Synced with database'}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-[#F4D08A] hover:text-[#F6EFE4] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex flex-col items-start xl:items-end gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#2B1710] border border-[#4E2F23]">
            {[
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: '90d', label: '90 Days' },
              { id: '12m', label: '12 Months' },
              { id: 'custom', label: 'Custom Range' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onRangeChange(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === item.id
                    ? 'bg-[#B4532A] text-white'
                    : 'text-[#D8C7B4] hover:text-[#F6EFE4]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomDatesChange(e.target.value, customEnd)}
                className="px-2.5 py-1.5 rounded-lg bg-[#2B1710] border border-[#4E2F23] text-[#F6EFE4] font-mono text-xs"
              />
              <span className="text-[#D8C7B4]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomDatesChange(customStart, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#2B1710] border border-[#4E2F23] text-[#F6EFE4] font-mono text-xs"
              />
            </div>
          )}
        </div>
      </section>

      {/* =================================================================== */}
      {/* B. PLATFORM HEALTH STRIP (Real /api/admin/system-health checks)      */}
      {/* =================================================================== */}
      <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {healthMap.map((item) => {
              const st = item.svc?.status || 'UNKNOWN';
              const tone =
                st === 'OPERATIONAL'
                  ? 'text-[#22C55E]'
                  : st === 'SANDBOX_MODE' || st === 'NOT_CONFIGURED'
                    ? 'text-[#F59E0B]'
                    : st === 'DEGRADED'
                      ? 'text-[#EF4444]'
                      : 'text-[#D8C7B4]';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectTab('system-health')}
                  className="text-left inline-flex items-center gap-2 text-xs hover:opacity-85 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5 text-[#F4D08A] shrink-0" />
                  <span className="font-semibold text-[#F6EFE4]">{item.label}:</span>
                  <span className={`font-medium ${tone}`}>
                    {systemHealth ? st.replace(/_/g, ' ') : 'Checking...'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#D8C7B4]">
            {systemHealth?.checkedAt
              ? `Verified ${new Date(systemHealth.checkedAt).toLocaleTimeString()}`
              : 'Awaiting health check'}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* C. PRIMARY BUSINESS METRICS (6 Prioritized Cards)                   */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Total Restaurants */}
        <button
          type="button"
          onClick={() => onSelectTab('restaurants')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Total Restaurants</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#F6EFE4] mt-2">
                {kpis.totalRestaurants}
              </div>
            </div>
            <Building2 className="w-4 h-4 text-[#F4D08A] shrink-0" />
          </div>
          {charts.restaurantTrend.length > 1 && (
            <div className="h-10 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.restaurantTrend}>
                  <Bar dataKey="count" fill="#B4532A" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>
              Active: <strong className="text-[#F6EFE4] font-mono tabular-nums">{kpis.activeRestaurants}</strong> · {restDelta.label}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>

        {/* 2. Active Restaurants */}
        <button
          type="button"
          onClick={() => onSelectTab('restaurants')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Active Restaurants</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#22C55E] mt-2">
                {kpis.activeRestaurants}
              </div>
            </div>
            <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
          </div>
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>
              <strong className="text-[#F6EFE4] font-mono tabular-nums">{pctOf(kpis.activeRestaurants)}%</strong> of total restaurant portfolio
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>

        {/* 3. Monthly Recurring Revenue (MRR) */}
        <button
          type="button"
          onClick={() => onSelectTab('revenue')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Monthly Recurring Revenue (MRR)</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#E6B15C] mt-2">
                {formatPaise(kpis.mrrPaise)}
              </div>
            </div>
            <IndianRupee className="w-4 h-4 text-[#E6B15C] shrink-0" />
          </div>
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>
              Contracted recurring value · Collected: <strong className="text-[#F6EFE4] font-mono tabular-nums">{formatPaise(collectedTotalPaise)}</strong>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>

        {/* 4. Active Subscriptions */}
        <button
          type="button"
          onClick={() => onSelectTab('subscriptions')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Active Subscriptions</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#F6EFE4] mt-2">
                {kpis.activeSubscriptions}
              </div>
            </div>
            <CreditCard className="w-4 h-4 text-[#F4D08A] shrink-0" />
          </div>
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>
              Trial subscriptions: <strong className="text-[#F59E0B] font-mono tabular-nums">{kpis.trialSubscriptions}</strong> · Expired: {kpis.expiredSubscriptions}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>

        {/* 5. Total Platform Orders */}
        <button
          type="button"
          onClick={() => onSelectTab('analytics')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Total Platform Orders</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#E6B15C] mt-2">
                {kpis.totalOrders}
              </div>
            </div>
            <ShoppingBag className="w-4 h-4 text-[#E6B15C] shrink-0" />
          </div>
          {charts.orderTrend.length > 1 && (
            <div className="h-10 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.orderTrend}>
                  <Area type="monotone" dataKey="orders" stroke="#E6B15C" fill="#E6B15C" fillOpacity={0.18} strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>{ordDelta.label}</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>

        {/* 6. Platform Customers */}
        <button
          type="button"
          onClick={() => onSelectTab('analytics')}
          className="group text-left rounded-xl bg-[#2B1710] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D8C7B4]">Platform Customers</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-[#F6EFE4] mt-2">
                {kpis.totalCustomers}
              </div>
            </div>
            <Users className="w-4 h-4 text-[#22C55E] shrink-0" />
          </div>
          <div className="flex items-center justify-between text-xs text-[#D8C7B4] border-t border-[#4E2F23] pt-3">
            <span>Unique customer profiles registered across restaurants.</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 text-[#F4D08A]" />
          </div>
        </button>
      </section>

      {/* =================================================================== */}
      {/* D. RESTAURANT OPERATIONS SNAPSHOT — RESTAURANT PORTFOLIO            */}
      {/* =================================================================== */}
      <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#F6EFE4]">Restaurant Portfolio</h2>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Tenant operational status breakdown, linked owners, and direct workspace actions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('restaurants')}
            className="text-xs font-semibold text-[#F4D08A] hover:text-[#F6EFE4] cursor-pointer"
          >
            View All Restaurants →
          </button>
        </div>

        {/* Horizontal Segmented Status Bar */}
        <div className="space-y-3">
          <div className="h-2.5 w-full rounded-full bg-[#3A2118] overflow-hidden flex">
            {kpis.totalRestaurants > 0 && (
              <>
                <div
                  className="bg-[#22C55E] h-full"
                  style={{ width: `${pctOf(kpis.activeRestaurants)}%` }}
                  title={`Active: ${kpis.activeRestaurants}`}
                />
                <div
                  className="bg-[#F59E0B] h-full"
                  style={{ width: `${pctOf(pendingInactiveCount)}%` }}
                  title={`Inactive & Pending: ${pendingInactiveCount}`}
                />
                <div
                  className="bg-[#EF4444] h-full"
                  style={{ width: `${pctOf(kpis.suspendedRestaurants)}%` }}
                  title={`Suspended: ${kpis.suspendedRestaurants}`}
                />
              </>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {[
              {
                label: 'Active',
                desc: 'Live operational tenants',
                count: kpis.activeRestaurants,
                pct: pctOf(kpis.activeRestaurants),
                color: 'text-[#22C55E]',
              },
              {
                label: 'Inactive & Pending',
                desc: 'Restaurants awaiting activation or currently inactive.',
                count: pendingInactiveCount,
                pct: pctOf(pendingInactiveCount),
                color: 'text-[#F59E0B]',
              },
              {
                label: 'Suspended',
                desc: 'Restricted by Super Admin compliance hold',
                count: kpis.suspendedRestaurants,
                pct: pctOf(kpis.suspendedRestaurants),
                color: 'text-[#EF4444]',
              },
              {
                label: 'Total Restaurants',
                desc: 'All registered tenant workspaces',
                count: kpis.totalRestaurants,
                pct: kpis.totalRestaurants > 0 ? 100 : 0,
                color: 'text-[#F6EFE4]',
              },
            ].map((item) => (
              <div key={item.label} className="py-2 pr-3 odd:border-r lg:border-r lg:last:border-r-0 border-[#4E2F23]/70">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F6EFE4]">{item.label}</span>
                  <span className={`text-sm font-bold font-mono tabular-nums ${item.color}`}>
                    {item.count} <span className="text-[11px] font-normal text-[#D8C7B4]">({item.pct}%)</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#D8C7B4] mt-0.5 line-clamp-1">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Portfolio Table Filters */}
        {restaurants.length === 0 ? (
          <div className="py-12 text-center border-t border-[#4E2F23] space-y-3">
            <Building2 className="w-8 h-8 text-[#F4D08A] mx-auto" />
            <div className="text-sm font-bold text-[#F6EFE4]">Your restaurant portfolio starts here.</div>
            <p className="text-xs text-[#D8C7B4] max-w-md mx-auto">
              Add your first restaurant and provision its Owner account.
            </p>
            <button
              type="button"
              onClick={onOpenWizard}
              className="px-4 py-2 rounded-lg bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Restaurant
            </button>
          </div>
        ) : (
          <div className="space-y-3 border-t border-[#4E2F23] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#D8C7B4] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setTablePage(1);
                  }}
                  placeholder="Filter portfolio..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4] focus:border-[#B4532A] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'ACTIVE', 'TRIAL', 'INACTIVE', 'SUSPENDED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setTableStatus(st);
                      setTablePage(1);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      tableStatus === st
                        ? 'bg-[#B4532A] text-white'
                        : 'bg-[#1C0E09] text-[#D8C7B4] hover:text-white border border-[#4E2F23]'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                ))}
                <select
                  value={tableSort}
                  onChange={(e) => setTableSort(e.target.value as typeof tableSort)}
                  className="px-2.5 py-1 rounded-md bg-[#1C0E09] border border-[#4E2F23] text-[11px] text-[#F6EFE4]"
                >
                  <option value="created_at">Newest First</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="last_active_at">Recently Active</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#D8C7B4] border-b border-[#4E2F23]">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Restaurant</th>
                    <th className="py-2.5 pr-4 font-semibold">Owner</th>
                    <th className="py-2.5 pr-4 font-semibold">Plan</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Last Active</th>
                    <th className="py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#4E2F23]/60">
                  {visiblePortfolio.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#D8C7B4]">
                        No restaurants match your current filter.
                      </td>
                    </tr>
                  ) : (
                    visiblePortfolio.map((r) => (
                      <tr key={r.id} className="hover:bg-[#3A2118]/60">
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-[#F6EFE4]">{r.name}</div>
                          <div className="text-[11px] text-[#D8C7B4]">
                            {r.city || 'Location pending'} · {r.slug}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <div className="text-[#F6EFE4]">{r.owner_name || 'Unassigned'}</div>
                          <div className="text-[11px] text-[#D8C7B4]">{r.owner_email || 'No owner provisioned'}</div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="font-mono font-semibold text-[#E6B15C]">{r.plan_code || 'NONE'}</span>
                          <span className="block text-[11px] text-[#D8C7B4]">{r.sub_status || 'Unassigned'}</span>
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusBadge value={r.operational_state === 'INACTIVE' ? 'INACTIVE' : r.status} />
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[11px] text-[#D8C7B4]">
                          {r.last_active_at || r.created_at}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => onInspectRestaurant(r.id)}
                            className="text-[#F4D08A] hover:text-white font-semibold cursor-pointer"
                          >
                            View Restaurant
                          </button>
                          <span className="text-[#4E2F23]">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectTab('owners')}
                            className="text-[#D8C7B4] hover:text-white cursor-pointer"
                          >
                            View Owner
                          </button>
                          <span className="text-[#4E2F23]">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectTab('subscriptions')}
                            className="text-[#E6B15C] hover:underline cursor-pointer"
                          >
                            Manage Subscription
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-[#D8C7B4]">
                <span>
                  Page {safePage} of {totalPages} ({filteredPortfolio.length} restaurants)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* E. RESTAURANT ONBOARDING & F. SUBSCRIPTION OVERVIEW                 */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* E. Restaurant Onboarding */}
        <section className="xl:col-span-7 rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#F6EFE4]">Restaurant Onboarding</h2>
                <p className="text-xs text-[#D8C7B4] mt-0.5">
                  Bring new restaurants onto SANJU and provision their owner accounts securely.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="px-4 py-2 rounded-lg bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New Restaurant
                </button>
                <button
                  type="button"
                  onClick={onOpenAddOwner}
                  className="px-4 py-2 rounded-lg bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A] text-[#F6EFE4] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#E6B15C]" /> Create Owner Account
                </button>
              </div>
            </div>

            {/* 4-Step Progress Flow */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {[
                { step: '01', title: 'Restaurant Details', sub: 'Legal & FSSAI profile' },
                { step: '02', title: 'Owner Account', sub: 'One-time invite token' },
                { step: '03', title: 'Subscription Setup', sub: 'Plan & billing cycle' },
                { step: '04', title: 'Activation', sub: 'Owner password & MFA' },
              ].map((s) => (
                <div key={s.step} className="rounded-lg bg-[#1C0E09] border border-[#4E2F23] p-3">
                  <div className="text-[11px] font-mono text-[#F4D08A] font-semibold">{s.step}</div>
                  <div className="text-xs font-bold text-[#F6EFE4] mt-1">{s.title}</div>
                  <div className="text-[11px] text-[#D8C7B4] mt-0.5">{s.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Workflow State Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#4E2F23] pt-4">
            <div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-[#F6EFE4]">
                {onboardingMetrics.recentCount}
              </div>
              <div className="text-[11px] text-[#D8C7B4] mt-0.5">Created last 30 days</div>
            </div>
            <div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-[#F59E0B]">
                {onboardingMetrics.awaitingActivationCount}
              </div>
              <div className="text-[11px] text-[#D8C7B4] mt-0.5">Owners awaiting activation</div>
            </div>
            <div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-[#F4D08A]">
                {onboardingMetrics.incompleteCount}
              </div>
              <div className="text-[11px] text-[#D8C7B4] mt-0.5">Incomplete provisioning</div>
            </div>
            <div>
              <div className="text-xl font-extrabold font-mono tabular-nums text-[#22C55E]">
                {onboardingMetrics.recentlyActivatedCount}
              </div>
              <div className="text-[11px] text-[#D8C7B4] mt-0.5">Fully activated tenants</div>
            </div>
          </div>
        </section>

        {/* F. Subscription Overview */}
        <section className="xl:col-span-5 rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F6EFE4]">Subscription Overview</h2>
              <p className="text-xs text-[#D8C7B4] mt-0.5">
                Billing plan lifecycle separated from restaurant operational status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('subscriptions')}
              className="text-xs font-semibold text-[#F4D08A] hover:text-white whitespace-nowrap cursor-pointer"
            >
              Manage Subscriptions →
            </button>
          </div>

          {/* 4 Compact Subscription Metrics */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-[#1C0E09] border border-[#4E2F23] p-3">
              <div className="text-[#D8C7B4]">Active Subscriptions</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#22C55E] mt-0.5">
                {kpis.activeSubscriptions}
              </div>
            </div>
            <div className="rounded-lg bg-[#1C0E09] border border-[#4E2F23] p-3">
              <div className="text-[#D8C7B4]">Trial Subscriptions</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#F59E0B] mt-0.5">
                {kpis.trialSubscriptions}
              </div>
            </div>
            <div className="rounded-lg bg-[#1C0E09] border border-[#4E2F23] p-3">
              <div className="text-[#D8C7B4]">Expiring Within 7d</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#F6EFE4] mt-0.5">
                {kpis.expiringSoonSubscriptions ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-[#1C0E09] border border-[#4E2F23] p-3" title="Expired & Cancelled — Subscriptions that have ended or were cancelled.">
              <div className="text-[#D8C7B4]">Expired & Cancelled</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#EF4444] mt-0.5">
                {kpis.expiredSubscriptions}
              </div>
            </div>
          </div>

          {/* Plan Distribution Donut + Legend */}
          {charts.planDistribution.length === 0 ? (
            <div className="h-36 flex items-center justify-center rounded-lg bg-[#1C0E09] border border-dashed border-[#4E2F23] text-xs text-[#D8C7B4]">
              No database subscriptions assigned yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.planDistribution}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={64}
                      paddingAngle={3}
                    >
                      {charts.planDistribution.map((_, idx) => (
                        <Cell key={idx} fill={PLAN_COLORS[idx % PLAN_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1C0E09', borderColor: '#4E2F23', borderRadius: 8, fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {charts.planDistribution.map((plan, idx) => {
                  const share = totalPlanSubs > 0 ? Math.round((plan.value / totalPlanSubs) * 100) : 0;
                  return (
                    <div key={plan.name} className="flex items-center justify-between text-xs gap-2">
                      <span className="flex items-center gap-2 text-[#F6EFE4] truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: PLAN_COLORS[idx % PLAN_COLORS.length] }}
                        />
                        <span className="truncate">{plan.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#D8C7B4] shrink-0">
                        <strong className="text-[#F6EFE4]">{plan.value}</strong> ({share}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* =================================================================== */}
      {/* G. REVENUE PERFORMANCE (Contracted vs Collected Distinction)        */}
      {/* =================================================================== */}
      <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#F6EFE4]">Revenue Performance</h2>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Track verified subscription billing and recurring revenue across SANJU. Contracted MRR/ARR is tracked separately from settled cash transactions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('revenue')}
            className="px-3.5 py-2 rounded-lg bg-[#3A2118] border border-[#4E2F23] hover:border-[#E6B15C] text-xs font-semibold text-[#F6EFE4] whitespace-nowrap cursor-pointer"
          >
            Open Revenue & Billing →
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 border-y border-[#4E2F23] py-4">
          <div>
            <div className="text-[11px] text-[#D8C7B4]">Monthly Recurring Revenue (MRR)</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#E6B15C] mt-1">
              {formatPaise(kpis.mrrPaise)}
            </div>
            <div className="text-[11px] text-[#D8C7B4]">Contracted active plans</div>
          </div>
          <div>
            <div className="text-[11px] text-[#D8C7B4]">Annualized Recurring Revenue (ARR)</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#F4D08A] mt-1">
              {formatPaise(kpis.arrPaise)}
            </div>
            <div className="text-[11px] text-[#D8C7B4]">12-month recurring run rate</div>
          </div>
          <div>
            <div className="text-[11px] text-[#D8C7B4]">Revenue Actually Collected</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#22C55E] mt-1">
              {formatPaise(collectedTotalPaise)}
            </div>
            <div className="text-[11px] text-[#D8C7B4]">
              Period settled: {formatPaise(kpis.periodComparisons.subscriptionRevenuePaise.current)} ({revDelta.label})
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#D8C7B4]">Pending Payments</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#F59E0B] mt-1">
              {formatPaise(pendingPaymentsPaise)}
            </div>
            <div className="text-[11px] text-[#D8C7B4]">Awaiting gateway settlement</div>
          </div>
          <div>
            <div className="text-[11px] text-[#D8C7B4]">Failed Payments</div>
            <div className="text-xl font-extrabold font-mono tabular-nums text-[#EF4444] mt-1">
              {formatPaise(failedPaymentsPaise)}
            </div>
            <div className="text-[11px] text-[#D8C7B4]">Declined or lapsed charges</div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-[#F6EFE4]">Monthly Subscription Revenue (Verified Cash Collected)</h3>
            <span className="text-[11px] font-mono text-[#D8C7B4]">
              Range: {range === '12m' ? '12 Months' : range === 'custom' ? 'Custom' : range.toUpperCase()}
            </span>
          </div>
          {charts.revenueTrend.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center rounded-lg bg-[#1C0E09] border border-dashed border-[#4E2F23] text-center px-6 space-y-1.5">
              <div className="text-xs font-semibold text-[#F6EFE4]">
                No verified subscription payments in this period.
              </div>
              <p className="text-[11px] text-[#D8C7B4] max-w-md">
                Successful payments will appear here once confirmed by the billing provider.
              </p>
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={charts.revenueTrend.map((d) => ({
                    period: d.period,
                    amount: Math.round(d.amount_paise / 100),
                  }))}
                >
                  <CartesianGrid stroke="#4E2F23" strokeDasharray="3 3" />
                  <XAxis dataKey="period" stroke="#D8C7B4" fontSize={11} />
                  <YAxis stroke="#D8C7B4" fontSize={11} />
                  <Tooltip
                    formatter={(val) => [`₹${Number(val).toLocaleString()}`, 'Collected']}
                    contentStyle={{ backgroundColor: '#1C0E09', borderColor: '#4E2F23', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#E6B15C" fill="#E6B15C" fillOpacity={0.18} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* =================================================================== */}
      {/* H. PLATFORM GROWTH ANALYTICS (2-COLUMN SECTION)                     */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Restaurant Onboarding Trend */}
        <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F6EFE4]">Restaurant Onboarding Trend</h2>
              <p className="text-xs text-[#D8C7B4] mt-0.5">New, activated, and suspended tenants in selected window</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('analytics')}
              className="text-xs font-semibold text-[#F4D08A] hover:text-white cursor-pointer"
            >
              Global Analytics →
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs border-b border-[#4E2F23] pb-3">
            <div>
              <span className="text-[#D8C7B4]">New in Period:</span>{' '}
              <strong className="font-mono tabular-nums text-[#F6EFE4]">{kpis.periodComparisons.newRestaurants.current}</strong>
            </div>
            <div>
              <span className="text-[#D8C7B4]">Active Total:</span>{' '}
              <strong className="font-mono tabular-nums text-[#22C55E]">{kpis.activeRestaurants}</strong>
            </div>
            <div>
              <span className="text-[#D8C7B4]">Suspended:</span>{' '}
              <strong className="font-mono tabular-nums text-[#EF4444]">{kpis.suspendedRestaurants}</strong>
            </div>
          </div>

          {charts.restaurantTrend.length === 0 ? (
            <div className="h-52 flex items-center justify-center rounded-lg bg-[#1C0E09] border border-dashed border-[#4E2F23] text-xs text-[#D8C7B4]">
              No new restaurant onboarding events in this date window.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.restaurantTrend}>
                  <CartesianGrid stroke="#4E2F23" strokeDasharray="3 3" />
                  <XAxis dataKey="period" stroke="#D8C7B4" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#D8C7B4" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1C0E09', borderColor: '#4E2F23', borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" name="New Restaurants" fill="#B4532A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Right: Platform Order Activity */}
        <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F6EFE4]">Platform Order Activity</h2>
              <p className="text-xs text-[#D8C7B4] mt-0.5">Order volume by channel and fulfillment completion</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('analytics')}
              className="text-xs font-semibold text-[#F4D08A] hover:text-white cursor-pointer"
            >
              View Breakdown →
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs border-b border-[#4E2F23] pb-3">
            <div>
              <div className="text-[11px] text-[#D8C7B4]">Period Total</div>
              <div className="font-mono tabular-nums font-bold text-[#F6EFE4]">{orderSummary.total}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8C7B4]">QR Orders</div>
              <div className="font-mono tabular-nums font-bold text-[#F4D08A]">{orderSummary.qr}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8C7B4]">POS Orders</div>
              <div className="font-mono tabular-nums font-bold text-[#E6B15C]">{orderSummary.pos}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8C7B4]">Completed</div>
              <div className="font-mono tabular-nums font-bold text-[#22C55E]">{orderSummary.completed}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8C7B4]">Cancelled</div>
              <div className="font-mono tabular-nums font-bold text-[#EF4444]">{orderSummary.cancelled}</div>
            </div>
          </div>

          {charts.orderTrend.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center rounded-lg bg-[#1C0E09] border border-dashed border-[#4E2F23] text-center px-6 space-y-1.5">
              <div className="text-xs font-semibold text-[#F6EFE4]">No orders recorded in this period.</div>
              <p className="text-[11px] text-[#D8C7B4] max-w-md">
                Platform order activity will appear as connected restaurants start processing orders.
              </p>
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.orderTrend}>
                  <CartesianGrid stroke="#4E2F23" strokeDasharray="3 3" />
                  <XAxis dataKey="period" stroke="#D8C7B4" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#D8C7B4" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1C0E09', borderColor: '#4E2F23', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="orders" name="Orders" stroke="#E6B15C" fill="#E6B15C" fillOpacity={0.18} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* =================================================================== */}
      {/* I. RECENT PLATFORM ACTIVITY & J. QUICK ACTIONS                      */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F6EFE4]">Recent Platform Activity</h2>
              <p className="text-xs text-[#D8C7B4] mt-0.5">
                Important administrative and operational events across SANJU.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('audit-logs')}
              className="text-xs font-semibold text-[#F4D08A] hover:text-white cursor-pointer"
            >
              View All Audit Logs →
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'All Activity' },
                { id: 'RESTAURANTS', label: 'Restaurants' },
                { id: 'ACCOUNTS', label: 'Accounts' },
                { id: 'BILLING', label: 'Billing' },
                { id: 'SECURITY', label: 'Security' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActivityFilter(f.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  activityFilter === f.id
                    ? 'bg-[#B4532A] text-white'
                    : 'bg-[#1C0E09] border border-[#4E2F23] text-[#D8C7B4] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredActivities.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#D8C7B4] border-t border-[#4E2F23]">
              No platform activity in this period.
            </div>
          ) : (
            <div className="divide-y divide-[#4E2F23]/70">
              {filteredActivities.slice(0, 8).map((act) => {
                const cat = classifyActivity(act.action);
                const CatIcon =
                  cat === 'RESTAURANTS'
                    ? Building2
                    : cat === 'ACCOUNTS'
                      ? UserCheck
                      : cat === 'BILLING'
                        ? CreditCard
                        : Shield;
                return (
                  <div key={act.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3 min-w-0">
                      <CatIcon className="w-4 h-4 text-[#F4D08A] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F6EFE4]">{formatActivityTitle(act.action)}</div>
                        <div className="text-[11px] text-[#D8C7B4] mt-0.5">
                          Actor: {act.actor_name || 'Super Admin'} · Target:{' '}
                          {act.restaurant_name || act.target_id || act.target_type}
                          {act.reason ? ` · ${act.reason}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <StatusBadge value={act.result === 'DENIED' || act.result === 'FAILED' ? 'FAILED' : 'ACTIVE'} />
                      <span className="text-[11px] font-mono tabular-nums text-[#D8C7B4]">{act.created_at}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* J. Quick Actions */}
        <section className="xl:col-span-4 rounded-xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#F6EFE4]">Quick Actions</h2>
            <p className="text-xs text-[#D8C7B4] mt-0.5">Direct administrative workflows</p>
          </div>
          <div className="space-y-2">
            {[
              {
                label: 'Add Restaurant',
                desc: 'Onboard a new restaurant & owner',
                icon: Plus,
                accent: 'text-[#E6B15C]',
                onClick: onOpenWizard,
              },
              {
                label: 'Create Owner Account',
                desc: 'Issue one-time activation invite',
                icon: UserPlus,
                accent: 'text-[#E6B15C]',
                onClick: onOpenAddOwner,
              },
              {
                label: 'Manage Subscriptions',
                desc: 'Plans, limits & billing cycles',
                icon: CreditCard,
                accent: 'text-[#F4D08A]',
                onClick: () => onSelectTab('subscriptions'),
              },
              {
                label: 'View Restaurants',
                desc: 'Inspect or moderate tenant workspaces',
                icon: Building2,
                accent: 'text-[#22C55E]',
                onClick: () => onSelectTab('restaurants'),
              },
              {
                label: 'Review Support Tickets',
                desc: 'Respond to owner escalations',
                icon: LifeBuoy,
                accent: 'text-[#F59E0B]',
                onClick: () => onSelectTab('support'),
              },
              {
                label: 'Open Security Center',
                desc: 'MFA adoption, lockouts & sessions',
                icon: Shield,
                accent: 'text-[#EF4444]',
                onClick: () => onSelectTab('security'),
              },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="w-full text-left px-3.5 py-2.5 rounded-lg bg-[#1C0E09] hover:bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A]/60 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${act.accent}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F6EFE4]">{act.label}</div>
                      <div className="text-[11px] text-[#D8C7B4] truncate">{act.desc}</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#D8C7B4] shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* =================================================================== */}
      {/* SECTION 5: SUPPORT, SECURITY & SUBSCRIPTION ATTENTION SNAPSHOTS     */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Support Snapshot */}
        <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F6EFE4]">Support Snapshot</h3>
              <LifeBuoy className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#D8C7B4]">Open Tickets:</span>{' '}
                <strong className="font-mono tabular-nums text-[#F59E0B]">{openTickets}</strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">High Priority:</span>{' '}
                <strong className="font-mono tabular-nums text-[#EF4444]">{highPriorityTickets}</strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">In Progress:</span>{' '}
                <strong className="font-mono tabular-nums text-[#F4D08A]">{inProgressTickets}</strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">Resolved Today:</span>{' '}
                <strong className="font-mono tabular-nums text-[#22C55E]">{resolvedToday}</strong>
              </div>
            </div>
            {tickets.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#D8C7B4]">
                <strong className="text-[#F6EFE4] block">You&apos;re all caught up.</strong>
                No support tickets need attention right now.
              </div>
            ) : (
              <div className="divide-y divide-[#4E2F23]/70">
                {tickets.slice(0, 3).map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F6EFE4] truncate">{t.subject}</div>
                      <div className="text-[11px] text-[#D8C7B4] truncate">{t.restaurant_name}</div>
                    </div>
                    <StatusBadge value={t.priority} />
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('support')}
            className="w-full py-2 rounded-lg bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A] text-xs font-semibold text-[#F6EFE4] cursor-pointer"
          >
            Open Support Center
          </button>
        </section>

        {/* Security Snapshot */}
        <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F6EFE4]">Security Snapshot</h3>
              <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#D8C7B4]">Failed Logins (24h):</span>{' '}
                <strong className="font-mono tabular-nums text-[#F59E0B]">
                  {securitySnapshot?.failedLogins24h ?? 0}
                </strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">Active Sessions:</span>{' '}
                <strong className="font-mono tabular-nums text-[#F6EFE4]">
                  {securitySnapshot?.activeSessions.length ?? 0}
                </strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">MFA Coverage:</span>{' '}
                <strong className="font-mono tabular-nums text-[#22C55E]">{mfaPercent}%</strong>
              </div>
              <div>
                <span className="text-[#D8C7B4]">Tenant Blocks:</span>{' '}
                <strong className="font-mono tabular-nums text-[#F4D08A]">
                  {securitySnapshot?.crossTenantBlocks ?? 0}
                </strong>
              </div>
            </div>
            {securitySnapshot && securitySnapshot.securityEvents.length > 0 ? (
              <div className="divide-y divide-[#4E2F23]/70">
                {securitySnapshot.securityEvents.slice(0, 3).map((ev) => (
                  <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-[#F6EFE4] truncate">{ev.event_type}</div>
                      <div className="text-[11px] text-[#D8C7B4] truncate">
                        {ev.email || ev.full_name || 'Platform event'}
                      </div>
                    </div>
                    <StatusBadge value={ev.severity} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#D8C7B4]">
                No anomalous security events recorded.
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('security')}
            className="w-full py-2 rounded-lg bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A] text-xs font-semibold text-[#F6EFE4] cursor-pointer"
          >
            Open Security Center
          </button>
        </section>

        {/* Subscription Attention */}
        <section className="rounded-xl bg-[#2B1710] border border-[#4E2F23] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F6EFE4]">Subscription Attention</h3>
              <AlertTriangle className="w-4 h-4 text-[#E6B15C]" />
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[#4E2F23]/70">
                <span className="text-[#D8C7B4]">Subscriptions Expiring Soon (7d)</span>
                <strong className="font-mono tabular-nums text-[#F6EFE4]">
                  {kpis.expiringSoonSubscriptions ?? 0}
                </strong>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#4E2F23]/70">
                <span className="text-[#D8C7B4]">Expired & Cancelled Subscriptions</span>
                <strong className="font-mono tabular-nums text-[#EF4444]">{kpis.expiredSubscriptions}</strong>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#4E2F23]/70">
                <span className="text-[#D8C7B4]">Owner Accounts Awaiting Activation</span>
                <strong className="font-mono tabular-nums text-[#F59E0B]">
                  {kpis.pendingOwnerActivations ?? onboardingMetrics.awaitingActivationCount}
                </strong>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#D8C7B4]">Failed / Past-Due Billing Charges</span>
                <strong className="font-mono tabular-nums text-[#EF4444]">
                  {formatPaise(failedPaymentsPaise)}
                </strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('subscriptions')}
            className="w-full py-2 rounded-lg bg-[#3A2118] border border-[#4E2F23] hover:border-[#B4532A] text-xs font-semibold text-[#F6EFE4] cursor-pointer"
          >
            Review Subscription Issues
          </button>
        </section>
      </div>
    </div>
  );
}
