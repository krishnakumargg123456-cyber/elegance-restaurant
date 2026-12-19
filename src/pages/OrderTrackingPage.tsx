import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useCart } from '../components/CartContext';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { LuxuryPaymentGatewayModal } from '../components/elegance/LuxuryPaymentGatewayModal';
import { apiRequest } from '../lib/api';
import {
  openRazorpayModal,
  recordGatewayPaymentFailure,
  verifyGatewayPaymentOnServer,
  type PaymentCreateResponse,
} from '../lib/razorpay';
import { formatInr, type OnlineOrderRecord } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

const TRACKING_STEPS = [
  { key: 'ORDER_PLACED', label: 'Order Placed', icon: ShoppingBag },
  { key: 'ORDER_CONFIRMED', label: 'Order Confirmed', icon: CheckCircle2 },
  { key: 'PREPARING', label: 'Preparing', icon: Flame },
  { key: 'READY_FOR_PICKUP', label: 'Ready for Pickup', icon: PackageCheck },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', icon: Truck },
  { key: 'DELIVERED', label: 'Delivered', icon: UtensilsCrossed },
] as const;

interface OrderLineItem {
  menuItemId: string;
  name: string;
  imageUrl?: string | null;
  quantity: number;
  unitPricePaise: number;
  addonsPricePaise?: number;
  lineTotalPaise: number;
  variant?: string | null;
  spiceLevel?: string | null;
  addons?: string[];
  instructions?: string | null;
}

interface TimelineEvent {
  status: string;
  label: string;
  at: string;
}

