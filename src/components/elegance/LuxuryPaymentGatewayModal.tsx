import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildMerchantUpiUri, MERCHANT_INFO } from '../../lib/merchantInfo';
import {
  recordGatewayPaymentFailure,
  verifyGatewayPaymentOnServer,
  type PaymentCreateResponse,
} from '../../lib/razorpay';
import { useSanjuSocket } from '../../lib/socket';
import { formatInr, type OnlineOrderRecord } from '../../types/elegance';

type GatewayMethod = 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET';

const UPI_APPS = [
  { id: 'gpay', label: 'Google Pay', handle: '@okicici' },
  { id: 'phonepe', label: 'PhonePe', handle: '@ybl' },
  { id: 'paytm', label: 'Paytm', handle: '@paytm' },
  { id: 'bhim', label: 'BHIM UPI', handle: '@upi' },
] as const;

const NET_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'State Bank of India',
  'Axis Bank',
  'Kotak Mahindra',
  'Yes Bank',
] as const;

const WALLETS = ['Amazon Pay', 'Paytm Wallet', 'PhonePe Wallet', 'Mobikwik'] as const;

export function LuxuryPaymentGatewayModal({
  payment,
  initialMethod,
  onSuccess,
  onTrackOrder,
  onClose,
}: {
  payment: PaymentCreateResponse | null;
  initialMethod: GatewayMethod;
  onSuccess: (orderNumber: string) => void;
  onTrackOrder?: (orderNumber: string) => void;
  onClose: (reason?: string) => void;
}) {
  const [tab, setTab] = useState<GatewayMethod>(initialMethod);
  const [upiId, setUpiId] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<string>('gpay');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [cardNumber, setCardNumber] = useState('4532 8910 2231 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('428');
  const [cardName, setCardName] = useState('');

  const [selectedBank, setSelectedBank] = useState<string>(NET_BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState<string>(WALLETS[0]);

  const [stage, setStage] = useState<
    'form' | 'processing' | 'verifying' | 'awaiting_qr_confirm' | 'success'
  >('form');
  const [submittedUtr, setSubmittedUtr] = useState('');
  const [checkingQrStatus, setCheckingQrStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verifiedTxId, setVerifiedTxId] = useState('');

  useEffect(() => {
    setTab(initialMethod);
    setStage('form');
    setErrorMsg('');
    setVerifiedTxId('');
    setSubmittedUtr('');
    setUtrNumber('');
    setCopiedUpi(false);
    if (payment?.prefill?.name) {
      setCardName(payment.prefill.name);
      const slug =
        payment.prefill.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'guest';
      setUpiId(`${slug}@okicici`);
    }
  }, [payment, initialMethod]);

  const checkOrderPaymentVerified = useCallback(async () => {
    if (!payment) return;
    setCheckingQrStatus(true);
    try {
      const phoneLast4 = (payment.prefill?.contact || '').replace(/\D/g, '').slice(-4);
      const qs = phoneLast4.length === 4 ? `?phone=${encodeURIComponent(phoneLast4)}` : '';
      const res = await apiRequest<{ order: OnlineOrderRecord }>(
        `/api/orders/${encodeURIComponent(payment.orderNumber)}${qs}`
      );
      if (res.order?.payment_status === 'VERIFIED') {
        setVerifiedTxId(res.order.gateway_payment_id || submittedUtr || 'VERIFIED');
        setStage('success');
        window.setTimeout(() => {
          onSuccess(payment.orderNumber);
        }, 900);
      }
    } catch {
      // keep polling quietly
    } finally {
      setCheckingQrStatus(false);
    }
  }, [payment, submittedUtr, onSuccess]);

  useEffect(() => {
    if (stage !== 'awaiting_qr_confirm' || !payment) return;
    const timer = window.setInterval(checkOrderPaymentVerified, 2500);
    return () => window.clearInterval(timer);
  }, [stage, payment, checkOrderPaymentVerified]);

  useSanjuSocket({
    enabled: stage === 'awaiting_qr_confirm' && Boolean(payment),
    onEvent: (event, data) => {
      if (stage !== 'awaiting_qr_confirm' || !payment) return;
      if (event === 'online_order.updated') {
        const payload = data as { order?: OnlineOrderRecord } | undefined;
        if (
          payload?.order?.id === payment.orderId &&
          payload.order.payment_status === 'VERIFIED'
        ) {
          setVerifiedTxId(payload.order.gateway_payment_id || submittedUtr || 'VERIFIED');
          setStage('success');
          window.setTimeout(() => {
            onSuccess(payment.orderNumber);
          }, 850);
        }
      }
    },
  });

  if (!payment) return null;

  const upiDeepLink = buildMerchantUpiUri({
    amountPaise: payment.amountPaise,
    transactionRef: payment.orderNumber,
  });

  function copyMerchantUpi() {
    navigator.clipboard?.writeText(MERCHANT_INFO.upiId).catch(() => {});
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 1800);
  }

  function validateForm(): string | null {
    if (tab === 'UPI') {
      const cleanUtr = utrNumber.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const digitCount = (cleanUtr.match(/\d/g) || []).length;
      const isRepeated = /^(.)\1+$/.test(cleanUtr) || new Set(cleanUtr).size < 4;
      const isTrivial = /^(0123456789|1234567890|9876543210)/.test(cleanUtr);
      if (cleanUtr.length < 10 || cleanUtr.length > 20 || digitCount < 8 || isRepeated || isTrivial) {
        return 'Scan the QR first and enter your real 12-digit UPI UTR / Ref No. from Google Pay, PhonePe, or Paytm (repeated dummy digits are not allowed).';
      }
    } else if (tab === 'CARD') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || digits.length > 19) {
        return 'Please enter a valid 16-digit card number.';
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        return 'Enter card expiry in MM/YY format.';
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        return 'Enter your 3-digit CVV security code.';
      }
    }
    return null;
  }

  async function handleAuthorizePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg('');

    // Static QR UPI verification requires actual payment + UTR submission & confirmation before Order Confirmation unlocks
    if (tab === 'UPI') {
      setStage('processing');
      try {
        const res = await apiRequest<{
          submitted: boolean;
          verified: boolean;
          utrNumber: string;
          order: OnlineOrderRecord;
        }>('/api/payment/submit-utr', {
          method: 'POST',
          body: {
            orderId: payment.orderId,
            utrNumber: utrNumber.trim(),
            payerUpiId: upiId.trim() || undefined,
          },
        });
        setSubmittedUtr(res.utrNumber);
        if (res.verified || res.order?.payment_status === 'VERIFIED') {
          setVerifiedTxId(res.utrNumber);
          setStage('success');
          window.setTimeout(() => {
            onSuccess(payment.orderNumber);
          }, 900);
        } else {
          setStage('awaiting_qr_confirm');
        }
      } catch (err) {
        setStage('form');
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to submit UPI transaction reference.'
        );
      }
      return;
    }

    if (!payment.sandboxChallenge) return;

    setStage('processing');
    try {
      await new Promise((r) => window.setTimeout(r, 550));
      setStage('verifying');

      const result = await verifyGatewayPaymentOnServer({
        orderId: payment.orderId,
        gatewayOrderId: payment.gatewayOrderId,
        gatewayPaymentId: payment.sandboxChallenge.gatewayPaymentId,
        signature: payment.sandboxChallenge.signature,
      });

      if (!result.verified) {
        throw new Error('Payment authorization failed.');
      }

      setVerifiedTxId(payment.sandboxChallenge.gatewayPaymentId);
      setStage('success');
      window.setTimeout(() => {
        onSuccess(payment.orderNumber);
      }, 950);
    } catch (err) {
      setStage('form');
      const msg = err instanceof Error ? err.message : 'Unable to authorize payment.';
      setErrorMsg(msg);
      recordGatewayPaymentFailure({
        orderId: payment.orderId,
        gatewayOrderId: payment.gatewayOrderId,
        reason: msg,
      });
    }
  }

  function handleDismiss() {
    if (!payment || stage === 'processing' || stage === 'verifying' || stage === 'success') return;
    if (stage === 'form') {
      recordGatewayPaymentFailure({
        orderId: payment.orderId,
        gatewayOrderId: payment.gatewayOrderId,
        reason: 'Guest closed checkout window before payment',
      });
    }
    onClose(
      stage === 'awaiting_qr_confirm'
        ? `UTR ${submittedUtr} submitted for order #${payment.orderNumber}. Confirmation will unlock once QR payment is verified.`
        : 'Payment cancelled before completion.'
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/75 p-4 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Razorpay Secure Checkout"
    >
      <div className="my-4 w-full max-w-lg overflow-hidden rounded-3xl border border-[#2B1710]/20 bg-white text-[#172033] shadow-[0_32px_90px_rgba(0,0,0,0.45)]">
        {/* Razorpay Branded Secure Merchant Header */}
        <div className="bg-gradient-to-r from-[#131C31] via-[#1B2742] to-[#233256] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/image_a56571b2.png"
                alt="ÉLÉGANCE"
                className="h-11 w-14 rounded-xl object-cover border border-[#E6B15C]/60 bg-[#110D0A] shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm tracking-wide text-white">
                    ÉLÉGANCE RESTAURANT
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Trusted
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Order #{payment.orderNumber} · {MERCHANT_INFO.upiPayeeName}
                </p>
              </div>
            </div>

            {(stage === 'form' || stage === 'awaiting_qr_confirm') && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close payment window"
                className="rounded-full bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-4 flex items-baseline justify-between border-t border-white/10 pt-3">
            <span className="text-xs text-slate-300">Total Payable Amount</span>
            <span className="font-mono text-2xl font-bold text-[#E6B15C]">
              {formatInr(payment.amountPaise)}
            </span>
          </div>
        </div>

        {/* Interactive Body */}
        {stage === 'awaiting_qr_confirm' ? (
          <div className="p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-[#B4532A]">
              <Clock className="h-8 w-8 animate-pulse" />
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                Awaiting QR Payment Confirmation
              </p>
              <h3 className="text-xl font-bold text-[#172033]">
                Verifying Payment on QR ({formatInr(payment.amountPaise)})
              </h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Your UTR reference <strong className="font-mono text-[#172033]">{submittedUtr}</strong> for{' '}
                <strong>{MERCHANT_INFO.upiId}</strong> has been sent to our desk. Order Confirmation will unlock automatically as soon as payment is confirmed.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-left space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Reference</span>
                <span className="font-mono font-bold text-[#172033]">{payment.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Submitted UTR</span>
                <span className="font-mono font-bold text-[#B4532A]">{submittedUtr}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payee UPI</span>
                <span className="font-mono text-[#172033]">{MERCHANT_INFO.upiId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Support</span>
                <span className="font-medium text-[#172033]">{MERCHANT_INFO.contactPhoneDisplay}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={checkingQrStatus}
                onClick={checkOrderPaymentVerified}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#B4532A] px-5 py-3 text-xs font-bold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingQrStatus ? 'animate-spin' : ''}`} />
                <span>{checkingQrStatus ? 'Checking...' : 'Check Payment Status'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onTrackOrder) onTrackOrder(payment.orderNumber);
                  else handleDismiss();
                }}
                className="flex-1 rounded-full border border-slate-300 bg-white px-5 py-3 text-xs font-semibold text-slate-700 hover:border-slate-500 cursor-pointer"
              >
                Track Pending Order
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStage('form');
                }}
                className="text-xs font-semibold text-[#B4532A] underline underline-offset-4 hover:text-[#172033] cursor-pointer"
              >
                Edit UTR Reference or Switch Payment Method
              </button>
            </div>
          </div>
        ) : stage !== 'form' ? (
          <div className="p-8 text-center space-y-4">
            {stage === 'success' ? (
              <>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="text-xl font-bold text-[#172033]">Payment Verified!</h3>
                <p className="text-xs text-slate-600 max-w-xs mx-auto">
                  {formatInr(payment.amountPaise)} received via {tab.replace(/_/g, ' ')}. Unlocking your confirmed receipt for #{payment.orderNumber}...
                </p>
                {verifiedTxId && (
                  <p className="inline-block rounded-full bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-600">
                    Ref: {verifiedTxId}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#B4532A]/12 text-[#B4532A]">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
                <h3 className="text-lg font-bold text-[#172033]">
                  {stage === 'processing'
                    ? tab === 'UPI'
                      ? 'Submitting UPI UTR Reference...'
                      : 'Connecting with Payment Partner...'
                    : 'Verifying Payment & Confirming Order...'}
                </h3>
                <p className="text-xs text-slate-500">Please do not close or refresh this window.</p>
              </>
            )}
          </div>
        ) : (
          <form onSubmit={handleAuthorizePayment} className="p-5 sm:p-6 space-y-5">
            {/* Method Tabs */}
            <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1 text-xs font-semibold">
              {[
                { id: 'UPI' as const, label: 'UPI / QR', icon: Smartphone },
                { id: 'CARD' as const, label: 'Card', icon: CreditCard },
                { id: 'NET_BANKING' as const, label: 'Banks', icon: Building2 },
                { id: 'WALLET' as const, label: 'Wallet', icon: Wallet },
              ].map((m) => {
                const Icon = m.icon;
                const active = tab === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setTab(m.id);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-[#172033] shadow-sm'
                        : 'text-slate-500 hover:text-[#172033]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-[#B4532A]" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* UPI Tab: Krishna Kumar QR + Required 12-Digit UTR Reference */}
            {tab === 'UPI' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs text-center">
                    <img
                      src={MERCHANT_INFO.upiQrImageUrl}
                      alt={`${MERCHANT_INFO.upiPayeeName} UPI QR (${MERCHANT_INFO.upiId})`}
                      className="h-36 w-32 rounded-xl object-cover mx-auto"
                    />
                  </div>
                  <div className="space-y-2 text-center sm:text-left min-w-0 flex-1">
                    <div>
                      <p className="text-xs font-bold text-[#172033]">
                        1. Scan QR &amp; Pay {formatInr(payment.amountPaise)}
                      </p>
                      <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-mono font-semibold text-[#172033]">
                        <span>{MERCHANT_INFO.upiId}</span>
                        <button
                          type="button"
                          onClick={copyMerchantUpi}
                          aria-label="Copy UPI ID"
                          className="text-[#B4532A] hover:text-[#172033] cursor-pointer"
                        >
                          {copiedUpi ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Pay to <strong>{MERCHANT_INFO.upiPayeeName}</strong> via GPay, PhonePe, Paytm, or BHIM, then enter your 12-digit UTR below.
                    </p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
                      {UPI_APPS.map((app) => (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => {
                            setSelectedUpiApp(app.id);
                            const localUser = upiId.split('@')[0] || 'guest';
                            setUpiId(`${localUser}${app.handle}`);
                          }}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                            selectedUpiApp === app.id
                              ? 'border-[#B4532A] bg-[#B4532A]/10 text-[#B4532A]'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {app.label}
                        </button>
                      ))}
                      <a
                        href={upiDeepLink}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/35 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <span>Open UPI App</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      2. 12-Digit UPI UTR / Ref No. *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={20}
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="12-digit UTR e.g. 412895632145"
                      className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-[#172033] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Your UPI ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@oksbi"
                      className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-[#172033] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Card Tab */}
            {tab === 'CARD' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Card Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={23}
                    value={cardNumber}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                      setCardNumber(raw.replace(/(\d{4})(?=\d)/g, '$1 '));
                    }}
                    placeholder="4532 8910 2231 4242"
                    className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-[#172033] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expiry (MM/YY)
                    </label>
                    <input
                      type="text"
                      maxLength={5}
                      value={cardExpiry}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setCardExpiry(raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw);
                      }}
                      placeholder="08/29"
                      className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-[#172033] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CVV</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="•••"
                      className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-[#172033] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Name on Card
                  </label>
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Cardholder Name"
                    className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-[#172033] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Net Banking Tab */}
            {tab === 'NET_BANKING' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Select Your Bank
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {NET_BANKS.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setSelectedBank(bank)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer ${
                        selectedBank === bank
                          ? 'border-[#B4532A] bg-[#FAF5ED] text-[#2B1710]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#B4532A] shrink-0" />
                      <span className="truncate">{bank}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Wallets Tab */}
            {tab === 'WALLET' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Select Digital Wallet
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {WALLETS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setSelectedWallet(w)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold cursor-pointer ${
                        selectedWallet === w
                          ? 'border-[#B4532A] bg-[#FAF5ED] text-[#2B1710]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Wallet className="h-3.5 w-3.5 text-[#B4532A] shrink-0" />
                      <span className="truncate">{w}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-12 rounded-full bg-[#B4532A] text-sm font-bold text-[#F6EFE4] shadow-md hover:bg-[#933F1D] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="h-4 w-4 text-[#E6B15C]" />
              <span>
                {tab === 'UPI'
                  ? `I Have Paid ${formatInr(payment.amountPaise)} · Submit UTR`
                  : `Pay ${formatInr(payment.amountPaise)} Securely`}
              </span>
            </button>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                256-bit PCI-DSS Encrypted
              </span>
              <span className="font-semibold text-slate-700">Secured by Razorpay</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
