import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { invalidateWebsiteSettingsCache, notifyStorefrontMutation } from '../../lib/useWebsiteSettings';
import { formatPaise } from '../../types/sanju';
import { LuxuryConfirmDialog, LuxuryEmptyState } from './EleganceDashboardShell';

export interface DishRow {
  id: string;
  categoryId: string;
  categoryName: string;
  cuisine: string;
  name: string;
  description: string;
  pricePaise: number;
  imageUrl: string | null;
  isVeg: boolean;
  isAvailable: boolean;
  isPopular: boolean;
  isChefSpecial: boolean;
  isBestseller?: boolean;
  stockQty?: number | null;
  lowStockThreshold?: number;
  prepMinutes: number;
  ingredients?: string[];
  allergens?: string[];
}

export interface CategoryRow {
  id: string;
  name: string;
  description?: string | null;
  image_url?: string | null;
  sort_order: number;
  is_active: number;
}

const ORDER_STATUSES = [
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

const VALID_NEXT_ORDER_STATUSES: Record<string, string[]> = {
  ORDER_PLACED: ['ORDER_CONFIRMED', 'PREPARING', 'CANCELLED'],
  ORDER_CONFIRMED: ['PREPARING', 'READY_FOR_PICKUP', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_PICKUP: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

const DISH_IMAGE_PRESETS = [
  { label: 'Paneer Tikka', url: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg' },
  { label: 'Dum Biryani', url: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg' },
  { label: 'Alfredo Pasta', url: '/src/assets/images/dish_pasta_alfredo_1795843357481.jpg' },
  { label: 'Hakka & Dim Sum', url: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg' },
  { label: 'Continental Grill', url: '/src/assets/images/experience_continental_grill_1797605095682.jpg' },
  { label: 'Chocolate Lava', url: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg' },
  { label: 'Saffron Elixir', url: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg' },
  { label: 'Private Dining', url: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg' },
];

const GALLERY_CATEGORIES = [
  'Food',
  'Restaurant Interior',
  'Kitchen',
  'Events',
  'Special Moments',
  'Chefs',
];

function safeJsonArray<T>(raw: unknown, fallback: T[]): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

/* ============================================================================
 * 1. ORDERS MANAGEMENT PANEL (Filters + Valid State Machine + Detail Invoice Modal)
 * ============================================================================ */
export function OrdersManagementPanel({
  searchQuery = '',
  onNotify,
}: {
  searchQuery?: string;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refundTarget, setRefundTarget] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<Record<string, unknown> | null>(null);

  // Staff Phone / Walk-In Order Modal
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [staffDishes, setStaffDishes] = useState<DishRow[]>([]);
  const [staffCart, setStaffCart] = useState<Record<string, number>>({});
  const [staffOrderSource, setStaffOrderSource] = useState<'PHONE' | 'STAFF_ENTRY'>('PHONE');
  const [staffOrderType, setStaffOrderType] = useState<'DELIVERY' | 'TAKEAWAY' | 'DINE_IN'>('DELIVERY');
  const [staffCustName, setStaffCustName] = useState('');
  const [staffCustPhone, setStaffCustPhone] = useState('');
  const [staffAddress, setStaffAddress] = useState('');
  const [staffTableCode, setStaffTableCode] = useState('');
  const [staffPayMethod, setStaffPayMethod] = useState<'PAY_AT_RESTAURANT' | 'CASH' | 'UPI' | 'CARD'>('PAY_AT_RESTAURANT');
  const [staffInstructions, setStaffInstructions] = useState('');
  const [creatingStaffOrder, setCreatingStaffOrder] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      status: statusFilter,
      channel: channelFilter,
      orderSource: sourceFilter,
      orderType: typeFilter,
      q: searchQuery,
    });
    apiRequest<{ orders: Array<Record<string, unknown>> }>(`/api/admin/restaurant/orders?${params.toString()}`)
      .then((res) => setOrders(res.orders || []))
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load orders.'))
      .finally(() => setLoading(false));
  }, [statusFilter, channelFilter, sourceFilter, typeFilter, searchQuery, onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  function openNewStaffOrderModal() {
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

  async function submitStaffOrder(e: React.FormEvent) {
    e.preventDefault();
    const items = Object.entries(staffCart)
      .filter(([, q]) => q > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    if (items.length === 0) {
      onNotify('error', 'Select at least one dish.');
      return;
    }
    setCreatingStaffOrder(true);
    try {
      const idemKey = `stf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
      onNotify('success', `Staff order ${res.order?.order_number || ''} created.`);
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setCreatingStaffOrder(false);
    }
  }

  async function updateStatus(orderId: string, status: string) {
    try {
      const res = await apiRequest<{ order?: Record<string, unknown> }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      onNotify('success', `Order updated to ${status.replace(/_/g, ' ')}.`);
      if (detailOrder && String(detailOrder.id) === orderId && res.order) {
        setDetailOrder(res.order);
      }
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function confirmRefund() {
    if (!refundTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/orders/${refundTarget}/refund`, {
        method: 'POST',
        body: { reason: 'Processed by ÉLÉGANCE Admin desk' },
      });
      onNotify('success', 'Order refunded and marked cancelled.');
      setRefundTarget(null);
      setDetailOrder(null);
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Refund failed.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', ...ORDER_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#111111] text-[#C6A15B]'
                  : 'bg-white border border-[#242424]/12 text-[#242424] hover:border-[#C6A15B]'
              }`}
            >
              {st === 'ALL' ? 'All Orders' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="rounded-xl border border-[#242424]/15 bg-white px-2.5 py-1.5 text-xs text-[#242424]"
          >
            <option value="ALL">All Channels</option>
            <option value="ONLINE">Online Only</option>
            <option value="OFFLINE">Offline / Floor</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-[#242424]/15 bg-white px-2.5 py-1.5 text-xs text-[#242424]"
          >
            <option value="ALL">All Sources</option>
            <option value="WEBSITE">Website</option>
            <option value="POS">POS Counter</option>
            <option value="QR_MENU">QR Table Menu</option>
            <option value="PHONE">Phone Order</option>
            <option value="STAFF_ENTRY">Staff Entry</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-[#242424]/15 bg-white px-2.5 py-1.5 text-xs text-[#242424]"
          >
            <option value="ALL">All Types</option>
            <option value="DELIVERY">Delivery</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="DINE_IN">Dine-In</option>
          </select>
          <button
            type="button"
            onClick={openNewStaffOrderModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3 py-1.5 text-xs font-medium text-[#F8F5EF] hover:bg-[#242424] cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>New Phone Order</span>
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#242424]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#242424] hover:border-[#C6A15B] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#242424]/10 bg-white p-8 text-center text-xs text-[#74785A]">
          Loading unified online &amp; floor orders...
        </div>
      ) : orders.length === 0 ? (
        <LuxuryEmptyState
          icon={<UtensilsCrossed className="h-5 w-5" />}
          title="No Matching Orders"
          description="No restaurant orders match this channel, source, status, or search filter yet."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#242424]/10 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242424]/10 bg-[#F8F5EF] text-[10px] uppercase tracking-wider text-[#74785A]">
              <tr>
                <th className="px-4 py-3">Order &amp; Source</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Items &amp; Payment</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]/8">
              {orders.map((o) => {
                const cur = String(o.status || 'ORDER_PLACED');
                const allowedNext = VALID_NEXT_ORDER_STATUSES[cur] || [];
                const statusChoices = [cur, ...allowedNext];
                const items = safeJsonArray<{ name?: string; quantity?: number }>(o.items_json, []);
                const itemCount = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
                const src = String(o.order_source || 'WEBSITE');
                const ch = String(o.channel || (src === 'WEBSITE' ? 'ONLINE' : 'OFFLINE'));

                return (
                  <tr key={String(o.id)} className="hover:bg-[#F8F5EF]/60">
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-[#111111] block">
                        {String(o.order_number)}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C6A15B]">
                        {ch} · {src.replace(/_/g, ' ')}
                        {o.table_code ? ` · ${String(o.table_code)}` : ''}
                      </span>
                      <span className="text-[10px] text-[#74785A] block">
                        {String(o.created_at || '').slice(0, 16).replace('T', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#111111]">{String(o.customer_name)}</div>
                      <div className="text-[11px] text-[#74785A]">{String(o.customer_phone)}</div>
                    </td>
                    <td className="px-4 py-3 text-[#242424]">
                      <div>
                        {itemCount} {itemCount === 1 ? 'dish' : 'dishes'} · {String(o.order_type)}
                      </div>
                      <div className="text-[11px] text-[#74785A]">
                        {String(o.payment_method)} · {String(o.payment_status)}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111] tabular-nums">
                      {formatPaise(Number(o.total_paise || 0))}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={cur}
                        onChange={(e) => updateStatus(String(o.id), e.target.value)}
                        className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-[11px] font-medium text-[#111111]"
                      >
                        {statusChoices.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailOrder(o)}
                          className="rounded-lg border border-[#242424]/15 px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                        >
                          Details
                        </button>
                        {o.originTable !== 'orders' && o.payment_status !== 'REFUNDED' && o.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(String(o.id))}
                            className="rounded-lg border border-[#9E2A2B]/30 px-2.5 py-1 text-[11px] font-medium text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                          >
                            Refund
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

      {/* Order Detail & Invoice Modal */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 text-[#242424] shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#242424]/12 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
                  ÉLÉGANCE ORDER FOLIO
                </p>
                <h3 className="font-luxury text-2xl text-[#111111] mt-0.5">
                  Order #{String(detailOrder.order_number)}
                </h3>
                <p className="text-xs text-[#74785A] mt-0.5">
                  {String(detailOrder.order_type)} · {String(detailOrder.status).replace(/_/g, ' ')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#242424]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-[#C6A15B]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailOrder(null)}
                  className="rounded-lg p-1.5 text-[#74785A] hover:text-[#111111] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl bg-white p-4 border border-[#242424]/10 space-y-1.5">
                <p className="text-[10px] uppercase tracking-wider text-[#74785A] font-semibold">
                  Guest &amp; Fulfillment
                </p>
                <p className="font-semibold text-[#111111]">{String(detailOrder.customer_name)}</p>
                <p className="text-[#74785A]">{String(detailOrder.customer_phone)}</p>
                {Boolean(detailOrder.customer_email) && (
                  <p className="text-[#74785A]">{String(detailOrder.customer_email)}</p>
                )}
                {Boolean(detailOrder.delivery_address) && (
                  <p className="pt-1 text-[#242424] flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#C6A15B] shrink-0 mt-0.5" />
                    <span>
                      {String(detailOrder.delivery_address)}
                      {detailOrder.landmark ? ` (${String(detailOrder.landmark)})` : ''}
                    </span>
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-white p-4 border border-[#242424]/10 space-y-1.5">
                <p className="text-[10px] uppercase tracking-wider text-[#74785A] font-semibold">
                  Billing &amp; Kitchen Notes
                </p>
                <p>
                  Payment: <strong>{String(detailOrder.payment_method)}</strong> (
                  <span className="text-[#C6A15B] font-semibold">{String(detailOrder.payment_status)}</span>)
                </p>
                <p>
                  Subtotal: <strong className="tabular-nums">{formatPaise(Number(detailOrder.subtotal_paise || 0))}</strong>
                </p>
                <p>
                  GST &amp; Delivery:{' '}
                  <strong className="tabular-nums">
                    {formatPaise(Number(detailOrder.gst_paise || 0) + Number(detailOrder.delivery_fee_paise || 0))}
                  </strong>
                </p>
                <p className="text-sm text-[#111111] font-semibold pt-1">
                  Grand Total: <span className="tabular-nums">{formatPaise(Number(detailOrder.total_paise || 0))}</span>
                </p>
                {Boolean(detailOrder.instructions) && (
                  <p className="pt-1 text-[11px] italic text-[#74785A]">
                    Instructions: “{String(detailOrder.instructions)}”
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 border border-[#242424]/10 space-y-2.5">
              <p className="text-[10px] uppercase tracking-wider text-[#74785A] font-semibold">
                Ordered Courses
              </p>
              <div className="divide-y divide-[#242424]/8 text-xs">
                {safeJsonArray<{
                  name?: string;
                  quantity?: number;
                  variant?: string | null;
                  spiceLevel?: string | null;
                  addons?: string[];
                  lineTotalPaise?: number;
                }>(detailOrder.items_json, []).map((it, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#111111]">
                        {Number(it.quantity || 1)} × {String(it.name || 'Dish')}
                      </p>
                      {(it.variant || it.spiceLevel || (it.addons && it.addons.length > 0)) && (
                        <p className="text-[11px] text-[#74785A]">
                          {[it.variant, it.spiceLevel, ...(it.addons || [])].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-[#111111] tabular-nums">
                      {formatPaise(Number(it.lineTotalPaise || 0))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Phone / Staff Manual Order Modal */}
      {newOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitStaffOrder}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#242424]/12 pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
                  STAFF &amp; PHONE ORDER DESK
                </p>
                <h3 className="font-luxury text-2xl text-[#111111]">Log Phone or Counter Order</h3>
              </div>
              <button type="button" onClick={() => setNewOrderOpen(false)} className="text-[#74785A] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium mb-1">Order Source</label>
                <select
                  value={staffOrderSource}
                  onChange={(e) => setStaffOrderSource(e.target.value as 'PHONE' | 'STAFF_ENTRY')}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2"
                >
                  <option value="PHONE">Phone Call Order</option>
                  <option value="STAFF_ENTRY">Front Desk / Staff Entry</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Fulfillment Type</label>
                <select
                  value={staffOrderType}
                  onChange={(e) => setStaffOrderType(e.target.value as 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN')}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2"
                >
                  <option value="DELIVERY">Home Delivery</option>
                  <option value="TAKEAWAY">Self Pickup / Takeaway</option>
                  <option value="DINE_IN">Dine-In Table</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Payment Method</label>
                <select
                  value={staffPayMethod}
                  onChange={(e) =>
                    setStaffPayMethod(e.target.value as 'PAY_AT_RESTAURANT' | 'CASH' | 'UPI' | 'CARD')
                  }
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2"
                >
                  <option value="PAY_AT_RESTAURANT">Pay at Restaurant / Pickup</option>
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
                placeholder="Guest Full Name *"
                className="rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2"
              />
              <input
                type="tel"
                required
                value={staffCustPhone}
                onChange={(e) => setStaffCustPhone(e.target.value)}
                placeholder="Phone Number *"
                className="rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2"
              />
              {staffOrderType === 'DELIVERY' && (
                <input
                  type="text"
                  required
                  value={staffAddress}
                  onChange={(e) => setStaffAddress(e.target.value)}
                  placeholder="Delivery Street & Area *"
                  className="sm:col-span-2 rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2"
                />
              )}
              {staffOrderType === 'DINE_IN' && (
                <input
                  type="text"
                  value={staffTableCode}
                  onChange={(e) => setStaffTableCode(e.target.value)}
                  placeholder="Table Code (e.g. T04)"
                  className="sm:col-span-2 rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2"
                />
              )}
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto rounded-xl border border-[#242424]/10 bg-white p-3">
              {staffDishes
                .filter((d) => d.isAvailable && (d.stockQty === null || d.stockQty === undefined || d.stockQty > 0))
                .map((d) => {
                  const q = staffCart[d.id] || 0;
                  return (
                    <div key={d.id} className="flex items-center justify-between gap-2 text-xs py-1">
                      <div>
                        <span className="font-medium text-[#111111]">{d.name}</span>
                        <span className="ml-2 font-mono text-[#74785A]">{formatPaise(d.pricePaise)}</span>
                        {typeof d.stockQty === 'number' && (
                          <span className="ml-2 text-[10px] text-[#C6A15B]">({d.stockQty} left)</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setStaffCart((p) => ({ ...p, [d.id]: Math.max(0, (p[d.id] || 0) - 1) }))
                          }
                          className="h-6 w-6 rounded-md bg-[#F8F5EF] font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-4 text-center font-mono font-semibold">{q}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setStaffCart((p) => ({
                              ...p,
                              [d.id]: Math.min(typeof d.stockQty === 'number' ? d.stockQty : 30, (p[d.id] || 0) + 1),
                            }))
                          }
                          className="h-6 w-6 rounded-md bg-[#111111] text-[#C6A15B] font-bold cursor-pointer"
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
              placeholder="Kitchen or delivery notes..."
              className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[#242424]/10">
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingStaffOrder}
                className="rounded-xl bg-[#111111] px-5 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer disabled:opacity-50"
              >
                {creatingStaffOrder ? 'Submitting...' : 'Create Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(refundTarget)}
        title="Process Order Refund?"
        message="This marks the payment as refunded and moves the order to Cancelled."
        confirmLabel="Issue Refund"
        onConfirm={confirmRefund}
        onCancel={() => setRefundTarget(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 2. MENU & CATEGORY MANAGEMENT PANEL (Full CRUD + Filters + Edit Modals)
 * ============================================================================ */
export function MenuManagementPanel({
  mode = 'full',
  searchQuery = '',
  canDelete = true,
  onNotify,
}: {
  mode?: 'full' | 'availability' | 'categories';
  searchQuery?: string;
  canDelete?: boolean;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [items, setItems] = useState<DishRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<DishRow | null>(null);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryRow | null>(null);

  // Dish filters & sort
  const [catFilter, setCatFilter] = useState('ALL');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [priceSort, setPriceSort] = useState<'DEFAULT' | 'LOW_HIGH' | 'HIGH_LOW'>('DEFAULT');

  // Add / Edit Dish Modal state
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<DishRow | null>(null);
  const [dName, setDName] = useState('');
  const [dCatId, setDCatId] = useState('');
  const [dCuisine, setDCuisine] = useState('Indian');
  const [dPrice, setDPrice] = useState('450');
  const [dDesc, setDDesc] = useState('');
  const [dImg, setDImg] = useState(DISH_IMAGE_PRESETS[0].url);
  const [dPrep, setDPrep] = useState('18');
  const [dIngredients, setDIngredients] = useState('');
  const [dAllergens, setDAllergens] = useState('');
  const [dVeg, setDVeg] = useState(true);
  const [dAvail, setDAvail] = useState(true);
  const [dPopular, setDPopular] = useState(false);
  const [dBestseller, setDBestseller] = useState(false);
  const [dStockQty, setDStockQty] = useState('');
  const [dLowThreshold, setDLowThreshold] = useState('5');

  // Category state
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatSort, setNewCatSort] = useState('10');
  const [editingCat, setEditingCat] = useState<CategoryRow | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [editCatSort, setEditCatSort] = useState('10');

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ categories: CategoryRow[]; items: DishRow[] }>('/api/admin/restaurant/menu')
      .then((res) => {
        setCategories(res.categories || []);
        setItems(res.items || []);
        setDCatId((prev) => prev || res.categories?.[0]?.id || '');
      })
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load menu.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  function openNewDishModal() {
    setEditingDish(null);
    setDName('');
    setDCatId(categories[0]?.id || '');
    setDCuisine('Indian');
    setDPrice('480');
    setDDesc('');
    setDImg(DISH_IMAGE_PRESETS[0].url);
    setDPrep('18');
    setDIngredients('');
    setDAllergens('');
    setDVeg(true);
    setDAvail(true);
    setDPopular(false);
    setDBestseller(false);
    setDStockQty('');
    setDLowThreshold('5');
    setDishModalOpen(true);
  }

  function openEditDishModal(item: DishRow) {
    setEditingDish(item);
    setDName(item.name);
    setDCatId(item.categoryId);
    setDCuisine(item.cuisine);
    setDPrice(String(Math.round(item.pricePaise / 100)));
    setDDesc(item.description);
    setDImg(item.imageUrl || DISH_IMAGE_PRESETS[0].url);
    setDPrep(String(item.prepMinutes || 15));
    setDIngredients((item.ingredients || []).join(', '));
    setDAllergens((item.allergens || []).join(', '));
    setDVeg(item.isVeg);
    setDAvail(item.isAvailable);
    setDPopular(item.isPopular);
    setDBestseller(Boolean(item.isBestseller));
    setDStockQty(typeof item.stockQty === 'number' ? String(item.stockQty) : '');
    setDLowThreshold(String(item.lowStockThreshold ?? 5));
    setDishModalOpen(true);
  }

  async function saveDishModal(e: React.FormEvent) {
    e.preventDefault();
    const parsedStock = dStockQty.trim() === '' ? null : Math.max(0, Math.round(Number(dStockQty)));
    const payload = {
      name: dName,
      categoryId: dCatId || categories[0]?.id,
      cuisine: dCuisine,
      description: dDesc,
      priceInr: Number(dPrice),
      imageUrl: dImg,
      prepMinutes: Number(dPrep) || 15,
      ingredients: dIngredients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      allergens: dAllergens
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isVeg: dVeg,
      isAvailable: dAvail,
      isPopular: dPopular,
      isBestseller: dBestseller,
      stockQty: parsedStock,
      lowStockThreshold: Math.max(1, Math.round(Number(dLowThreshold) || 5)),
    };

    try {
      if (editingDish) {
        await apiRequest(`/api/admin/restaurant/menu/${editingDish.id}`, {
          method: 'PATCH',
          body: payload,
        });
        onNotify('success', 'Dish details updated.');
      } else {
        await apiRequest('/api/admin/restaurant/menu', {
          method: 'POST',
          body: payload,
        });
        onNotify('success', 'New dish published to live menu.');
      }
      setDishModalOpen(false);
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save dish.');
    }
  }

  async function patchDish(id: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/admin/restaurant/menu/${id}`, { method: 'PATCH', body });
      onNotify('success', 'Dish updated.');
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update dish.');
    }
  }

  async function confirmDeleteDish() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/menu/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onNotify('success', 'Dish removed from catalog.');
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/restaurant/categories', {
        method: 'POST',
        body: {
          name: newCatName,
          description: newCatDesc || undefined,
          sortOrder: Number(newCatSort) || 20,
        },
      });
      setNewCatName('');
      setNewCatDesc('');
      onNotify('success', 'Cuisine category created.');
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add category.');
    }
  }

  async function saveCategoryEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCat) return;
    try {
      await apiRequest(`/api/admin/restaurant/categories/${editingCat.id}`, {
        method: 'PATCH',
        body: {
          name: editCatName,
          description: editCatDesc,
          sortOrder: Number(editCatSort) || 10,
        },
      });
      setEditingCat(null);
      onNotify('success', 'Category updated.');
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update category.');
    }
  }

  async function toggleCategory(cat: CategoryRow) {
    try {
      await apiRequest(`/api/admin/restaurant/categories/${cat.id}`, {
        method: 'PATCH',
        body: { isActive: !cat.is_active },
      });
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update category.');
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteCatTarget) return;
    try {
      await apiRequest(`/api/admin/restaurant/categories/${deleteCatTarget.id}`, { method: 'DELETE' });
      setDeleteCatTarget(null);
      onNotify('success', 'Category deleted.');
      notifyStorefrontMutation('menu.updated');
      load();
    } catch (err) {
      setDeleteCatTarget(null);
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete category.');
    }
  }

  const filteredItems = items
    .filter((i) => {
      const q = searchQuery.toLowerCase();
      const matchesQ = !q || i.name.toLowerCase().includes(q) || i.cuisine.toLowerCase().includes(q);
      const matchesCat = catFilter === 'ALL' || i.categoryId === catFilter;
      const matchesDiet =
        dietFilter === 'ALL' || (dietFilter === 'VEG' ? i.isVeg : !i.isVeg);
      return matchesQ && matchesCat && matchesDiet;
    })
    .sort((a, b) => {
      if (priceSort === 'LOW_HIGH') return a.pricePaise - b.pricePaise;
      if (priceSort === 'HIGH_LOW') return b.pricePaise - a.pricePaise;
      return 0;
    });

  if (mode === 'categories') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={addCategory}
          className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3"
        >
          <h3 className="font-luxury text-lg text-[#111111]">Add Menu Category</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-[#242424] mb-1">Category Name</label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Signature Tasting Plates"
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#242424] mb-1">Short Description</label>
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Chef curation notes shown on the public menu..."
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
              />
            </div>
            <div className="flex gap-2 items-end">
              <div className="w-24">
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Order</label>
                <input
                  type="number"
                  min={0}
                  value={newCatSort}
                  onChange={(e) => setNewCatSort(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            const count = items.filter((i) => i.categoryId === cat.id).length;
            return (
              <div
                key={cat.id}
                className="rounded-2xl border border-[#242424]/10 bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <Layers className="h-4 w-4 text-[#C6A15B] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[#111111]">{cat.name}</p>
                      {cat.description && (
                        <p className="text-[11px] text-[#74785A] mt-0.5 line-clamp-2">{cat.description}</p>
                      )}
                      <p className="text-[11px] text-[#74785A] mt-1 font-mono">
                        Order #{cat.sort_order} · {count} {count === 1 ? 'dish' : 'dishes'}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#242424]/8">
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded-lg px-3 py-1 text-[11px] font-medium cursor-pointer ${
                      cat.is_active ? 'bg-[#74785A]/15 text-[#74785A]' : 'bg-[#242424]/10 text-[#242424]'
                    }`}
                  >
                    {cat.is_active ? 'Active' : 'Disabled'}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(cat);
                        setEditCatName(cat.name);
                        setEditCatDesc(cat.description || '');
                        setEditCatSort(String(cat.sort_order || 10));
                      }}
                      className="rounded-lg border border-[#242424]/12 px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteCatTarget(cat)}
                      className="rounded-lg p-1.5 text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                      title="Delete category"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {editingCat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
            <form
              onSubmit={saveCategoryEdit}
              className="w-full max-w-md rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-luxury text-xl text-[#111111]">Edit Category</h3>
                <button type="button" onClick={() => setEditingCat(null)} className="text-[#74785A] cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424] mb-1">Category Name</label>
                <input
                  type="text"
                  required
                  value={editCatName}
                  onChange={(e) => setEditCatName(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424] mb-1">Description</label>
                <input
                  type="text"
                  value={editCatDesc}
                  onChange={(e) => setEditCatDesc(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#242424] mb-1">Display Order</label>
                <input
                  type="number"
                  min={0}
                  value={editCatSort}
                  onChange={(e) => setEditCatSort(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCat(null)}
                  className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        <LuxuryConfirmDialog
          open={Boolean(deleteCatTarget)}
          title="Delete Menu Category?"
          message={`Remove "${deleteCatTarget?.name}"? Categories with assigned dishes cannot be deleted until dishes are moved.`}
          confirmLabel="Delete Category"
          onConfirm={confirmDeleteCategory}
          onCancel={() => setDeleteCatTarget(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar: Add Dish + Category/Diet/Sort Filters */}
      <div className="rounded-2xl border border-[#242424]/10 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={dietFilter}
            onChange={(e) => setDietFilter(e.target.value as 'ALL' | 'VEG' | 'NON_VEG')}
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
          >
            <option value="ALL">All Dietary</option>
            <option value="VEG">Vegetarian Only</option>
            <option value="NON_VEG">Non-Veg Only</option>
          </select>

          <select
            value={priceSort}
            onChange={(e) => setPriceSort(e.target.value as 'DEFAULT' | 'LOW_HIGH' | 'HIGH_LOW')}
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
          >
            <option value="DEFAULT">Featured Order</option>
            <option value="LOW_HIGH">Price: Low to High</option>
            <option value="HIGH_LOW">Price: High to Low</option>
          </select>
        </div>

        {mode === 'full' && (
          <button
            type="button"
            onClick={openNewDishModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] hover:bg-[#242424] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Add Food Item</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#242424]/10 bg-white p-8 text-center text-xs text-[#74785A]">
          Loading culinary catalog...
        </div>
      ) : filteredItems.length === 0 ? (
        <LuxuryEmptyState
          icon={<UtensilsCrossed className="h-5 w-5" />}
          title="No Dishes Match Filter"
          description="Try clearing the category or search filter, or publish a new signature dish."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#242424]/10 bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-16 w-16 rounded-xl object-cover shrink-0 border border-[#242424]/10"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#111111] truncate">{item.name}</h4>
                    <span className="font-mono text-xs font-semibold text-[#111111] tabular-nums">
                      {formatPaise(item.pricePaise)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#74785A] mt-0.5">
                    {item.cuisine} · {item.categoryName} · {item.isVeg ? 'Veg' : 'Non-Veg'} · {item.prepMinutes}m
                    {typeof item.stockQty === 'number'
                      ? ` · Stock: ${item.stockQty}`
                      : ' · Unlimited stock'}
                  </p>
                  <p className="text-xs text-[#242424]/80 mt-1.5 line-clamp-2">{item.description}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#242424]/8">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchDish(item.id, { isAvailable: !item.isAvailable })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      item.isAvailable
                        ? 'bg-[#74785A]/15 text-[#74785A]'
                        : 'bg-[#9E2A2B]/12 text-[#9E2A2B]'
                    }`}
                  >
                    {item.isAvailable ? 'Available' : 'Sold Out'}
                  </button>
                  {typeof item.stockQty === 'number' && item.stockQty <= (item.lowStockThreshold ?? 5) && (
                    <button
                      type="button"
                      onClick={() => patchDish(item.id, { stockQty: (item.stockQty || 0) + 15, isAvailable: true })}
                      className="rounded-lg bg-[#C6A15B]/20 px-2.5 py-1 text-[11px] font-semibold text-[#9C7632] cursor-pointer"
                    >
                      +15 Restock
                    </button>
                  )}
                  {mode === 'full' && (
                    <>
                      <button
                        type="button"
                        onClick={() => patchDish(item.id, { isPopular: !item.isPopular })}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          item.isPopular
                            ? 'bg-[#C6A15B]/20 text-[#9C7632]'
                            : 'bg-[#F8F5EF] text-[#74785A]'
                        }`}
                      >
                        {item.isPopular ? 'Featured' : 'Feature'}
                      </button>
                      <button
                        type="button"
                        onClick={() => patchDish(item.id, { isBestseller: !item.isBestseller })}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          item.isBestseller
                            ? 'bg-[#111111] text-[#C6A15B]'
                            : 'bg-[#F8F5EF] text-[#74785A]'
                        }`}
                      >
                        {item.isBestseller ? 'Bestseller' : 'Mark Top'}
                      </button>
                    </>
                  )}
                </div>

                {mode === 'full' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditDishModal(item)}
                      className="rounded-lg p-1.5 text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
                      title="Edit dish"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="rounded-lg p-1.5 text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                        title="Delete dish"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={saveDishModal}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#242424]/12 pb-3">
              <h3 className="font-luxury text-2xl text-[#111111]">
                {editingDish ? `Edit Dish · ${editingDish.name}` : 'Add Culinary Dish'}
              </h3>
              <button type="button" onClick={() => setDishModalOpen(false)} className="text-[#74785A] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Food Name</label>
                <input
                  type="text"
                  required
                  value={dName}
                  onChange={(e) => setDName(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Price (INR ₹)</label>
                <input
                  type="number"
                  required
                  min={10}
                  value={dPrice}
                  onChange={(e) => setDPrice(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Category</label>
                <select
                  value={dCatId}
                  onChange={(e) => setDCatId(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Cuisine</label>
                <select
                  value={dCuisine}
                  onChange={(e) => setDCuisine(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                >
                  {['Indian', 'Chinese', 'Italian', 'Continental', 'Mexican', 'Desserts', 'Beverages'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#242424] mb-1">Description</label>
              <textarea
                rows={2}
                required
                value={dDesc}
                onChange={(e) => setDDesc(e.target.value)}
                placeholder="Tasting profile, craft technique, and garnish notes..."
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Food Image URL</label>
                <input
                  type="text"
                  value={dImg}
                  onChange={(e) => setDImg(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {DISH_IMAGE_PRESETS.slice(0, 4).map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setDImg(p.url)}
                      className="rounded-md bg-white border border-[#242424]/12 px-2 py-0.5 text-[10px] text-[#74785A] hover:border-[#C6A15B] cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">
                  Preparation Time (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={dPrep}
                  onChange={(e) => setDPrep(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">
                  Key Ingredients (comma-separated)
                </label>
                <input
                  type="text"
                  value={dIngredients}
                  onChange={(e) => setDIngredients(e.target.value)}
                  placeholder="Kashmiri Saffron, Aged Basmati, Cardamom"
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">
                  Allergens (comma-separated)
                </label>
                <input
                  type="text"
                  value={dAllergens}
                  onChange={(e) => setDAllergens(e.target.value)}
                  placeholder="Dairy, Tree Nuts"
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">
                  Daily Stock Qty (blank = Unlimited)
                </label>
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={dStockQty}
                  onChange={(e) => setDStockQty(e.target.value)}
                  placeholder="Unlimited"
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">
                  Low Stock Alert Threshold
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={dLowThreshold}
                  onChange={(e) => setDLowThreshold(e.target.value)}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dVeg} onChange={(e) => setDVeg(e.target.checked)} className="accent-[#74785A]" />
                <span>Vegetarian</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dAvail} onChange={(e) => setDAvail(e.target.checked)} className="accent-[#74785A]" />
                <span>Available Now</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dPopular} onChange={(e) => setDPopular(e.target.checked)} className="accent-[#C6A15B]" />
                <span>Featured Dish</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dBestseller} onChange={(e) => setDBestseller(e.target.checked)} className="accent-[#C6A15B]" />
                <span>Bestseller</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#242424]/12">
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-5 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                {editingDish ? 'Save Dish Changes' : 'Publish Dish'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Menu Dish?"
        message={`Remove "${deleteTarget?.name}" permanently from the ÉLÉGANCE catalog?`}
        confirmLabel="Remove Dish"
        onConfirm={confirmDeleteDish}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 3. RESERVATIONS MANAGEMENT PANEL (Status Tabs, Search, Table Assign & Edit Modal)
 * ============================================================================ */
export function ReservationsPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [reservations, setReservations] = useState<Array<Record<string, unknown>>>([]);
  const [tables, setTables] = useState<Array<{ id: string; code: string; capacity: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [resSearch, setResSearch] = useState('');
  const [editTarget, setEditTarget] = useState<Record<string, unknown> | null>(null);
  const [editForm, setEditForm] = useState({
    partySize: '2',
    reservedFor: '',
    seatingZone: 'Main Dining Hall',
    occasion: '',
    tableCode: '',
    status: 'CONFIRMED',
    specialRequests: '',
    notes: '',
  });

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{
      reservations: Array<Record<string, unknown>>;
      tables: Array<{ id: string; code: string; capacity: number }>;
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
  }, [load]);

  async function updateRes(id: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/admin/restaurant/reservations/${id}`, { method: 'PATCH', body });
      onNotify('success', 'Reservation updated.');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reservation update failed.');
    }
  }

  function openEdit(r: Record<string, unknown>) {
    setEditTarget(r);
    setEditForm({
      partySize: String(r.party_size || 2),
      reservedFor: String(r.reserved_for || ''),
      seatingZone: String(r.seating_zone || 'Main Dining Hall'),
      occasion: String(r.occasion || ''),
      tableCode: String(r.table_code || ''),
      status: String(r.status || 'CONFIRMED'),
      specialRequests: String(r.special_requests || ''),
      notes: String(r.notes || ''),
    });
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    await updateRes(String(editTarget.id), {
      partySize: Number(editForm.partySize) || 2,
      reservedFor: editForm.reservedFor,
      seatingZone: editForm.seatingZone,
      occasion: editForm.occasion,
      tableCode: editForm.tableCode || undefined,
      status: editForm.status,
      specialRequests: editForm.specialRequests,
      notes: editForm.notes,
    });
    setEditTarget(null);
  }

  const filtered = reservations.filter((r) => {
    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    const q = resSearch.toLowerCase();
    const matchesQ =
      !q ||
      String(r.customer_name || '').toLowerCase().includes(q) ||
      String(r.customer_phone || '').toLowerCase().includes(q) ||
      String(r.reserved_for || '').toLowerCase().includes(q);
    return matchesStatus && matchesQ;
  });

  if (loading) return <div className="p-6 text-xs text-[#74785A]">Loading reservations...</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'PENDING', 'CONFIRMED', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-medium cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#111111] text-[#C6A15B]'
                  : 'bg-white border border-[#242424]/12 text-[#242424]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="relative w-56">
          <Search className="h-3.5 w-3.5 text-[#74785A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={resSearch}
            onChange={(e) => setResSearch(e.target.value)}
            placeholder="Guest name, phone, date..."
            className="w-full rounded-xl border border-[#242424]/15 bg-white pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No Matching Reservations"
          description="Guest table bookings will appear here for table assignment and confirmation."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#242424]/10 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242424]/10 bg-[#F8F5EF] text-[10px] uppercase tracking-wider text-[#74785A]">
              <tr>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Date &amp; Slot</th>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]/8">
              {filtered.map((r) => (
                <tr key={String(r.id)} className="hover:bg-[#F8F5EF]/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#111111]">{String(r.customer_name)}</div>
                    <div className="text-[11px] text-[#74785A]">{String(r.customer_phone)}</div>
                  </td>
                  <td className="px-4 py-3 text-[#242424]">
                    <div>{String(r.reserved_for)}</div>
                    <div className="text-[11px] text-[#74785A]">
                      {String(r.seating_zone || 'Main Dining')} · {String(r.occasion || 'Dining')}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                    {Number(r.party_size || 2)} Guests
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={String(r.table_code || '')}
                      onChange={(e) => updateRes(String(r.id), { tableCode: e.target.value })}
                      className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-[11px]"
                    >
                      <option value="">Assign Table</option>
                      {tables.map((t) => (
                        <option key={t.id} value={t.code}>
                          {t.code} ({t.capacity} seats)
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={String(r.status)}
                      onChange={(e) => updateRes(String(r.id), { status: e.target.value })}
                      className="rounded-lg border border-[#242424]/15 bg-[#F8F5EF] px-2.5 py-1 text-[11px] font-medium"
                    >
                      {['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="rounded-lg border border-[#242424]/15 px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitEdit}
            className="w-full max-w-lg rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-luxury text-xl text-[#111111]">
                Modify Reservation · {String(editTarget.customer_name)}
              </h3>
              <button type="button" onClick={() => setEditTarget(null)} className="text-[#74785A] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Date &amp; Time Slot</label>
                <input
                  type="text"
                  value={editForm.reservedFor}
                  onChange={(e) => setEditForm((f) => ({ ...f, reservedFor: e.target.value }))}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Party Size</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={editForm.partySize}
                  onChange={(e) => setEditForm((f) => ({ ...f, partySize: e.target.value }))}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Seating Zone</label>
                <input
                  type="text"
                  value={editForm.seatingZone}
                  onChange={(e) => setEditForm((f) => ({ ...f, seatingZone: e.target.value }))}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#242424] mb-1">Assigned Table</label>
                <select
                  value={editForm.tableCode}
                  onChange={(e) => setEditForm((f) => ({ ...f, tableCode: e.target.value }))}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Unassigned</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.code} ({t.capacity} seats)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#242424] mb-1">Special Requests</label>
              <input
                type="text"
                value={editForm.specialRequests}
                onChange={(e) => setEditForm((f) => ({ ...f, specialRequests: e.target.value }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#242424] mb-1">Host Desk Notes</label>
              <input
                type="text"
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                Save Booking
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. CUSTOMERS DIRECTORY PANEL (Detail Profile Drawer + Revenue Gated)
 * ============================================================================ */
export function CustomersPanel({ searchQuery = '' }: { searchQuery?: string }) {
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [revenueAuthorized, setRevenueAuthorized] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    revenueAuthorized: boolean;
    customer: Record<string, unknown>;
    orders: Array<Record<string, unknown>>;
    reservations: Array<Record<string, unknown>>;
    reviews: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    apiRequest<{ revenueAuthorized?: boolean; customers: Array<Record<string, unknown>> }>(
      '/api/admin/restaurant/customers'
    )
      .then((res) => {
        setRevenueAuthorized(Boolean(res.revenueAuthorized));
        setCustomers(res.customers || []);
      })
      .catch(() => {});
  }, []);

  async function openCustomerDetail(c: Record<string, unknown>) {
    const key = String(c.userId || (c.phone !== '—' ? c.phone : '') || c.email || '');
    if (!key) return;
    setDetailLoading(true);
    try {
      const res = await apiRequest<{
        revenueAuthorized: boolean;
        customer: Record<string, unknown>;
        orders: Array<Record<string, unknown>>;
        reservations: Array<Record<string, unknown>>;
        reviews: Array<Record<string, unknown>>;
      }>(`/api/elegance/admin/customers/${encodeURIComponent(key)}`);
      setDetailData(res);
    } catch {
      setDetailData(null);
    } finally {
      setDetailLoading(false);
    }
  }

  const list = customers.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.phone || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <LuxuryEmptyState
          icon={<Tag className="h-5 w-5" />}
          title="No Guest Order Records"
          description="Registered guest profiles and order histories appear here as guests dine or register."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#242424]/10 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242424]/10 bg-[#F8F5EF] text-[10px] uppercase tracking-wider text-[#74785A]">
              <tr>
                <th className="px-4 py-3">Guest Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Orders</th>
                {revenueAuthorized && <th className="px-4 py-3">Total Spend</th>}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]/8">
              {list.map((c, idx) => (
                <tr key={`${String(c.phone)}_${idx}`} className="hover:bg-[#F8F5EF]/60">
                  <td className="px-4 py-3 font-medium text-[#111111]">{String(c.name)}</td>
                  <td className="px-4 py-3 text-[#74785A]">
                    {String(c.phone)} {c.email ? `· ${String(c.email)}` : ''}
                  </td>
                  <td className="px-4 py-3 font-mono">{Number(c.total_orders || 0)}</td>
                  {revenueAuthorized && (
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111] tabular-nums">
                      {c.total_spent_paise !== null ? formatPaise(Number(c.total_spent_paise || 0)) : '—'}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        c.is_active ? 'bg-[#74785A]/15 text-[#74785A]' : 'bg-[#9E2A2B]/12 text-[#9E2A2B]'
                      }`}
                    >
                      {c.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openCustomerDetail(c)}
                      className="rounded-lg border border-[#242424]/15 px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                    >
                      View History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(detailLoading || detailData) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#242424]/12 pb-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C6A15B]">
                  GUEST PROFILE &amp; HISTORY
                </p>
                <h3 className="font-luxury text-2xl text-[#111111] mt-0.5">
                  {detailLoading ? 'Loading Guest Folio...' : String(detailData?.customer.name || 'Guest')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                className="text-[#74785A] hover:text-[#111111] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!detailLoading && detailData && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-white p-3.5 border border-[#242424]/10">
                    <span className="text-[10px] uppercase tracking-wider text-[#74785A] block">Contact</span>
                    <p className="font-semibold text-[#111111] mt-1">{String(detailData.customer.phone || '—')}</p>
                    <p className="text-[#74785A] truncate">{String(detailData.customer.email || 'No email')}</p>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 border border-[#242424]/10">
                    <span className="text-[10px] uppercase tracking-wider text-[#74785A] block">Engagement</span>
                    <p className="font-semibold text-[#111111] mt-1">
                      {Number(detailData.customer.totalOrders || 0)} Orders ·{' '}
                      {Number(detailData.customer.totalReservations || 0)} Bookings
                    </p>
                    <p className="text-[#74785A]">
                      Cuisine Pref: {String(detailData.customer.preferredCuisine || 'Indian')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 border border-[#242424]/10">
                    <span className="text-[10px] uppercase tracking-wider text-[#74785A] block">
                      {detailData.revenueAuthorized ? 'Lifetime Spend' : 'Account Status'}
                    </span>
                    <p className="font-semibold text-[#111111] mt-1">
                      {detailData.revenueAuthorized && detailData.customer.totalSpentPaise !== null
                        ? formatPaise(Number(detailData.customer.totalSpentPaise || 0))
                        : detailData.customer.isActive
                        ? 'Verified Guest'
                        : 'Inactive'}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-white p-4 border border-[#242424]/10 space-y-2">
                  <h4 className="font-semibold text-[#111111]">Recent Orders</h4>
                  {detailData.orders.length === 0 ? (
                    <p className="text-[#74785A]">No orders placed yet.</p>
                  ) : (
                    <div className="divide-y divide-[#242424]/8">
                      {detailData.orders.slice(0, 6).map((o) => (
                        <div key={String(o.id)} className="py-2 flex justify-between gap-2">
                          <span>
                            <strong className="font-mono">{String(o.order_number)}</strong> · {String(o.order_type)}
                          </span>
                          <span className="text-[#74785A]">
                            {String(o.status).replace(/_/g, ' ')}
                            {detailData.revenueAuthorized && o.total_paise !== null
                              ? ` · ${formatPaise(Number(o.total_paise || 0))}`
                              : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white p-4 border border-[#242424]/10 space-y-2">
                  <h4 className="font-semibold text-[#111111]">Table Reservations</h4>
                  {detailData.reservations.length === 0 ? (
                    <p className="text-[#74785A]">No table bookings found.</p>
                  ) : (
                    <div className="divide-y divide-[#242424]/8">
                      {detailData.reservations.slice(0, 6).map((r) => (
                        <div key={String(r.id)} className="py-2 flex justify-between gap-2">
                          <span>
                            {String(r.reserved_for)} · {Number(r.party_size)} guests
                          </span>
                          <span className="text-[#C6A15B] font-semibold">{String(r.status)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. COUPONS & OFFERS PANEL (Create, Edit, Pause, Delete)
 * ============================================================================ */
export function CouponsPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [coupons, setCoupons] = useState<Array<Record<string, unknown>>>([]);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT_PAISE'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('15');
  const [minOrderInr, setMinOrderInr] = useState('500');
  const [maxDiscountInr, setMaxDiscountInr] = useState('');
  const [usageLimit, setUsageLimit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [editingCoupon, setEditingCoupon] = useState<Record<string, unknown> | null>(null);
  const [delCoupon, setDelCoupon] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(() => {
    apiRequest<{ coupons: Array<Record<string, unknown>> }>('/api/admin/restaurant/coupons')
      .then((res) => setCoupons(res.coupons || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submitCoupon(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      code,
      title: title || '',
      description: description || '',
      discountType,
      discountValue: Number(discountValue),
      minOrderInr: Number(minOrderInr) || 0,
      maxDiscountInr: maxDiscountInr ? Number(maxDiscountInr) : editingCoupon ? null : undefined,
      usageLimit: usageLimit ? Number(usageLimit) : editingCoupon ? null : undefined,
      expiresAt: expiresAt || (editingCoupon ? null : undefined),
    };

    try {
      if (editingCoupon) {
        await apiRequest(`/api/admin/restaurant/coupons/${editingCoupon.id}`, {
          method: 'PATCH',
          body: payload,
        });
        onNotify('success', 'Offer updated.');
      } else {
        await apiRequest('/api/admin/restaurant/coupons', {
          method: 'POST',
          body: payload,
        });
        onNotify('success', 'Offer coupon published.');
      }
      resetForm();
      notifyStorefrontMutation('offers.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save coupon.');
    }
  }

  function resetForm() {
    setEditingCoupon(null);
    setCode('');
    setTitle('');
    setDescription('');
    setDiscountType('PERCENT');
    setDiscountValue('15');
    setMinOrderInr('500');
    setMaxDiscountInr('');
    setUsageLimit('');
    setExpiresAt('');
  }

  function startEdit(c: Record<string, unknown>) {
    setEditingCoupon(c);
    setCode(String(c.code || ''));
    setTitle(String(c.title || ''));
    setDescription(String(c.description || ''));
    const t = String(c.discount_type || 'PERCENT') === 'FLAT_PAISE' ? 'FLAT_PAISE' : 'PERCENT';
    setDiscountType(t);
    setDiscountValue(
      t === 'FLAT_PAISE' ? String(Math.round(Number(c.discount_value || 0) / 100)) : String(Number(c.discount_value || 10))
    );
    setMinOrderInr(String(Math.round(Number(c.min_order_paise || 0) / 100)));
    setMaxDiscountInr(
      c.max_discount_paise ? String(Math.round(Number(c.max_discount_paise) / 100)) : ''
    );
    setUsageLimit(c.usage_limit ? String(c.usage_limit) : '');
    setExpiresAt(c.expires_at ? String(c.expires_at).slice(0, 10) : '');
  }

  async function toggleCoupon(id: string, isActive: boolean) {
    try {
      await apiRequest(`/api/admin/restaurant/coupons/${id}`, {
        method: 'PATCH',
        body: { isActive },
      });
      notifyStorefrontMutation('offers.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to toggle offer.');
    }
  }

  async function confirmDelete() {
    if (!delCoupon) return;
    try {
      await apiRequest(`/api/admin/restaurant/coupons/${delCoupon.id}`, { method: 'DELETE' });
      setDelCoupon(null);
      onNotify('success', 'Offer coupon deleted.');
      notifyStorefrontMutation('offers.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submitCoupon} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-luxury text-lg text-[#111111]">
            {editingCoupon ? `Edit Offer · ${String(editingCoupon.code)}` : 'Create Promotional Offer'}
          </h3>
          {editingCoupon && (
            <button type="button" onClick={resetForm} className="text-xs text-[#74785A] underline cursor-pointer">
              Cancel Edit
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Offer Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Chef's Tasting Privilege"
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Promo Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ELEGANCE20"
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Discount Type</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT_PAISE')}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            >
              <option value="PERCENT">Percentage (%)</option>
              <option value="FLAT_PAISE">Flat INR (₹)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Value</label>
            <input
              type="number"
              required
              min={1}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Min Order (₹)</label>
            <input
              type="number"
              min={0}
              value={minOrderInr}
              onChange={(e) => setMinOrderInr(e.target.value)}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Max Discount (₹)</label>
            <input
              type="number"
              min={0}
              value={maxDiscountInr}
              onChange={(e) => setMaxDiscountInr(e.target.value)}
              placeholder="No cap"
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Usage Limit (Opt.)</label>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              placeholder="Unlimited"
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#242424] mb-1">Valid Until (Opt.)</label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
            >
              {editingCoupon ? 'Update Offer' : 'Launch Offer'}
            </button>
          </div>
        </div>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short offer terms or seasonal highlight..."
          className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
        />
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {coupons.map((c) => (
          <div key={String(c.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-bold text-[#111111]">{String(c.code)}</p>
                {Boolean(c.title) && <p className="text-xs font-medium text-[#242424]">{String(c.title)}</p>}
                <p className="text-[11px] text-[#74785A] mt-0.5">
                  {c.discount_type === 'PERCENT'
                    ? `${Number(c.discount_value)}% off`
                    : `${formatPaise(Number(c.discount_value))} off`}{' '}
                  · Min {formatPaise(Number(c.min_order_paise || 0))} · Used {Number(c.used_count || 0)}
                  {c.usage_limit ? `/${Number(c.usage_limit)}` : ''}
                </p>
                {Boolean(c.expires_at) && (
                  <p className="text-[10px] text-[#74785A] mt-0.5">Expires {String(c.expires_at).slice(0, 10)}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => toggleCoupon(String(c.id), !c.is_active)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  c.is_active ? 'bg-[#74785A]/15 text-[#74785A]' : 'bg-[#242424]/10 text-[#242424]'
                }`}
              >
                {c.is_active ? 'Active' : 'Paused'}
              </button>
            </div>
            <div className="flex justify-end gap-1.5 pt-2 border-t border-[#242424]/8">
              <button
                type="button"
                onClick={() => startEdit(c)}
                className="rounded-lg border border-[#242424]/12 px-2.5 py-1 text-[11px] text-[#111111] hover:border-[#C6A15B] cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setDelCoupon(c)}
                className="rounded-lg p-1.5 text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                title="Delete coupon"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <LuxuryConfirmDialog
        open={Boolean(delCoupon)}
        title="Delete Promotional Offer?"
        message={`Remove promo code "${String(delCoupon?.code || '')}" permanently?`}
        confirmLabel="Delete Offer"
        onConfirm={confirmDelete}
        onCancel={() => setDelCoupon(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 6. REVIEWS MODERATION PANEL (Filter Tabs + Report Abuse + Feature + Reply)
 * ============================================================================ */
export function ReviewsPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [reviews, setReviews] = useState<Array<Record<string, unknown>>>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'ALL' | 'PUBLISHED' | 'HIDDEN' | 'REPORTED'>('ALL');

  const load = useCallback(() => {
    apiRequest<{ reviews: Array<Record<string, unknown>> }>('/api/admin/restaurant/reviews')
      .then((res) => setReviews(res.reviews || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveReview(id: string, body: Record<string, unknown>) {
    try {
      await apiRequest(`/api/admin/restaurant/reviews/${id}`, { method: 'PATCH', body });
      onNotify('success', 'Review updated.');
      notifyStorefrontMutation('review.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update review.');
    }
  }

  const filtered = reviews.filter((r) => {
    if (filter === 'PUBLISHED') return r.status !== 'HIDDEN';
    if (filter === 'HIDDEN') return r.status === 'HIDDEN';
    if (filter === 'REPORTED') return Boolean(r.is_abused_reported);
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(['ALL', 'PUBLISHED', 'HIDDEN', 'REPORTED'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-medium cursor-pointer ${
              filter === tab
                ? 'bg-[#111111] text-[#C6A15B]'
                : 'bg-white border border-[#242424]/12 text-[#242424]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<MessageSquare className="h-5 w-5" />}
          title="No Matching Reviews"
          description="Guest dining reviews matching this filter will appear here."
        />
      ) : (
        filtered.map((r) => (
          <div key={String(r.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#111111] flex items-center gap-2">
                  <span>{String(r.reviewer_name)}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-[#C6A15B]">
                    <Star className="h-3.5 w-3.5 fill-[#C6A15B]" />
                    {Number(r.rating || 5)} / 5
                  </span>
                </p>
                <p className="text-[11px] text-[#74785A]">Dish: {String(r.dish_name || 'Dining')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => saveReview(String(r.id), { isFeatured: !r.is_featured })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    r.is_featured ? 'bg-[#C6A15B]/20 text-[#9C7632]' : 'bg-[#F8F5EF] text-[#74785A]'
                  }`}
                >
                  {r.is_featured ? 'Featured' : 'Feature'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    saveReview(String(r.id), { isAbusedReported: !r.is_abused_reported })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    r.is_abused_reported
                      ? 'bg-[#9E2A2B]/12 text-[#9E2A2B]'
                      : 'bg-[#F8F5EF] text-[#74785A]'
                  }`}
                >
                  <Flag className="h-3 w-3" />
                  <span>{r.is_abused_reported ? 'Reported' : 'Flag'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    saveReview(String(r.id), { status: r.status === 'HIDDEN' ? 'PUBLISHED' : 'HIDDEN' })
                  }
                  className="rounded-lg border border-[#242424]/12 px-2.5 py-1 text-[11px] font-medium text-[#242424] cursor-pointer"
                >
                  {r.status === 'HIDDEN' ? 'Publish' : 'Hide'}
                </button>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#242424]">{String(r.comment)}</p>
            {Boolean(r.reply_text) && (
              <div className="rounded-xl bg-[#F8F5EF] p-3 text-xs text-[#242424]">
                <span className="font-semibold text-[#C6A15B]">ÉLÉGANCE Reply:</span> {String(r.reply_text)}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={replies[String(r.id)] ?? ''}
                onChange={(e) => setReplies((p) => ({ ...p, [String(r.id)]: e.target.value }))}
                placeholder="Write a warm hospitality reply..."
                className="flex-1 rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => saveReview(String(r.id), { replyText: replies[String(r.id)] || '' })}
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                Reply
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

/* ============================================================================
 * 7. GALLERY MANAGEMENT PANEL (Upload/Add, Edit Modal, Publish/Hide, Delete)
 * ============================================================================ */
export function GalleryPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(GALLERY_CATEGORIES[0]);
  const [caption, setCaption] = useState('');
  const [sortOrder, setSortOrder] = useState('10');
  const [imageUrl, setImageUrl] = useState(DISH_IMAGE_PRESETS[1].url);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [delId, setDelId] = useState<string | null>(null);

  const load = useCallback(() => {
    apiRequest<{ items: Array<Record<string, unknown>> }>('/api/elegance/gallery')
      .then((res) => setItems(res.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/elegance/gallery', {
        method: 'POST',
        body: { title, category, caption, imageUrl, sortOrder: Number(sortOrder) || 20 },
      });
      setTitle('');
      setCaption('');
      onNotify('success', 'Gallery photograph published.');
      notifyStorefrontMutation('gallery.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add photograph.');
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiRequest(`/api/elegance/gallery/${editing.id}`, {
        method: 'PATCH',
        body: {
          title: String(editing.title || ''),
          category: String(editing.category || GALLERY_CATEGORIES[0]),
          caption: String(editing.caption || ''),
          imageUrl: String(editing.image_url || ''),
          sortOrder: Number(editing.sort_order || 10),
          isActive: Boolean(editing.is_active),
        },
      });
      setEditing(null);
      onNotify('success', 'Gallery item updated.');
      notifyStorefrontMutation('gallery.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function toggleActive(g: Record<string, unknown>) {
    try {
      await apiRequest(`/api/elegance/gallery/${g.id}`, {
        method: 'PATCH',
        body: { isActive: !g.is_active },
      });
      notifyStorefrontMutation('gallery.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to toggle status.');
    }
  }

  async function confirmDelete() {
    if (!delId) return;
    try {
      await apiRequest(`/api/elegance/gallery/${delId}`, { method: 'DELETE' });
      setDelId(null);
      onNotify('success', 'Photograph deleted from gallery.');
      notifyStorefrontMutation('gallery.updated');
      load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={addItem} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
        <h3 className="font-luxury text-lg text-[#111111]">Publish Gallery Photograph</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Photograph Title"
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
          >
            {GALLERY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="/src/assets/images/..."
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
          />
          <input
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            placeholder="Display order"
            className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Short editorial caption..."
            className="flex-1 min-w-[240px] rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Add to Gallery</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {items.map((g) => (
          <div key={String(g.id)} className="rounded-2xl border border-[#242424]/10 bg-white overflow-hidden flex flex-col">
            <img src={String(g.image_url)} alt={String(g.title)} className="h-40 w-full object-cover" />
            <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#C6A15B] font-semibold">
                  {String(g.category)} · #{Number(g.sort_order || 0)}
                </p>
                <p className="text-xs font-semibold text-[#111111] mt-0.5">{String(g.title)}</p>
                {Boolean(g.caption) && (
                  <p className="text-[11px] text-[#74785A] mt-0.5 line-clamp-2">{String(g.caption)}</p>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#242424]/8">
                <button
                  type="button"
                  onClick={() => toggleActive(g)}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-medium cursor-pointer ${
                    g.is_active ? 'bg-[#74785A]/15 text-[#74785A]' : 'bg-[#242424]/10 text-[#74785A]'
                  }`}
                >
                  {g.is_active ? 'Published' : 'Hidden'}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing(g)}
                    className="rounded-lg p-1.5 text-[#111111] hover:bg-[#F8F5EF] cursor-pointer"
                    title="Edit item"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelId(String(g.id))}
                    className="rounded-lg p-1.5 text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                    title="Delete item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
          <form
            onSubmit={saveEdit}
            className="w-full max-w-md rounded-2xl border border-[#C6A15B]/35 bg-[#F8F5EF] p-6 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-luxury text-xl text-[#111111]">Edit Gallery Item</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#74785A] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Title</label>
              <input
                type="text"
                required
                value={String(editing.title || '')}
                onChange={(e) => setEditing((prev) => (prev ? { ...prev, title: e.target.value } : null))}
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Category</label>
              <select
                value={String(editing.category || GALLERY_CATEGORIES[0])}
                onChange={(e) => setEditing((prev) => (prev ? { ...prev, category: e.target.value } : null))}
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Caption</label>
              <input
                type="text"
                value={String(editing.caption || '')}
                onChange={(e) => setEditing((prev) => (prev ? { ...prev, caption: e.target.value } : null))}
                className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">Display Order</label>
                <input
                  type="number"
                  value={Number(editing.sort_order || 0)}
                  onChange={(e) => setEditing((prev) => (prev ? { ...prev, sort_order: Number(e.target.value) } : null))}
                  className="w-full rounded-xl border border-[#242424]/15 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.is_active)}
                    onChange={(e) => setEditing((prev) => (prev ? { ...prev, is_active: e.target.checked ? 1 : 0 } : null))}
                    className="accent-[#74785A]"
                  />
                  <span>Visible on Site</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <LuxuryConfirmDialog
        open={Boolean(delId)}
        title="Remove Gallery Photograph?"
        message="This photograph will immediately stop showing on the public Gallery page."
        confirmLabel="Remove"
        onConfirm={confirmDelete}
        onCancel={() => setDelId(null)}
      />
    </div>
  );
}

/* ============================================================================
 * 8. WEBSITE CONTENT PANEL (Hero, About Us, Contact & Hours, SEO + Live Preview)
 * ============================================================================ */
export function WebsiteContentPanel({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [tagline, setTagline] = useState('');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubtext, setHeroSubtext] = useState('');
  const [aboutStory, setAboutStory] = useState('');
  const [aboutMission, setAboutMission] = useState('');
  const [aboutVision, setAboutVision] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [monThuHours, setMonThuHours] = useState('12:00 PM - 11:00 PM');
  const [friSunHours, setFriSunHours] = useState('12:00 PM - 12:00 AM');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ settings: Record<string, unknown> }>('/api/admin/restaurant/settings')
      .then((res) => {
        const s = res.settings || {};
        setTagline(String(s.tagline || 'Where Every Flavour Tells a Story.'));
        setHeroHeadline(String(s.hero_headline || 'Where Every Flavour Tells a Story.'));
        setHeroSubtext(String(s.hero_subtext || ''));
        setAboutStory(
          String(
            s.about_story ||
              'Founded on heirloom culinary craft, ÉLÉGANCE blends fire-kissed Indian kitchens with global haute gastronomy.'
          )
        );
        setAboutMission(
          String(s.about_mission || 'Source single-origin spices and honour every table with unhurried hospitality.')
        );
        setAboutVision(
          String(s.about_vision || 'Be India’s premier multi-cuisine fine dining atelier for unforgettable evenings.')
        );
        setAddress(String(s.address || ''));
        setPhone(String(s.phone || ''));
        setEmail(String(s.email || ''));
        setWhatsapp(String(s.whatsapp || ''));
        setSeoTitle(String(s.seo_title || 'ÉLÉGANCE Restaurant | Luxury Multi-Cuisine Dining'));
        setSeoDescription(
          String(
            s.seo_description ||
              'Experience handcrafted multi-cuisine courses, private dining, and seamless table reservations at ÉLÉGANCE.'
          )
        );
        try {
          const hrs = JSON.parse(String(s.opening_hours_json || '{}')) as { monThu?: string; friSun?: string };
          if (hrs.monThu) setMonThuHours(hrs.monThu);
          if (hrs.friSun) setFriSunHours(hrs.friSun);
        } catch {
          // keep defaults
        }
      })
      .catch(() => {});
  }, []);

  async function saveContent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/elegance/website-content', {
        method: 'PATCH',
        body: {
          tagline,
          heroHeadline,
          heroSubtext,
          aboutStory,
          aboutMission,
          aboutVision,
          address,
          phone,
          email,
          whatsapp,
          openingHoursMonThu: monThuHours,
          openingHoursFriSun: friSunHours,
          seoTitle,
          seoDescription,
        },
      });
      onNotify('success', 'Public website editorial, About Us, hours, and SEO metadata saved.');
      invalidateWebsiteSettingsCache();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save website content.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={saveContent} className="space-y-6">
        <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-luxury text-xl text-[#111111]">Homepage Hero &amp; Brand Copy</h3>
              <p className="text-xs text-[#74785A]">Visible immediately above the fold on the storefront.</p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6A15B] px-3.5 py-2 text-xs font-medium text-[#111111] hover:bg-[#C6A15B]/15 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>Preview Before Saving</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Brand Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Hero Headline</label>
              <input
                type="text"
                value={heroHeadline}
                onChange={(e) => setHeroHeadline(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#242424] mb-1">Hero Supporting Copy</label>
            <textarea
              rows={2}
              value={heroSubtext}
              onChange={(e) => setHeroSubtext(e.target.value)}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4">
          <h3 className="font-luxury text-xl text-[#111111]">About Us · Story, Mission &amp; Vision</h3>
          <div>
            <label className="block text-xs font-medium text-[#242424] mb-1">Brand Story</label>
            <textarea
              rows={3}
              value={aboutStory}
              onChange={(e) => setAboutStory(e.target.value)}
              className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Culinary Mission</label>
              <textarea
                rows={2}
                value={aboutMission}
                onChange={(e) => setAboutMission(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Hospitality Vision</label>
              <textarea
                rows={2}
                value={aboutVision}
                onChange={(e) => setAboutVision(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4">
          <h3 className="font-luxury text-xl text-[#111111]">Contact Information, Hours &amp; SEO</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Flagship Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Reservation Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Concierge Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">WhatsApp Concierge</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Mon – Thu Hours</label>
              <input
                type="text"
                value={monThuHours}
                onChange={(e) => setMonThuHours(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">Fri – Sun Hours</label>
              <input
                type="text"
                value={friSunHours}
                onChange={(e) => setFriSunHours(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#242424]/8">
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">SEO Meta Title</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#242424] mb-1">SEO Meta Description</label>
              <input
                type="text"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2.5 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 text-[#C6A15B]" />
              <span>{saving ? 'Publishing Changes...' : 'Save Website Content'}</span>
            </button>
          </div>
        </div>
      </form>

      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-[#C6A15B]/45 bg-[#111111] text-[#F8F5EF] p-8 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#C6A15B]/20 pb-3">
              <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#C6A15B]">
                LIVE STOREFRONT PREVIEW
              </span>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="text-[#F8F5EF]/70 hover:text-[#F8F5EF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[#C6A15B]">{tagline}</p>
              <h2 className="font-luxury text-3xl leading-tight">{heroHeadline}</h2>
              <p className="text-xs text-[#F8F5EF]/75 leading-relaxed">{heroSubtext}</p>
            </div>
            <div className="rounded-xl border border-[#C6A15B]/20 bg-white/5 p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#C6A15B]">About Story Preview</p>
              <p className="text-[#F8F5EF]/80">{aboutStory}</p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-[11px] text-[#F8F5EF]/70">
                <div>
                  <strong className="text-[#F8F5EF] block">Mission</strong>
                  {aboutMission}
                </div>
                <div>
                  <strong className="text-[#F8F5EF] block">Hours</strong>
                  Mon–Thu: {monThuHours} · Fri–Sun: {friSunHours}
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-[#F8F5EF] text-[#242424] p-3.5 text-[11px] space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#74785A]">Search Engine Snippet</p>
              <p className="font-semibold text-sm text-[#111111]">{seoTitle}</p>
              <p className="text-[#74785A]">{seoDescription}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
