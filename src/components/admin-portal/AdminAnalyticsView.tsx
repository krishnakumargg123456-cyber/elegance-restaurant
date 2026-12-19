import { useState } from 'react';
import { Download, Lock } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPaise } from '../../types/sanju';
import { LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import type { AdminDateRange, AdminReportsData } from './adminTypes';

const DONUT_COLORS = ['#C6A15B', '#1A2954', '#5F6C50', '#B85D3B'];

/* ============================================================================
 * 1. DARK CHARCOAL SALES ANALYTICS HERO + FUNNEL + CHANNEL DONUT (00:14–00:16)
 * ============================================================================ */
export function AdminAnalyticsView({
  reports,
  loading,
  dateRange,
  onDateRangeChange,
  onDownloadCsv,
}: {
  reports: AdminReportsData | null;
  loading: boolean;
  dateRange: AdminDateRange;
  onDateRangeChange: (r: AdminDateRange) => void;
  onDownloadCsv: () => void;
}) {
  const [metric, setMetric] = useState<'revenue' | 'orders' | 'aov'>(() =>
    reports?.revenueAuthorized ? 'revenue' : 'orders'
  );
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  if (loading || !reports) {
    return <LuxuryLoadingSkeleton rows={5} />;
  }

  const effectiveMetric = !reports.revenueAuthorized && metric !== 'orders' ? 'orders' : metric;

  const series = (reports.dailyOrders.length > 0
    ? reports.dailyOrders
    : [
        {
          day: new Date().toISOString().slice(0, 10),
          totalOrders: reports.summary.totalOrders,
          completedOrders: reports.summary.completedOrders,
          cancelledOrders: reports.summary.cancelledOrders,
          revenuePaise: reports.summary.totalRevenuePaise,
        },
      ]
  ).map((d) => {
    const revInr = Math.round(Number(d.revenuePaise || 0) / 100);
    const aovInr = d.totalOrders > 0 ? Math.round(revInr / d.totalOrders) : 0;
    return {
      label: d.day.slice(5),
      fullDay: d.day,
      value:
        effectiveMetric === 'revenue'
          ? revInr
          : effectiveMetric === 'aov'
          ? aovInr
          : d.totalOrders,
      orders: d.totalOrders,
      revInr,
    };
  });

  const headlineValue =
    effectiveMetric === 'revenue' && reports.summary.totalRevenuePaise !== null
      ? formatPaise(reports.summary.totalRevenuePaise)
      : effectiveMetric === 'aov' && reports.summary.avgOrderValuePaise !== null
      ? formatPaise(reports.summary.avgOrderValuePaise)
      : reports.summary.totalOrders.toLocaleString('en-IN');

  const headlineLabel =
    effectiveMetric === 'revenue'
      ? 'Gross Culinary Revenue'
      : effectiveMetric === 'aov'
      ? 'Average Order Value'
      : 'Total Unified Orders';

  const channelChartData = (reports.byOrderType || []).map((t) => ({
    name: t.orderType.replace(/_/g, ' '),
    value: t.count,
    revenuePaise: t.revenuePaise,
  }));

  const totalTypeOrders = Math.max(
    1,
    channelChartData.reduce((s, d) => s + d.value, 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Sales Analytics</h1>
          <p className="text-xs text-[#74785A] mt-0.5">
            Revenue velocity, fulfillment funnel, and ordering channels across ÉLÉGANCE
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] cursor-pointer self-start whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Full-Width Dark Charcoal Rounded Pill-Bar Card (Reference 00:14–00:16) */}
      <div className="rounded-2xl bg-[#111111] text-[#F8F5EF] p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs text-[#D9BD80]">{headlineLabel}</p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-luxury text-3xl sm:text-4xl text-white tabular-nums">
                {headlineValue}
              </span>
              <span className="text-xs text-[#8FC199] tabular-nums">
                {reports.summary.completionRate}% fulfillment · {reports.summary.avgPrepMinutes}m avg prep
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Segmented Pill */}
            <div className="inline-flex items-center gap-0.5 rounded-xl bg-[#1E1E1B] p-1 border border-white/10">
              {reports.revenueAuthorized && (
                <button
                  type="button"
                  onClick={() => setMetric('revenue')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    effectiveMetric === 'revenue'
                      ? 'bg-[#C6A15B] text-[#111111] font-semibold'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Revenue
                </button>
              )}
              <button
                type="button"
                onClick={() => setMetric('orders')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  effectiveMetric === 'orders'
                    ? 'bg-[#C6A15B] text-[#111111] font-semibold'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Orders
              </button>
              {reports.revenueAuthorized && (
                <button
                  type="button"
                  onClick={() => setMetric('aov')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    effectiveMetric === 'aov'
                      ? 'bg-[#C6A15B] text-[#111111] font-semibold'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Avg. Order
                </button>
              )}
            </div>

            {/* Date Selector */}
            <div className="inline-flex items-center gap-0.5 rounded-xl bg-[#1E1E1B] p-1 border border-white/10">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7D' },
                  { id: '30d', label: '30D' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onDateRangeChange(r.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    dateRange === r.id ? 'bg-white text-[#111111]' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Rounded Top-Cap Gold Pill-Bars */}
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={series}
              margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
              onMouseMove={(state) => {
                if (typeof state?.activeTooltipIndex === 'number') {
                  setHoveredBarIdx(state.activeTooltipIndex);
                }
              }}
              onMouseLeave={() => setHoveredBarIdx(null)}
            >
              <XAxis
                dataKey="label"
                stroke="#8A867D"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis stroke="#8A867D" fontSize={11} tickLine={false} axisLine={false} />
              <RechartsTooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  background: '#1C1C1A',
                  border: '1px solid rgba(198,161,91,0.35)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F8F5EF',
                }}
                formatter={(val: unknown) =>
                  effectiveMetric === 'orders'
                    ? [`${Number(val || 0)} orders`, 'Orders']
                    : [`₹${Number(val || 0).toLocaleString('en-IN')}`, headlineLabel]
                }
              />
              <Bar dataKey="value" radius={[10, 10, 4, 4]} maxBarSize={38}>
                {series.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={
                      hoveredBarIdx === null
                        ? idx === series.length - 1
                          ? '#D9BD80'
                          : '#C6A15B'
                        : hoveredBarIdx === idx
                        ? '#F2D28B'
                        : '#4E4738'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Lower Split: Order Funnel + Channel Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-luxury text-lg text-[#111111]">Order Pipeline Funnel</h2>
            <p className="text-xs text-[#74785A]">
              Progression from placement through kitchen prep to completion
            </p>
          </div>
          <div className="space-y-3">
            {reports.funnel.map((stage) => (
              <div key={stage.stage} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#111111]">{stage.stage}</span>
                  <span className="font-mono text-[#74785A] tabular-nums">
                    {stage.count} ({stage.pct}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F5F2EC] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#C6A15B]"
                    style={{ width: `${Math.max(4, stage.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-luxury text-lg text-[#111111]">Where Orders Come From</h2>
            <p className="text-xs text-[#74785A]">
              Distribution across Delivery, Takeaway, and Dine-In service
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={channelChartData.length > 0 ? channelChartData : [{ name: 'No Orders', value: 1 }]}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={46}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {channelChartData.map((_, i) => (
                      <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5 text-xs">
              {channelChartData.map((d, i) => (
                <div key={d.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-medium text-[#111111]">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }}
                    />
                    <span>{d.name}</span>
                  </span>
                  <span className="font-mono text-[#74785A] tabular-nums">
                    {d.value} ({Math.round((d.value / totalTypeOrders) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. REPORTS & CSV EXPORT VIEW
 * ============================================================================ */
export function AdminReportsView({
  reports,
  loading,
  onDownloadCsv,
}: {
  reports: AdminReportsData | null;
  loading: boolean;
  onDownloadCsv: () => void;
}) {
  if (loading || !reports) {
    return <LuxuryLoadingSkeleton rows={5} />;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E7E0D3] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-luxury text-2xl text-[#111111]">Operational Reports &amp; CSV</h1>
          <p className="text-xs text-[#74785A] mt-1">
            Top dishes, category stock health, reservation turnout, and GST CSV ledger export
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Export CSV Ledger</span>
        </button>
      </div>

      {!reports.revenueAuthorized && (
        <div className="rounded-2xl border border-[#C6A15B]/35 bg-[#FFFDF8] p-4 text-xs text-[#9C7632] flex items-center gap-2.5">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Financial revenue figures are masked until the Restaurant Owner enables view_revenue
            access.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
          <h2 className="font-luxury text-lg text-[#111111]">Top Ordered Dishes</h2>
          {reports.topDishes.length === 0 ? (
            <p className="text-xs text-[#74785A] py-4">No completed dish orders yet.</p>
          ) : (
            <div className="divide-y divide-[#E7E0D3]/65 text-xs">
              {reports.topDishes.map((d, idx) => (
                <div key={`${d.name}-${idx}`} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-medium text-[#111111]">{d.name}</span>
                  <span className="font-mono text-[#74785A] tabular-nums">
                    {d.quantity} sold
                    {reports.revenueAuthorized && d.revenuePaise !== null
                      ? ` · ${formatPaise(d.revenuePaise)}`
                      : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
          <h2 className="font-luxury text-lg text-[#111111]">Menu &amp; Reservation Summary</h2>
          <div className="space-y-2 text-xs">
            {reports.categoryPerformance.map((cp, idx) => (
              <div key={`${cp.category}-${idx}`} className="flex justify-between py-1.5 border-b border-[#E7E0D3]/50">
                <span className="text-[#111111] font-medium">{cp.category}</span>
                <span className="font-mono text-[#74785A] tabular-nums">
                  {cp.availableCount}/{cp.dishCount} available
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E7E0D3] space-y-1.5 text-xs">
            <p className="font-semibold text-[#111111]">Reservation Breakdown</p>
            {reports.reservationSummary.map((rs, idx) => (
              <div key={`${rs.status}-${idx}`} className="flex justify-between text-[#74785A]">
                <span>{rs.status}</span>
                <span className="font-mono tabular-nums">
                  {rs.count} bookings ({rs.guests} guests)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {reports.websiteEngagement && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5">
              <p className="text-[11px] font-medium text-[#74785A]">Public Guest Reviews</p>
              <p className="mt-1.5 font-luxury text-2xl text-[#111111] tabular-nums">
                {reports.websiteEngagement.reviewCount}{' '}
                <span className="text-sm font-sans text-[#C6A15B]">
                  ({reports.websiteEngagement.avgRating}★)
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[#74785A]">
                {reports.websiteEngagement.fiveStarReviews} five-star ·{' '}
                {reports.websiteEngagement.unrepliedReviews} awaiting reply
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5">
              <p className="text-[11px] font-medium text-[#74785A]">Contact &amp; Support Desk</p>
              <p className="mt-1.5 font-luxury text-2xl text-[#111111] tabular-nums">
                {reports.websiteEngagement.totalSupportRequests}
              </p>
              <p className="mt-1 text-[11px] text-[#74785A]">
                {reports.websiteEngagement.openSupportRequests} open ·{' '}
                {reports.websiteEngagement.resolvedSupportRequests} resolved
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5">
              <p className="text-[11px] font-medium text-[#74785A]">Newsletter Subscribers</p>
              <p className="mt-1.5 font-luxury text-2xl text-[#111111] tabular-nums">
                {reports.websiteEngagement.newsletterSubscribersCount}
              </p>
              <p className="mt-1 text-[11px] text-[#74785A]">
                {reports.websiteEngagement.publishedGalleryCount} published gallery frames
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5">
              <p className="text-[11px] font-medium text-[#74785A]">Promo Redemptions</p>
              <p className="mt-1.5 font-luxury text-2xl text-[#111111] tabular-nums">
                {reports.websiteEngagement.totalCouponRedemptions}
              </p>
              <p className="mt-1 text-[11px] text-[#74785A]">
                {reports.websiteEngagement.activeCouponsCount} active codes
                {reports.revenueAuthorized &&
                reports.websiteEngagement.totalDiscountGivenPaise !== null
                  ? ` · ${formatPaise(reports.websiteEngagement.totalDiscountGivenPaise)} saved`
                  : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
              <h2 className="font-luxury text-lg text-[#111111]">Promo Code Performance</h2>
              {reports.websiteEngagement.couponPerformance.length === 0 ? (
                <p className="text-xs text-[#74785A] py-3">No promotional coupons created yet.</p>
              ) : (
                <div className="divide-y divide-[#E7E0D3]/65 text-xs">
                  {reports.websiteEngagement.couponPerformance.map((cpn) => (
                    <div key={cpn.code} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#111111]">{cpn.code}</span>
                        {cpn.title && (
                          <span className="ml-2 text-[#74785A]">{cpn.title}</span>
                        )}
                      </div>
                      <span className="font-mono text-[#74785A] tabular-nums">
                        {cpn.used_count} uses · {cpn.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
              <h2 className="font-luxury text-lg text-[#111111]">
                Recent Newsletter Subscribers
              </h2>
              {reports.websiteEngagement.recentSubscribers.length === 0 ? (
                <p className="text-xs text-[#74785A] py-3">
                  Footer newsletter signups from the public website will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#E7E0D3]/65 text-xs">
                  {reports.websiteEngagement.recentSubscribers.map((sub) => (
                    <div key={sub.email} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-[#111111] truncate">{sub.email}</span>
                      <span className="font-mono text-[11px] text-[#74785A] shrink-0">
                        {String(sub.created_at || '').slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
