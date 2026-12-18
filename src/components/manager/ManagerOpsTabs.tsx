import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  Flame,
  LayoutGrid,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  canManagerDo,
  formatMoneyOrMasked,
  ManagerConfirmDialog,
  ManagerEmptyState,
  ManagerModal,
  ManagerStatusBadge,
  type ManagerBranch,
  type ManagerPolicy,
} from './managerTypes';

const NEXT_ORDER_STATUS: Record<string, string> = {
  CREATED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'READY',
  READY: 'SERVED',
  SERVED: 'COMPLETED',
};

// ============================================================================
// 1. LIVE ORDERS MODULE
// ============================================================================
export function ManagerOrdersModule({
  restaurantId,
  branchScopeId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);

  const canEdit = canManagerDo(policy, 'orders', 'edit');
  const canCancel = canManagerDo(policy, 'orders', 'delete') || canManagerDo(policy, 'orders', 'approve');

  const loadOrders = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (branchScopeId !== 'ALL') qs.set('branchId', branchScopeId);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (sourceFilter !== 'ALL') qs.set('source', sourceFilter);
      const res = await apiRequest<{ orders: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/orders?${qs.toString()}`);
      setOrders(res.orders);
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, statusFilter, sourceFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refreshSignal]);

  const filtered = orders.filter((o) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      String(o.order_number || '').toLowerCase().includes(q) ||
      String(o.table_code || '').toLowerCase().includes(q) ||
      String(o.customer_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                statusFilter === st ? 'bg-[#B4532A] text-white' : 'bg-[#F6EFE4] text-[#44261B] hover:bg-[#EFE5D5]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[#DFD1BE] text-xs font-semibold text-[#2B1710]"
          >
            <option value="ALL">All Channels</option>
            <option value="QR">QR Table</option>
            <option value="POS">POS Counter</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B4E42] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order #, table..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710] w-48"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : filtered.length === 0 ? (
        <ManagerEmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title="No Matching Live Orders"
          description="Orders placed from QR tables or POS within your assigned branches will appear here in real time."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const st = String(o.status || 'CREATED');
            const next = NEXT_ORDER_STATUS[st];
            const items = (o.items as Array<{ id: string; name: string; quantity: number; variant?: string | null; instructions?: string | null }>) || [];
            const elapsed = Number(o.elapsed_minutes || 0);
            const delayed = elapsed > 20 && ['CREATED', 'ACCEPTED', 'PREPARING'].includes(st);
            return (
              <div key={String(o.id)} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-extrabold text-sm text-[#2B1710]">{String(o.order_number)}</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#F6EFE4] text-xs font-bold text-[#2B1710]">
                      Table {String(o.table_code)}
                    </span>
                    <span className="text-xs text-[#6B4E42]">{String(o.branch_name)}</span>
                    <span className="text-[11px] font-mono text-[#6B4E42]">{String(o.source)}</span>
                    <ManagerStatusBadge status={st} />
                    {Number(o.is_priority) === 1 && (
                      <span className="text-[11px] font-bold text-[#DC4545] uppercase">Priority</span>
                    )}
                    <span className={`text-[11px] font-mono tabular-nums ${delayed ? 'text-[#DC4545] font-bold' : 'text-[#6B4E42]'}`}>
                      {elapsed}m ago {delayed ? '· Delayed' : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {o.total_paise !== null && (
                      <span className="font-mono font-extrabold text-sm text-[#2B1710] tabular-nums mr-2">
                        {formatMoneyOrMasked(Number(o.total_paise))}
                      </span>
                    )}
                    {canEdit && ['CREATED', 'ACCEPTED', 'PREPARING'].includes(st) && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/orders/${o.id}`, {
                                method: 'PATCH',
                                body: { isPriority: Number(o.is_priority) !== 1 },
                              }),
                            Number(o.is_priority) === 1 ? 'Priority flag removed.' : 'Order prioritized for kitchen.'
                          ).then(loadOrders)
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-[#E5D9C8] text-[11px] font-bold text-[#44261B] hover:bg-[#F6EFE4] cursor-pointer"
                      >
                        {Number(o.is_priority) === 1 ? 'Unprioritize' : 'Prioritize'}
                      </button>
                    )}
                    {canEdit && next && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/orders/${o.id}`, {
                                method: 'PATCH',
                                body: { status: next },
                              }),
                            `Order ${String(o.order_number)} marked ${next}.`
                          ).then(loadOrders)
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Advance to {next}
                      </button>
                    )}
                    {canCancel && ['CREATED', 'ACCEPTED'].includes(st) && (
                      <button
                        type="button"
                        onClick={() => setCancelOrderId(String(o.id))}
                        className="px-3 py-1.5 rounded-xl border border-[#FECACA] text-[#DC4545] hover:bg-[#FEF2F2] text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EFE5D5]">
                    {items.map((it) => (
                      <span key={it.id} className="px-2.5 py-1 rounded-lg bg-[#F6EFE4] text-xs text-[#2B1710]">
                        <span className="font-mono font-bold text-[#B4532A]">{it.quantity}×</span> {it.name}
                        {it.variant ? ` (${it.variant})` : ''}
                        {it.instructions ? ` — ${it.instructions}` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ManagerConfirmDialog
        open={Boolean(cancelOrderId)}
        onClose={() => setCancelOrderId(null)}
        title="Cancel Live Order"
        description="Cancelling records a mandatory Manager audit reason and removes the ticket from active kitchen prep."
        confirmLabel="Confirm Cancellation"
        requireReason
        onConfirm={async (reason) => {
          if (!cancelOrderId) return;
          await onRunAction(
            () =>
              apiRequest(`/api/manager/${restaurantId}/orders/${cancelOrderId}`, {
                method: 'PATCH',
                body: { status: 'CANCELLED', reason },
              }),
            'Order cancelled with audit reason.'
          );
          await loadOrders();
        }}
      />
    </div>
  );
}

// ============================================================================
// 2. FLOOR & TABLE MANAGEMENT
// ============================================================================
export function ManagerTablesModule({
  restaurantId,
  branchScopeId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [floors, setFloors] = useState<Array<{ id: string; name: string }>>([]);
  const [tables, setTables] = useState<Array<Record<string, unknown>>>([]);
  const [waiters, setWaiters] = useState<Array<{ user_id: string; full_name: string }>>([]);
  const [floorFilter, setFloorFilter] = useState('ALL');
  const [transferSource, setTransferSource] = useState<Record<string, unknown> | null>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [loading, setLoading] = useState(true);

  const canEdit = canManagerDo(policy, 'tables', 'edit');

  const loadTables = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{ floors: Array<{ id: string; name: string }>; tables: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/tables${qs}`
      );
      setFloors(res.floors);
      setTables(res.tables);
      if (canManagerDo(policy, 'waiters', 'view') || canManagerDo(policy, 'staff', 'view')) {
        const wRes = await apiRequest<{ waiters: Array<{ user_id: string; full_name: string }> }>(
          `/api/manager/${restaurantId}/waiters`
        ).catch(() => ({ waiters: [] }));
        setWaiters(wRes.waiters);
      }
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, policy]);

  useEffect(() => {
    loadTables();
  }, [loadTables, refreshSignal]);

  const visibleTables = tables.filter((t) => floorFilter === 'ALL' || String(t.floor_id) === floorFilter);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFloorFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              floorFilter === 'ALL' ? 'bg-[#B4532A] text-white' : 'bg-[#F6EFE4] text-[#44261B]'
            }`}
          >
            All Floors ({tables.length})
          </button>
          {floors.map((fl) => (
            <button
              key={fl.id}
              type="button"
              onClick={() => setFloorFilter(fl.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                floorFilter === fl.id ? 'bg-[#B4532A] text-white' : 'bg-[#F6EFE4] text-[#44261B]'
              }`}
            >
              {fl.name}
            </button>
          ))}
        </div>
        <div className="text-xs text-[#6B4E42]">Click status actions to seat, clean, transfer, or close active sessions.</div>
      </div>

      {loading ? (
        <div className="h-56 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : visibleTables.length === 0 ? (
        <ManagerEmptyState
          icon={<LayoutGrid className="w-5 h-5" />}
          title="No Tables Found"
          description="Tables configured for your assigned branches will appear on this floor grid."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleTables.map((t) => {
            const st = String(t.status || 'AVAILABLE');
            return (
              <div key={String(t.id)} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-base font-extrabold font-mono text-[#2B1710]">{String(t.code)}</div>
                    <div className="text-[11px] text-[#6B4E42]">
                      {String(t.floor_name)} · {String(t.branch_name)} · {Number(t.capacity)} seats
                    </div>
                  </div>
                  <ManagerStatusBadge status={st} />
                </div>

                <div className="text-xs text-[#44261B] space-y-1">
                  <div>
                    Active order:{' '}
                    <span className="font-mono font-bold text-[#2B1710]">
                      {t.active_order_number ? `${String(t.active_order_number)} (${String(t.active_order_status)})` : 'None'}
                    </span>
                  </div>
                  <div>
                    Waiter:{' '}
                    <span className="font-semibold text-[#2B1710]">{t.waiter_name ? String(t.waiter_name) : 'Unassigned'}</span>
                  </div>
                </div>

                {canEdit && (
                  <div className="space-y-2 pt-2 border-t border-[#EFE5D5]">
                    {waiters.length > 0 && (
                      <select
                        value={String(t.assigned_waiter_id || '')}
                        onChange={(e) =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/tables/${t.id}`, {
                                method: 'PATCH',
                                body: { assignedWaiterId: e.target.value || null },
                              }),
                            `Updated waiter assignment for ${String(t.code)}.`
                          ).then(loadTables)
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
                      >
                        <option value="">Assign Waiter...</option>
                        {waiters.map((w) => (
                          <option key={w.user_id} value={w.user_id}>
                            {w.full_name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={st}
                        onChange={(e) =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/tables/${t.id}`, {
                                method: 'PATCH',
                                body: { status: e.target.value },
                              }),
                            `Table ${String(t.code)} set to ${e.target.value}.`
                          ).then(loadTables)
                        }
                        className="px-2 py-1.5 rounded-xl border border-[#DFD1BE] text-[11px] font-semibold text-[#2B1710]"
                      >
                        {['AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING'].map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setTransferSource(t);
                          setTransferTargetId('');
                        }}
                        className="px-2 py-1.5 rounded-xl border border-[#E5D9C8] text-[11px] font-bold text-[#44261B] hover:bg-[#F6EFE4] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3" /> Transfer
                      </button>
                    </div>

                    {st !== 'AVAILABLE' && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/tables/${t.id}`, {
                                method: 'PATCH',
                                body: { closeSession: true },
                              }),
                            `Closed session & freed Table ${String(t.code)}.`
                          ).then(loadTables)
                        }
                        className="w-full py-1.5 rounded-xl bg-[#16A36A] hover:bg-[#15803D] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Close Session & Free
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ManagerModal
        open={Boolean(transferSource)}
        onClose={() => setTransferSource(null)}
        title={`Transfer Table ${String(transferSource?.code || '')}`}
        subtitle="Move active table orders and guest session to another table within your assigned branches."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <select
            value={transferTargetId}
            onChange={(e) => setTransferTargetId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]"
          >
            <option value="">Select destination table...</option>
            {tables
              .filter((tbl) => String(tbl.id) !== String(transferSource?.id))
              .map((tbl) => (
                <option key={String(tbl.id)} value={String(tbl.id)}>
                  {String(tbl.code)} ({String(tbl.branch_name)} · {String(tbl.status)})
                </option>
              ))}
          </select>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTransferSource(null)}
              className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!transferTargetId}
              onClick={async () => {
                if (!transferSource || !transferTargetId) return;
                await onRunAction(
                  () =>
                    apiRequest(`/api/manager/${restaurantId}/tables/${transferSource.id}`, {
                      method: 'PATCH',
                      body: { transferToTableId: transferTargetId },
                    }),
                  `Transferred Table ${String(transferSource.code)} to new table.`
                );
                setTransferSource(null);
                await loadTables();
              }}
              className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              Confirm Transfer
            </button>
          </div>
        </div>
      </ManagerModal>
    </div>
  );
}

// ============================================================================
// 3. RESERVATIONS MODULE
// ============================================================================
export function ManagerReservationsModule({
  restaurantId,
  branchScopeId,
  branches,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [reservations, setReservations] = useState<Array<Record<string, unknown>>>([]);
  const [tables, setTables] = useState<Array<{ id: string; branch_id: string; code: string; capacity: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [tableId, setTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [partySize, setPartySize] = useState('2');
  const [reservedFor, setReservedFor] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
  const [specialRequests, setSpecialRequests] = useState('');

  const canCreate = canManagerDo(policy, 'reservations', 'create');
  const canEdit = canManagerDo(policy, 'reservations', 'edit');
  const canDelete = canManagerDo(policy, 'reservations', 'delete');

  const loadData = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{ reservations: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/reservations${qs}`);
      setReservations(res.reservations);
      if (canManagerDo(policy, 'tables', 'view')) {
        const tblRes = await apiRequest<{ tables: Array<{ id: string; branch_id: string; code: string; capacity: number }> }>(
          `/api/manager/${restaurantId}/tables${qs}`
        ).catch(() => ({ tables: [] }));
        setTables(tblRes.tables);
      }
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, policy]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  useEffect(() => {
    if (!branchId && branches[0]?.id) setBranchId(branches[0].id);
  }, [branches, branchId]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#2B1710]">Table Reservations & Waitlist</h3>
          <p className="text-xs text-[#6B4E42]">Automatic ±90-minute conflict protection prevents double-booked tables.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Reservation
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : reservations.length === 0 ? (
        <ManagerEmptyState
          icon={<CalendarClock className="w-5 h-5" />}
          title="No Reservations Scheduled"
          description="Upcoming guest bookings and waitlist entries for your assigned branches will appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Guest</th>
                <th className="text-left px-4 py-3 font-bold">Party</th>
                <th className="text-left px-4 py-3 font-bold">Time Slot</th>
                <th className="text-left px-4 py-3 font-bold">Table / Branch</th>
                <th className="text-left px-4 py-3 font-bold">Status</th>
                <th className="text-right px-4 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5D5]">
              {reservations.map((r) => {
                const st = String(r.status || 'CONFIRMED');
                return (
                  <tr key={String(r.id)} className="hover:bg-[#F6EFE4]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#2B1710]">{String(r.customer_name)}</div>
                      <div className="text-[11px] font-mono text-[#6B4E42]">{String(r.customer_phone)}</div>
                      {Boolean(r.special_requests) && <div className="text-[11px] text-[#B4532A] mt-0.5">{String(r.special_requests)}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums font-bold">{Number(r.party_size)} guests</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{String(r.reserved_for).replace('T', ' ')}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2B1710]">{r.table_code ? `Table ${String(r.table_code)}` : 'Unassigned'}</div>
                      <div className="text-[11px] text-[#6B4E42]">{String(r.branch_name)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <ManagerStatusBadge status={st} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && (
                          <select
                            value={st}
                            onChange={(e) =>
                              onRunAction(
                                () =>
                                  apiRequest(`/api/manager/${restaurantId}/reservations/${r.id}`, {
                                    method: 'PATCH',
                                    body: { status: e.target.value },
                                  }),
                                `Reservation marked ${e.target.value}.`
                              ).then(loadData)
                            }
                            className="px-2 py-1 rounded-lg border border-[#DFD1BE] text-[11px] font-semibold"
                          >
                            {['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              onRunAction(
                                () => apiRequest(`/api/manager/${restaurantId}/reservations/${r.id}`, { method: 'DELETE' }),
                                'Reservation deleted.'
                              ).then(loadData)
                            }
                            className="p-1.5 rounded-lg text-[#DC4545] hover:bg-[#FEF2F2] cursor-pointer"
                            title="Delete reservation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ManagerModal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Table Reservation">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/reservations`, {
                method: 'POST',
                body: {
                  branchId,
                  tableId: tableId || null,
                  customerName,
                  customerPhone,
                  partySize: Number(partySize || 2),
                  reservedFor,
                  specialRequests: specialRequests || undefined,
                },
              });
              setModalOpen(false);
              setCustomerName('');
              setCustomerPhone('');
              setSpecialRequests('');
              await loadData();
            }, 'Reservation scheduled.');
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Guest Name *</label>
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Phone *</label>
              <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Branch *</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Assign Table (optional)</label>
              <select value={tableId} onChange={(e) => setTableId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                <option value="">Auto / On arrival</option>
                {tables
                  .filter((t) => !branchId || t.branch_id === branchId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} ({t.capacity} seats)
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Party Size</label>
              <input type="number" min={1} max={40} value={partySize} onChange={(e) => setPartySize(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Date & Time *</label>
              <input type="datetime-local" required value={reservedFor} onChange={(e) => setReservedFor(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Special Requests</label>
            <input value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} placeholder="Window seat, birthday dessert, allergies..." className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
              Save Reservation
            </button>
          </div>
        </form>
      </ManagerModal>
    </div>
  );
}

// ============================================================================
// 4. CUSTOMER REQUESTS QUEUE
// ============================================================================
export function ManagerRequestsModule({
  restaurantId,
  branchScopeId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [waiters, setWaiters] = useState<Array<{ user_id: string; full_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const canEdit = canManagerDo(policy, 'requests', 'edit');

  const loadData = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{ requests: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/requests${qs}`);
      setRequests(res.requests);
      if (canManagerDo(policy, 'waiters', 'view') || canManagerDo(policy, 'staff', 'view')) {
        const w = await apiRequest<{ waiters: Array<{ user_id: string; full_name: string }> }>(
          `/api/manager/${restaurantId}/waiters`
        ).catch(() => ({ waiters: [] }));
        setWaiters(w.waiters);
      }
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, policy]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return requests.length === 0 ? (
    <ManagerEmptyState
      icon={<BellRing className="w-5 h-5" />}
      title="No Table Service Requests"
      description="Waiter calls, water refills, and bill requests from QR tables appear here with live response tracking."
    />
  ) : (
    <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] divide-y divide-[#EFE5D5]">
      {requests.map((r) => {
        const st = String(r.status || 'OPEN');
        return (
          <div key={String(r.id)} className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-extrabold text-sm text-[#2B1710]">Table {String(r.table_code)}</span>
                <span className="text-xs font-bold text-[#B4532A]">{String(r.type).replace(/_/g, ' ')}</span>
                <ManagerStatusBadge status={st} />
              </div>
              <div className="text-xs text-[#6B4E42] mt-0.5 font-mono tabular-nums">
                {String(r.branch_name)} · Waiting {Number(r.waiting_minutes || 0)}m
                {r.response_seconds ? ` · Resolved in ${Number(r.response_seconds)}s` : ''}
                {r.waiter_name ? ` · Assigned: ${String(r.waiter_name)}` : ''}
              </div>
            </div>

            {canEdit && st !== 'RESOLVED' && (
              <div className="flex flex-wrap items-center gap-2">
                {waiters.length > 0 && (
                  <select
                    value={String(r.assigned_waiter_id || '')}
                    onChange={(e) =>
                      onRunAction(
                        () =>
                          apiRequest(`/api/manager/${restaurantId}/requests/${r.id}`, {
                            method: 'PATCH',
                            body: { assignedWaiterId: e.target.value || undefined },
                          }),
                        'Request reassigned to waiter.'
                      ).then(loadData)
                    }
                    className="px-2.5 py-1.5 rounded-xl border border-[#DFD1BE] text-xs"
                  >
                    <option value="">Assign Waiter...</option>
                    {waiters.map((w) => (
                      <option key={w.user_id} value={w.user_id}>
                        {w.full_name}
                      </option>
                    ))}
                  </select>
                )}
                {st === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(
                        () =>
                          apiRequest(`/api/manager/${restaurantId}/requests/${r.id}`, {
                            method: 'PATCH',
                            body: { status: 'ACKNOWLEDGED' },
                          }),
                        'Request acknowledged.'
                      ).then(loadData)
                    }
                    className="px-3 py-1.5 rounded-xl border border-[#E5D9C8] bg-[#EFE5D5] text-[#B4532A] text-xs font-bold cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onRunAction(
                      () =>
                        apiRequest(`/api/manager/${restaurantId}/requests/${r.id}`, {
                          method: 'PATCH',
                          body: { status: 'RESOLVED' },
                        }),
                      'Service request resolved.'
                    ).then(loadData)
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#16A36A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// 5. WAITER MANAGEMENT
// ============================================================================
export function ManagerWaitersModule({
  restaurantId,
  refreshSignal,
}: {
  restaurantId: string;
  refreshSignal: number;
}) {
  const [waiters, setWaiters] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ waiters: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/waiters`)
      .then((res) => setWaiters(res.waiters))
      .finally(() => setLoading(false));
  }, [restaurantId, refreshSignal]);

  if (loading) return <div className="h-48 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return waiters.length === 0 ? (
    <ManagerEmptyState
      icon={<Users className="w-5 h-5" />}
      title="No Active Waiters Found"
      description="Waiter staff members assigned to your restaurant will show table load and response speeds here."
    />
  ) : (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {waiters.map((w) => (
        <div key={String(w.membership_id)} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-sm font-extrabold text-[#2B1710]">{String(w.full_name)}</div>
              <div className="text-[11px] font-mono text-[#6B4E42]">{String(w.role)} {w.phone ? `· ${String(w.phone)}` : ''}</div>
            </div>
            <ManagerStatusBadge status={w.shift_status ? 'ACTIVE' : 'OFF_SHIFT'} />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#F6EFE4] p-2.5">
              <div className="text-[10px] font-bold text-[#6B4E42] uppercase">Tables</div>
              <div className="text-base font-extrabold font-mono text-[#2B1710] tabular-nums">{Number(w.assigned_tables_count || 0)}</div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] p-2.5">
              <div className="text-[10px] font-bold text-[#6B4E42] uppercase">Open Req</div>
              <div className="text-base font-extrabold font-mono text-[#D97706] tabular-nums">{Number(w.active_requests_count || 0)}</div>
            </div>
            <div className="rounded-xl bg-[#F6EFE4] p-2.5">
              <div className="text-[10px] font-bold text-[#6B4E42] uppercase">Avg Resp</div>
              <div className="text-base font-extrabold font-mono text-[#16A36A] tabular-nums">
                {Math.round(Number(w.avg_response_seconds || 0))}s
              </div>
            </div>
          </div>
          <div className="text-xs text-[#6B4E42]">
            Assigned tables: <span className="font-mono font-semibold text-[#2B1710]">{w.assigned_table_codes ? String(w.assigned_table_codes) : 'None'}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// 6. KITCHEN MONITORING
// ============================================================================
export function ManagerKitchenModule({
  restaurantId,
  branchScopeId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [stations, setStations] = useState<Array<{ id: string; name: string; code: string; is_active: number }>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [outOfStock, setOutOfStock] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const canEdit = canManagerDo(policy, 'kitchen', 'edit') && canManagerDo(policy, 'orders', 'edit');

  const loadData = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{
        stations: Array<{ id: string; name: string; code: string; is_active: number }>;
        tickets: Array<Record<string, unknown>>;
        outOfStockItems: Array<{ id: string; name: string }>;
      }>(`/api/manager/${restaurantId}/kitchen${qs}`);
      setStations(res.stations);
      setTickets(res.tickets);
      setOutOfStock(res.outOfStockItems);
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-56 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Active Kitchen Tickets</div>
          <div className="text-2xl font-extrabold font-mono text-[#2B1710] mt-1 tabular-nums">{tickets.length}</div>
        </div>
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Delayed Tickets (&gt;20m)</div>
          <div className="text-2xl font-extrabold font-mono text-[#DC4545] mt-1 tabular-nums">
            {tickets.filter((t) => Number(t.elapsed_minutes || 0) > 20 && t.status !== 'READY').length}
          </div>
        </div>
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">86&apos;d / Out-of-Stock Dishes</div>
          <div className="text-2xl font-extrabold font-mono text-[#D97706] mt-1 tabular-nums">{outOfStock.length}</div>
        </div>
      </div>

      {tickets.length === 0 ? (
        <ManagerEmptyState
          icon={<ChefHat className="w-5 h-5" />}
          title="Kitchen Queue Clear"
          description="No active preparation tickets in kitchen stations right now."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tickets.map((t) => {
            const elapsed = Number(t.elapsed_minutes || 0);
            const delayed = elapsed > 20 && String(t.status) !== 'READY';
            const items = (t.items as Array<{ id: string; name: string; quantity: number }>) || [];
            return (
              <div key={String(t.id)} className={`rounded-2xl bg-[#FAF5ED] border p-4 space-y-3 ${delayed ? 'border-[#FECACA]' : 'border-[#E5D9C8]'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono font-extrabold text-sm text-[#2B1710]">
                      {String(t.order_number)} · {String(t.table_code)}
                    </div>
                    <div className={`text-[11px] font-mono tabular-nums flex items-center gap-1 ${delayed ? 'text-[#DC4545] font-bold' : 'text-[#6B4E42]'}`}>
                      <Flame className="w-3 h-3" /> {elapsed}m in prep {delayed ? '(SLA DELAY)' : ''}
                    </div>
                  </div>
                  <ManagerStatusBadge status={String(t.status)} />
                </div>

                <div className="space-y-1 text-xs border-t border-[#EFE5D5] pt-2">
                  {items.map((it) => (
                    <div key={it.id} className="flex justify-between">
                      <span className="font-semibold text-[#2B1710]">
                        <span className="font-mono text-[#B4532A]">{it.quantity}×</span> {it.name}
                      </span>
                    </div>
                  ))}
                </div>

                {canEdit && (
                  <div className="pt-2 border-t border-[#EFE5D5] flex flex-wrap items-center gap-2">
                    {stations.length > 0 && (
                      <select
                        value={String(t.assigned_station || '')}
                        onChange={(e) =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/orders/${t.id}`, {
                                method: 'PATCH',
                                body: { assignedStation: e.target.value },
                              }),
                            'Kitchen station updated.'
                          ).then(loadData)
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#DFD1BE] text-[11px]"
                      >
                        <option value="">Assign Station...</option>
                        {stations.map((s) => (
                          <option key={s.id} value={s.code}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(
                          () =>
                            apiRequest(`/api/manager/${restaurantId}/orders/${t.id}`, {
                              method: 'PATCH',
                              body: { isPriority: Number(t.is_priority) !== 1 },
                            }),
                          'Updated kitchen ticket priority.'
                        ).then(loadData)
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-[#E5D9C8] text-[11px] font-bold cursor-pointer"
                    >
                      {Number(t.is_priority) === 1 ? 'Standard' : 'Rush'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 7. SERVICE PERFORMANCE
// ============================================================================
export function ManagerServicePerfModule({
  restaurantId,
  branchScopeId,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  refreshSignal: number;
}) {
  const [data, setData] = useState<{
    metrics: Record<string, number>;
    recentReviews: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
    apiRequest<{ metrics: Record<string, number>; recentReviews: Array<Record<string, unknown>> }>(
      `/api/manager/${restaurantId}/service-perf${qs}`
    ).then(setData);
  }, [restaurantId, branchScopeId, refreshSignal]);

  if (!data) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  const m = data.metrics;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Avg Prep Turnaround</div>
          <div className="text-2xl font-extrabold font-mono text-[#2B1710] mt-1 tabular-nums">{m.avgPrepMinutes} min</div>
          <div className="text-[11px] text-[#6B4E42] mt-0.5">{m.servedOrders} / {m.totalOrders} orders served</div>
        </div>
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Avg Request Response</div>
          <div className="text-2xl font-extrabold font-mono text-[#B4532A] mt-1 tabular-nums">{m.avgResponseSeconds}s</div>
          <div className="text-[11px] text-[#6B4E42] mt-0.5">{m.resolvedRequests} / {m.totalRequests} requests resolved</div>
        </div>
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Overall Guest Rating</div>
          <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1 tabular-nums flex items-center gap-1.5">
            <Star className="w-5 h-5 fill-[#E6B15C]" /> {m.avgRating || '—'}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-0.5">{m.reviewCount} verified reviews</div>
        </div>
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
          <div className="text-[11px] font-bold uppercase text-[#6B4E42]">Food / Service Split</div>
          <div className="text-2xl font-extrabold font-mono text-[#16A36A] mt-1 tabular-nums">
            {m.avgFoodRating || '—'} / {m.avgServiceRating || '—'}
          </div>
          <div className="text-[11px] text-[#6B4E42] mt-0.5">Out of 5.0</div>
        </div>
      </div>

      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5D9C8] text-sm font-bold text-[#2B1710]">
          Recent Guest Reviews & Feedback
        </div>
        {data.recentReviews.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B4E42]">No guest reviews submitted yet.</div>
        ) : (
          <div className="divide-y divide-[#EFE5D5]">
            {data.recentReviews.map((rev) => (
              <div key={String(rev.id)} className="px-5 py-3.5 flex items-start justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-[#2B1710]">{rev.customer_name ? String(rev.customer_name) : 'Verified Guest'}</div>
                  <p className="text-[#44261B] mt-0.5">{rev.comment ? String(rev.comment) : 'No written comment.'}</p>
                </div>
                <span className="font-mono font-bold text-[#E6B15C] whitespace-nowrap">★ {Number(rev.rating)}/5</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
