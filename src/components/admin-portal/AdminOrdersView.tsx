import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  LayoutGrid,
  List,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import { LuxuryConfirmDialog, LuxuryEmptyState, LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import {
  formatElapsedMinutes,
  formatShortTime,
  safeJsonArray,
  type DishRow,
  type UnifiedOrderRow,
} from './adminTypes';

const KANBAN_COLUMNS = [
  {
    id: 'INCOMING',
    title: 'Incoming & Confirmed',
    targetStatus: 'ORDER_CONFIRMED',
    accentDot: 'bg-[#C6A15B]',
    statuses: ['ORDER_PLACED', 'ORDER_CONFIRMED'],
    nextStatus: 'PREPARING',
    nextLabel: 'Start Prep',
  },
  {
    id: 'PREPARING',
    title: 'In Kitchen',
    targetStatus: 'PREPARING',
    accentDot: 'bg-[#B85D3B]',
    statuses: ['PREPARING'],
    nextStatus: 'READY_FOR_PICKUP',
    nextLabel: 'Mark Ready',
  },
  {
    id: 'READY',
    title: 'Ready at Pass',
    targetStatus: 'READY_FOR_PICKUP',
    accentDot: 'bg-[#5F6C50]',
    statuses: ['READY_FOR_PICKUP'],
    nextStatus: 'OUT_FOR_DELIVERY',
    nextLabel: 'Dispatch',
  },
  {
    id: 'DELIVERY',
    title: 'Out for Delivery',
    targetStatus: 'OUT_FOR_DELIVERY',
    accentDot: 'bg-[#1A2954]',
    statuses: ['OUT_FOR_DELIVERY'],
    nextStatus: 'DELIVERED',
    nextLabel: 'Complete',
  },
] as const;

const ALL_STATUSES = [
  'ALL',
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

interface InvoicePayload {
  revenueAuthorized: boolean;
  invoice: {
    invoiceNumber: string;
    issuedAt: string;
    brandName: string;
    legalName: string;
    gstin: string;
    fssai: string;
    address: string;
    phone: string;
    email: string;
    orderNumber: string;
    orderType: string;
    orderSource: string;
    status: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string | null;
    tableCode: string | null;
    paymentMethod: string;
    paymentStatus: string;
    items: Array<{ name?: string; quantity?: number; lineTotalPaise?: number; variant?: string | null }>;
    subtotalPaise: number | null;
    discountPaise: number | null;
    cgstPaise: number | null;
    sgstPaise: number | null;
    gstPaise: number | null;
    deliveryFeePaise: number | null;
    totalPaise: number | null;
  };
}

export function AdminOrdersView({
  searchQuery,
  revenueAuthorized,
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  searchQuery: string;
  revenueAuthorized: boolean;
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [orders, setOrders] = useState<UnifiedOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'priority'>('newest');
  const [page, setPage] = useState(1);
  const [dragOrderId, setDragOrderId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('en-IN', { hour12: false })
  );

  // Selected drawer + modals
  const [selectedOrder, setSelectedOrder] = useState<UnifiedOrderRow | null>(null);
  const [invoiceModal, setInvoiceModal] = useState<InvoicePayload | null>(null);
  const [refundTarget, setRefundTarget] = useState<string | null>(null);
  const [cancelModalOrder, setCancelModalOrder] = useState<UnifiedOrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Quick courier dispatch on drawer
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [assigningDriver, setAssigningDriver] = useState(false);

  // Phone / Staff manual order modal
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [staffDishes, setStaffDishes] = useState<DishRow[]>([]);
  const [staffCart, setStaffCart] = useState<Record<string, number>>({});
  const [staffOrderSource, setStaffOrderSource] = useState<'PHONE' | 'STAFF_ENTRY'>('PHONE');
  const [staffOrderType, setStaffOrderType] = useState<'DELIVERY' | 'TAKEAWAY' | 'DINE_IN'>('DELIVERY');
  const [staffCustName, setStaffCustName] = useState('');
  const [staffCustPhone, setStaffCustPhone] = useState('');
  const [staffAddress, setStaffAddress] = useState('');
  const [staffTableCode, setStaffTableCode] = useState('');
  const [staffPayMethod, setStaffPayMethod] = useState<'PAY_AT_RESTAURANT' | 'CASH' | 'UPI' | 'CARD'>(
    'PAY_AT_RESTAURANT'
  );
  const [staffInstructions, setStaffInstructions] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadOrders = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      status: viewMode === 'kanban' ? 'ALL' : statusFilter,
      channel: channelFilter,
      orderType: typeFilter,
      q: searchQuery,
    });
    apiRequest<{ orders: UnifiedOrderRow[] }>(`/api/admin/restaurant/orders?${params.toString()}`)
      .then((res) => {
        const list = res.orders || [];
        setOrders(list);
        setSelectedOrder((cur) => (cur ? list.find((o) => o.id === cur.id) || cur : null));
      })
      .catch((err) =>
        onNotify('error', err instanceof Error ? err.message : 'Unable to load orders.')
      )
      .finally(() => setLoading(false));
  }, [viewMode, statusFilter, channelFilter, typeFilter, searchQuery, onNotify]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, channelFilter, typeFilter, searchQuery, sortBy]);

  async function updateOrderStatus(orderId: string, nextStatus: string, reason?: string) {
    try {
      await apiRequest(`/api/elegance/manager/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, reason },
      });
      onNotify('success', `Order moved to ${nextStatus.replace(/_/g, ' ')}.`);
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update order status.');
    }
  }

  async function verifyUpiPayment(orderId: string) {
    try {
      await apiRequest(`/api/admin/restaurant/orders/${orderId}/verify-payment`, {
        method: 'POST',
      });
      onNotify('success', 'UPI QR payment verified & order sent to kitchen.');
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to verify payment.');
    }
  }

  async function togglePriority(order: UnifiedOrderRow) {
    try {
      await apiRequest(`/api/admin/restaurant/orders/${order.id}/priority`, {
        method: 'PATCH',
        body: { isPriority: !order.is_priority },
      });
      onNotify('info', !order.is_priority ? 'Marked as high-priority ticket.' : 'Priority flag removed.');
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update priority.');
    }
  }

  async function openInvoice(orderId: string) {
    try {
      const data = await apiRequest<InvoicePayload>(`/api/orders/${orderId}/invoice`);
      setInvoiceModal(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load GST invoice.');
    }
  }

  async function assignDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder || !driverName.trim()) return;
    setAssigningDriver(true);
    try {
      await apiRequest(`/api/orders/${selectedOrder.id}/assign-delivery`, {
        method: 'PATCH',
        body: {
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim() || undefined,
          markOutForDelivery: true,
        },
      });
      setDriverName('');
      setDriverPhone('');
      onNotify('success', 'Courier assigned and order dispatched for delivery.');
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to assign courier.');
    } finally {
      setAssigningDriver(false);
    }
  }

  async function confirmRefund() {
    if (!refundTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/orders/${refundTarget}/refund`, {
        method: 'POST',
        body: { reason: 'Refunded from Admin Order Console' },
      });
      onNotify('success', 'Order refunded and marked cancelled.');
      setRefundTarget(null);
      setSelectedOrder(null);
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Refund failed.');
    }
  }

  async function submitCancelWithReason(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelModalOrder) return;
    await updateOrderStatus(
      cancelModalOrder.id,
      'CANCELLED',
      cancelReason.trim() || 'Cancelled by Admin'
    );
    setCancelModalOrder(null);
    setCancelReason('');
  }

  function openNewOrderModal() {
    setStaffCart({});
    setStaffCustName('');
    setStaffCustPhone('');
    setStaffAddress('');
    setStaffTableCode('');
    setStaffInstructions('');
    setNewOrderOpen(true);
    if (staffDishes.length === 0) {
      apiRequest<{ items: DishRow[] }>('/api/admin/restaurant/menu')
        .then((res) => setStaffDishes(res.items || []))
        .catch(() => {});
    }
  }

  async function submitManualOrder(e: React.FormEvent) {
    e.preventDefault();
    const items = Object.entries(staffCart)
      .filter(([, q]) => q > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    if (items.length === 0) {
      onNotify('error', 'Select at least one dish.');
      return;
    }
    setCreatingOrder(true);
    try {
      const idemKey = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiRequest<{ order?: { order_number?: string } }>('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: {
          customerName: staffCustName.trim(),
          customerPhone: staffCustPhone.trim(),
          deliveryAddress: staffOrderType === 'DELIVERY' ? staffAddress.trim() : undefined,
          tableCode: staffOrderType === 'DINE_IN' ? staffTableCode.trim() : undefined,
          orderType: staffOrderType,
          orderSource: staffOrderSource,
          paymentMethod: staffPayMethod,
          instructions: staffInstructions.trim() || undefined,
          items,
        },
      });
      setNewOrderOpen(false);
      onNotify('success', `Order ${res.order?.order_number || ''} added to live board.`);
      loadOrders();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setCreatingOrder(false);
    }
  }

  const sortedOrders = useMemo(() => {
    const arr = [...orders];
    if (sortBy === 'highest') {
      arr.sort((a, b) => Number(b.total_paise || 0) - Number(a.total_paise || 0));
    } else if (sortBy === 'priority') {
      arr.sort((a, b) => Number(b.is_priority || 0) - Number(a.is_priority || 0));
    }
    return arr;
  }, [orders, sortBy]);

  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const pagedOrders = sortedOrders.slice((page - 1) * pageSize, page * pageSize);

  const activeKanbanCount = orders.filter((o) =>
    ['ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(
      o.status
    )
  ).length;

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">
            {viewMode === 'kanban' ? 'Live Service Board' : 'All Orders'}
          </h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {viewMode === 'kanban'
              ? `Drag tickets across service stages · ${activeKanbanCount} active orders`
              : `${sortedOrders.length} unified website, QR dining & counter orders`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Kanban / Table View Toggle */}
          <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#E7E0D3] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                viewMode === 'kanban' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A] hover:text-[#111111]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                viewMode === 'table' ? 'bg-[#111111] text-[#F8F5EF]' : 'text-[#74785A] hover:text-[#111111]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openNewOrderModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] cursor-pointer whitespace-nowrap"
          >
            <Phone className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>New Phone Order</span>
          </button>

          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {viewMode === 'table' ? (
          <div className="flex flex-wrap gap-1">
            {ALL_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#111111] text-[#C6A15B]'
                    : 'bg-white border border-[#E7E0D3] text-[#242424] hover:border-[#C6A15B]'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-4 rounded-xl border border-[#E7E0D3] bg-white px-4 py-2 text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#74785A] block">
                Service Clock
              </span>
              <span className="font-mono text-base font-semibold text-[#111111] tabular-nums">
                {clockText}
              </span>
            </div>
            <div className="h-7 w-px bg-[#E7E0D3]" />
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#74785A] block">
                Live Pipeline
              </span>
              <span className="font-mono text-sm font-semibold text-[#9C7632] tabular-nums">
                {activeKanbanCount} active ·{' '}
                {orders.filter((o) => o.status === 'DELIVERED').length} completed
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-xl border border-[#E7E0D3] bg-white px-2.5 py-1.5 text-xs text-[#242424]"
          >
            <option value="ALL">All Channels</option>
            <option value="ONLINE">Online Website</option>
            <option value="OFFLINE">POS / Floor / Phone</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-[#E7E0D3] bg-white px-2.5 py-1.5 text-xs text-[#242424]"
          >
            <option value="ALL">All Types</option>
            <option value="DELIVERY">Delivery</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="DINE_IN">Dine-In</option>
          </select>
          {viewMode === 'table' && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'highest' | 'priority')}
              className="rounded-xl border border-[#E7E0D3] bg-white px-2.5 py-1.5 text-xs text-[#242424]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="highest">Sort: Highest Total</option>
              <option value="priority">Sort: Priority First</option>
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={6} />
      ) : viewMode === 'kanban' ? (
        /* ======================== KANBAN DRAG & DROP BOARD (Reference 00:00–00:01) ======================== */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {KANBAN_COLUMNS.map((col) => {
            const colOrders = sortedOrders.filter((o) =>
              (col.statuses as readonly string[]).includes(o.status)
            );
            const isOver = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === col.id ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  if (dragOrderId) {
                    updateOrderStatus(dragOrderId, col.targetStatus);
                    setDragOrderId(null);
                  }
                }}
                className={`rounded-2xl border p-3.5 min-h-[420px] transition-colors ${
                  isOver
                    ? 'border-[#C6A15B] bg-[#FFFDF8]'
                    : 'border-[#E7E0D3] bg-[#FAF8F4]'
                }`}
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E7E0D3]">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.accentDot}`} />
                    <h3 className="text-xs font-semibold text-[#111111]">{col.title}</h3>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#74785A] tabular-nums">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E7E0D3] p-6 text-center text-[11px] text-[#8A867D]">
                    Drag an order card here to move it to {col.title}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {colOrders.map((o) => {
                      const items = safeJsonArray<{ name?: string; quantity?: number }>(
                        o.items_json,
                        []
                      );
                      const dishCount = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
                      const nextTarget =
                        col.id === 'READY' && o.order_type !== 'DELIVERY'
                          ? 'DELIVERED'
                          : col.nextStatus;
                      const nextBtnText =
                        col.id === 'READY' && o.order_type !== 'DELIVERY'
                          ? 'Complete'
                          : col.nextLabel;

                      return (
                        <div
                          key={o.id}
                          draggable
                          onDragStart={() => setDragOrderId(o.id)}
                          onDragEnd={() => {
                            setDragOrderId(null);
                            setDragOverCol(null);
                          }}
                          onClick={() => setSelectedOrder(o)}
                          className={`rounded-xl border bg-white p-3.5 cursor-grab active:cursor-grabbing hover:border-[#C6A15B] transition-all space-y-2.5 ${
                            o.is_priority ? 'border-[#B85D3B]/60' : 'border-[#E7E0D3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-semibold text-[#111111]">
                                #{o.order_number}
                              </span>
                              {Boolean(o.is_priority) && (
                                <Flame className="h-3.5 w-3.5 text-[#B85D3B]" />
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-[#74785A] tabular-nums">
                              {formatElapsedMinutes(o.created_at)}
                            </span>
                          </div>

                          <div>
                            <p className="text-xs font-semibold text-[#111111] truncate">
                              {o.customer_name}
                            </p>
                            <p className="text-[11px] text-[#74785A] truncate">
                              {o.order_type.replace(/_/g, ' ')} ·{' '}
                              {o.table_code ? `Table ${o.table_code}` : o.order_source.replace(/_/g, ' ')}
                            </p>
                            {o.payment_status === 'PENDING' &&
                              ['UPI', 'CARD', 'NET_BANKING', 'WALLET', 'RAZORPAY'].includes(
                                String(o.payment_method || '').toUpperCase()
                              ) && (
                                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  {o.gateway_payment_id?.startsWith('UTR:')
                                    ? `Verify QR · ${o.gateway_payment_id}`
                                    : 'Awaiting Online Payment'}
                                </p>
                              )}
                          </div>

                          <div className="text-[11px] text-[#242424] flex items-center justify-between pt-1 border-t border-[#E7E0D3]/60">
                            <span className="tabular-nums">
                              {dishCount} {dishCount === 1 ? 'dish' : 'dishes'}
                              {revenueAuthorized ? ` · ${formatPaise(o.total_paise)}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateOrderStatus(o.id, nextTarget);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-2.5 py-1 text-[11px] font-medium text-[#F8F5EF] hover:bg-[#C6A15B] hover:text-[#111111] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>{nextBtnText}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : /* ======================== ALL ORDERS TABLE (Reference 00:07–00:08) ======================== */
      pagedOrders.length === 0 ? (
        <LuxuryEmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title="No Matching Orders"
          description="Try clearing a status, channel, or search filter to view restaurant orders."
        />
      ) : (
        <div className="rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Channel &amp; Type</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">
                    {revenueAuthorized ? 'Total' : 'Items'}
                  </th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0D3]/65">
                {pagedOrders.map((o) => {
                  const items = safeJsonArray<{ quantity?: number }>(o.items_json, []);
                  const dishCount = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedOrder(o)}
                      className="hover:bg-[#FAF8F4] cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                        <span className="inline-flex items-center gap-1.5">
                          <span>#{o.order_number}</span>
                          {Boolean(o.is_priority) && <Flame className="h-3.5 w-3.5 text-[#B85D3B]" />}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#74785A] tabular-nums whitespace-nowrap">
                        {formatShortTime(o.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#111111]">{o.customer_name}</div>
                        <div className="text-[11px] text-[#74785A]">{o.customer_phone}</div>
                      </td>
                      <td className="px-4 py-3 text-[#242424]">
                        {o.channel} · {o.order_type.replace(/_/g, ' ')}
                        {o.table_code ? ` · ${o.table_code}` : ''}
                      </td>
                      <td className="px-4 py-3 text-[#74785A]">
                        {o.payment_method} · {o.payment_status}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={o.status}
                          onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                          className="rounded-lg border border-[#E7E0D3] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-medium text-[#111111]"
                        >
                          {ALL_STATUSES.filter((s) => s !== 'ALL').map((st) => (
                            <option key={st} value={st}>
                              {st.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-[#111111] tabular-nums">
                        {revenueAuthorized ? formatPaise(o.total_paise) : `${dishCount} dishes`}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openInvoice(o.id)}
                          className="rounded-lg border border-[#E7E0D3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                        >
                          Invoice
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[#E7E0D3] text-xs text-[#74785A]">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({sortedOrders.length} orders)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#E7E0D3] px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[#E7E0D3] px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================== SLIDE-OVER ORDER DETAIL DRAWER (Reference 00:09–00:10) ======================== */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#111111]/45 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[#FAF8F4] h-full overflow-y-auto border-l border-[#E7E0D3] p-6 shadow-2xl flex flex-col justify-between gap-6">
            <div className="space-y-5">
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#E7E0D3] pb-4">
                <div>
                  <p className="text-[11px] font-medium text-[#9C7632]">
                    {selectedOrder.channel} · {selectedOrder.order_source.replace(/_/g, ' ')}
                  </p>
                  <h3 className="font-luxury text-2xl text-[#111111] mt-0.5 tabular-nums">
                    #{selectedOrder.order_number}
                  </h3>
                  <p className="text-xs text-[#74785A] mt-0.5">
                    {selectedOrder.order_type.replace(/_/g, ' ')} ·{' '}
                    {selectedOrder.status.replace(/_/g, ' ')}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {revenueAuthorized && (
                    <span className="font-luxury text-xl text-[#111111] tabular-nums">
                      {formatPaise(selectedOrder.total_paise)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="rounded-lg p-1.5 text-[#74785A] hover:text-[#111111] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Controls Row */}
              <div className="flex flex-wrap gap-2">
                {selectedOrder.originTable === 'online_orders' &&
                  selectedOrder.payment_status !== 'VERIFIED' &&
                  !['COD', 'PAY_AT_RESTAURANT', 'CASH'].includes(selectedOrder.payment_method) &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => verifyUpiPayment(selectedOrder.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        Verify QR Payment
                        {selectedOrder.gateway_payment_id
                          ? ` (${selectedOrder.gateway_payment_id})`
                          : ''}
                      </span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => togglePriority(selectedOrder)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    selectedOrder.is_priority
                      ? 'border-[#B85D3B] bg-[#B85D3B]/10 text-[#B85D3B]'
                      : 'border-[#E7E0D3] bg-white text-[#242424]'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>{selectedOrder.is_priority ? 'Priority Ticket' : 'Mark Priority'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInvoice(selectedOrder.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-[#C6A15B]" />
                  <span>GST Invoice</span>
                </button>
                {selectedOrder.status !== 'CANCELLED' && selectedOrder.status !== 'DELIVERED' && (
                  <button
                    type="button"
                    onClick={() => setCancelModalOrder(selectedOrder)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#9E2A2B]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#9E2A2B] hover:bg-[#9E2A2B]/8 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Cancel Order</span>
                  </button>
                )}
                {selectedOrder.originTable !== 'orders' &&
                  selectedOrder.payment_status !== 'REFUNDED' &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => setRefundTarget(selectedOrder.id)}
                      className="rounded-xl border border-[#9E2A2B]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#9E2A2B] hover:bg-[#9E2A2B]/8 cursor-pointer"
                    >
                      Issue Refund
                    </button>
                  )}
              </div>

              {/* Guest Info */}
              <div className="rounded-2xl border border-[#E7E0D3] bg-white p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-[#111111] text-sm">{selectedOrder.customer_name}</p>
                <p className="text-[#74785A]">{selectedOrder.customer_phone}</p>
                {selectedOrder.customer_email && (
                  <p className="text-[#74785A]">{selectedOrder.customer_email}</p>
                )}
                {selectedOrder.delivery_address && (
                  <p className="pt-1 text-[#242424] flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#C6A15B] shrink-0 mt-0.5" />
                    <span>
                      {selectedOrder.delivery_address}
                      {selectedOrder.landmark ? ` (${selectedOrder.landmark})` : ''}
                    </span>
                  </p>
                )}
                {selectedOrder.instructions && (
                  <p className="pt-1 italic text-[#74785A]">
                    Guest Note: “{selectedOrder.instructions}”
                  </p>
                )}
              </div>

              {/* Vertical Order Timeline (Reference 00:09–00:10) */}
              <div className="rounded-2xl border border-[#E7E0D3] bg-white p-4 space-y-3">
                <p className="text-xs font-semibold text-[#111111]">Timeline</p>
                <div className="space-y-3 text-xs">
                  {safeJsonArray<{ status: string; label: string; at: string }>(
                    selectedOrder.timeline_json,
                    [
                      {
                        status: selectedOrder.status,
                        label: selectedOrder.status.replace(/_/g, ' '),
                        at: selectedOrder.created_at,
                      },
                    ]
                  ).map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <span className="mt-1 h-2 w-2 rounded-full bg-[#C6A15B] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-[#111111]">{step.label}</p>
                        <p className="text-[11px] text-[#74785A] tabular-nums">
                          {formatShortTime(step.at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Courier Dispatch Form (for Delivery Orders) */}
              {selectedOrder.order_type === 'DELIVERY' &&
                selectedOrder.originTable === 'online_orders' && (
                  <form
                    onSubmit={assignDriver}
                    className="rounded-2xl border border-[#E7E0D3] bg-white p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#111111] flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5 text-[#C6A15B]" />
                        <span>Delivery Courier Dispatch</span>
                      </span>
                      {selectedOrder.assigned_driver_name && (
                        <span className="text-[11px] font-medium text-[#5F6C50]">
                          Assigned: {selectedOrder.assigned_driver_name}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        placeholder="Courier partner name"
                        className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={driverPhone}
                        onChange={(e) => setDriverPhone(e.target.value)}
                        placeholder="Phone (optional)"
                        className="rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={assigningDriver}
                      className="w-full rounded-xl bg-[#111111] py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] cursor-pointer"
                    >
                      {assigningDriver ? 'Dispatching...' : 'Assign Courier & Mark Out for Delivery'}
                    </button>
                  </form>
                )}

              {/* Ordered Items */}
              <div className="rounded-2xl border border-[#E7E0D3] bg-white p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-[#111111]">Dishes &amp; Courses</p>
                <div className="divide-y divide-[#E7E0D3]/65">
                  {safeJsonArray<{
                    name?: string;
                    quantity?: number;
                    variant?: string | null;
                    spiceLevel?: string | null;
                    addons?: string[];
                    lineTotalPaise?: number;
                  }>(selectedOrder.items_json, []).map((it, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-[#111111]">
                          {Number(it.quantity || 1)} × {String(it.name || 'Dish')}
                        </p>
                        {(it.variant || it.spiceLevel || (it.addons && it.addons.length > 0)) && (
                          <p className="text-[11px] text-[#74785A]">
                            {[it.variant, it.spiceLevel, ...(it.addons || [])]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      {revenueAuthorized && (
                        <span className="font-mono font-semibold text-[#111111] tabular-nums">
                          {formatPaise(Number(it.lineTotalPaise || 0))}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Stage Selector */}
            <div className="border-t border-[#E7E0D3] pt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-[#74785A]">Update stage:</span>
              <select
                value={selectedOrder.status}
                onChange={(e) => updateOrderStatus(selectedOrder.id, e.target.value)}
                className="flex-1 rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-semibold text-[#111111]"
              >
                {ALL_STATUSES.filter((s) => s !== 'ALL').map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* ======================== GST INVOICE PREVIEW MODAL ======================== */}
      {invoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-white p-6 text-[#242424] shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-[#E7E0D3] pb-4">
              <div>
                <p className="font-luxury text-xl text-[#111111]">{invoiceModal.invoice.brandName}</p>
                <p className="text-[11px] text-[#74785A]">{invoiceModal.invoice.legalName}</p>
                <p className="text-[11px] text-[#74785A]">
                  GSTIN: {invoiceModal.invoice.gstin} · FSSAI: {invoiceModal.invoice.fssai}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3 py-1.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#C6A15B]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceModal(null)}
                  className="rounded-lg p-1.5 text-[#74785A] hover:text-[#111111] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[11px] text-[#74785A]">Invoice No.</p>
                <p className="font-mono font-semibold text-[#111111]">
                  {invoiceModal.invoice.invoiceNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#74785A]">Issued</p>
                <p className="tabular-nums">{formatShortTime(invoiceModal.invoice.issuedAt)}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#74785A]">Guest</p>
                <p className="font-semibold text-[#111111]">{invoiceModal.invoice.customerName}</p>
                <p className="text-[#74785A]">{invoiceModal.invoice.customerPhone}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#74785A]">Payment</p>
                <p className="font-semibold text-[#111111]">
                  {invoiceModal.invoice.paymentMethod} ({invoiceModal.invoice.paymentStatus})
                </p>
              </div>
            </div>

            <div className="border-t border-b border-[#E7E0D3] py-3 divide-y divide-[#E7E0D3]/60 text-xs">
              {invoiceModal.invoice.items.map((it, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between">
                  <span>
                    {Number(it.quantity || 1)} × {String(it.name || 'Dish')}
                  </span>
                  {invoiceModal.revenueAuthorized && (
                    <span className="font-mono tabular-nums">
                      {formatPaise(Number(it.lineTotalPaise || 0))}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {invoiceModal.revenueAuthorized && invoiceModal.invoice.totalPaise !== null && (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#74785A]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatPaise(invoiceModal.invoice.subtotalPaise || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-[#74785A]">
                  <span>CGST (2.5%)</span>
                  <span className="font-mono tabular-nums">
                    {formatPaise(invoiceModal.invoice.cgstPaise || 0)}
                  </span>
                </div>
                <div className="flex justify-between text-[#74785A]">
                  <span>SGST (2.5%)</span>
                  <span className="font-mono tabular-nums">
                    {formatPaise(invoiceModal.invoice.sgstPaise || 0)}
                  </span>
                </div>
                {(invoiceModal.invoice.deliveryFeePaise || 0) > 0 && (
                  <div className="flex justify-between text-[#74785A]">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">
                      {formatPaise(invoiceModal.invoice.deliveryFeePaise || 0)}
                    </span>
                  </div>
                )}
                {(invoiceModal.invoice.discountPaise || 0) > 0 && (
                  <div className="flex justify-between text-[#5F6C50]">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">
                      -{formatPaise(invoiceModal.invoice.discountPaise || 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#E7E0D3] text-sm font-semibold text-[#111111]">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">
                    {formatPaise(invoiceModal.invoice.totalPaise)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== CANCEL WITH REASON MODAL ======================== */}
      {cancelModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitCancelWithReason}
            className="w-full max-w-md rounded-2xl border border-[#E7E0D3] bg-white p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-luxury text-xl text-[#111111]">
              Cancel Order #{cancelModalOrder.order_number}
            </h3>
            <p className="text-xs text-[#74785A]">
              Dish stock quantities will automatically be restored and the timeline updated.
            </p>
            <input
              type="text"
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation (e.g., Guest requested cancellation)"
              className="w-full rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="rounded-xl border border-[#E7E0D3] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Keep Order
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#9E2A2B] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ======================== NEW PHONE / COUNTER ORDER MODAL ======================== */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitManualOrder}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-[#FAF8F4] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E7E0D3] pb-3">
              <div>
                <h3 className="font-luxury text-2xl text-[#111111]">Log Phone or Counter Order</h3>
                <p className="text-xs text-[#74785A]">
                  Dispatches straight to Live Kitchen &amp; Kanban pipeline
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="text-[#74785A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium mb-1">Source</label>
                <select
                  value={staffOrderSource}
                  onChange={(e) => setStaffOrderSource(e.target.value as 'PHONE' | 'STAFF_ENTRY')}
                  className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2"
                >
                  <option value="PHONE">Phone Call Order</option>
                  <option value="STAFF_ENTRY">Front Desk Entry</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Fulfillment</label>
                <select
                  value={staffOrderType}
                  onChange={(e) =>
                    setStaffOrderType(e.target.value as 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN')
                  }
                  className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2"
                >
                  <option value="DELIVERY">Home Delivery</option>
                  <option value="TAKEAWAY">Takeaway Pickup</option>
                  <option value="DINE_IN">Dine-In Table</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Payment</label>
                <select
                  value={staffPayMethod}
                  onChange={(e) =>
                    setStaffPayMethod(
                      e.target.value as 'PAY_AT_RESTAURANT' | 'CASH' | 'UPI' | 'CARD'
                    )
                  }
                  className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2"
                >
                  <option value="PAY_AT_RESTAURANT">Pay at Restaurant</option>
                  <option value="CASH">Cash on Delivery</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                value={staffCustName}
                onChange={(e) => setStaffCustName(e.target.value)}
                placeholder="Guest Full Name"
                className="rounded-xl border border-[#E7E0D3] bg-white px-3 py-2"
              />
              <input
                type="tel"
                required
                value={staffCustPhone}
                onChange={(e) => setStaffCustPhone(e.target.value)}
                placeholder="Guest Phone (+91...)"
                className="rounded-xl border border-[#E7E0D3] bg-white px-3 py-2"
              />
            </div>

            {staffOrderType === 'DELIVERY' && (
              <input
                type="text"
                required
                value={staffAddress}
                onChange={(e) => setStaffAddress(e.target.value)}
                placeholder="Delivery Address & Landmark"
                className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs"
              />
            )}

            {staffOrderType === 'DINE_IN' && (
              <input
                type="text"
                required
                value={staffTableCode}
                onChange={(e) => setStaffTableCode(e.target.value)}
                placeholder="Table Code (e.g., T-04)"
                className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs"
              />
            )}

            <div className="rounded-xl border border-[#E7E0D3] bg-white p-3 space-y-2 max-h-56 overflow-y-auto">
              {staffDishes
                .filter((d) => d.isAvailable)
                .map((d) => {
                  const qty = staffCart[d.id] || 0;
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#E7E0D3]/50 last:border-0"
                    >
                      <span className="truncate font-medium text-[#111111]">
                        {d.name} · {formatPaise(d.pricePaise)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setStaffCart((p) => ({ ...p, [d.id]: Math.max(0, (p[d.id] || 0) - 1) }))
                          }
                          className="h-6 w-6 rounded-lg border border-[#E7E0D3] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-mono tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setStaffCart((p) => ({ ...p, [d.id]: (p[d.id] || 0) + 1 }))
                          }
                          className="h-6 w-6 rounded-lg bg-[#111111] text-white cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            <input
              type="text"
              value={staffInstructions}
              onChange={(e) => setStaffInstructions(e.target.value)}
              placeholder="Kitchen instructions / allergy note (optional)"
              className="w-full rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="rounded-xl border border-[#E7E0D3] bg-white px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingOrder}
                className="rounded-xl bg-[#111111] px-5 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
              >
                {creatingOrder ? 'Submitting...' : 'Create Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(refundTarget)}
        title="Confirm Full Order Refund"
        message="This will mark payment as refunded, cancel the order, and notify the guest record. Continue?"
        confirmLabel="Issue Refund"
        onConfirm={confirmRefund}
        onCancel={() => setRefundTarget(null)}
      />
    </div>
  );
}
