import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  Utensils,
  Wallet,
} from 'lucide-react';
import { useCart } from '../components/CartContext';
import { FoodImage } from '../components/FoodImage';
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

interface PreviewResponse {
  items: Array<{
    menuItemId: string;
    name: string;
    imageUrl: string | null;
    quantity: number;
    unitPricePaise: number;
    addonsPricePaise: number;
    lineTotalPaise: number;
    variant: string | null;
    spiceLevel: string | null;
    addons: string[];
    instructions: string | null;
  }>;
  subtotalPaise: number;
  discountPaise: number;
  gstPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  appliedCoupon: { code: string; discountType: string; discountValue: number } | null;
  couponError: string | null;
  freeDeliveryThresholdPaise: number;
}

interface SavedAddress {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  address_line: string;
  landmark?: string | null;
  city: string;
  postal_code?: string | null;
}

type PaymentSheetState = PaymentCreateResponse & {
  method: 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET';
};

export function CartCheckoutPage({
  mode,
  initialOrderType,
  user,
  onNavigate,
}: {
  mode: 'cart' | 'checkout';
  initialOrderType?: 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN';
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const {
    items,
    totalCount,
    subtotalPaise,
    couponCode,
    setCouponCode,
    updateQty,
    removeItem,
    clearCart,
  } = useCart();

  const [orderType, setOrderType] = useState<'DELIVERY' | 'TAKEAWAY' | 'DINE_IN'>(initialOrderType || 'DELIVERY');
  const [couponInput, setCouponInput] = useState(couponCode || '');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [customerName, setCustomerName] = useState(user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [tableCode, setTableCode] = useState('');
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET' | 'COD' | 'PAY_AT_RESTAURANT'>('UPI');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [gatewayStatus, setGatewayStatus] = useState<{
    liveConfigured: boolean;
    mode: 'LIVE' | 'TEST' | 'SANDBOX_FALLBACK';
  } | null>(null);
  const [pendingOrder, setPendingOrder] = useState<OnlineOrderRecord | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [paymentSheet, setPaymentSheet] = useState<PaymentSheetState | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentWasDismissed, setPaymentWasDismissed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord_${Date.now()}_${Math.random().toString(36).slice(2)}`
  );

  useEffect(() => {
    if (initialOrderType) setOrderType(initialOrderType);
  }, [initialOrderType]);

  useEffect(() => {
    apiRequest<{ liveConfigured: boolean; mode: 'LIVE' | 'TEST' | 'SANDBOX_FALLBACK' }>(
      '/api/payment/config-status'
    )
      .then(setGatewayStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPendingOrder(null);
    setPaymentWasDismissed(false);
    setIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ord_${Date.now()}_${Math.random().toString(36).slice(2)}`
    );
  }, [items, orderType, couponCode]);

  useEffect(() => {
    if (orderType !== 'DELIVERY' && paymentMethod === 'COD') {
      setPaymentMethod('UPI');
    }
  }, [orderType, paymentMethod]);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.full_name || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      setCustomerEmail((prev) => prev || user.email || '');
      apiRequest<{ addresses: SavedAddress[] }>('/api/customer/dashboard')
        .then((res) => {
          const addrs = res.addresses || [];
          setSavedAddresses(addrs);
          if (addrs.length > 0 && !deliveryAddress) {
            const first = addrs[0];
            setDeliveryAddress(`${first.address_line}, ${first.city}${first.postal_code ? ` ${first.postal_code}` : ''}`);
            setLandmark(first.landmark || '');
          } else if (addrs.length === 0 && user.defaultAddress && !deliveryAddress) {
            setDeliveryAddress(user.defaultAddress);
          }
        })
        .catch(() => {
          if (user.defaultAddress && !deliveryAddress) {
            setDeliveryAddress(user.defaultAddress);
          }
        });
    }
  }, [user]);

  useEffect(() => {
    if (items.length === 0) {
      setPreview(null);
      return;
    }
    let active = true;
    setPreviewLoading(true);
    apiRequest<PreviewResponse>('/api/cart/preview', {
      method: 'POST',
      body: {
        items: items.map((it) => ({
          menuItemId: it.menuItemId,
          quantity: it.quantity,
          variant: it.variant,
          spiceLevel: it.spiceLevel,
          addons: it.addons,
          instructions: it.instructions,
        })),
        orderType,
        couponCode: couponCode || null,
      },
    })
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [items, orderType, couponCode]);

  function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponCode(couponInput.trim().toUpperCase());
  }

  function handleSelectSavedAddress(addr: SavedAddress) {
    setCustomerName(addr.recipient_name || customerName);
    setCustomerPhone(addr.phone || customerPhone);
    setDeliveryAddress(
      `${addr.address_line}, ${addr.city}${addr.postal_code ? ` ${addr.postal_code}` : ''}`
    );
    setLandmark(addr.landmark || '');
  }

  async function launchGatewayPayment(order: OnlineOrderRecord, onlineMethod: 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET') {
    const initPay = await apiRequest<PaymentCreateResponse>('/api/payment/create', {
      method: 'POST',
      body: {
        orderId: order.id,
        method: onlineMethod,
      },
    });

    if (initPay.mode === 'razorpay_checkout' && initPay.razorpayOrderId) {
      await openRazorpayModal({
        payment: initPay,
        preferredMethod: onlineMethod,
        onSuccess: async (rzpResp) => {
          setVerifyingPayment(true);
          setSubmitError('');
          try {
            await verifyGatewayPaymentOnServer({
              orderId: initPay.orderId,
              gatewayOrderId: rzpResp.razorpay_order_id,
              gatewayPaymentId: rzpResp.razorpay_payment_id,
              signature: rzpResp.razorpay_signature,
            });
            setPendingOrder(null);
            clearCart();
            onNavigate(`/order-confirmation/${encodeURIComponent(initPay.orderNumber)}`);
          } catch (err) {
            setSubmitError(
              err instanceof Error ? err.message : 'Razorpay signature verification failed.'
            );
          } finally {
            setVerifyingPayment(false);
          }
        },
        onFailure: (reason) => {
          setPaymentWasDismissed(true);
          recordGatewayPaymentFailure({
            orderId: initPay.orderId,
            gatewayOrderId: initPay.gatewayOrderId,
            reason,
          });
          setSubmitError(`${reason} Your order #${initPay.orderNumber} is saved — click Pay to retry.`);
        },
        onDismiss: () => {
          setPaymentWasDismissed(true);
          recordGatewayPaymentFailure({
            orderId: initPay.orderId,
            gatewayOrderId: initPay.gatewayOrderId,
            reason: 'Checkout closed before completing payment',
          });
          setSubmitError(
            `Payment window closed. Your order #${initPay.orderNumber} is awaiting payment — click Pay to retry anytime.`
          );
        },
      });
      return;
    }

    setPaymentWasDismissed(false);
    setPaymentSheet({
      ...initPay,
      method: onlineMethod,
    });
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) {
      setSubmitError('Your bag is empty. Add a dish before placing an order.');
      return;
    }
    if (customerName.trim().length < 2) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 8) {
      setSubmitError('Please enter a valid 10-digit mobile number for order updates.');
      return;
    }
    if (orderType === 'DELIVERY' && deliveryAddress.trim().length < 6) {
      setSubmitError('Please enter your complete delivery street address.');
      return;
    }

    setSubmitError('');
    setPaymentWasDismissed(false);
    setSubmitting(true);

    try {
      let targetOrder = pendingOrder;
      if (!targetOrder) {
        const created = await apiRequest<{ order: OnlineOrderRecord }>('/api/orders', {
          method: 'POST',
          headers: {
            'Idempotency-Key': idempotencyKey,
          },
          body: {
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            customerEmail: customerEmail.trim(),
            deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress.trim() : undefined,
            landmark: landmark.trim() || undefined,
            tableCode: orderType === 'DINE_IN' && tableCode.trim() ? tableCode.trim() : undefined,
            instructions: instructions.trim() || undefined,
            orderType,
            paymentMethod,
            couponCode: couponCode || null,
            items: items.map((it) => ({
              menuItemId: it.menuItemId,
              quantity: it.quantity,
              variant: it.variant,
              spiceLevel: it.spiceLevel,
              addons: it.addons,
              instructions: it.instructions,
            })),
          },
        });
        targetOrder = created.order;
        setPendingOrder(created.order);
      }

      if (paymentMethod === 'COD' || paymentMethod === 'PAY_AT_RESTAURANT') {
        if (targetOrder.payment_method !== paymentMethod) {
          await apiRequest<{ order: OnlineOrderRecord }>(
            `/api/orders/${encodeURIComponent(targetOrder.id)}/payment-method`,
            {
              method: 'PATCH',
              body: { paymentMethod },
            }
          );
        }
        setPendingOrder(null);
        clearCart();
        onNavigate(`/order-confirmation/${encodeURIComponent(targetOrder.order_number)}`);
        return;
      }

      await launchGatewayPayment(targetOrder, paymentMethod);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  }

  // Gateway Modal Success/Close handlers managed by LuxuryPaymentGatewayModal

  const displaySubtotal = preview?.subtotalPaise ?? subtotalPaise;
  const displayDiscount = preview?.discountPaise ?? 0;
  const displayGst = preview?.gstPaise ?? Math.round(Math.max(0, displaySubtotal - displayDiscount) * 0.05);
  const displayDelivery =
    preview?.deliveryFeePaise ??
    (orderType === 'DELIVERY' && displaySubtotal > 0 && displaySubtotal < 79900 ? 4900 : 0);
  const displayTotal =
    preview?.totalPaise ?? Math.max(0, displaySubtotal - displayDiscount) + displayGst + displayDelivery;
  const freeTarget = preview?.freeDeliveryThresholdPaise ?? 79900;
  const remainingFree = Math.max(0, freeTarget - displaySubtotal);

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <EleganceHeader
        currentPath={mode === 'cart' ? '/cart' : '/checkout'}
        user={user}
        onNavigate={onNavigate}
      />

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        {/* Page Heading */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#2B1710]/10 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              {mode === 'cart' ? 'Your Culinary Selection' : 'Secure Order Checkout'}
            </p>
            <h1 className="mt-2 font-editorial text-3xl sm:text-5xl text-[#2B1710]">
              {mode === 'cart' ? 'Shopping Bag & Extras' : 'Complete Your Order'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/menu')}
              className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
            >
              Add More Dishes
            </button>
            {mode === 'cart' && items.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/checkout')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-5 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="soft-card mx-auto max-w-xl rounded-3xl p-10 text-center space-y-4">
            <ShoppingBag className="mx-auto h-12 w-12 text-[#B4532A]" />
            <h2 className="font-editorial text-2xl text-[#2B1710]">Your ÉLÉGANCE bag is empty</h2>
            <p className="text-sm text-[#2B1710]/70">
              Browse handcrafted Indian, Chinese, Italian, Continental, Mexican dishes and artisanal desserts.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/menu')}
                className="rounded-full bg-[#B4532A] px-6 py-3 text-sm font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
              >
                Explore Full Menu
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/track-order')}
                className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-6 py-3 text-sm font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
              >
                Track Existing Order
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Items + Checkout Details */}
            <div className="lg:col-span-7 space-y-6">
              {/* Service Mode Selector */}
              <div className="soft-card rounded-3xl p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B4532A] mb-3">
                  Select Service Mode
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'DELIVERY' as const, label: 'Delivery', desc: '~35 mins', icon: Truck },
                    { id: 'TAKEAWAY' as const, label: 'Takeaway', desc: '20 mins', icon: Store },
                    { id: 'DINE_IN' as const, label: 'Dine-In', desc: 'Table Serve', icon: Utensils },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = orderType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOrderType(opt.id)}
                        className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4] shadow-md'
                            : 'border-[#2B1710]/12 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]/45'
                        }`}
                      >
                        <Icon className={`h-4 w-4 mb-1.5 ${active ? 'text-[#E6B15C]' : 'text-[#B4532A]'}`} />
                        <div className="text-sm font-bold">{opt.label}</div>
                        <div className={`text-[11px] ${active ? 'text-[#F6EFE4]/80' : 'text-[#2B1710]/60'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cart Items List */}
              <div className="soft-card rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-3">
                  <h2 className="font-editorial text-xl text-[#2B1710]">
                    Selected Dishes ({totalCount})
                  </h2>
                  {orderType === 'DELIVERY' && (
                    <span className="text-xs font-medium text-[#B4532A]">
                      {remainingFree === 0
                        ? 'Complimentary delivery unlocked'
                        : `Add ${formatInr(remainingFree)} for free delivery`}
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-3.5"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="plate-frame h-16 w-16 shrink-0 rounded-full p-0.5 overflow-hidden">
                          <FoodImage
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-full w-full rounded-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block h-2.5 w-2.5 rounded-xs border ${
                                item.isVeg
                                  ? 'border-emerald-700 bg-emerald-600'
                                  : 'border-red-700 bg-red-600'
                              }`}
                            />
                            <h3 className="font-semibold text-sm text-[#2B1710] truncate">
                              {item.name}
                            </h3>
                          </div>
                          <p className="text-xs text-[#2B1710]/65 mt-0.5">
                            {[item.variant, item.spiceLevel, ...item.addons].filter(Boolean).join(' · ') ||
                              'Chef Standard'}
                          </p>
                          {item.instructions && (
                            <p className="text-[11px] italic text-[#933F1D] mt-0.5">
                              Note: {item.instructions}
                            </p>
                          )}
                          <div className="mt-1 font-mono text-xs font-bold text-[#B4532A]">
                            {formatInr(item.unitPricePaise + item.addonsPricePaise)} each
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4">
                        <div className="flex items-center gap-1.5 rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] px-2.5 py-1">
                          <button
                            type="button"
                            onClick={() => updateQty(item.key, -1)}
                            aria-label={`Decrease ${item.name}`}
                            className="p-0.5 hover:text-[#B4532A] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.key, 1)}
                            aria-label={`Increase ${item.name}`}
                            className="p-0.5 hover:text-[#B4532A] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="text-right min-w-[72px]">
                          <div className="font-mono text-sm font-bold text-[#2B1710] tabular-nums">
                            {formatInr((item.unitPricePaise + item.addonsPricePaise) * item.quantity)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[#2B1710]/45 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Checkout Guest & Payment Form */}
              <form id="elegance-checkout-form" onSubmit={handlePlaceOrder} className="soft-card rounded-3xl p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-3">
                  <h2 className="font-editorial text-xl text-[#2B1710]">
                    Guest &amp; {orderType === 'DELIVERY' ? 'Delivery' : 'Pickup'} Details
                  </h2>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/login')}
                      className="text-xs font-semibold text-[#B4532A] hover:underline cursor-pointer"
                    >
                      Sign in for saved addresses →
                    </button>
                  )}
                </div>

                {savedAddresses.length > 0 && orderType === 'DELIVERY' && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B1710]/65">
                      Saved Addresses
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#B4532A]/35 bg-[#FAF5ED] px-3 py-1.5 text-xs font-semibold text-[#2B1710] hover:bg-[#EFE5D5] cursor-pointer"
                        >
                          <MapPin className="h-3 w-3 text-[#B4532A]" />
                          <span>{addr.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 96935 33817"
                      className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                    Email (Optional, for digital receipt)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>

                {orderType === 'DELIVERY' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                        Delivery Street Address *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="7km Stone, NH-19, Mathura-Delhi Road, Chaumuhan, Mathura 281406"
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                        Landmark / Gate Instructions
                      </label>
                      <input
                        type="text"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="Opposite Pali Hill Park"
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {orderType === 'DINE_IN' && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#2B1710]/80">
                      Table Preference / Table Code (Optional)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['', 'T-01', 'T-04', 'T-08', 'T-12', 'Terrace'].map((tbl) => (
                        <button
                          key={tbl || 'auto'}
                          type="button"
                          onClick={() => setTableCode(tbl)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                            tableCode === tbl
                              ? 'border-[#B4532A] bg-[#2B1710] text-[#E6B15C]'
                              : 'border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]'
                          }`}
                        >
                          {tbl ? `Table ${tbl}` : 'Host Assigned'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1.5">
                    Chef / Delivery Note
                  </label>
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Less oil, extra mint chutney, ring bell once"
                    className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>

                {/* Payment Method Selector */}
                <div className="pt-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                      Select Payment Method
                    </p>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>
                        {gatewayStatus?.mode === 'LIVE'
                          ? '100% Secure · Razorpay Live'
                          : '100% Secure · Powered by Razorpay'}
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {[
                      { id: 'UPI' as const, label: 'UPI / GPay / PhonePe', sub: 'Razorpay Instant UPI', icon: Smartphone, show: true },
                      { id: 'CARD' as const, label: 'Credit / Debit Card', sub: 'Visa · Mastercard · RuPay', icon: CreditCard, show: true },
                      { id: 'NET_BANKING' as const, label: 'Net Banking', sub: 'HDFC · ICICI · SBI · Axis', icon: ShieldCheck, show: true },
                      { id: 'WALLET' as const, label: 'Wallets / Pay Later', sub: 'Amazon Pay · Paytm · Ola', icon: Wallet, show: true },
                      { id: 'COD' as const, label: 'Cash on Delivery', sub: 'Pay courier at doorstep', icon: Wallet, show: orderType === 'DELIVERY' },
                      { id: 'PAY_AT_RESTAURANT' as const, label: 'Pay at Counter', sub: 'Settle bill at desk', icon: Store, show: true },
                    ]
                      .filter((pm) => pm.show)
                      .map((pm) => {
                        const Icon = pm.icon;
                        const active = paymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#B4532A] bg-[#2B1710] text-[#F6EFE4] shadow-md'
                                : 'border-[#2B1710]/12 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]/45'
                            }`}
                          >
                            <Icon className={`h-4 w-4 mb-1.5 ${active ? 'text-[#E6B15C]' : 'text-[#B4532A]'}`} />
                            <div className="text-xs font-bold leading-tight">{pm.label}</div>
                            <div className={`text-[10px] mt-0.5 ${active ? 'text-[#F6EFE4]/75' : 'text-[#2B1710]/55'}`}>
                              {pm.sub}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {pendingOrder && paymentWasDismissed && (
                  <div className="rounded-2xl border border-[#E6B15C]/50 bg-[#EFE5D5] px-4 py-3 text-xs text-[#2B1710] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Order <strong className="font-mono">{pendingOrder.order_number}</strong> saved — complete{' '}
                      {paymentMethod === 'COD' || paymentMethod === 'PAY_AT_RESTAURANT'
                        ? paymentMethod.replace(/_/g, ' ')
                        : paymentMethod === 'UPI'
                          ? 'UPI QR scan & UTR'
                          : paymentMethod.replace(/_/g, ' ')}{' '}
                      verification below or track live status.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const num = pendingOrder.order_number;
                        clearCart();
                        onNavigate(`/track-order/${encodeURIComponent(num)}`);
                      }}
                      className="font-semibold text-[#B4532A] underline cursor-pointer"
                    >
                      Track Order →
                    </button>
                  </div>
                )}

                {submitError && (
                  <div className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || verifyingPayment}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#B4532A] px-6 py-4 text-sm font-bold text-[#F6EFE4] shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
                >
                  <Lock className="h-4 w-4" />
                  <span>
                    {verifyingPayment
                      ? 'Verifying Payment...'
                      : submitting
                        ? 'Opening Checkout...'
                        : pendingOrder
                          ? paymentMethod === 'COD' || paymentMethod === 'PAY_AT_RESTAURANT'
                            ? `Switch & Confirm Order · ${formatInr(displayTotal)}`
                            : gatewayStatus?.mode === 'LIVE'
                              ? `Complete Razorpay Payment · ${formatInr(displayTotal)}`
                              : paymentMethod === 'UPI'
                                ? `Open UPI QR & Verify Payment · ${formatInr(displayTotal)}`
                                : `Complete ${paymentMethod.replace(/_/g, ' ')} Payment · ${formatInr(displayTotal)}`
                          : paymentMethod === 'COD' || paymentMethod === 'PAY_AT_RESTAURANT'
                            ? `Confirm Order · ${formatInr(displayTotal)}`
                            : gatewayStatus?.mode === 'LIVE'
                              ? `Pay via Razorpay · ${formatInr(displayTotal)}`
                              : paymentMethod === 'UPI'
                                ? `Pay via UPI QR · ${formatInr(displayTotal)}`
                                : `Pay Securely · ${formatInr(displayTotal)}`}
                  </span>
                </button>
              </form>
            </div>

            {/* Right Column: Coupon & Bill Summary */}
            <div className="lg:col-span-5 space-y-6">
              <div className="soft-card sticky top-28 rounded-3xl p-6 space-y-5">
                <h2 className="font-editorial text-2xl text-[#2B1710]">Order Bill Summary</h2>

                {/* Promo Coupon Box */}
                <form onSubmit={handleApplyCoupon} className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B1710]/70 flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#B4532A]" />
                    <span>Apply Promo Code</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="ELEGANCE15"
                      className="flex-1 rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-xs font-mono uppercase text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>

                  {/* Quick Apply Hints */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {['ELEGANCE15', 'FEAST150'].map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setCouponInput(code);
                          setCouponCode(code);
                        }}
                        className="rounded-full border border-[#E6B15C]/50 bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#2B1710] hover:bg-[#E6B15C]/30 cursor-pointer"
                      >
                        Try {code}
                      </button>
                    ))}
                  </div>

                  {preview?.appliedCoupon && (
                    <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {preview.appliedCoupon.code} applied (-{formatInr(displayDiscount)})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCouponInput('');
                          setCouponCode('');
                        }}
                        className="text-emerald-900 underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {preview?.couponError && (
                    <p className="text-xs text-red-700 font-medium">{preview.couponError}</p>
                  )}
                </form>

                {/* Price Breakdown */}
                <div className="space-y-2.5 border-t border-[#2B1710]/10 pt-4 text-sm">
                  <div className="flex justify-between text-[#2B1710]/80">
                    <span>Item Subtotal</span>
                    <span className="font-mono tabular-nums">{formatInr(displaySubtotal)}</span>
                  </div>
                  {displayDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Coupon Discount</span>
                      <span className="font-mono tabular-nums">-{formatInr(displayDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#2B1710]/80">
                    <span>GST (5%)</span>
                    <span className="font-mono tabular-nums">{formatInr(displayGst)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B1710]/80">
                    <span>
                      {orderType === 'DELIVERY' ? 'Doorstep Delivery Fee' : `${orderType} Packaging`}
                    </span>
                    <span className="font-mono tabular-nums">
                      {displayDelivery === 0 ? 'Complimentary' : formatInr(displayDelivery)}
                    </span>
                  </div>

                  <div className="flex justify-between border-t border-[#2B1710]/15 pt-3 text-lg font-bold text-[#2B1710]">
                    <span>Grand Total</span>
                    <span className="font-mono text-[#B4532A] tabular-nums">
                      {previewLoading ? '...' : formatInr(displayTotal)}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#EFE5D5] p-3.5 text-xs text-[#2B1710]/80 space-y-1">
                  <div className="font-semibold text-[#2B1710] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#B4532A]" />
                    <span>Fresh-Prepared Guarantee</span>
                  </div>
                  <p>
                    Server-verified menu pricing, insulated artisan packaging, and live order stage tracking after confirmation.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Interactive Razorpay Checkout Gateway */}
      <LuxuryPaymentGatewayModal
        payment={paymentSheet}
        initialMethod={paymentSheet?.method || 'UPI'}
        onSuccess={(orderNum) => {
          setPaymentSheet(null);
          setPendingOrder(null);
          setPaymentWasDismissed(false);
          clearCart();
          onNavigate(`/order-confirmation/${encodeURIComponent(orderNum)}`);
        }}
        onTrackOrder={(orderNum) => {
          setPaymentSheet(null);
          clearCart();
          onNavigate(`/track-order/${encodeURIComponent(orderNum)}`);
        }}
        onClose={(reason) => {
          setPaymentSheet(null);
          setPaymentWasDismissed(true);
          if (reason) {
            setSubmitError(reason);
          }
        }}
      />

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
