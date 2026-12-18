import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  MessageSquare,
  Plus,
  ShoppingBag,
  Star,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { formatPaise, type UserProfile } from '../../types/sanju';
import { LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import type { AdminOverviewData, AdminTabId } from './adminTypes';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

const CHANNEL_FILTERS = [
  { id: 'ALL', label: 'All Channels' },
  { id: 'WEBSITE', label: 'Website' },
  { id: 'TAKEAWAY', label: 'Takeaway' },
  { id: 'DINE_IN', label: 'Dine-In' },
  { id: 'POS', label: 'POS Counter' },
] as const;

export function AdminOverviewView({
  user,
  overview,
  loading,
  channelFilter,
  onChannelFilterChange,
  onNavigateTab,
  canManageMenu,
  canManageOrders,
  canManageReservations,
}: {
  user: UserProfile;
  overview: AdminOverviewData | null;
  loading: boolean;
  channelFilter: string;
  onChannelFilterChange: (channel: string) => void;
  onNavigateTab: (tab: AdminTabId) => void;
  canManageMenu: boolean;
  canManageOrders: boolean;
  canManageReservations: boolean;
}) {
  const [dismissedTodos, setDismissedTodos] = useState<Record<string, boolean>>({});

  if (loading || !overview) {
    return <LuxuryLoadingSkeleton rows={6} />;
  }

  const firstName = (user.full_name || 'Admin').split(' ')[0];
  const st = overview.stats;
  const chartData =
    overview.dailySeries.length > 0
      ? overview.dailySeries.map((d) => ({
          day: d.day.slice(5),
          value: overview.revenueAuthorized
            ? Math.round(Number(d.revenuePaise || 0) / 100)
            : d.orders,
          orders: d.orders,
        }))
      : [
          { day: 'Day 1', value: 0, orders: 0 },
          { day: 'Today', value: 0, orders: 0 },
        ];

  const activeTodos = overview.todoItems.filter((t) => !dismissedTodos[t.id]);

  return (
    <div className="space-y-6">
      {/* Greeting & Channel Filter Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111] tracking-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-xs text-[#74785A] mt-1">
            Live operations across dining tables, kitchen service, and online guest orders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageOrders && (
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>Live Kanban</span>
            </button>
          )}
          {canManageReservations && (
            <button
              type="button"
              onClick={() => onNavigateTab('reservations')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer whitespace-nowrap shrink-0"
            >
              <CalendarDays className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>Reservations</span>
            </button>
          )}
          {canManageMenu && (
            <button
              type="button"
              onClick={() => onNavigateTab('menu')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>Menu Catalogue</span>
            </button>
          )}
        </div>
      </div>

      {/* Reference Channel Segmented Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E7E0D3] bg-white p-1">
          {CHANNEL_FILTERS.map((cf) => {
            const active = channelFilter === cf.id;
            return (
              <button
                key={cf.id}
                type="button"
                onClick={() => onChannelFilterChange(cf.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#111111] text-[#F8F5EF]'
                    : 'text-[#74785A] hover:text-[#111111] hover:bg-[#F8F5EF]'
                }`}
              >
                {cf.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[#74785A] tabular-nums">
          {st.onlineOrders} Online · {st.offlineOrders} Floor / POS
        </span>
      </div>

      {/* Asymmetric Bento KPI Mosaic (Reference 00:02–00:06 & 00:20–00:25) */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
          {/* Hero Double-Height Left Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('analytics')}
            className="xl:col-span-5 relative overflow-hidden rounded-2xl bg-[#1A2954] text-[#F8F5EF] p-6 text-left flex flex-col justify-between min-h-[280px] group cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
          >
            {/* Geometric Concentric Backdrop */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -bottom-16 h-64 w-64 text-white/7"
              viewBox="0 0 200 200"
              fill="none"
            >
              <circle cx="100" cy="100" r="90" stroke="currentColor" strokeWidth="18" />
              <circle cx="100" cy="100" r="56" stroke="currentColor" strokeWidth="18" />
            </svg>

            <div className="relative z-10 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#D9BD80]">
                  {overview.revenueAuthorized ? 'Total Revenue' : 'Total Orders'}
                </p>
                <p className="mt-2 font-luxury text-3xl sm:text-4xl text-white tabular-nums">
                  {overview.revenueAuthorized && st.totalRevenuePaise !== null
                    ? formatPaise(st.totalRevenuePaise)
                    : st.totalOrders.toLocaleString('en-IN')}
                </p>
                <p className="mt-1.5 text-xs text-white/75 tabular-nums">
                  {overview.revenueAuthorized && st.revenueChangePct !== null
                    ? `${st.revenueChangePct >= 0 ? '+' : ''}${st.revenueChangePct}% vs prior window · ${st.totalOrders} orders`
                    : `${st.ordersChangePct >= 0 ? '+' : ''}${st.ordersChangePct}% vs prior window · ${st.todayOrders} today`}
                </p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#D9BD80] group-hover:bg-[#C6A15B] group-hover:text-[#111111] transition-colors shrink-0">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>

            <div className="relative z-10 h-32 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="heroCurveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#D9BD80" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#D9BD80" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <RechartsTooltip
                    contentStyle={{
                      background: '#111111',
                      border: '1px solid rgba(198,161,91,0.35)',
                      borderRadius: '10px',
                      fontSize: '11px',
                      color: '#F8F5EF',
                    }}
                    formatter={(val: unknown) =>
                      overview.revenueAuthorized
                        ? [`₹${Number(val || 0).toLocaleString('en-IN')}`, 'Revenue']
                        : [`${Number(val || 0)}`, 'Orders']
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#D9BD80"
                    strokeWidth={2.5}
                    strokeDasharray="5 4"
                    fill="url(#heroCurveFill)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#F8F5EF', stroke: '#C6A15B', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </button>

          {/* Right 2x2 Expressive Geometric Bento Grid */}
          <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Card 2: Today's Volume / Revenue */}
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="relative overflow-hidden rounded-2xl bg-[#C6A15B] text-[#111111] p-5 text-left flex flex-col justify-between min-h-[132px] cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 h-full w-28 text-[#111111]/8"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <path d="M20 0 L45 0 L15 100 L-10 100 Z" fill="currentColor" />
                <path d="M60 0 L85 0 L55 100 L30 100 Z" fill="currentColor" />
              </svg>
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111111]/80">
                  {overview.revenueAuthorized ? "Today's Revenue" : "Today's Orders"}
                </span>
                <ShoppingBag className="h-4 w-4 text-[#111111]/70" />
              </div>
              <div className="relative z-10 mt-3">
                <p className="font-luxury text-2xl sm:text-3xl tabular-nums">
                  {overview.revenueAuthorized && st.todayRevenuePaise !== null
                    ? formatPaise(st.todayRevenuePaise)
                    : st.todayOrders}
                </p>
                <p className="mt-1 text-xs font-medium text-[#111111]/75 tabular-nums">
                  {st.todayOrders} orders today · {st.onlineOrders} online
                </p>
              </div>
            </button>

            {/* Card 3: Active Kitchen & Pending */}
            <button
              type="button"
              onClick={() => onNavigateTab('kitchen')}
              className="relative overflow-hidden rounded-2xl bg-[#B85D3B] text-[#F8F5EF] p-5 text-left flex flex-col justify-between min-h-[132px] cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute right-2 bottom-1 h-20 w-32 text-white/12"
                viewBox="0 0 120 60"
                fill="none"
              >
                <path
                  d="M0 40 Q 20 15, 40 35 T 80 30 T 120 20"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M0 54 Q 25 30, 50 48 T 100 42 T 120 35"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-xs font-medium text-white/85">Active Queue</span>
                <Clock className="h-4 w-4 text-white/80" />
              </div>
              <div className="relative z-10 mt-3">
                <p className="font-luxury text-2xl sm:text-3xl tabular-nums">{st.activeOrders}</p>
                <p className="mt-1 text-xs text-white/85 tabular-nums">
                  {st.pendingOrders} pending · {st.preparingOrders} cooking
                </p>
              </div>
            </button>

            {/* Card 4: Avg Prep & Completion */}
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="relative overflow-hidden rounded-2xl bg-[#5F6C50] text-[#F8F5EF] p-5 text-left flex flex-col justify-between min-h-[132px] cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute right-4 bottom-3 h-14 w-24 text-white/14"
                viewBox="0 0 90 50"
              >
                <rect x="0" y="24" width="12" height="26" rx="3" fill="currentColor" />
                <rect x="18" y="14" width="12" height="36" rx="3" fill="currentColor" />
                <rect x="36" y="20" width="12" height="30" rx="3" fill="currentColor" />
                <rect x="54" y="6" width="12" height="44" rx="3" fill="currentColor" />
                <rect x="72" y="18" width="12" height="32" rx="3" fill="currentColor" />
              </svg>
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-xs font-medium text-white/85">Fulfillment Speed</span>
                <CheckCircle2 className="h-4 w-4 text-white/80" />
              </div>
              <div className="relative z-10 mt-3">
                <p className="font-luxury text-2xl sm:text-3xl tabular-nums">
                  {st.avgPrepMinutes}m{' '}
                  <span className="text-base font-elegance-body font-medium text-white/80">
                    · {st.completionRate}%
                  </span>
                </p>
                <p className="mt-1 text-xs text-white/85 tabular-nums">
                  {st.completedOrders} completed · {st.cancelledOrders} cancelled
                </p>
              </div>
            </button>

            {/* Card 5: Reservations Today */}
            <button
              type="button"
              onClick={() => onNavigateTab('reservations')}
              className="relative overflow-hidden rounded-2xl bg-[#181816] text-[#F8F5EF] p-5 text-left flex flex-col justify-between min-h-[132px] cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute right-2 bottom-2 h-16 w-20 text-[#C6A15B]/16"
                viewBox="0 0 80 64"
                fill="none"
              >
                <path d="M10 32 L40 8 L70 32 L40 56 Z" stroke="currentColor" strokeWidth="3" />
                <path d="M26 32 L40 20 L54 32 L40 44 Z" stroke="currentColor" strokeWidth="2.5" />
              </svg>
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-xs font-medium text-[#D9BD80]">Table Reservations</span>
                <CalendarDays className="h-4 w-4 text-[#C6A15B]" />
              </div>
              <div className="relative z-10 mt-3">
                <p className="font-luxury text-2xl sm:text-3xl tabular-nums">
                  {st.activeReservations}
                </p>
                <p className="mt-1 text-xs text-white/75 tabular-nums">
                  {st.todayReservations} today · {st.pendingReservations} pending approval
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Bottom 3-Card Bento Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('customers')}
            className="relative overflow-hidden rounded-2xl bg-[#322B25] text-[#F8F5EF] p-5 text-left flex items-center justify-between gap-4 cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
          >
            <div>
              <p className="text-xs text-[#D9BD80]">Total Diners &amp; Repeat Rate</p>
              <p className="mt-1.5 font-luxury text-2xl tabular-nums">
                {st.totalCustomers}{' '}
                <span className="text-sm font-elegance-body text-white/75">
                  · {st.repeatRatePct}% repeat
                </span>
              </p>
              <p className="mt-1 text-xs text-white/70">Registered guests &amp; walk-in diners</p>
            </div>
            <Users className="h-7 w-7 text-[#C6A15B]/80 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('reviews')}
            className="relative overflow-hidden rounded-2xl bg-[#6B5F54] text-[#F8F5EF] p-5 text-left flex items-center justify-between gap-4 cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
          >
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 h-full w-24 text-white/8"
              viewBox="0 0 80 80"
            >
              <rect x="0" y="0" width="20" height="20" fill="currentColor" />
              <rect x="40" y="0" width="20" height="20" fill="currentColor" />
              <rect x="20" y="20" width="20" height="20" fill="currentColor" />
              <rect x="60" y="20" width="20" height="20" fill="currentColor" />
              <rect x="0" y="40" width="20" height="20" fill="currentColor" />
              <rect x="40" y="40" width="20" height="20" fill="currentColor" />
            </svg>
            <div className="relative z-10">
              <p className="text-xs text-white/80">Average Guest Rating</p>
              <p className="mt-1.5 font-luxury text-2xl tabular-nums flex items-center gap-1.5">
                <span>{st.avgRating || '5.0'}</span>
                <Star className="h-4 w-4 fill-[#D9BD80] text-[#D9BD80]" />
                <span className="text-sm font-elegance-body text-white/75">
                  ({st.reviewCount} reviews)
                </span>
              </p>
              <p className="mt-1 text-xs text-white/75">Verified dining &amp; delivery ratings</p>
            </div>
            <MessageSquare className="relative z-10 h-6 w-6 text-white/70 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('stock-alerts')}
            className="relative overflow-hidden rounded-2xl bg-white border border-[#E7E0D3] text-[#111111] p-5 text-left flex items-center justify-between gap-4 cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#C6A15B]"
          >
            <div>
              <p className="text-xs text-[#74785A]">Menu Availability &amp; Stock Alerts</p>
              <p className="mt-1.5 font-luxury text-2xl tabular-nums">
                {st.availableDishes}/{st.totalDishes} Live
              </p>
              <p className="mt-1 text-xs text-[#74785A] tabular-nums">
                {st.lowStockCount > 0
                  ? `${st.lowStockCount} dish or pantry alerts active`
                  : 'All dishes & pantry stock healthy'}
              </p>
            </div>
            <AlertTriangle
              className={`h-6 w-6 shrink-0 ${
                st.lowStockCount > 0 ? 'text-[#B85D3B]' : 'text-[#74785A]'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Lower 65 / 35 Content Split: Channel Performance + Popular Dishes (Left) & To Do Today (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Channel Performance Table */}
          <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E7E0D3]">
              <div>
                <h2 className="font-luxury text-lg text-[#111111]">Orders by Channel &amp; Source</h2>
                <p className="text-xs text-[#74785A]">
                  Real breakdown across online web checkout, floor POS, QR dining, and phone
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('analytics')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#9C7632] hover:text-[#111111] cursor-pointer whitespace-nowrap"
              >
                <span>Deep Analytics</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {overview.channelPerformance.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#74785A]">
                No orders recorded in this selected time window.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                    <tr>
                      <th className="px-5 py-2.5">Source Channel</th>
                      <th className="px-4 py-2.5 text-right">Orders</th>
                      <th className="px-4 py-2.5 text-right">Share</th>
                      <th className="px-4 py-2.5 text-right">Fulfilled</th>
                      <th className="px-5 py-2.5 text-right">
                        {overview.revenueAuthorized ? 'Revenue' : 'Avg. Prep'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E0D3]/65">
                    {overview.channelPerformance.map((row) => (
                      <tr key={row.channel} className="hover:bg-[#FAF8F4] transition-colors">
                        <td className="px-5 py-3 font-medium text-[#111111]">
                          <span className="inline-flex items-center gap-2">
                            <Globe className="h-3.5 w-3.5 text-[#C6A15B]" />
                            <span>{row.channel.replace(/_/g, ' ')}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111111]">
                          {row.orders}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#74785A]">
                          {row.sharePct}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#5F6C50]">
                          {row.fulfillmentPct}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                          {overview.revenueAuthorized && row.revenuePaise !== null
                            ? formatPaise(row.revenuePaise)
                            : `${st.avgPrepMinutes}m`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Popular Dishes Photo Strip (Reference 00:23–00:24) */}
          <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-luxury text-lg text-[#111111]">Featured &amp; Popular Dishes</h2>
                <p className="text-xs text-[#74785A]">
                  Highest-demand dishes across online orders and table service
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('menu')}
                className="text-xs font-medium text-[#9C7632] hover:text-[#111111] cursor-pointer whitespace-nowrap"
              >
                Full Catalogue →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {overview.popularDishes.slice(0, 4).map((dish) => (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => onNavigateTab('menu')}
                  className="group text-left rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] overflow-hidden hover:border-[#C6A15B] transition-colors cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full bg-[#EFE9DD] overflow-hidden relative">
                    {dish.imageUrl ? (
                      <img
                        src={dish.imageUrl}
                        alt={dish.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-[#C6A15B]">
                        <UtensilsCrossed className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-[#111111] truncate">{dish.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#74785A] tabular-nums truncate">
                      {formatPaise(dish.pricePaise)} · {dish.isAvailable ? 'In Stock' : 'Sold Out'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Operational To-Do Today Checklist */}
        <div className="lg:col-span-4 rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-luxury text-lg text-[#111111]">To do today</h2>
              <p className="text-xs text-[#74785A]">
                Real-time action queue synced from floor &amp; orders
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#9C7632] tabular-nums">
              {activeTodos.length} tasks
            </span>
          </div>

          {activeTodos.length === 0 ? (
            <div className="rounded-xl bg-[#FAF8F4] p-6 text-center space-y-2">
              <CheckCircle2 className="h-7 w-7 text-[#5F6C50] mx-auto" />
              <p className="text-xs font-semibold text-[#111111]">All caught up for service</p>
              <p className="text-[11px] text-[#74785A]">
                No pending order approvals, unassigned tables, or urgent stock alerts.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeTodos.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4]/70 p-3.5 space-y-2 hover:border-[#C6A15B]/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111111] leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#74785A] mt-0.5 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedTodos((p) => ({ ...p, [item.id]: true }))}
                      title="Dismiss task"
                      className="h-6 w-6 rounded-lg border border-[#E7E0D3] bg-white flex items-center justify-center text-[#74785A] hover:text-[#5F6C50] shrink-0 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-[11px] font-medium ${
                        item.urgency === 'high'
                          ? 'text-[#B85D3B]'
                          : item.urgency === 'medium'
                          ? 'text-[#9C7632]'
                          : 'text-[#74785A]'
                      }`}
                    >
                      {item.urgency === 'high'
                        ? 'Needs attention'
                        : item.urgency === 'medium'
                        ? 'Review soon'
                        : 'Ongoing service'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(item.targetTab)}
                      className="text-xs font-semibold text-[#111111] hover:text-[#9C7632] cursor-pointer whitespace-nowrap"
                    >
                      {item.actionLabel} →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
