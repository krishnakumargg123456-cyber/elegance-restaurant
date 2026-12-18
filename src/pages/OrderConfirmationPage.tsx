import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Printer,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { apiRequest } from '../lib/api';
import { formatInr, type OnlineOrderRecord } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

interface LineItem {
  menuItemId: string;
  name: string;
  quantity: number;
  lineTotalPaise: number;
  variant?: string | null;
  spiceLevel?: string | null;
  addons?: string[];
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
  const [order, setOrder] = useState<OnlineOrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<{ order: OnlineOrderRecord }>(`/api/orders/${encodeURIComponent(orderNumber)}`)
      .then((res) => setOrder(res.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load order receipt.'))
      .finally(() => setLoading(false));
  }, [orderNumber]);

  let lines: LineItem[] = [];
  if (order) {
    try {
      lines = JSON.parse(order.items_json || '[]') as LineItem[];
    } catch {
      lines = [];
    }
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/checkout" user={user} onNavigate={onNavigate} />

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        {loading ? (
          <div className="h-80 animate-pulse rounded-3xl bg-[#EFE5D5]" />
        ) : error || !order ? (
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
        ) : (
          <div className="soft-card rounded-3xl p-6 sm:p-10 space-y-8">
            <div className="text-center space-y-3 border-b border-[#2B1710]/10 pb-8">
              <img
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE RESTAURANT"
                className="mx-auto w-32 aspect-[3/2] rounded-xl object-cover border border-[#E6B15C]/55 bg-[#110D0A] shadow-md"
              />
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Order Confirmed</span>
              </p>
              <h1 className="font-editorial text-3xl sm:text-4xl text-[#2B1710]">
                Thank you, {order.customer_name}
              </h1>
              <p className="text-sm text-[#2B1710]/75">
                Our kitchen has received your order <strong className="font-mono text-[#2B1710]">{order.order_number}</strong>.
              </p>
            </div>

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
                  Channel &amp; Mode
                </span>
                <strong className="mt-1 block text-sm text-[#2B1710]">
                  {order.order_type.replace('_', ' ')} ({order.order_source || 'WEBSITE'})
                </strong>
              </div>
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 p-3.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#2B1710]/60">
                  Payment Status
                </span>
                <strong className="mt-1 block text-sm text-[#2B1710]">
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

            {/* Itemized Summary */}
            <div className="space-y-3">
              <h2 className="font-editorial text-xl text-[#2B1710]">Order Summary</h2>
              <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] divide-y divide-[#2B1710]/10">
                {lines.map((line, i) => (
                  <div key={`${line.menuItemId}-${i}`} className="flex items-center justify-between p-4 text-sm">
                    <div>
                      <div className="font-semibold text-[#2B1710]">
                        {line.quantity}× {line.name}
                      </div>
                      <div className="text-xs text-[#2B1710]/60">
                        {[line.variant, line.spiceLevel, ...(line.addons || [])].filter(Boolean).join(' · ') ||
                          'Chef Standard'}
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
                  <span>GST</span>
                  <span className="font-mono tabular-nums">{formatInr(order.gst_paise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span className="font-mono tabular-nums">
                    {order.delivery_fee_paise === 0 ? 'Complimentary' : formatInr(order.delivery_fee_paise)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#2B1710]/15 pt-2 text-base font-bold text-[#2B1710]">
                  <span>Total Amount</span>
                  <span className="font-mono text-[#B4532A] tabular-nums">{formatInr(order.total_paise)}</span>
                </div>
              </div>
            </div>

            {order.delivery_address && (
              <div className="rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-4 text-xs">
                <span className="font-bold text-[#2B1710] block mb-1">Delivery Address</span>
                <p className="text-[#2B1710]/80">{order.delivery_address}</p>
                {order.landmark && <p className="text-[#2B1710]/60 mt-0.5">Landmark: {order.landmark}</p>}
              </div>
            )}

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

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
