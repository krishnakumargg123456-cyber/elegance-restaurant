import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChefHat,
  ClipboardCheck,
  Clock,
  Grid2x2,
  Lock,
  MessageSquare,
  RefreshCw,
  ShoppingBag,
  User,
  Users,
} from 'lucide-react';
import {
  EleganceDashboardShell,
  LuxuryEmptyState,
  LuxuryLoadingSkeleton,
  LuxuryStatCard,
  type DashboardNavItem,
} from '../../components/dashboards/EleganceDashboardShell';
import { apiRequest } from '../../lib/api';
import type { UserProfile } from '../../types/sanju';

interface ManagerOpsResponse {
  orders: Array<Record<string, unknown>>;
  reservations: Array<Record<string, unknown>>;
  tables: Array<{ id: string; code: string; capacity: number; status: string; floor_name?: string }>;
  requests: Array<Record<string, unknown>>;
  opsTeam: Array<{ id: string; full_name: string; phone: string | null; email: string | null; role: string; status: string }>;
  lowStockMenuItems?: Array<{
    id: string;
    name: string;
    cuisine: string;
    stockQty: number | null;
    lowStockThreshold: number;
    isAvailable: number;
  }>;
}

const ORDER_GROUPS = [
  { id: 'PENDING', label: 'Pending / Confirmed', statuses: ['ORDER_PLACED', 'ORDER_CONFIRMED'] },
  { id: 'PREPARING', label: 'Preparing', statuses: ['PREPARING'] },
  { id: 'READY', label: 'Ready / Out', statuses: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'] },
  { id: 'COMPLETED', label: 'Completed', statuses: ['DELIVERED', 'CANCELLED'] },
] as const;

export function EleganceManagerDashboard({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [tab, setTab] = useState('overview');
  const [orderBucket, setOrderBucket] = useState<'PENDING' | 'PREPARING' | 'READY' | 'COMPLETED'>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [ops, setOps] = useState<ManagerOpsResponse | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const loadOps = useCallback(() => {
    if (!user || !['OWNER', 'ADMIN', 'MANAGER'].includes(user.role)) return;
    setLoading(true);
    apiRequest<ManagerOpsResponse>('/api/elegance/manager/operations')
      .then(setOps)
      .catch((err) =>
        setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load operations.' })
      )
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <ClipboardCheck className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Manager Sign In Required</h1>
          <p className="text-xs text-[#F8F5EF]/70">
            Sign in with authorized Restaurant Manager credentials to manage floor service &amp; active orders.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!['OWNER', 'ADMIN', 'MANAGER'].includes(user.role)) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <Lock className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Manager Access Restricted</h1>
          <p className="text-xs text-[#F8F5EF]/70">
            This daily operations floor workspace is reserved for Managers and above.
          </p>
          <button
            type="button"
            onClick={() => onNavigate(user.redirectTo || '/dashboard')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Return to My Workspace
          </button>
        </div>
      </div>
    );
  }

  async function updateOrderStatus(orderId: string, status: string) {
    try {
      await apiRequest(`/api/elegance/manager/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      setToast({ type: 'success', text: `Order moved to ${status.replace(/_/g, ' ')}.` });
      loadOps();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update order.' });
    }
  }

  async function updateTableStatus(tableId: string, status: string) {
    try {
      await apiRequest(`/api/elegance/manager/tables/${tableId}`, {
        method: 'PATCH',
        body: { status },
      });
      setToast({ type: 'success', text: `Table marked ${status}.` });
      loadOps();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Table update failed.' });
    }
  }

  async function updateReservation(id: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/elegance/manager/reservations/${id}`, { method: 'PATCH', body });
      setToast({ type: 'success', text: 'Reservation status updated.' });
      loadOps();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Reservation update failed.' });
    }
  }

  async function resolveRequest(id: string, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED') {
    try {
      await apiRequest(`/api/elegance/manager/requests/${id}`, {
        method: 'PATCH',
        body: { status, resolutionNote: notesDraft[id] || undefined },
      });
      setToast({ type: 'success', text: `Request marked ${status}.` });
      loadOps();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  }

  const orders = ops?.orders || [];
  const reservations = ops?.reservations || [];
  const tables = ops?.tables || [];
  const requests = ops?.requests || [];

  const activeOrdersCount = orders.filter((o) =>
    ['ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(String(o.status))
  ).length;
  const openRequestsCount = requests.filter((r) => r.status !== 'RESOLVED').length;
  const occupiedTablesCount = tables.filter((t) => ['OCCUPIED', 'IN_SERVICE'].includes(t.status)).length;
  const pendingResCount = reservations.filter((r) => r.status === 'PENDING').length;

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Daily Floor Overview', icon: <Clock className="h-4 w-4" /> },
    { id: 'orders', label: "Today's Orders", icon: <ShoppingBag className="h-4 w-4" />, badge: activeOrdersCount },
    { id: 'reservations', label: 'Reservations', icon: <CalendarDays className="h-4 w-4" />, badge: pendingResCount },
    { id: 'tables', label: 'Table Status Floor', icon: <Grid2x2 className="h-4 w-4" /> },
    { id: 'requests', label: 'Guest Requests', icon: <MessageSquare className="h-4 w-4" />, badge: openRequestsCount },
    { id: 'team', label: 'Kitchen & Team', icon: <Users className="h-4 w-4" /> },
    { id: 'reports', label: 'Daily Ops Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'profile', label: 'Manager Profile', icon: <User className="h-4 w-4" /> },
  ];

  const activeGroupStatuses = ORDER_GROUPS.find((g) => g.id === orderBucket)?.statuses || [];
  const bucketOrders = orders.filter((o) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      String(o.order_number || '').toLowerCase().includes(q) ||
      String(o.customer_name || '').toLowerCase().includes(q);
    return matchesSearch && (activeGroupStatuses as readonly string[]).includes(String(o.status));
  });

  return (
    <EleganceDashboardShell
      roleTitle="Manager Operations Desk"
      roleSubtitle="Live service orchestration: active orders, table seating, kitchen sync, and guest care"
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
      headerActions={
        <button
          type="button"
          onClick={loadOps}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#242424]/12 bg-white px-3 py-2 text-xs font-medium text-[#111111] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span className="hidden sm:inline">Sync</span>
        </button>
      }
    >
      {loading && !ops ? (
        <LuxuryLoadingSkeleton />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <LuxuryStatCard
                  label="Active Orders Queue"
                  value={activeOrdersCount}
                  hint="Awaiting kitchen or pass handoff"
                  icon={<ShoppingBag className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Tables Seated"
                  value={`${occupiedTablesCount} / ${tables.length}`}
                  hint="Live dining floor occupancy"
                  icon={<Grid2x2 className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Pending Reservations"
                  value={pendingResCount}
                  hint="Awaiting host confirmation"
                  icon={<CalendarDays className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Open Guest Requests"
                  value={openRequestsCount}
                  hint="Hospitality & concierge care"
                  icon={<MessageSquare className="h-4 w-4" />}
                />
              </div>

              <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-luxury text-lg text-[#111111]">Floor &amp; Kitchen Links</h3>
                  <p className="text-xs text-[#74785A]">
                    Jump directly to live Kitchen KDS, POS Terminal, or Dining Floor controls without altering business billing rules.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/kitchen')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                  >
                    <ChefHat className="h-3.5 w-3.5 text-[#C6A15B]" />
                    <span>Open Kitchen KDS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/pos')}
                    className="rounded-xl border border-[#242424]/20 px-4 py-2 text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    Open POS Terminal
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('tables')}
                    className="rounded-xl border border-[#C6A15B] px-4 py-2 text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    Manage Floor Tables
                  </button>
                </div>
              </div>

              {(ops?.lowStockMenuItems || []).length > 0 && (
                <div className="rounded-2xl border border-[#9E2A2B]/25 bg-white p-5 space-y-3">
                  <h3 className="font-luxury text-lg text-[#111111]">Kitchen Menu Stock Alerts</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {(ops?.lowStockMenuItems || []).map((item) => (
                      <div key={item.id} className="rounded-xl bg-[#F8F5EF] px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="font-medium text-[#111111] truncate">{item.name}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#9E2A2B] shrink-0">
                          {!item.isAvailable || item.stockQty === 0 ? 'Sold Out' : `${item.stockQty} left`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {ORDER_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setOrderBucket(g.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      orderBucket === g.id
                        ? 'bg-[#111111] text-[#C6A15B]'
                        : 'bg-white border border-[#242424]/12 text-[#242424]'
                    }`}
                  >
                    {g.label} (
                    {orders.filter((o) => (g.statuses as readonly string[]).includes(String(o.status))).length})
                  </button>
                ))}
              </div>

              {bucketOrders.length === 0 ? (
                <LuxuryEmptyState
                  icon={<ShoppingBag className="h-5 w-5" />}
                  title="No Orders in This Stage"
                  description="Orders move seamlessly from kitchen preparation to pass ready and completed handoff."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {bucketOrders.map((o) => (
                    <div key={String(o.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#111111]">
                              {String(o.order_number)}
                            </span>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C6A15B]">
                              {String(o.channel || 'ONLINE')} · {String(o.order_source || 'WEBSITE').replace(/_/g, ' ')}
                              {o.table_code ? ` · ${String(o.table_code)}` : ''}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-[#242424] mt-0.5">
                            {String(o.customer_name)} · {String(o.order_type)}
                          </p>
                          <p className="text-[11px] text-[#74785A]">{String(o.customer_phone)}</p>
                        </div>
                        <span className="rounded-lg bg-[#F8F5EF] px-2.5 py-1 text-[11px] font-semibold text-[#C6A15B]">
                          {String(o.status).replace(/_/g, ' ')}
                        </span>
                      </div>
                      {Boolean(o.instructions) && (
                        <p className="text-xs italic text-[#74785A] bg-[#F8F5EF] rounded-xl px-3 py-2">
                          Note: {String(o.instructions)}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-[#242424]/8">
                        {o.status === 'ORDER_PLACED' && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(String(o.id), 'ORDER_CONFIRMED')}
                            className="rounded-lg bg-[#111111] px-3 py-1.5 text-[11px] font-medium text-[#F8F5EF] cursor-pointer"
                          >
                            Confirm Order
                          </button>
                        )}
                        {['ORDER_PLACED', 'ORDER_CONFIRMED'].includes(String(o.status)) && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(String(o.id), 'PREPARING')}
                            className="rounded-lg bg-[#C6A15B] px-3 py-1.5 text-[11px] font-semibold text-[#111111] cursor-pointer"
                          >
                            Start Preparing
                          </button>
                        )}
                        {o.status === 'PREPARING' && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(String(o.id), 'READY_FOR_PICKUP')}
                            className="rounded-lg bg-[#74785A] px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                          >
                            Mark Ready
                          </button>
                        )}
                        {o.status === 'READY_FOR_PICKUP' && o.order_type === 'DELIVERY' && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(String(o.id), 'OUT_FOR_DELIVERY')}
                            className="rounded-lg bg-[#111111] px-3 py-1.5 text-[11px] font-medium text-[#F8F5EF] cursor-pointer"
                          >
                            Dispatch Delivery
                          </button>
                        )}
                        {['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(String(o.status)) && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(String(o.id), 'DELIVERED')}
                            className="rounded-lg bg-[#74785A] px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reservations' && (
            <div className="overflow-x-auto rounded-2xl border border-[#242424]/10 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#242424]/10 bg-[#F8F5EF] text-[10px] uppercase tracking-wider text-[#74785A]">
                  <tr>
                    <th className="px-4 py-3">Guest</th>
                    <th className="px-4 py-3">Slot &amp; Zone</th>
                    <th className="px-4 py-3">Party</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]/8">
                  {reservations.map((r) => (
                    <tr key={String(r.id)}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#111111]">{String(r.customer_name)}</div>
                        <div className="text-[11px] text-[#74785A]">{String(r.customer_phone)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{String(r.reserved_for)}</div>
                        <div className="text-[11px] text-[#74785A]">{String(r.seating_zone || 'Main Dining')}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">{Number(r.party_size || 2)}</td>
                      <td className="px-4 py-3">
                        <select
                          value={String(r.table_code || '')}
                          onChange={(e) => updateReservation(String(r.id), { tableCode: e.target.value })}
                          className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-[11px]"
                        >
                          <option value="">Assign Table</option>
                          {tables.map((t) => (
                            <option key={t.id} value={t.code}>
                              {t.code} ({t.capacity}p)
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={String(r.status)}
                          onChange={(e) => updateReservation(String(r.id), { status: e.target.value })}
                          className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-[11px] font-medium"
                        >
                          {['PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'tables' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {tables.map((t) => (
                <div key={t.id} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-luxury text-xl text-[#111111]">{t.code}</p>
                      <p className="text-[11px] text-[#74785A]">
                        {t.floor_name || 'Main Floor'} · {t.capacity} Seats
                      </p>
                    </div>
                    <span className="rounded-lg bg-[#F8F5EF] px-2.5 py-1 text-[10px] font-semibold text-[#C6A15B]">
                      {t.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#242424]/8">
                    {['AVAILABLE', 'RESERVED', 'OCCUPIED', 'IN_SERVICE', 'CLEANING'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateTableStatus(t.id, st)}
                        className={`rounded-md px-2 py-1 text-[10px] font-medium cursor-pointer ${
                          t.status === st ? 'bg-[#111111] text-[#C6A15B]' : 'bg-[#F8F5EF] text-[#242424]'
                        }`}
                      >
                        {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'requests' && (
            <div className="space-y-4">
              {requests.length === 0 ? (
                <LuxuryEmptyState
                  icon={<MessageSquare className="h-5 w-5" />}
                  title="No Active Guest Requests"
                  description="Guest inquiries, seating requests, or delivery complaints submitted from Customer dashboards appear here."
                />
              ) : (
                requests.map((req) => (
                  <div key={String(req.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#111111]">
                          [{String(req.type)}] {String(req.subject)}
                        </p>
                        <p className="text-[11px] text-[#74785A]">
                          {String(req.customer_name)} {req.customer_phone ? `· ${String(req.customer_phone)}` : ''}{' '}
                          {req.order_number ? `· Order ${String(req.order_number)}` : ''}
                        </p>
                      </div>
                      <span className="rounded-lg bg-[#F8F5EF] px-2.5 py-1 text-[11px] font-semibold text-[#C6A15B]">
                        {String(req.status)}
                      </span>
                    </div>
                    <p className="text-xs text-[#242424]">{String(req.message)}</p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={notesDraft[String(req.id)] ?? String(req.resolution_note || '')}
                        onChange={(e) => setNotesDraft((p) => ({ ...p, [String(req.id)]: e.target.value }))}
                        placeholder="Add manager resolution note..."
                        className="flex-1 min-w-[200px] rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => resolveRequest(String(req.id), 'IN_PROGRESS')}
                        className="rounded-xl border border-[#242424]/15 px-3 py-2 text-xs font-medium cursor-pointer"
                      >
                        In Progress
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveRequest(String(req.id), 'RESOLVED')}
                        className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'team' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-luxury text-lg text-[#111111]">Staff, Kitchen &amp; Floor Coordination</h3>
                  <p className="text-xs text-[#74785A]">Active floor &amp; culinary shift roster</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/kitchen')}
                  className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  Open Live Kitchen Display
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(ops?.opsTeam || []).map((member) => (
                  <div key={member.id} className="rounded-2xl border border-[#242424]/10 bg-white p-4">
                    <p className="text-sm font-semibold text-[#111111]">{member.full_name}</p>
                    <p className="text-xs text-[#C6A15B] font-semibold mt-0.5">{member.role}</p>
                    <p className="text-[11px] text-[#74785A] mt-1">{member.phone || member.email}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4">
              <h3 className="font-luxury text-xl text-[#111111]">Daily Operations Throughput Summary</h3>
              <p className="text-xs text-[#74785A]">
                Service volume metrics only. Financial profit statements and role permissions remain Owner-exclusive.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <LuxuryStatCard label="Orders Handled" value={orders.length} hint="Recent shift total" />
                <LuxuryStatCard
                  label="Seated & Completed"
                  value={reservations.filter((r) => ['SEATED', 'COMPLETED'].includes(String(r.status))).length}
                  hint="Dining room turnover"
                />
                <LuxuryStatCard
                  label="Resolved Requests"
                  value={requests.filter((r) => r.status === 'RESOLVED').length}
                  hint="Guest care completions"
                />
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4 max-w-xl">
              <h3 className="font-luxury text-xl text-[#111111]">Manager Profile</h3>
              <p className="text-xs text-[#74785A]">
                Signed in as <strong className="text-[#111111]">{user.full_name}</strong> ({user.email}) · Role:{' '}
                <strong className="text-[#C6A15B]">{user.role}</strong>
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/profile-setup')}
                className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                Edit Profile Preferences
              </button>
            </div>
          )}
        </>
      )}
    </EleganceDashboardShell>
  );
}
