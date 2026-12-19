import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { LuxuryPaymentGatewayModal } from '../components/elegance/LuxuryPaymentGatewayModal';
import { apiRequest } from '../lib/api';
import { MERCHANT_INFO } from '../lib/merchantInfo';
import {
  openRazorpayModal,
  recordGatewayPaymentFailure,
  verifyGatewayPaymentOnServer,
  type PaymentCreateResponse,
} from '../lib/razorpay';
import { useSanjuSocket } from '../lib/socket';
import { useWebsiteSettings } from '../lib/useWebsiteSettings';
import { formatInr, type OnlineOrderRecord } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

const LIVE_STAGES = [
  { key: 'ORDER_CONFIRMED', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'PREPARING', label: 'In Kitchen', icon: Flame },
  { key: 'READY_FOR_PICKUP', label: 'Packed', icon: PackageCheck },
  { key: 'OUT_FOR_DELIVERY', label: 'On the Way', icon: Truck },
  { key: 'DELIVERED', label: 'Delivered', icon: UtensilsCrossed },
] as const;

interface LineItem {
  menuItemId: string;
  name: string;
  quantity: number;
  lineTotalPaise: number;
  variant?: string | null;
  spiceLevel?: string | null;
  addons?: string[];
}

interface TimelineEntry {
  status: string;
  label: string;
  at: string;
}

