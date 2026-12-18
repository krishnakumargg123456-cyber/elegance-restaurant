import { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise, type OrderRecord, type ServiceRequestRecord } from '../../types/sanju';
import {
  ConfirmDialog,
  OwnerEmptyState,
  OwnerModal,
  OwnerStatusBadge,
  type OwnerBranch,
  type OwnerCommandCenterPayload,
} from './ownerTypes';

export function OwnerOrdersModule({
  restaurantId,
  orders,
  onRunAction,
}: {
  restaurantId: string;
  orders: OrderRecord[];
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'QR' | 'POS'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (channelFilter !== 'ALL' && o.source !== channelFilter) return false;
    if (
      search &&
      !o.order_number.toLowerCase().includes(search.toLowerCase()) &&
      !(o.table_code || '').toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const nextState = (status: string): { label: string; next: string } | null => {
    if (status === 'CREATED') return { label: 'Accept Order', next: 'ACCEPTED' };
    if (status === 'ACCEPTED') return { label: 'Start Preparing', next: 'PREPARING' };
    if (status === 'PREPARING') return { label: 'Mark Ready', next: 'READY' };
    if (status === 'READY') return { label: 'Mark Served', next: 'SERVED' };
    if (status === 'SERVED') return { label: 'Complete', next: 'COMPLETED' };
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'CREATED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                statusFilter === s ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#EFE5D5] p-1">
            {(['ALL', 'QR', 'POS'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChannelFilter(c)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  channelFilter === c ? 'bg-[#FAF5ED] text-[#2B1710]' : 'text-[#6B4E42]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B4E42] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order # or Table..."
              className="pl-8 pr-3 py-2 rounded-xl border border-[#DFD1BE] text-xs w-44"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <OwnerEmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title="No orders match this view"
          description="Try clearing the status filter or place a new order via Table QR / POS."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42] font-semibold">
                <tr>
                  <th className="px-5 py-3.5">Order #</th>
                  <th className="px-4 py-3.5">Table</th>
                  <th className="px-4 py-3.5">Channel</th>
                  <th className="px-4 py-3.5">Items</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5D5]">
                {filtered.map((o) => {
                  const nx = nextState(o.status);
                  return (
                    <tr key={o.id} className="hover:bg-[#F6EFE4]">
                      <td className="px-5 py-3.5 font-mono font-bold text-[#2B1710]">{o.order_number}</td>
                      <td className="px-4 py-3.5 font-mono text-[#B4532A] font-semibold">{o.table_code || '—'}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#44261B]">{o.source}</td>
                      <td className="px-4 py-3.5 text-[#44261B] max-w-xs truncate">
                        {o.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[#2B1710]">
                        {formatPaise(o.total_paise)}
                      </td>
                      <td className="px-4 py-3.5">
                        <OwnerStatusBadge status={o.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(o)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] text-[11px] font-semibold text-[#2B1710] cursor-pointer"
                          >
                            Details
                          </button>
                          {nx && (
                            <button
                              type="button"
                              onClick={() =>
                                onRunAction(
                                  () =>
                                    apiRequest(`/api/ops/${restaurantId}/orders/${o.id}/status`, {
                                      method: 'PATCH',
                                      body: { status: nx.next },
                                    }),
                                  `Order ${o.order_number} moved to ${nx.next}.`
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#B4532A] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              {nx.label}
                            </button>
                          )}
                          {(o.status === 'CREATED' || o.status === 'ACCEPTED') && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(o)}
                              className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] text-[11px] font-bold cursor-pointer"
                            >
                              Cancel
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
        </div>
      )}

      <OwnerModal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Order ${selectedOrder?.order_number || ''}`}
        subtitle={`Table ${selectedOrder?.table_code || ''} · Source ${selectedOrder?.source || ''}`}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <OwnerStatusBadge status={selectedOrder.status} />
              <span className="font-mono text-[#6B4E42]">{new Date(selectedOrder.created_at).toLocaleString()}</span>
            </div>
            <div className="rounded-xl border border-[#E5D9C8] divide-y divide-[#EFE5D5]">
              {selectedOrder.items.map((it) => (
                <div key={it.id} className="p-3 flex justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">{it.name} × {it.quantity}</div>
                    {it.instructions && <div className="text-[11px] text-[#6B4E42]">Note: {it.instructions}</div>}
                  </div>
                  <div className="font-mono font-bold text-[#2B1710]">{formatPaise(it.line_total_paise)}</div>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-xs pt-2 border-t border-[#E5D9C8]">
              <div className="flex justify-between text-[#6B4E42]">
                <span>Subtotal</span>
                <span className="font-mono">{formatPaise(selectedOrder.subtotal_paise)}</span>
              </div>
              <div className="flex justify-between text-[#6B4E42]">
                <span>GST</span>
                <span className="font-mono">{formatPaise(selectedOrder.gst_paise)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#2B1710] pt-1">
                <span>Total</span>
                <span className="font-mono">{formatPaise(selectedOrder.total_paise)}</span>
              </div>
            </div>
          </div>
        )}
      </OwnerModal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel Order ${cancelTarget?.order_number || ''}?`}
        description="Orders can only be cancelled before kitchen preparation starts."
        requireReason
        reasonPlaceholder="Reason for cancellation (e.g. Guest changed mind)"
        confirmLabel="Cancel Order"
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await onRunAction(
            () =>
              apiRequest(`/api/ops/${restaurantId}/orders/${cancelTarget.id}/status`, {
                method: 'PATCH',
                body: { status: 'CANCELLED', reason },
              }),
            `Order ${cancelTarget.order_number} cancelled.`
          );
        }}
      />
    </div>
  );
}

export function OwnerKitchenModule({
  restaurantId,
  data,
  orders,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  orders: OrderRecord[];
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (p: string) => void;
}) {
  const [devices, setDevices] = useState<Array<{ id: string; device_name: string; pairing_code: string; is_active: number }>>([]);
  const [pairedToken, setPairedToken] = useState('');
  const [stationName, setStationName] = useState('');
  const [stationCode, setStationCode] = useState('');

  useEffect(() => {
    apiRequest<{ devices: typeof devices }>(`/api/ops/${restaurantId}/kitchen-devices`)
      .then((res) => setDevices(res.devices))
      .catch(() => {});
  }, [restaurantId]);

  const activeKitchenOrders = orders.filter((o) => ['CREATED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Kitchen Operations & KDS Pairing</h2>
          <p className="text-xs text-[#6B4E42]">
            {activeKitchenOrders.length} active kitchen ticket(s) · {data.kitchenStats.delayedCount} delayed &gt;20m · Avg prep{' '}
            {data.kitchenStats.avgPrepMinutes} min
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateRoute(`/kitchen?restaurantId=${restaurantId}`)}
          className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ChefHat className="w-4 h-4" /> Launch Full-Screen Kitchen Display
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/kitchen/stations`, {
                  method: 'POST',
                  body: { name: stationName, code: stationCode },
                });
                setStationName('');
                setStationCode('');
              }, 'Kitchen prep station added.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710]">Kitchen Stations (Grill / Tandoor / Bar)</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input type="text" required value={stationName} onChange={(e) => setStationName(e.target.value)} placeholder="Station Name" className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
              <input type="text" required value={stationCode} onChange={(e) => setStationCode(e.target.value)} placeholder="Code (GRILL)" className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono uppercase" />
            </div>
            <button type="submit" className="w-full py-2 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
              Add Station
            </button>
            <div className="space-y-1.5 pt-2">
              {data.kitchenStats.stations.map((st) => (
                <div key={st.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] text-xs">
                  <span className="font-semibold text-[#2B1710]">{st.name} <span className="font-mono text-[#B4532A]">({st.code})</span></span>
                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(
                        () => apiRequest(`/api/owner/${restaurantId}/kitchen/stations/${st.id}`, { method: 'DELETE' }),
                        'Kitchen station removed.'
                      )
                    }
                    className="text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </form>

          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] text-white p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#E6B15C]" /> Dedicated KDS Screen Pairing
            </h3>
            <p className="text-xs text-[#D8C7B4]">
              Issue a dedicated kitchen-display token for wall tablets without exposing owner credentials.
            </p>
            <button
              type="button"
              onClick={async () => {
                const branchId = data.branches[0]?.id;
                if (!branchId) return;
                const res = await apiRequest<{ deviceToken: string }>(`/api/ops/${restaurantId}/kitchen-devices`, {
                  method: 'POST',
                  body: { branchId, deviceName: `Kitchen Screen #${devices.length + 1}` },
                });
                setPairedToken(res.deviceToken);
                const list = await apiRequest<{ devices: typeof devices }>(`/api/ops/${restaurantId}/kitchen-devices`);
                setDevices(list.devices);
              }}
              className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
            >
              Generate New KDS Device Token
            </button>
            {pairedToken && (
              <div className="p-3 rounded-xl bg-[#2B1710] border border-[#16A34A]/40 text-xs">
                <div className="text-[#22C55E] font-bold">Copy KDS Token (shown once):</div>
                <div className="font-mono text-white break-all select-all mt-1">{pairedToken}</div>
              </div>
            )}
            <div className="text-[11px] text-[#D8C7B4]">Active paired screens: {devices.length}</div>
          </div>
        </div>

        <div className="xl:col-span-7 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <h3 className="text-base font-bold text-[#2B1710]">Live Kitchen Ticket Monitor</h3>
          {activeKitchenOrders.length === 0 ? (
            <OwnerEmptyState
              icon={<ChefHat className="w-5 h-5" />}
              title="Kitchen queue is clear"
              description="All orders have been served or completed."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeKitchenOrders.map((o) => (
                <div key={o.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-sm text-[#2B1710]">
                      {o.order_number} · {o.table_code}
                    </span>
                    <OwnerStatusBadge status={o.status} />
                  </div>
                  <ul className="space-y-1 text-xs text-[#44261B]">
                    {o.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>{it.name} × {it.quantity}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5D9C8] gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(
                          () =>
                            apiRequest(`/api/ops/${restaurantId}/orders/${o.id}/priority`, {
                              method: 'PATCH',
                              body: { isPriority: !o.is_priority },
                            }),
                          o.is_priority ? 'Priority cleared.' : 'Order prioritized.'
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        o.is_priority ? 'bg-[#D97706] text-white' : 'border border-[#E5D9C8] text-[#44261B]'
                      }`}
                    >
                      {o.is_priority ? 'PRIORITY' : 'Rush'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next =
                          o.status === 'CREATED'
                            ? 'ACCEPTED'
                            : o.status === 'ACCEPTED'
                            ? 'PREPARING'
                            : o.status === 'PREPARING'
                            ? 'READY'
                            : 'SERVED';
                        onRunAction(
                          () =>
                            apiRequest(`/api/ops/${restaurantId}/orders/${o.id}/status`, {
                              method: 'PATCH',
                              body: { status: next },
                            }),
                          `Ticket updated to ${next}.`
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#B4532A] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Advance Ticket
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

export function OwnerWaitersModule({
  restaurantId,
  staffMembers,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  staffMembers: Array<{ user_id: string; full_name: string; role: string }>;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (p: string) => void;
}) {
  const [requests, setRequests] = useState<ServiceRequestRecord[]>([]);

  const loadReqs = () => {
    apiRequest<{ requests: ServiceRequestRecord[] }>(`/api/ops/${restaurantId}/service-requests`)
      .then((res) => setRequests(res.requests))
      .catch(() => {});
  };

  useEffect(() => {
    loadReqs();
  }, [restaurantId]);

  const waiters = staffMembers.filter((m) => m.role === 'WAITER' || m.role === 'MANAGER');

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Waiter & Table Service Desk</h2>
          <p className="text-xs text-[#6B4E42]">
            {waiters.length} active service staff · {requests.filter((r) => r.status !== 'RESOLVED').length} open guest requests
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateRoute(`/staff?restaurantId=${restaurantId}`)}
          className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
        >
          Open Waiter Mobile View
        </button>
      </div>

      {requests.length === 0 ? (
        <OwnerEmptyState
          icon={<BellRing className="w-5 h-5" />}
          title="No pending guest service calls"
          description="Waiter calls, water requests, and bill requests from QR table sessions appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((sr) => (
            <div key={sr.id} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#2B1710]">{sr.table_code}</span>
                  <OwnerStatusBadge status={sr.status} />
                </div>
                <div className="text-xs font-semibold text-[#B4532A] mt-1">{sr.type.replace(/_/g, ' ')}</div>
                {sr.note && <div className="text-xs text-[#6B4E42] mt-0.5">{sr.note}</div>}
              </div>
              {sr.status !== 'RESOLVED' && (
                <button
                  type="button"
                  onClick={() =>
                    onRunAction(async () => {
                      await apiRequest(`/api/ops/${restaurantId}/service-requests/${sr.id}`, {
                        method: 'PATCH',
                        body: { status: 'RESOLVED' },
                      });
                      loadReqs();
                    }, `Resolved service call for ${sr.table_code}.`)
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Resolve
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerStaffModule({
  restaurantId,
  branches,
  staffMembers,
  mfaEnabled,
  onRunAction,
}: {
  restaurantId: string;
  branches: OwnerBranch[];
  staffMembers: Array<{
    membership_id: string;
    user_id: string;
    full_name: string;
    role: string;
    email: string | null;
    username: string | null;
    phone?: string | null;
    status: string;
  }>;
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'MANAGER' | 'KITCHEN' | 'WAITER' | 'POS'>('WAITER');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<(typeof staffMembers)[number] | null>(null);

  if (!mfaEnabled) {
    return (
      <OwnerEmptyState
        icon={<ShieldAlert className="w-5 h-5 text-[#F59E0B]" />}
        title="Enable TOTP MFA to Manage Staff"
        description="SANJU security policy requires multi-factor authentication before viewing or modifying staff credentials and roles."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Staff & Team Directory</h2>
          <p className="text-xs text-[#6B4E42]">
            {staffMembers.length} team member(s) scoped strictly to this restaurant organization
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Staff Member
        </button>
      </div>

      {staffMembers.length === 0 ? (
        <OwnerEmptyState
          icon={<Users className="w-5 h-5" />}
          title="No team members added yet"
          description="Create Manager, Kitchen, Waiter, or POS Cashier accounts."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42] font-semibold">
                <tr>
                  <th className="px-5 py-3.5">Staff Member</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Login Identity</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5D5]">
                {staffMembers.map((m) => (
                  <tr key={m.membership_id} className="hover:bg-[#F6EFE4]">
                    <td className="px-5 py-3.5 font-bold text-[#2B1710]">{m.full_name}</td>
                    <td className="px-4 py-3.5">
                      {m.role === 'OWNER' ? (
                        <span className="font-mono font-bold text-[#E6B15C]">OWNER</span>
                      ) : (
                        <select
                          value={m.role}
                          onChange={(e) =>
                            onRunAction(
                              () =>
                                apiRequest(`/api/owner/${restaurantId}/staff/${m.membership_id}`, {
                                  method: 'PATCH',
                                  body: { role: e.target.value },
                                }),
                              `Updated ${m.full_name}'s role to ${e.target.value}.`
                            )
                          }
                          className="px-2.5 py-1 rounded-lg border border-[#DFD1BE] text-xs font-semibold"
                        >
                          <option value="MANAGER">MANAGER</option>
                          <option value="KITCHEN">KITCHEN</option>
                          <option value="WAITER">WAITER</option>
                          <option value="POS">POS</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#44261B]">{m.email || m.username || '—'}</td>
                    <td className="px-4 py-3.5">
                      <OwnerStatusBadge status={m.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {m.role !== 'OWNER' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onRunAction(
                                () =>
                                  apiRequest(`/api/owner/${restaurantId}/staff/${m.membership_id}`, {
                                    method: 'PATCH',
                                    body: { status: m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' },
                                  }),
                                `${m.full_name} ${m.status === 'ACTIVE' ? 'suspended' : 'reactivated'}.`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] text-[11px] font-semibold text-[#2B1710] cursor-pointer"
                          >
                            {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRunAction(
                                () =>
                                  apiRequest(`/api/owner/${restaurantId}/staff/${m.membership_id}/revoke-sessions`, {
                                    method: 'POST',
                                  }),
                                `All sessions & sockets revoked for ${m.full_name}.`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] text-[11px] font-semibold text-[#44261B] cursor-pointer"
                          >
                            Revoke Sessions
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                            aria-label="Remove staff"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <OwnerModal open={showCreate} onClose={() => setShowCreate(false)} title="Create Restaurant Staff Account">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAction(async () => {
              await apiRequest(`/api/restaurants/${restaurantId}/staff`, {
                method: 'POST',
                body: {
                  fullName,
                  role,
                  username: username || undefined,
                  email: email || undefined,
                  tempPassword,
                  branchIds: branches.map((b) => b.id),
                },
              });
              setFullName('');
              setUsername('');
              setEmail('');
              setTempPassword('');
              setShowCreate(false);
            }, 'Staff account provisioned.');
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Full Name</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Role (Restaurant Scoped)</label>
              <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
                <option value="WAITER">WAITER</option>
                <option value="KITCHEN">KITCHEN</option>
                <option value="POS">POS CASHIER</option>
                <option value="MANAGER">MANAGER</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Username</label>
              <input type="text" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="waiter_rohan" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Email (optional)</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Temporary Password (min 8 chars)</label>
            <input type="password" required minLength={8} value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] text-xs font-semibold text-[#44261B] cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">Provision Staff</button>
          </div>
        </form>
      </OwnerModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.full_name || 'Staff Member'}?`}
        description="This revokes all active sessions and disconnects their live operational screens immediately."
        confirmLabel="Remove Staff"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onRunAction(
            () => apiRequest(`/api/restaurants/${restaurantId}/staff/${deleteTarget.membership_id}`, { method: 'DELETE' }),
            `${deleteTarget.full_name} removed.`
          );
        }}
      />
    </div>
  );
}

export function OwnerAttendanceModule({
  restaurantId,
  branches,
  staffMembers,
  onRunAction,
}: {
  restaurantId: string;
  branches: OwnerBranch[];
  staffMembers: Array<{ user_id: string; full_name: string; role: string }>;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [attendance, setAttendance] = useState<
    Array<{ id: string; full_name: string; role: string; branch_name: string; shift_date: string; status: string; check_in_at: string | null }>
  >([]);
  const [shifts, setShifts] = useState<
    Array<{ id: string; full_name: string; role: string; branch_name: string; shift_name: string; status: string; started_at: string }>
  >([]);
  const [attUserId, setAttUserId] = useState(staffMembers[0]?.user_id || '');
  const [attStatus, setAttStatus] = useState<'PRESENT' | 'WORKING' | 'LATE' | 'ABSENT' | 'LEAVE'>('PRESENT');
  const [shiftName, setShiftName] = useState('Evening Dinner Shift');

  const loadAttendance = () => {
    apiRequest<{ attendance: typeof attendance; shifts: typeof shifts }>(`/api/owner/${restaurantId}/attendance`)
      .then((res) => {
        setAttendance(res.attendance);
        setShifts(res.shifts);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAttendance();
  }, [restaurantId]);

  useEffect(() => {
    if (!attUserId && staffMembers[0]) setAttUserId(staffMembers[0].user_id);
  }, [staffMembers, attUserId]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const branchId = branches[0]?.id;
              if (!branchId || !attUserId) return;
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/attendance`, {
                  method: 'POST',
                  body: {
                    userId: attUserId,
                    branchId,
                    shiftDate: new Date().toISOString().slice(0, 10),
                    status: attStatus,
                  },
                });
                loadAttendance();
              }, 'Attendance recorded.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Mark Today&apos;s Attendance
            </h3>
            <select value={attUserId} onChange={(e) => setAttUserId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
              {staffMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.full_name} ({m.role})</option>
              ))}
            </select>
            <select value={attStatus} onChange={(e) => setAttStatus(e.target.value as typeof attStatus)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
              <option value="PRESENT">Present</option>
              <option value="WORKING">Working</option>
              <option value="LATE">Late</option>
              <option value="ABSENT">Absent</option>
              <option value="LEAVE">On Leave</option>
            </select>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
              Save Attendance
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const branchId = branches[0]?.id;
              if (!branchId || !attUserId) return;
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/shifts`, {
                  method: 'POST',
                  body: { userId: attUserId, branchId, shiftName },
                });
                loadAttendance();
              }, 'Active shift started.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#B4532A]" /> Start Live Staff Shift
            </h3>
            <input type="text" required value={shiftName} onChange={(e) => setShiftName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
              Clock In Staff Shift
            </button>
          </form>
        </div>

        <div className="xl:col-span-8 space-y-5">
          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#2B1710]">Active & Recent Shifts</h3>
            {shifts.length === 0 ? (
              <p className="text-xs text-[#6B4E42] py-4">No staff shifts started yet.</p>
            ) : (
              <div className="space-y-2">
                {shifts.map((s) => (
                  <div key={s.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#2B1710]">{s.full_name} · {s.shift_name}</div>
                      <div className="text-[11px] text-[#6B4E42]">{s.role} · {s.branch_name}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <OwnerStatusBadge status={s.status} />
                      {s.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/owner/${restaurantId}/shifts/${s.id}/end`, { method: 'PATCH' });
                              loadAttendance();
                            }, 'Shift ended.')
                          }
                          className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] bg-[#FAF5ED] text-[11px] font-bold text-[#2B1710] cursor-pointer"
                        >
                          End Shift
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#2B1710]">Attendance Logs</h3>
            {attendance.length === 0 ? (
              <p className="text-xs text-[#6B4E42] py-4">No attendance entries logged yet.</p>
            ) : (
              <div className="space-y-2">
                {attendance.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#E5D9C8] px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#2B1710]">{a.full_name}</span>{' '}
                      <span className="text-[#6B4E42]">({a.role || 'STAFF'}) · {a.shift_date}</span>
                    </div>
                    <OwnerStatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
