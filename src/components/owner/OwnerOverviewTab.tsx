import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChefHat,
  Clock,
  CreditCard,
  Flame,
  LayoutGrid,
  Plus,
  QrCode,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  UtensilsCrossed,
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
import { formatPaise } from '../../types/sanju';
import {
  OwnerEmptyState,
  OwnerStatusBadge,
  resolveLocalDishImage,
  type OwnerBranch,
  type OwnerCommandCenterPayload,
  type OwnerDateRange,
  type OwnerModuleId,
} from './ownerTypes';

export function OwnerOverviewTab({
  data,
  ownerName,
  dateRange,
  onDateRangeChange,
  customStart,
  customEnd,
  onCustomDatesChange,
  selectedBranchId,
  onBranchChange,
  onNavigateModule,
  onNavigateRoute,
  onUpdateLiveStatus,
  onAdvanceOrderStatus,
}: {
  data: OwnerCommandCenterPayload;
  ownerName: string;
  dateRange: OwnerDateRange;
  onDateRangeChange: (r: OwnerDateRange) => void;
  customStart: string;
  customEnd: string;
  onCustomDatesChange: (s: string, e: string) => void;
  selectedBranchId: string;
  onBranchChange: (branchId: string) => void;
  onNavigateModule: (mod: OwnerModuleId) => void;
  onNavigateRoute: (path: string) => void;
  onUpdateLiveStatus: (patch: { isOpen?: boolean; onlineOrderingPaused?: boolean; qrOrderingEnabled?: boolean }) => Promise<void>;
  onAdvanceOrderStatus: (orderId: string, nextStatus: string) => Promise<void>;
}) {
  const [chartMetric, setChartMetric] = useState<'net' | 'orders'>('net');
  const [channelView, setChannelView] = useState<'ALL' | 'QR' | 'POS'>('ALL');
  const [togglingStatus, setTogglingStatus] = useState(false);

  const rest = data.restaurant;
  const kpis = data.kpis;
  const live = data.liveStatus;
  const currentBranch: OwnerBranch | undefined =
    selectedBranchId !== 'ALL' ? data.branches.find((b) => b.id === selectedBranchId) : data.branches[0];

  const revDeltaPct =
    kpis.prevRevenuePaise > 0
      ? Math.round(((kpis.netSalesPaise - kpis.prevRevenuePaise) / kpis.prevRevenuePaise) * 100)
      : null;
  const ordDeltaPct =
    kpis.prevOrders > 0 ? Math.round(((kpis.totalOrders - kpis.prevOrders) / kpis.prevOrders) * 100) : null;
  const aovDeltaPct =
    kpis.prevAovPaise > 0
      ? Math.round(((kpis.avgOrderValuePaise - kpis.prevAovPaise) / kpis.prevAovPaise) * 100)
      : null;

  const chartSeries = data.salesTrend.map((row) => ({
    period: row.period,
    net: Math.round(row.net_paise / 100),
    gross: Math.round(row.gross_paise / 100),
    orders: channelView === 'QR' ? row.qr_orders : channelView === 'POS' ? row.pos_orders : row.orders,
  }));

  const occupancyPct = kpis.totalTables > 0 ? Math.round((kpis.occupiedTables / kpis.totalTables) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* SECTION A & B — Executive Greeting Header & Dark Operational Control Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#B4532A]">
                Restaurant Command Center
              </div>
              <h1 className="font-editorial text-xl sm:text-2xl font-normal text-[#2B1710] tracking-tight">
                {String(rest.name || 'Restaurant')} — Welcome back, {ownerName}
              </h1>
              <p className="text-xs text-[#6B4E42]">
                {currentBranch ? `${currentBranch.name} · ${currentBranch.address}` : 'Multi-branch overview'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data.branches.length > 1 && (
                <select
                  value={selectedBranchId}
                  onChange={(e) => onBranchChange(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] text-xs font-semibold text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                >
                  <option value="ALL">All Branches ({data.branches.length})</option>
                  {data.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={dateRange}
                onChange={(e) => onDateRangeChange(e.target.value as OwnerDateRange)}
                className="px-3 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] text-xs font-semibold text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="month">This Month</option>
                <option value="90d">Last 90 Days</option>
                <option value="12m">Last 12 Months</option>
                <option value="custom">Custom Range</option>
              </select>

              {dateRange === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => onCustomDatesChange(e.target.value, customEnd)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#E5D9C8] text-xs text-[#2B1710]"
                  />
                  <span className="text-xs text-[#6B4E42]">to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => onCustomDatesChange(customStart, e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#E5D9C8] text-xs text-[#2B1710]"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#EFE5D5]">
            <button
              type="button"
              onClick={() => onNavigateModule('menu')}
              className="px-4 py-2 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Menu Item
            </button>
            <button
              type="button"
              onClick={() => onNavigateRoute(`/pos?restaurantId=${String(rest.id)}`)}
              className="px-4 py-2 rounded-full bg-[#2B1710] hover:bg-[#3A2118] text-[#F6EFE4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5 text-[#E6B15C]" /> Open POS Billing
            </button>
            <button
              type="button"
              onClick={() => onNavigateRoute(`/kitchen?restaurantId=${String(rest.id)}`)}
              className="px-4 py-2 rounded-full border border-[#E5D9C8] bg-[#FAF5ED] hover:bg-[#F6EFE4] text-[#2B1710] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ChefHat className="w-3.5 h-3.5 text-[#B4532A]" /> Launch Kitchen KDS
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('qr')}
              className="px-4 py-2 rounded-full border border-[#E5D9C8] bg-[#FAF5ED] hover:bg-[#F6EFE4] text-[#2B1710] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-[#D97706]" /> Table QR Codes
            </button>
          </div>
        </div>

        {/* Dark Branded Operational Widget (#2B1710) */}
        <div className="xl:col-span-4 rounded-2xl bg-[#2B1710] border border-[#4E2F23] text-white p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6B15C]">Live Operating Control</div>
              <div className="flex items-center gap-2 mt-1">
                <span className={`w-2 h-2 rounded-full ${live.isOpen ? 'bg-[#22C55E] animate-pulse' : 'bg-[#EF4444]'}`} />
                <span className="text-base font-extrabold">{live.isOpen ? 'Restaurant Open' : 'Restaurant Closed'}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={togglingStatus}
              onClick={async () => {
                setTogglingStatus(true);
                try {
                  await onUpdateLiveStatus({ isOpen: !live.isOpen });
                } finally {
                  setTogglingStatus(false);
                }
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                live.isOpen
                  ? 'bg-[#DC2626]/20 text-[#FCA5A5] border border-[#DC2626]/40 hover:bg-[#DC2626]/30'
                  : 'bg-[#16A34A] text-white hover:bg-[#15803D]'
              }`}
            >
              {live.isOpen ? 'Close Service' : 'Open Service'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <button
              type="button"
              disabled={togglingStatus}
              onClick={async () => {
                setTogglingStatus(true);
                try {
                  await onUpdateLiveStatus({ onlineOrderingPaused: !live.onlineOrderingPaused });
                } finally {
                  setTogglingStatus(false);
                }
              }}
              className="rounded-xl bg-[#3A2118] border border-white/10 p-2.5 text-left hover:border-[#E6B15C]/50 cursor-pointer"
            >
              <div className="text-[10px] text-[#D8C7B4] font-medium">Table Ordering</div>
              <div className={`text-xs font-bold mt-0.5 ${live.onlineOrderingPaused ? 'text-[#F59E0B]' : 'text-[#22C55E]'}`}>
                {live.onlineOrderingPaused ? 'Paused' : 'Accepting'}
              </div>
            </button>

            <button
              type="button"
              disabled={togglingStatus}
              onClick={async () => {
                setTogglingStatus(true);
                try {
                  await onUpdateLiveStatus({ qrOrderingEnabled: !live.qrOrderingEnabled });
                } finally {
                  setTogglingStatus(false);
                }
              }}
              className="rounded-xl bg-[#3A2118] border border-white/10 p-2.5 text-left hover:border-[#E6B15C]/50 cursor-pointer"
            >
              <div className="text-[10px] text-[#D8C7B4] font-medium">QR Menu</div>
              <div className={`text-xs font-bold mt-0.5 ${live.qrOrderingEnabled ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                {live.qrOrderingEnabled ? 'Enabled' : 'Disabled'}
              </div>
            </button>

            <div className="rounded-xl bg-[#3A2118] border border-white/10 p-2.5 text-left">
              <div className="text-[10px] text-[#D8C7B4] font-medium">Open Requests</div>
              <div className="text-xs font-mono font-bold mt-0.5 text-[#D97706]">{data.openServiceRequests}</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#D8C7B4] pt-1 border-t border-white/10">
            <span>Schedule: {live.openingHours?.mon || '11:00 AM - 11:30 PM'}</span>
            <button
              type="button"
              onClick={() => onNavigateModule('profile')}
              className="text-[#E6B15C] hover:text-white font-semibold cursor-pointer"
            >
              Edit Hours
            </button>
          </div>
        </div>
      </div>

      {/* SECTION C — 6 Primary KPI Metric Cards (Real Database Metrics + Click-Through) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <button
          type="button"
          onClick={() => onNavigateModule('transactions')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Net Revenue</span>
            <TrendingUp className="w-4 h-4 text-[#B4532A]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {formatPaise(kpis.netSalesPaise)}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5 flex items-center justify-between">
            <span>Collected: {formatPaise(kpis.collectedCashPaise)}</span>
            {revDeltaPct !== null && (
              <span className={`font-mono font-bold ${revDeltaPct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {revDeltaPct >= 0 ? `+${revDeltaPct}%` : `${revDeltaPct}%`}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('orders')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Orders Volume</span>
            <ShoppingBag className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {kpis.totalOrders}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5 flex items-center justify-between">
            <span>
              {kpis.completedOrders} done · {kpis.pendingOrders} open
            </span>
            {ordDeltaPct !== null && (
              <span className={`font-mono font-bold ${ordDeltaPct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {ordDeltaPct >= 0 ? `+${ordDeltaPct}%` : `${ordDeltaPct}%`}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('analytics')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Average Order Value</span>
            <Receipt className="w-4 h-4 text-[#E6B15C]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {formatPaise(kpis.avgOrderValuePaise)}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5 flex items-center justify-between">
            <span>QR {kpis.qrOrders} · POS {kpis.posOrders}</span>
            {aovDeltaPct !== null && (
              <span className={`font-mono font-bold ${aovDeltaPct >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {aovDeltaPct >= 0 ? `+${aovDeltaPct}%` : `${aovDeltaPct}%`}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('kitchen')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Active Orders Now</span>
            <Flame className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {kpis.activeOrders}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5">
            New {kpis.activeBreakdown.CREATED || 0} · Prep {kpis.activeBreakdown.PREPARING || 0} · Ready {kpis.activeBreakdown.READY || 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('customers')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Total Customers</span>
            <Users className="w-4 h-4 text-[#B4532A]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {kpis.totalCustomers}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5">
            {kpis.newCustomers} new · {kpis.returningCustomers} returning
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('tables')}
          className="text-left rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] hover:border-[#B4532A]/40 p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B4E42]">
            <span>Table Occupancy</span>
            <LayoutGrid className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#2B1710] mt-2">
            {kpis.occupiedTables} / {kpis.totalTables}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-1.5">
            {occupancyPct}% occupied · {kpis.availableTables} free
          </div>
        </button>
      </div>

      {/* SECTION D & E — Sales Performance Chart + Live Order Board */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#B4532A]" /> Sales Performance & Tax Breakdown
              </h2>
              <p className="text-xs text-[#6B4E42] mt-0.5">Real-time ledger across QR ordering and POS billing</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#EFE5D5] p-1">
                {(['net', 'orders'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChartMetric(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      chartMetric === m ? 'bg-[#FAF5ED] text-[#2B1710] shadow-xs' : 'text-[#6B4E42]'
                    }`}
                  >
                    {m === 'net' ? 'Revenue (₹)' : 'Orders'}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-xl bg-[#EFE5D5] p-1">
                {(['ALL', 'QR', 'POS'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannelView(ch)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      channelView === ch ? 'bg-[#B4532A] text-white' : 'text-[#6B4E42]'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3 border-y border-[#EFE5D5]">
            <div>
              <div className="text-[11px] text-[#6B4E42]">Gross Sales</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#2B1710]">{formatPaise(kpis.grossSalesPaise)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B4E42]">Discounts</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#D97706]">-{formatPaise(kpis.discountsPaise)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B4E42]">Refunds</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#DC2626]">-{formatPaise(kpis.refundsPaise)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B4E42]">GST Collected</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#2B1710]">{formatPaise(kpis.taxPaise)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B4E42]">Net Sales</div>
              <div className="text-sm font-extrabold font-mono tabular-nums text-[#16A34A]">{formatPaise(kpis.netSalesPaise)}</div>
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <OwnerEmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No transactions recorded in this window"
              description="Once guests place QR orders or your cashier completes POS bills, daily and hourly trends appear here automatically."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartMetric === 'net' ? (
                  <AreaChart data={chartSeries}>
                    <defs>
                      <linearGradient id="sanjuOwnerArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#B4532A" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#B4532A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5D9C8" />
                    <XAxis dataKey="period" stroke="#6B4E42" fontSize={11} />
                    <YAxis stroke="#6B4E42" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#2B1710',
                        borderColor: '#4E2F23',
                        borderRadius: 12,
                        color: '#F6EFE4',
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="net" name="Net Revenue (₹)" stroke="#B4532A" strokeWidth={2.5} fill="url(#sanjuOwnerArea)" />
                  </AreaChart>
                ) : (
                  <BarChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5D9C8" />
                    <XAxis dataKey="period" stroke="#6B4E42" fontSize={11} />
                    <YAxis stroke="#6B4E42" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#2B1710',
                        borderColor: '#4E2F23',
                        borderRadius: 12,
                        color: '#F6EFE4',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="orders" name="Orders" fill="#D97706" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* SECTION E — Live Orders Monitor */}
        <div className="xl:col-span-5 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#2B1710]">Live Orders Queue</h2>
              <p className="text-xs text-[#6B4E42]">Real-time table & counter order stream</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('orders')}
              className="text-xs font-bold text-[#B4532A] hover:text-[#933F1D] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {data.liveOrders.length === 0 ? (
            <OwnerEmptyState
              icon={<ShoppingBag className="w-5 h-5" />}
              title="No active orders right now"
              description="Orders from table QR scans and POS billing will appear here instantly."
            />
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {data.liveOrders.slice(0, 6).map((ord) => {
                const nextAction =
                  ord.status === 'CREATED'
                    ? { label: 'Accept', next: 'ACCEPTED' }
                    : ord.status === 'ACCEPTED'
                    ? { label: 'Prepare', next: 'PREPARING' }
                    : ord.status === 'PREPARING'
                    ? { label: 'Mark Ready', next: 'READY' }
                    : ord.status === 'READY'
                    ? { label: 'Mark Served', next: 'SERVED' }
                    : null;

                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-[#2B1710]">{ord.order_number}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#B4532A]">{ord.table_code}</span>
                        <span className="text-[11px] text-[#6B4E42]">{ord.source}</span>
                      </div>
                      <div className="text-xs text-[#44261B] truncate mt-0.5">
                        {ord.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-xs text-[#2B1710] tabular-nums">
                        {formatPaise(ord.total_paise)}
                      </span>
                      <OwnerStatusBadge status={ord.status} />
                      {nextAction && (
                        <button
                          type="button"
                          onClick={() => onAdvanceOrderStatus(ord.id, nextAction.next)}
                          className="px-2.5 py-1 rounded-lg bg-[#B4532A] hover:bg-[#933F1D] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          {nextAction.label}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SECTION F & G — Table Occupancy Overview + Kitchen Performance Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#2B1710]">Floor & Table Occupancy</h2>
              <p className="text-xs text-[#6B4E42]">
                {kpis.availableTables} available · {kpis.occupiedTables} occupied across {data.floors.length} floor(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('tables')}
              className="px-3 py-1.5 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] hover:bg-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              Floor Designer
            </button>
          </div>

          {data.tables.length === 0 ? (
            <OwnerEmptyState
              icon={<LayoutGrid className="w-5 h-5" />}
              title="No tables configured"
              description="Add floors and tables in Floor & Table Management to track live dining occupancy."
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {data.tables.slice(0, 12).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onNavigateModule('tables')}
                  className="text-left rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] hover:border-[#B4532A]/50 p-3.5 space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-sm text-[#2B1710]">{t.code}</span>
                    <OwnerStatusBadge status={t.status} />
                  </div>
                  <div className="text-[11px] text-[#6B4E42]">
                    {t.floor_name || 'Main Hall'} · {t.capacity} seats
                  </div>
                  <div className="text-[11px] font-mono text-[#44261B] truncate">
                    {t.current_order_number
                      ? `${t.current_order_number} · ${formatPaise(t.current_order_paise || 0)}`
                      : t.waiter_name
                      ? `Waiter: ${t.waiter_name}`
                      : `${t.scan_count} QR scans`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-[#B4532A]" /> Kitchen Performance
              </h2>
              <p className="text-xs text-[#6B4E42]">Real-time KDS throughput & prep stations</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('kitchen')}
              className="text-xs font-bold text-[#B4532A] hover:text-[#933F1D] cursor-pointer"
            >
              Manage KDS
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3">
              <div className="text-[11px] text-[#6B4E42]">Queue</div>
              <div className="text-lg font-extrabold font-mono text-[#2B1710] mt-1">{data.kitchenStats.activeCount}</div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3">
              <div className="text-[11px] text-[#6B4E42]">Preparing</div>
              <div className="text-lg font-extrabold font-mono text-[#D97706] mt-1">{data.kitchenStats.preparingCount}</div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3">
              <div className="text-[11px] text-[#6B4E42]">Ready</div>
              <div className="text-lg font-extrabold font-mono text-[#16A34A] mt-1">{data.kitchenStats.readyCount}</div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3">
              <div className="text-[11px] text-[#6B4E42]">Delayed (&gt;20m)</div>
              <div className={`text-lg font-extrabold font-mono mt-1 ${data.kitchenStats.delayedCount > 0 ? 'text-[#DC2626]' : 'text-[#2B1710]'}`}>
                {data.kitchenStats.delayedCount}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E5D9C8] px-4 py-3 text-xs">
            <span className="flex items-center gap-2 text-[#44261B] font-medium">
              <Clock className="w-4 h-4 text-[#B4532A]" /> Average Prep Cycle
            </span>
            <span className="font-mono font-bold text-[#2B1710]">
              {data.kitchenStats.avgPrepMinutes > 0 ? `${data.kitchenStats.avgPrepMinutes} min` : 'Calculating'}
            </span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#2B1710]">Configured Stations ({data.kitchenStats.stations.length})</div>
            {data.kitchenStats.stations.length === 0 ? (
              <p className="text-xs text-[#6B4E42]">No stations added yet. Configure Grill, Tandoor, Bar, or Dessert in Kitchen Management.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.kitchenStats.stations.map((st) => (
                  <span key={st.id} className="px-3 py-1.5 rounded-lg bg-[#EFE5D5] text-[#B4532A] text-xs font-semibold">
                    {st.name} ({st.code})
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION H & I — Menu Insights + Staff & Shift Snapshot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-[#B4532A]" /> Menu & Stock Insights
              </h2>
              <p className="text-xs text-[#6B4E42]">
                {data.menuInsights.totalItems} active items · {data.menuInsights.unavailableCount} out of stock ·{' '}
                {data.menuInsights.lowStockCount} low-stock ingredients
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('menu')}
              className="text-xs font-bold text-[#B4532A] hover:text-[#933F1D] cursor-pointer"
            >
              Manage Menu
            </button>
          </div>

          {data.menuInsights.topDishes.length === 0 ? (
            <OwnerEmptyState
              icon={<UtensilsCrossed className="w-5 h-5" />}
              title="No dishes added yet"
              description="Create categories and menu dishes so customers can order seamlessly."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.menuInsights.topDishes.slice(0, 6).map((dish) => (
                <div key={dish.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-3 flex items-center gap-3">
                  <img
                    src={resolveLocalDishImage(dish.name, dish.image_url)}
                    alt={dish.name}
                    className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#E5D9C8]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#2B1710] truncate">{dish.name}</div>
                    <div className="text-[11px] text-[#6B4E42] truncate">
                      {dish.category_name} · {formatPaise(dish.price_paise)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-bold text-[#B4532A]">{dish.qty_sold} sold</div>
                    <div className="text-[11px] font-mono text-[#6B4E42]">{formatPaise(dish.sales_paise)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#B4532A]" /> Staff Team & Shift Snapshot
              </h2>
              <p className="text-xs text-[#6B4E42]">Active role headcount & live shift attendance</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('staff')}
              className="text-xs font-bold text-[#B4532A] hover:text-[#933F1D] cursor-pointer"
            >
              Staff Directory
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3.5">
              <div className="text-[11px] text-[#6B4E42]">Total Staff</div>
              <div className="text-xl font-extrabold font-mono text-[#2B1710] mt-1">{data.staffSnapshot.total}</div>
              <div className="text-[11px] text-[#6B4E42] mt-1">
                {data.staffSnapshot.managers} Mgr · {data.staffSnapshot.kitchen} Kitchen · {data.staffSnapshot.waiters} Waiter · {data.staffSnapshot.pos} POS
              </div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3.5">
              <div className="text-[11px] text-[#6B4E42]">Today&apos;s Attendance</div>
              <div className="text-xl font-extrabold font-mono text-[#16A34A] mt-1">
                {data.staffSnapshot.presentToday} Present
              </div>
              <div className="text-[11px] text-[#6B4E42] mt-1">
                {data.staffSnapshot.onShift} on active shift · {data.staffSnapshot.absentToday} absent
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateModule('attendance')}
              className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] hover:bg-[#EFE5D5] text-xs font-bold text-[#2B1710] cursor-pointer"
            >
              View Shifts & Attendance
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('inventory')}
              className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] hover:bg-[#EFE5D5] text-xs font-bold text-[#2B1710] cursor-pointer"
            >
              Low Stock Alerts ({data.menuInsights.lowStockCount})
            </button>
          </div>
        </div>
      </div>

      {/* SECTION J, K & L — Customer Insights + Subscription Summary + Activity Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#2B1710]">Customer Insights</h2>
            <button type="button" onClick={() => onNavigateModule('customers')} className="text-xs font-bold text-[#B4532A] cursor-pointer">
              Open CRM
            </button>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">New Customers (Period)</span>
              <span className="font-mono font-bold text-[#2B1710]">{kpis.newCustomers}</span>
            </div>
            <div className="flex items-center justify-between text-xs py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">Returning Customers</span>
              <span className="font-mono font-bold text-[#16A34A]">{kpis.returningCustomers}</span>
            </div>
            <div className="flex items-center justify-between text-xs py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">Average Customer Spend</span>
              <span className="font-mono font-bold text-[#2B1710]">{formatPaise(kpis.avgCustomerSpendPaise)}</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1">
              <span className="text-[#6B4E42]">Loyalty Program</span>
              <button type="button" onClick={() => onNavigateModule('loyalty')} className="text-xs font-bold text-[#B4532A] inline-flex items-center gap-1 cursor-pointer">
                Configure Rewards <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E6B15C]" /> Subscription Plan
            </h2>
            {data.subscription && <OwnerStatusBadge status={data.subscription.status} />}
          </div>
          {data.subscription ? (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <div className="text-lg font-extrabold text-[#2B1710]">{data.subscription.plan_name}</div>
                <div className="font-mono text-xs font-bold text-[#B4532A]">
                  {formatPaise(data.subscription.monthly_price_paise)}/mo
                </div>
              </div>
              <div className="space-y-2 text-xs">
                <div>
                  <div className="flex justify-between text-[#6B4E42] mb-1">
                    <span>Branches Used</span>
                    <span className="font-mono font-bold text-[#2B1710]">
                      {data.subscription.branchCount} / {data.subscription.max_branches}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5D9C8] overflow-hidden">
                    <div
                      className="h-full bg-[#B4532A] rounded-full"
                      style={{
                        width: `${Math.min(100, Math.round((data.subscription.branchCount / Math.max(1, data.subscription.max_branches)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#6B4E42] mb-1">
                    <span>Staff Seats Used</span>
                    <span className="font-mono font-bold text-[#2B1710]">
                      {data.subscription.staffCount} / {data.subscription.max_staff}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E5D9C8] overflow-hidden">
                    <div
                      className="h-full bg-[#D97706] rounded-full"
                      style={{
                        width: `${Math.min(100, Math.round((data.subscription.staffCount / Math.max(1, data.subscription.max_staff)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('subscription')}
                className="w-full py-2.5 rounded-xl bg-[#EFE5D5] hover:bg-[#E5D4BD] text-[#B4532A] text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> Manage Plan & Invoices
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#6B4E42]">Plan details synchronized from platform billing.</p>
          )}
        </div>

        <div className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#B4532A]" /> Recent Activity
            </h2>
            <span className="text-[11px] font-mono text-[#6B4E42]">{data.recentActivity.length} logs</span>
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="text-xs text-[#6B4E42] py-6 text-center">No recent operational events logged.</p>
          ) : (
            <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              {data.recentActivity.slice(0, 8).map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-2 text-xs pb-2 border-b border-[#EFE5D5] last:border-b-0">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#2B1710] truncate">{ev.action.replace(/_/g, ' ')}</div>
                    <div className="text-[11px] text-[#6B4E42] truncate">
                      {ev.actor_name || 'System'} · {ev.target_type}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[#6B4E42] shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