export function OrderTrackingPage({
  initialOrderNumber,
  user,
  onNavigate,
}: {
  initialOrderNumber?: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const { addRawEntry, setCartOpen } = useCart();
  const [searchCode, setSearchCode] = useState(initialOrderNumber || '');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [order, setOrder] = useState<OnlineOrderRecord | null>(null);
  const [recentOrders, setRecentOrders] = useState<OnlineOrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [payingNow, setPayingNow] = useState(false);
  const [paymentModalData, setPaymentModalData] = useState<PaymentCreateResponse | null>(null);
  const [paymentModalMethod, setPaymentModalMethod] = useState<'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET'>('UPI');
  const [error, setError] = useState('');

  async function handleCompletePendingPayment() {
    if (!order) return;
    setError('');
    setPayingNow(true);
    try {
      const method = (['UPI', 'CARD', 'NET_BANKING', 'WALLET'].includes(order.payment_method)
        ? order.payment_method
        : 'UPI') as 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET';
      const initPay = await apiRequest<PaymentCreateResponse>('/api/payment/create', {
        method: 'POST',
        body: { orderId: order.id, method },
      });

      if (initPay.mode === 'razorpay_checkout' && initPay.razorpayOrderId) {
        await openRazorpayModal({
          payment: initPay,
          preferredMethod: method,
          onSuccess: async (rzpResp) => {
            await verifyGatewayPaymentOnServer({
              orderId: initPay.orderId,
              gatewayOrderId: rzpResp.razorpay_order_id,
              gatewayPaymentId: rzpResp.razorpay_payment_id,
              signature: rzpResp.razorpay_signature,
            });
            await lookupOrder(order.order_number);
          },
          onFailure: (reason) => {
            recordGatewayPaymentFailure({
              orderId: initPay.orderId,
              gatewayOrderId: initPay.gatewayOrderId,
              reason,
            });
            setError(reason);
          },
          onDismiss: () => {
            setError('Payment window dismissed — click Pay Now when ready.');
          },
        });
      } else {
        setPaymentModalMethod(method);
        setPaymentModalData(initPay);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete payment.');
    } finally {
      setPayingNow(false);
    }
  }

  async function lookupOrder(codeToLoad: string, last4 = phoneLast4) {
    const cleaned = codeToLoad.trim();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    try {
      const qs = last4.trim().length === 4 ? `?phone=${encodeURIComponent(last4.trim())}` : '';
      const res = await apiRequest<{ order: OnlineOrderRecord }>(
        `/api/orders/${encodeURIComponent(cleaned)}${qs}`
      );
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialOrderNumber) {
      setSearchCode(initialOrderNumber);
      lookupOrder(initialOrderNumber);
    }
  }, [initialOrderNumber]);

  useEffect(() => {
    if (!user) return;
    apiRequest<{ orders: OnlineOrderRecord[] }>('/api/customer/dashboard')
      .then((res) => setRecentOrders(res.orders || []))
      .catch(() => {});
  }, [user]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchCode.trim()) return;
    onNavigate(`/track-order/${encodeURIComponent(searchCode.trim())}`);
    lookupOrder(searchCode.trim(), phoneLast4);
  }

  function handleReorder(target: OnlineOrderRecord) {
    let parsedItems: OrderLineItem[] = [];
    try {
      parsedItems = JSON.parse(target.items_json) as OrderLineItem[];
    } catch {
      parsedItems = [];
    }
    for (const item of parsedItems) {
      addRawEntry({
        key: `${item.menuItemId}::${item.variant || ''}::${item.spiceLevel || ''}`,
        menuItemId: item.menuItemId,
        name: item.name,
        imageUrl: item.imageUrl || null,
        isVeg: true,
        unitPricePaise: item.unitPricePaise,
        addonsPricePaise: item.addonsPricePaise || 0,
        quantity: item.quantity,
        variant: item.variant || null,
        spiceLevel: item.spiceLevel || null,
        addons: item.addons || [],
        instructions: item.instructions || null,
      });
    }
    setCartOpen(true);
  }

  let lineItems: OrderLineItem[] = [];
  let timeline: TimelineEvent[] = [];
  if (order) {
    try {
      lineItems = JSON.parse(order.items_json) as OrderLineItem[];
    } catch {
      lineItems = [];
    }
    try {
      timeline = JSON.parse(order.timeline_json) as TimelineEvent[];
    } catch {
      timeline = [];
    }
  }

  const currentStepIdx = order
    ? TRACKING_STEPS.findIndex((s) => s.key === order.status)
    : -1;

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <EleganceHeader currentPath="/track-order" user={user} onNavigate={onNavigate} />

      <main className="mx-auto max-w-5xl px-4 pb-24 pt-28 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
            Live Kitchen &amp; Dispatch Status
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#2B1710]">
            Track Your Order
          </h1>
          <p className="text-sm text-[#2B1710]/75">
            Enter your ÉLÉGANCE order number (e.g., <span className="font-mono font-semibold">EL-123456</span>) to inspect live kitchen preparation and delivery milestones.
          </p>
        </div>

        {/* Search Form */}
        <form
          onSubmit={handleSearchSubmit}
          className="soft-card mx-auto max-w-3xl rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#2B1710]/45" />
            <input
              type="text"
              required
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="Order Number (EL-XXXXXX)"
              className="w-full rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] pl-10 pr-4 py-2.5 text-sm font-mono text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
            />
          </div>
          <input
            type="text"
            maxLength={4}
            value={phoneLast4}
            onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
            placeholder="Last 4 digits phone (optional)"
            className="sm:w-52 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm font-mono text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-[#B4532A] px-6 py-2.5 text-sm font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </form>

        {error && (
          <div className="mx-auto max-w-3xl rounded-2xl border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Active Order Tracking Card */}
        {order && (
          <div className="soft-card rounded-3xl p-6 sm:p-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B1710]/10 pb-6">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-2xl font-bold text-[#2B1710]">
                    {order.order_number}
                  </span>
                  <span className="rounded-full bg-[#EFE5D5] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#B4532A]">
                    {order.order_type} · {(order.order_source || 'WEBSITE').replace(/_/g, ' ')}
                  </span>
                  {order.table_code && (
                    <span className="rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-1 text-xs font-semibold text-[#2B1710]">
                      Table {order.table_code}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      order.payment_status === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : order.payment_status === 'REFUNDED'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-stone-200 text-stone-800'
                    }`}
                  >
                    Payment: {order.payment_status} ({order.payment_method})
                  </span>
                </div>
                <p className="text-xs text-[#2B1710]/65 mt-1">
                  Guest: {order.customer_name} · Placed {new Date(order.created_at).toLocaleString()}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {order.status !== 'CANCELLED' &&
                  order.payment_status !== 'VERIFIED' &&
                  !['COD', 'PAY_AT_RESTAURANT', 'CASH'].includes(order.payment_method) && (
                    <button
                      type="button"
                      disabled={payingNow}
                      onClick={handleCompletePendingPayment}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>
                        {payingNow
                          ? 'Opening Payment...'
                          : order.gateway_payment_id?.startsWith('UTR:')
                            ? 'QR Payment Pending · Update UTR'
                            : `Pay Now · ${formatInr(order.total_paise)}`}
                      </span>
                    </button>
                  )}
                {(order.payment_status === 'VERIFIED' ||
                  ['COD', 'PAY_AT_RESTAURANT', 'CASH'].includes(order.payment_method)) && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/order-confirmation/${encodeURIComponent(order.order_number)}`)}
                    className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                  >
                    Receipt
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => lookupOrder(order.order_number)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReorder(order)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reorder Items</span>
                </button>
              </div>
            </div>

            {/* Progress Bar or Cancelled Banner */}
            {order.status === 'CANCELLED' ? (
              <div className="flex items-center gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-red-900">
                <XCircle className="h-6 w-6 shrink-0 text-red-600" />
                <div>
                  <div className="font-bold text-sm">This order has been cancelled</div>
                  {order.rejection_reason && (
                    <div className="text-xs mt-0.5">{order.rejection_reason}</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#2B1710]/75">
                  <span className="inline-flex items-center gap-1.5 text-[#B4532A]">
                    <Clock className="h-4 w-4" />
                    Estimated Handcrafted Prep &amp; Arrival: ~{order.estimated_minutes || 32} mins
                  </span>
                  <span>Stage {Math.max(1, currentStepIdx + 1)} of {TRACKING_STEPS.length}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {TRACKING_STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    const done = currentStepIdx >= idx;
                    const isCurrent = currentStepIdx === idx;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-2xl border p-3.5 transition-all ${
                          isCurrent
                            ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4] shadow-md'
                            : done
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : 'border-[#2B1710]/10 bg-[#FAF5ED] text-[#2B1710]/55'
                        }`}
                      >
                        <Icon className="h-4 w-4 mb-2" />
                        <div className="text-xs font-bold leading-snug">{step.label}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Itemized Summary + Timeline */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 pt-2">
              <div className="lg:col-span-7 space-y-3">
                <h3 className="font-editorial text-lg text-[#2B1710]">Dishes Ordered</h3>
                <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] divide-y divide-[#2B1710]/10">
                  {lineItems.map((it, idx) => (
                    <div key={`${it.menuItemId}-${idx}`} className="flex items-center justify-between p-3.5 text-sm">
                      <div>
                        <div className="font-semibold text-[#2B1710]">
                          {it.quantity}× {it.name}
                        </div>
                        <div className="text-xs text-[#2B1710]/65">
                          {[it.variant, it.spiceLevel, ...(it.addons || [])].filter(Boolean).join(' · ') ||
                            'Chef Standard'}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#B4532A]">
                        {formatInr(it.lineTotalPaise)}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-[#EFE5D5] p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatInr(order.subtotal_paise)}</span>
                  </div>
                  {order.discount_paise > 0 && (
                    <div className="flex justify-between text-emerald-800">
                      <span>Discount</span>
                      <span className="font-mono">-{formatInr(order.discount_paise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>GST</span>
                    <span className="font-mono">{formatInr(order.gst_paise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery</span>
                    <span className="font-mono">
                      {order.delivery_fee_paise === 0 ? 'Free' : formatInr(order.delivery_fee_paise)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#2B1710]/15 pt-2 text-sm font-bold text-[#2B1710]">
                    <span>Total Amount</span>
                    <span className="font-mono text-[#B4532A]">{formatInr(order.total_paise)}</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-3">
                <h3 className="font-editorial text-lg text-[#2B1710]">Live Timeline</h3>
                <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 space-y-4">
                  {timeline.length === 0 ? (
                    <p className="text-xs text-[#2B1710]/65">Order timeline awaiting confirmation.</p>
                  ) : (
                    timeline
                      .slice()
                      .reverse()
                      .map((ev, i) => (
                        <div key={`${ev.status}-${i}`} className="flex items-start gap-3">
                          <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#B4532A] shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-[#2B1710]">{ev.label}</div>
                            <div className="text-[11px] text-[#2B1710]/60">
                              {new Date(ev.at).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))
                  )}
                </div>

                {order.delivery_address && (
                  <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 text-xs">
                    <div className="font-bold text-[#2B1710] mb-1">Delivery Address</div>
                    <p className="text-[#2B1710]/75">{order.delivery_address}</p>
                    {order.landmark && <p className="text-[#2B1710]/60 mt-0.5">Landmark: {order.landmark}</p>}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Signed-in Customer Recent Orders */}
        {recentOrders.length > 0 && (
          <section className="space-y-4 pt-4">
            <h2 className="font-editorial text-2xl text-[#2B1710]">Your Recent Orders</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {recentOrders.slice(0, 6).map((ro) => (
                <div
                  key={ro.id}
                  className="soft-card rounded-2xl p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-mono text-sm font-bold text-[#2B1710]">
                      {ro.order_number}
                    </div>
                    <div className="text-xs text-[#2B1710]/65 mt-0.5">
                      {ro.status.replace(/_/g, ' ')} · {formatInr(ro.total_paise)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchCode(ro.order_number);
                        onNavigate(`/track-order/${encodeURIComponent(ro.order_number)}`);
                      }}
                      className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-3 py-1.5 text-xs font-semibold hover:border-[#B4532A] cursor-pointer"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorder(ro)}
                      className="rounded-full bg-[#B4532A] px-3 py-1.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <LuxuryPaymentGatewayModal
        payment={paymentModalData}
        initialMethod={paymentModalMethod}
        onSuccess={async (orderNum) => {
          setPaymentModalData(null);
          await lookupOrder(orderNum);
        }}
        onClose={(reason) => {
          setPaymentModalData(null);
          if (reason) setError(reason);
        }}
      />

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
