import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  MapPin,
  Plus,
  RefreshCw,
  Truck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import { LuxuryEmptyState, LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import { formatElapsedMinutes, safeJsonArray, type UnifiedOrderRow } from './adminTypes';

/* ============================================================================
 * 1. RESERVATIONS MANAGEMENT VIEW (Conflict-checked Table Assignment & Lifecycle)
 * ============================================================================ */
export function AdminReservationsView({
  searchQuery,
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  searchQuery: string;
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [reservations, setReservations] = useState<Array<Record<string, unknown>>>([]);
  const [tables, setTables] = useState<Array<{ id: string; code: string; capacity: number; status: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [assignModal, setAssignModal] = useState<Record<string, unknown> | null>(null);
  const [selectedTableCode, setSelectedTableCode] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{
      reservations: Array<Record<string, unknown>>;
      tables: Array<{ id: string; code: string; capacity: number; status: string }>;
    }>('/api/admin/restaurant/reservations')
      .then((res) => {
        setReservations(res.reservations || []);
        setTables(res.tables || []);
      })
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load reservations.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function updateReservation(id: string, body: Record<string, unknown>, msg: string) {
    setSaving(true);
    try {
      await apiRequest(`/api/admin/restaurant/reservations/${id}`, {
        method: 'PATCH',
        body,
      });
      onNotify('success', msg);
      setAssignModal(null);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update reservation.');
    } finally {
      setSaving(false);
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = reservations.filter((r) => {
    if (statusFilter !== 'ALL' && String(r.status) !== statusFilter) return false;
    if (!q) return true;
    return (
      String(r.customer_name || '').toLowerCase().includes(q) ||
      String(r.customer_phone || '').toLowerCase().includes(q) ||
      String(r.table_code || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Table Reservations</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {reservations.filter((r) => r.status === 'PENDING').length} pending approval ·{' '}
            {reservations.filter((r) => ['CONFIRMED', 'ARRIVED', 'SEATED'].includes(String(r.status))).length}{' '}
            confirmed bookings
          </p>
        </div>

        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Refresh Bookings</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['ALL', 'PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#111111] text-[#C6A15B]'
                : 'bg-white border border-[#E7E0D3] text-[#242424] hover:border-[#C6A15B]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No Matching Reservations"
          description="Guest table bookings for this status or search filter will appear here."
        />
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Date &amp; Slot</th>
                  <th className="px-4 py-3">Party &amp; Zone</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {filtered.map((r) => {
                  const id = String(r.id);
                  const status = String(r.status || 'PENDING');
                  return (
                    <tr key={id} className="hover:bg-[#FAF8F4] transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#111111]">{String(r.customer_name)}</p>
                        <p className="text-[11px] text-[#74785A]">
                          {String(r.customer_phone)}
                          {r.occasion ? ` · ${String(r.occasion)}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#111111] tabular-nums whitespace-nowrap">
                        {String(r.reserved_for)}
                      </td>
                      <td className="px-4 py-3 text-[#242424]">
                        {Number(r.party_size)} guests · {String(r.seating_zone || 'Main Dining Hall')}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#9C7632]">
                        {r.table_code ? String(r.table_code) : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#111111]">{status}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAssignModal(r);
                              setSelectedTableCode(String(r.table_code || tables[0]?.code || ''));
                            }}
                            className="rounded-lg border border-[#E7E0D3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                          >
                            Assign Table
                          </button>
                          {status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReservation(id, { status: 'CONFIRMED' }, 'Reservation confirmed.')
                              }
                              className="rounded-lg bg-[#111111] px-2.5 py-1 text-[11px] font-medium text-[#F8F5EF] cursor-pointer"
                            >
                              Confirm
                            </button>
                          )}
                          {status === 'CONFIRMED' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReservation(id, { status: 'SEATED' }, 'Guest seated at table.')
                              }
                              className="rounded-lg bg-[#5F6C50] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                            >
                              Seat
                            </button>
                          )}
                          {['CONFIRMED', 'ARRIVED', 'SEATED'].includes(status) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReservation(id, { status: 'COMPLETED' }, 'Reservation completed.')
                              }
                              className="rounded-lg border border-[#E7E0D3] px-2.5 py-1 text-[11px] font-medium text-[#5F6C50] cursor-pointer"
                            >
                              Complete
                            </button>
                          )}
                          {!['CANCELLED', 'COMPLETED'].includes(status) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReservation(id, { status: 'CANCELLED' }, 'Reservation cancelled.')
                              }
                              className="rounded-lg border border-[#9E2A2B]/30 px-2.5 py-1 text-[11px] font-medium text-[#9E2A2B] cursor-pointer"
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

      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-luxury text-xl text-[#111111]">
                Assign Table for {String(assignModal.customer_name)}
              </h3>
              <button type="button" onClick={() => setAssignModal(null)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#74785A]">
              {Number(assignModal.party_size)} guests · {String(assignModal.reserved_for)}
            </p>
            <select
              value={selectedTableCode}
              onChange={(e) => setSelectedTableCode(e.target.value)}
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
            >
              {tables.map((t) => (
                <option key={t.id} value={t.code}>
                  {t.code} ({t.capacity} seats · {t.status})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  updateReservation(
                    String(assignModal.id),
                    { tableCode: selectedTableCode, status: 'CONFIRMED' },
                    `Assigned ${selectedTableCode} & confirmed booking.`
                  )
                }
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                {saving ? 'Assigning...' : 'Confirm & Assign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. FLOOR & TABLE MANAGEMENT VIEW
 * ============================================================================ */
export function AdminTablesView({
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [floors, setFloors] = useState<Array<{ id: string; name: string }>>([]);
  const [tables, setTables] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newCapacity, setNewCapacity] = useState('4');
  const [newFloorId, setNewFloorId] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{
      floors: Array<{ id: string; name: string }>;
      tables: Array<Record<string, unknown>>;
    }>('/api/admin/restaurant/tables')
      .then((res) => {
        setFloors(res.floors || []);
        setTables(res.tables || []);
        if (res.floors?.[0]?.id) {
          setNewFloorId((prev) => prev || res.floors[0].id);
        }
      })
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load floor tables.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function updateTableStatus(tableId: string, status: string) {
    try {
      await apiRequest(`/api/admin/restaurant/tables/${tableId}`, {
        method: 'PATCH',
        body: { status },
      });
      onNotify('success', `Table marked ${status.replace(/_/g, ' ')}.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update table.');
    }
  }

  async function createTable(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/restaurant/tables', {
        method: 'POST',
        body: {
          floorId: newFloorId || floors[0]?.id || 'floor_rb_main',
          code: newCode.trim().toUpperCase(),
          capacity: Math.max(1, Number(newCapacity || 4)),
        },
      });
      setAddOpen(false);
      setNewCode('');
      onNotify('success', 'New table & QR code added to floor.');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create table.');
    }
  }

  const counts = {
    available: tables.filter((t) => t.status === 'AVAILABLE').length,
    occupied: tables.filter((t) => ['OCCUPIED', 'IN_SERVICE'].includes(String(t.status))).length,
    reserved: tables.filter((t) => t.status === 'RESERVED').length,
    cleaning: tables.filter((t) => t.status === 'CLEANING').length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Floor &amp; Table Management</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {counts.available} available · {counts.occupied} occupied · {counts.reserved} reserved ·{' '}
            {counts.cleaning} cleaning
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer self-start"
        >
          <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Add Table</span>
        </button>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : tables.length === 0 ? (
        <LuxuryEmptyState
          icon={<Utensils className="h-5 w-5" />}
          title="No Tables Configured"
          description="Add your dining room tables to track occupancy, QR menus, and reservations."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((t) => {
            const status = String(t.status || 'AVAILABLE');
            const cardTone =
              status === 'AVAILABLE'
                ? 'border-[#5F6C50]/35 bg-white'
                : status === 'OCCUPIED' || status === 'IN_SERVICE'
                ? 'border-[#B85D3B]/45 bg-[#FFFDFB]'
                : status === 'RESERVED'
                ? 'border-[#C6A15B]/55 bg-[#FFFDF8]'
                : 'border-[#E7E0D3] bg-[#FAF8F4]';

            return (
              <div key={String(t.id)} className={`rounded-2xl border p-5 space-y-3 ${cardTone}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-luxury text-2xl text-[#111111]">{String(t.code)}</h3>
                    <p className="text-xs text-[#74785A]">
                      {String(t.floor_name || 'Main Floor')} · {Number(t.capacity)} seats
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#9C7632]">
                    {status.replace(/_/g, ' ')}
                  </span>
                </div>

                {Boolean(t.qr_token) && (
                  <p className="text-[11px] font-mono text-[#74785A] truncate">
                    QR: /q/{String(t.qr_token)}
                  </p>
                )}

                <select
                  value={status}
                  onChange={(e) => updateTableStatus(String(t.id), e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium text-[#111111]"
                >
                  {['AVAILABLE', 'OCCUPIED', 'IN_SERVICE', 'RESERVED', 'CLEANING'].map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={createTable}
            className="w-full max-w-md rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-luxury text-xl text-[#111111]">Add Dining Table</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium mb-1">Floor / Zone</label>
                <select
                  value={newFloorId}
                  onChange={(e) => setNewFloorId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                >
                  {floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Table Code</label>
                  <input
                    type="text"
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="T-14"
                    className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Seats</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                Create Table
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. KITCHEN QUEUE VIEW
 * ============================================================================ */
export function AdminKitchenView({
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [orders, setOrders] = useState<UnifiedOrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ orders: UnifiedOrderRow[] }>('/api/admin/restaurant/orders')
      .then((res) => setOrders(res.orders || []))
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load kitchen queue.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function moveOrder(orderId: string, status: string) {
    try {
      await apiRequest(`/api/elegance/manager/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      onNotify('success', `Ticket updated to ${status.replace(/_/g, ' ')}.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Kitchen update failed.');
    }
  }

  async function togglePriority(order: UnifiedOrderRow) {
    try {
      await apiRequest(`/api/admin/restaurant/orders/${order.id}/priority`, {
        method: 'PATCH',
        body: { isPriority: !order.is_priority },
      });
      load();
      onAfterMutation();
    } catch {
      onNotify('error', 'Unable to change ticket priority.');
    }
  }

  const incoming = orders.filter((o) => ['ORDER_PLACED', 'ORDER_CONFIRMED'].includes(o.status));
  const preparing = orders.filter((o) => o.status === 'PREPARING');
  const ready = orders.filter((o) => o.status === 'READY_FOR_PICKUP');

  const lanes = [
    { title: 'New Tickets', items: incoming, nextStatus: 'PREPARING', nextLabel: 'Start Cooking' },
    { title: 'Preparing on Line', items: preparing, nextStatus: 'READY_FOR_PICKUP', nextLabel: 'Mark Ready' },
    { title: 'Ready at Kitchen Pass', items: ready, nextStatus: 'DELIVERED', nextLabel: 'Serve / Complete' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Kitchen Queue</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {incoming.length} queued · {preparing.length} cooking · {ready.length} ready at pass
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium text-[#111111] cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Sync Pass</span>
        </button>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : incoming.length + preparing.length + ready.length === 0 ? (
        <LuxuryEmptyState
          icon={<ChefHat className="h-5 w-5" />}
          title="Kitchen Pass Clear"
          description="Incoming online orders, QR dining tickets, and POS orders will appear here live."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {lanes.map((lane) => (
            <div key={lane.title} className="rounded-2xl border border-[#E7E0D3] bg-[#FAF8F4] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E7E0D3] pb-2.5">
                <h3 className="text-xs font-semibold text-[#111111]">{lane.title}</h3>
                <span className="font-mono text-xs font-semibold text-[#9C7632] tabular-nums">
                  {lane.items.length}
                </span>
              </div>

              {lane.items.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8A867D]">No tickets in this stage</p>
              ) : (
                lane.items.map((o) => {
                  const dishes = safeJsonArray<{
                    name?: string;
                    quantity?: number;
                    variant?: string | null;
                    spiceLevel?: string | null;
                  }>(o.items_json, []);
                  return (
                    <div
                      key={o.id}
                      className={`rounded-xl border bg-white p-4 space-y-3 ${
                        o.is_priority ? 'border-[#B85D3B]/65' : 'border-[#E7E0D3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-[#111111]">
                          #{o.order_number}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#74785A] tabular-nums">
                            <Clock className="h-3 w-3" />
                            {formatElapsedMinutes(o.created_at)}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePriority(o)}
                            title="Toggle Priority"
                            className={`rounded-lg p-1 cursor-pointer ${
                              o.is_priority ? 'bg-[#B85D3B]/15 text-[#B85D3B]' : 'text-[#8A867D]'
                            }`}
                          >
                            <Flame className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#74785A]">
                        {o.order_type.replace(/_/g, ' ')} ·{' '}
                        {o.table_code ? `Table ${o.table_code}` : o.customer_name}
                      </p>

                      <ul className="space-y-1 text-xs text-[#111111] border-t border-[#E7E0D3]/60 pt-2">
                        {dishes.map((d, idx) => (
                          <li key={idx}>
                            <span className="font-semibold">{Number(d.quantity || 1)}×</span>{' '}
                            {String(d.name || 'Dish')}
                            {(d.variant || d.spiceLevel) && (
                              <span className="text-[11px] text-[#74785A]">
                                {' '}
                                ({[d.variant, d.spiceLevel].filter(Boolean).join(', ')})
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>

                      {o.instructions && (
                        <p className="text-[11px] italic text-[#9C7632]">Note: {o.instructions}</p>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          moveOrder(
                            o.id,
                            o.order_type === 'DELIVERY' && lane.nextStatus === 'DELIVERED'
                              ? 'OUT_FOR_DELIVERY'
                              : lane.nextStatus
                          )
                        }
                        className="w-full rounded-xl bg-[#111111] py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#C6A15B] hover:text-[#111111] transition-colors cursor-pointer"
                      >
                        {o.order_type === 'DELIVERY' && lane.nextStatus === 'DELIVERED'
                          ? 'Ready for Courier Dispatch'
                          : lane.nextLabel}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. DELIVERY MANAGEMENT DESK
 * ============================================================================ */
export function AdminDeliveryView({
  revenueAuthorized,
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  revenueAuthorized: boolean;
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [orders, setOrders] = useState<UnifiedOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dispatchModal, setDispatchModal] = useState<UnifiedOrderRow | null>(null);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ orders: UnifiedOrderRow[] }>('/api/admin/restaurant/orders?orderType=DELIVERY')
      .then((res) => setOrders(res.orders || []))
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load deliveries.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function assignDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!dispatchModal) return;
    try {
      await apiRequest(`/api/orders/${dispatchModal.id}/assign-delivery`, {
        method: 'PATCH',
        body: {
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim() || undefined,
          markOutForDelivery: true,
        },
      });
      onNotify('success', `Dispatched #${dispatchModal.order_number} with ${driverName.trim()}.`);
      setDispatchModal(null);
      setDriverName('');
      setDriverPhone('');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to assign driver.');
    }
  }

  async function markDelivered(id: string) {
    try {
      await apiRequest(`/api/elegance/manager/orders/${id}/status`, {
        method: 'PATCH',
        body: { status: 'DELIVERED' },
      });
      onNotify('success', 'Delivery marked completed.');
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to mark delivered.');
    }
  }

  const awaitingDispatch = orders.filter((o) =>
    ['ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.status)
  ).length;
  const enRoute = orders.filter((o) => o.status === 'OUT_FOR_DELIVERY').length;
  const completed = orders.filter((o) => o.status === 'DELIVERED').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Delivery Dispatch</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {awaitingDispatch} awaiting dispatch · {enRoute} out for delivery · {completed} delivered
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : orders.length === 0 ? (
        <LuxuryEmptyState
          icon={<Truck className="h-5 w-5" />}
          title="No Delivery Orders Yet"
          description="Home delivery orders from your website and phone desk will appear here for courier dispatch."
        />
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Recipient &amp; Address</th>
                  <th className="px-4 py-3">Courier Partner</th>
                  <th className="px-4 py-3">Status</th>
                  {revenueAuthorized && <th className="px-4 py-3 text-right">Amount</th>}
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF8F4]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                      #{o.order_number}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-semibold text-[#111111]">{o.customer_name}</p>
                      <p className="text-[11px] text-[#74785A] flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 text-[#C6A15B] shrink-0" />
                        <span className="truncate">{o.delivery_address || o.customer_phone}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {o.assigned_driver_name ? (
                        <div>
                          <p className="font-medium text-[#111111]">{o.assigned_driver_name}</p>
                          {o.assigned_driver_phone && (
                            <p className="text-[11px] text-[#74785A]">{o.assigned_driver_phone}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#8A867D]">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#111111]">
                      {o.status.replace(/_/g, ' ')}
                    </td>
                    {revenueAuthorized && (
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatPaise(o.total_paise)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        {!['DELIVERED', 'CANCELLED'].includes(o.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDispatchModal(o);
                              setDriverName(o.assigned_driver_name || '');
                              setDriverPhone(o.assigned_driver_phone || '');
                            }}
                            className="rounded-lg border border-[#E7E0D3] bg-white px-2.5 py-1 text-[11px] font-medium hover:border-[#C6A15B] cursor-pointer"
                          >
                            {o.assigned_driver_name ? 'Reassign' : 'Assign Driver'}
                          </button>
                        )}
                        {o.status === 'OUT_FOR_DELIVERY' && (
                          <button
                            type="button"
                            onClick={() => markDelivered(o.id)}
                            className="rounded-lg bg-[#5F6C50] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                          >
                            Mark Delivered
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {dispatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={assignDriver}
            className="w-full max-w-md rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-luxury text-xl text-[#111111]">
                Dispatch Order #{dispatchModal.order_number}
              </h3>
              <button type="button" onClick={() => setDispatchModal(null)} className="cursor-pointer text-[#74785A]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Courier Partner Full Name"
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
              <input
                type="tel"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="Courier Phone (+91...)"
                className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDispatchModal(null)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                Dispatch Now
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