export function OrderConfirmationPage({
  orderNumber,
  user,
  onNavigate,
}: {
  orderNumber: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const settings = useWebsiteSettings();
  const [order, setOrder] = useState<OnlineOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payModalData, setPayModalData] = useState<PaymentCreateResponse | null>(null);
  const [launchingPay, setLaunchingPay] = useState(false);

  const loadOrder = useCallback(() => {
    apiRequest<{ order: OnlineOrderRecord }>(`/api/orders/${encodeURIComponent(orderNumber)}`)
      .then((res) => setOrder(res.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load order receipt.'))
      .finally(() => setLoading(false));
  }, [orderNumber]);

  useEffect(() => {
    setLoading(true);
    setError('');
    loadOrder();
  }, [loadOrder]);

  useSanjuSocket({
    enabled: Boolean(user),
    onEvent: (eventName, payload) => {
      if (eventName !== 'online_order.updated') return;
      const orderObj = (payload as { order?: { order_number?: string } } | null)?.order;
      if (
        !orderObj?.order_number ||
        orderObj.order_number.toUpperCase() === orderNumber.toUpperCase()
      ) {
        loadOrder();
      }
    },
  });

  useEffect(() => {
    const isVerifiedOrDeferred =
      order &&
      (order.payment_status === 'VERIFIED' ||
        ['COD', 'PAY_AT_RESTAURANT', 'CASH'].includes(order.payment_method));
    const intervalMs = isVerifiedOrDeferred ? 10_000 : 3_000;
    const timer = window.setInterval(loadOrder, intervalMs);
    return () => window.clearInterval(timer);
  }, [loadOrder, order]);

  async function handleStartQrPayment() {
    if (!order) return;
    setError('');
    setLaunchingPay(true);
    try {
      const method = (
        ['UPI', 'CARD', 'NET_BANKING', 'WALLET'].includes(order.payment_method)
          ? order.payment_method
          : 'UPI'
      ) as 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET';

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
            loadOrder();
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
            setError('Payment window dismissed — complete payment on QR to unlock confirmation.');
          },
        });
      } else {
        setPayModalData(initPay);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start payment.');
    } finally {
      setLaunchingPay(false);
    }
  }

  let lines: LineItem[] = [];
  let timeline: TimelineEntry[] = [];
  if (order) {
    try {
      lines = JSON.parse(order.items_json || '[]') as LineItem[];
    } catch {
      lines = [];
    }
    try {
      timeline = JSON.parse(order.timeline_json || '[]') as TimelineEntry[];
    } catch {
      timeline = [];
    }
  }

  const isDeferredOrder = order
    ? ['COD', 'PAY_AT_RESTAURANT', 'CASH'].includes(order.payment_method)
    : false;
  const isPaymentConfirmed = order
    ? order.payment_status === 'VERIFIED' || isDeferredOrder
    : false;

  const submittedUtr =
    order?.gateway_payment_id && order.gateway_payment_id.startsWith('UTR:')
      ? order.gateway_payment_id.slice(4)
      : '';

  const stageIdx = order
    ? Math.max(
        0,
        LIVE_STAGES.findIndex((s) => s.key === order.status)
      )
    : 0;

  const cgstPaise = order ? Math.floor(order.gst_paise / 2) : 0;
  const sgstPaise = order ? order.gst_paise - cgstPaise : 0;

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/checkout" user={user} onNavigate={onNavigate} />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        {loading ? (
          <div className="h-80 animate-pulse rounded-3xl bg-[#EFE5D5]" />
        ) : !order ? (
          <div className="soft-card rounded-3xl p-10 text-center space-y-4">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#B4532A]" />
            <h1 className="font-editorial text-3xl text-[#2B1710]">Order Receipt Unavailable</h1>
            <p className="text-sm text-[#2B1710]/70">{error || 'Order could not be found.'}</p>
            <button
              type="button"
              onClick={() => onNavigate(`/track-order/${encodeURIComponent(orderNumber)}`)}
              className="rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
            >
              Go to Order Tracker
            </button>
          </div>
        ) : !isPaymentConfirmed ? (
          /* PAYMENT GATE: Confirmation stays locked until QR payment is verified */
          <div className="soft-card rounded-3xl p-6 sm:p-10 space-y-6 text-center">
            <img
              src="/assets/aistudio/image_a56571b2.png"
              alt="ÉLÉGANCE RESTAURANT"
              className="mx-auto w-28 aspect-[3/2] rounded-xl object-cover border border-[#E6B15C]/55 bg-[#110D0A] shadow-md"
            />
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-[#B4532A]">
              {submittedUtr ? <Clock className="h-7 w-7 animate-pulse" /> : <QrCode className="h-7 w-7" />}
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                {submittedUtr ? 'Verifying UPI QR Payment' : 'Payment Required Before Confirmation'}
              </p>
              <h1 className="font-editorial text-3xl text-[#2B1710]">
                {submittedUtr
                  ? `Confirming UTR ${submittedUtr}`
                  : `Complete QR Payment for #${order.order_number}`}
              </h1>
              <p className="text-xs sm:text-sm text-[#2B1710]/75 leading-relaxed">
                {submittedUtr
                  ? `We received your UPI UTR reference ${submittedUtr} for ${formatInr(order.total_paise)} paid to ${MERCHANT_INFO.upiId}. Order confirmation unlocks automatically once payment is verified.`
                  : `Your order receipt and kitchen dispatch open only after ${formatInr(order.total_paise)} is paid via UPI QR (${MERCHANT_INFO.upiId}).`}
              </p>
            </div>

            {!submittedUtr && (
              <div className="mx-auto max-w-xs rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-4 space-y-2.5">
                <img
                  src={MERCHANT_INFO.upiQrImageUrl}
                  alt={`${MERCHANT_INFO.upiPayeeName} UPI QR`}
                  className="mx-auto w-44 rounded-xl border border-[#2B1710]/12 bg-white p-1 shadow-xs object-cover"
                />
                <div className="font-mono text-xs font-bold text-[#2B1710]">
                  {MERCHANT_INFO.upiPayeeName} · {MERCHANT_INFO.upiId}
                </div>
                <div className="font-mono text-base font-extrabold text-[#B4532A]">
                  Pay {formatInr(order.total_paise)}
                </div>
              </div>
            )}

            {error && (
              <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 font-medium">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={launchingPay}
                onClick={handleStartQrPayment}
                className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-bold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4 text-[#E6B15C]" />
                <span>
                  {launchingPay
                    ? 'Opening Payment...'
                    : submittedUtr
                      ? 'Submit Updated UTR'
                      : 'Pay via QR & Enter UTR'}
                </span>
              </button>
              <button
                type="button"
                onClick={loadOrder}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-5 py-3 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Status</span>
              </button>
            </div>
          </div>
        ) : (
          /* CONFIRMED ORDER RECEIPT (Unlocked only after payment verification or COD/Counter) */
          <div className="soft-card rounded-3xl p-6 sm:p-10 space-y-8">
            <div className="text-center space-y-3 border-b border-[#2B1710]/10 pb-8">
              <img
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE RESTAURANT"
                className="mx-auto w-32 aspect-[3/2] rounded-xl object-cover border border-[#E6B15C]/55 bg-[#110D0A] shadow-md"
              />
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 shadow-sm">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {order.payment_status === 'VERIFIED'
                    ? 'Payment Verified · Order Confirmed'
                    : 'Order Confirmed'}
                </span>
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl text-[#2B1710]">
                Thank you, {order.customer_name}
              </h1>
              <p className="text-sm text-[#2B1710]/75 max-w-lg mx-auto">
                Our kitchen at {settings.address} has received your order{' '}
                <strong className="font-mono text-[#2B1710]">{order.order_number}</strong> and is firing fresh ingredients now.
              </p>
              {order.gateway_payment_id && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-[11px] font-medium text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Payment Ref:</span>
                  <span className="font-mono font-semibold">{order.gateway_payment_id}</span>
                </div>
              )}
            </div>

            {/* Live Kitchen Stage Bar */}
            {order.status !== 'CANCELLED' && (
              <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#B4532A] uppercase tracking-wider">Live Kitchen Progress</span>
                  <span className="text-[#2B1710]/70">Real-Time Updates</span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {LIVE_STAGES.map((st, idx) => {
                    const Icon = st.icon;
                    const done = stageIdx >= idx;
                    const current = stageIdx === idx;
                    return (
                      <div
                        key={st.key}
                        className={`rounded-xl p-2.5 text-center border transition-all ${
                          current
                            ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                            : done
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-[#2B1710]/10 bg-white text-[#2B1710]/45'
                        }`}
                      >
                        <Icon className="h-4 w-4 mx-auto mb-1" />
                        <span className="block text-[10px] font-bold leading-tight">{st.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Key Reference Metadata */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#2B1710]/60">
                  Order Reference
                </span>
                <strong className="mt-1 block font-mono text-sm text-[#2B1710]">
                  {order.order_number}
                </strong>
              </div>
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#2B1710]/60">
                  Service Mode
                </span>
                <strong className="mt-1 block text-sm text-[#2B1710]">
                  {order.order_type.replace('_', ' ')}
                </strong>
              </div>
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#2B1710]/60">
                  Payment Status
                </span>
                <strong className="mt-1 block text-sm text-emerald-800">
                  {order.payment_status} · {order.payment_method.replace(/_/g, ' ')}
                </strong>
              </div>
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#2B1710]/60">
                  Estimated Ready
                </span>
                <strong className="mt-1 inline-flex items-center gap-1 text-sm text-[#B4532A]">
                  <Clock className="h-3.5 w-3.5" /> ~{order.estimated_minutes || 30} mins
                </strong>
              </div>
            </div>

            {/* Itemized Summary + Tax Breakdown */}
            <div className="space-y-3">
              <h2 className="font-editorial text-xl text-[#2B1710]">Verified Tax Invoice Summary</h2>
              <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] divide-y divide-[#2B1710]/10">
                {lines.map((line, i) => (
                  <div
                    key={`${line.menuItemId}-${i}`}
                    className="flex items-center justify-between p-4 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-[#2B1710]">
                        {line.quantity}× {line.name}
                      </div>
                      <div className="text-xs text-[#2B1710]/60">
                        {[line.variant, line.spiceLevel, ...(line.addons || [])]
                          .filter(Boolean)
                          .join(' · ') || 'Chef Standard'}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-[#B4532A] tabular-nums">
                      {formatInr(line.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-[#EFE5D5] p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatInr(order.subtotal_paise)}</span>
                </div>
                {order.discount_paise > 0 && (
                  <div className="flex justify-between text-emerald-800 font-medium">
                    <span>Coupon Discount</span>
                    <span className="font-mono tabular-nums">-{formatInr(order.discount_paise)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>CGST (2.5%)</span>
                  <span className="font-mono tabular-nums">{formatInr(cgstPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>SGST (2.5%)</span>
                  <span className="font-mono tabular-nums">{formatInr(sgstPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span className="font-mono tabular-nums">
                    {order.delivery_fee_paise === 0
                      ? 'Complimentary'
                      : formatInr(order.delivery_fee_paise)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#2B1710]/15 pt-2 text-base font-bold text-[#2B1710]">
                  <span>Total Paid / Payable</span>
                  <span className="font-mono text-[#B4532A] tabular-nums">
                    {formatInr(order.total_paise)}
                  </span>
                </div>
              </div>
            </div>

            {/* Delivery & Timeline Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 space-y-2">
                <span className="font-bold text-[#2B1710] flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#B4532A]" />
                  <span>{order.order_type === 'DELIVERY' ? 'Delivery Details' : 'Pickup & Dispatch'}</span>
                </span>
                {order.delivery_address ? (
                  <>
                    <p className="text-[#2B1710]/85">{order.delivery_address}</p>
                    {order.landmark && (
                      <p className="text-[#2B1710]/65">Landmark: {order.landmark}</p>
                    )}
                  </>
                ) : (
                  <p className="text-[#2B1710]/80">{settings.address}</p>
                )}
                <div className="pt-1 border-t border-[#2B1710]/10 flex items-center gap-1.5 text-[#6B4E42]">
                  <Phone className="h-3 w-3 text-[#B4532A]" />
                  <span>
                    Kitchen Desk: {settings.phone} · {settings.email}
                  </span>
                </div>
              </div>

              {timeline.length > 0 && (
                <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 space-y-2">
                  <span className="font-bold text-[#2B1710] block">Order Milestones</span>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {timeline.map((t, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-[11px]">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#B4532A] shrink-0" />
                        <span className="text-[#2B1710]/80">{t.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2B1710]/10 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-5 py-3 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </button>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/order-online')}
                  className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-5 py-3 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                >
                  Order Again
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/track-order/${encodeURIComponent(order.order_number)}`)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-bold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                >
                  <span>Track Live Status</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <LuxuryPaymentGatewayModal
        payment={payModalData}
        initialMethod="UPI"
        onSuccess={() => {
          setPayModalData(null);
          loadOrder();
        }}
        onTrackOrder={(num) => {
          setPayModalData(null);
          onNavigate(`/track-order/${encodeURIComponent(num)}`);
        }}
        onClose={(reason) => {
          setPayModalData(null);
          if (reason) setError(reason);
          loadOrder();
        }}
      />

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
