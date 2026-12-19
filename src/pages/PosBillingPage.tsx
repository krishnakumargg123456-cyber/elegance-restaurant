import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CreditCard, Phone, Plus, Printer, QrCode, Receipt, RotateCcw, ShoppingBag, UtensilsCrossed, X } from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import { apiRequest } from '../lib/api';
import { MERCHANT_INFO } from '../lib/merchantInfo';
import {
  formatPaise,
  generateIdempotencyKey,
  type BillRecord,
  type MenuItem,
  type OrderRecord,
  type UserProfile,
} from '../types/sanju';

export function PosBillingPage({
  restaurantId,
  user,
  onNavigate,
}: {
  restaurantId: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [tables, setTables] = useState<Array<{ id: string; code: string; status: string }>>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [reconciliation, setReconciliation] = useState<
    Array<{ method: string; tx_count: number; collected_paise: number; refunded_paise: number }>
  >([]);

  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>('DINE_IN');
  const [orderSource, setOrderSource] = useState<'POS' | 'PHONE'>('POS');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [discountRupees, setDiscountRupees] = useState(0);
  const [printBill, setPrintBill] = useState<BillRecord | null>(null);
  const [upiQrModal, setUpiQrModal] = useState<{ bill: BillRecord; duePaise: number } | null>(null);
  const [refundModal, setRefundModal] = useState<{ billId: string; paymentId: string; maxPaise: number } | null>(null);
  const [refundRupees, setRefundRupees] = useState(0);
  const [refundReason, setRefundReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [attemptKey, setAttemptKey] = useState(() => generateIdempotencyKey('posord'));

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const [strRes, menuRes, billRes, ordRes] = await Promise.all([
        apiRequest<{ tables: Array<{ id: string; code: string; status: string }> }>(
          `/api/restaurants/${restaurantId}/structure`
        ),
        apiRequest<{ items: MenuItem[] }>(`/api/restaurants/${restaurantId}/menu`),
        apiRequest<{
          bills: BillRecord[];
          reconciliation: Array<{ method: string; tx_count: number; collected_paise: number; refunded_paise: number }>;
        }>(`/api/ops/${restaurantId}/pos/bills`),
        apiRequest<{ orders: OrderRecord[] }>(`/api/ops/${restaurantId}/orders`),
      ]);
      setTables(strRes.tables);
      if (!selectedTableId && strRes.tables[0]) {
        const preferred = strRes.tables.find((t) => t.code !== 'COUNTER') || strRes.tables[0];
        setSelectedTableId(preferred.id);
      }
      setMenuItems(menuRes.items);
      setBills(billRes.bills);
      setReconciliation(billRes.reconciliation);
      setOrders(ordRes.orders || []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load POS data (check MFA if Owner)');
    }
  }, [restaurantId, user, selectedTableId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedItemsSummary = useMemo(() => {
    let count = 0;
    let totalPaise = 0;
    for (const it of menuItems) {
      const q = posCart[it.id] || 0;
      if (q > 0) {
        count += q;
        totalPaise += q * it.price_paise;
      }
    }
    return { count, totalPaise };
  }, [menuItems, posCart]);

  function adjustCartQty(item: MenuItem, delta: number) {
    setPosCart((prev) => {
      const cur = prev[item.id] || 0;
      const maxCap = typeof item.stockQty === 'number' ? item.stockQty : 99;
      const next = Math.max(0, Math.min(maxCap, cur + delta));
      const updated = { ...prev };
      if (next === 0) delete updated[item.id];
      else updated[item.id] = next;
      return updated;
    });
    setAttemptKey(generateIdempotencyKey('posord'));
  }

  async function createManualOrder() {
    const items = Object.entries(posCart)
      .filter(([, q]) => q > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    if (items.length === 0) {
      setError('Select at least one dish to send to the kitchen.');
      return;
    }
    if (orderType === 'DINE_IN' && !selectedTableId) {
      setError('Please select a dining table for Dine-In orders.');
      return;
    }

    setSubmittingOrder(true);
    setError('');
    try {
      const res = await apiRequest<{ order?: OrderRecord }>(`/api/ops/${restaurantId}/pos/orders`, {
        method: 'POST',
        headers: { 'Idempotency-Key': attemptKey },
        body: {
          tableId: orderType === 'DINE_IN' ? selectedTableId : undefined,
          orderType,
          orderSource,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          notes: orderNotes.trim() || undefined,
          items,
        },
      });
      setPosCart({});
      setCustomerName('');
      setCustomerPhone('');
      setOrderNotes('');
      setAttemptKey(generateIdempotencyKey('posord'));
      if (res.order?.table_id) {
        setSelectedTableId(res.order.table_id);
      }
      setNotice(
        `${orderSource === 'PHONE' ? 'Phone' : 'POS'} ${orderType.replace(/_/g, ' ')} order ${
          res.order?.order_number || ''
        } sent to KDS.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create POS order');
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function generateTableBill() {
    if (!selectedTableId) {
      setError('Select a table (or Counter) first to generate a GST bill.');
      return;
    }
    try {
      await apiRequest(`/api/ops/${restaurantId}/pos/bills/generate`, {
        method: 'POST',
        body: { tableId: selectedTableId, discountPaise: Math.round(discountRupees * 100) },
      });
      setNotice('GST Bill generated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate bill');
    }
  }

  async function collectPayment(bill: BillRecord, method: 'CASH' | 'UPI' | 'CARD') {
    const remaining = bill.total_paise - bill.paid_paise;
    if (remaining <= 0) return;
    try {
      await apiRequest(`/api/ops/${restaurantId}/pos/bills/${bill.id}/pay`, {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey('pospay') },
        body: { method, amountPaise: remaining, tipPaise: 0 },
      });
      setNotice(`Recorded ${method} payment of ${formatPaise(remaining)}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment recording failed');
    }
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundModal) return;
    try {
      await apiRequest(`/api/ops/${restaurantId}/pos/bills/${refundModal.billId}/refund`, {
        method: 'POST',
        body: {
          paymentId: refundModal.paymentId,
          amountPaise: Math.round(refundRupees * 100),
          reason: refundReason,
        },
      });
      setRefundModal(null);
      setRefundReason('');
      setNotice('Refund processed with immutable audit trail.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed');
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2B1710] text-[#E6B15C] flex items-center justify-center mx-auto">
            <CreditCard className="w-6 h-6" />
          </div>
          <h1 className="font-editorial text-2xl">POS Terminal Sign-In Required</h1>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="px-6 py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-xs cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <header className="sticky top-0 z-30 border-b border-[#2B1710]/12 bg-[#2B1710] text-[#F6EFE4] px-6 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate(user.redirectTo || '/dashboard')}
            className="p-2 rounded-full bg-[#3A2118] text-[#E6B15C] hover:text-[#F6EFE4] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <SanjuLogo size={26} variant="cream" />
          <span className="text-sm font-extrabold text-[#F6EFE4]">Offline POS &amp; Counter Billing Terminal</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/kitchen')}
            className="px-3.5 py-1.5 rounded-full bg-[#3A2118] text-[#E6B15C] hover:text-[#F6EFE4] text-xs font-semibold cursor-pointer"
          >
            Kitchen KDS
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/order-online')}
            className="px-3.5 py-1.5 rounded-full border border-[#E6B15C]/30 text-[#F6EFE4] text-xs font-semibold cursor-pointer"
          >
            Online Menu
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {(error || notice) && (
          <div className="lg:col-span-12 space-y-2">
            {error && (
              <div className="p-3.5 rounded-2xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#991B1B]">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-3.5 rounded-2xl bg-[#15803D]/10 border border-[#15803D]/30 text-xs font-semibold text-[#15803D]">
                {notice}
              </div>
            )}
          </div>
        )}

        {/* Left: Walk-In / Table / Phone Order Entry + Billing */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-5 soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-lg text-[#2B1710]">1. POS &amp; Walk-In Order Desk</h2>
            <span className="font-mono text-xs font-bold text-[#B4532A] tabular-nums">
              {selectedItemsSummary.count} items · {formatPaise(selectedItemsSummary.totalPaise)}
            </span>
          </div>

          {/* Order Type + Order Source */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'DINE_IN', label: 'Dine-In Table', icon: <UtensilsCrossed className="w-3.5 h-3.5" /> },
                { id: 'TAKEAWAY', label: 'Counter Takeaway', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
                { id: 'DELIVERY', label: 'Phone Delivery', icon: <Phone className="w-3.5 h-3.5" /> },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOrderType(opt.id);
                  if (opt.id === 'DELIVERY') setOrderSource('PHONE');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold cursor-pointer transition-colors ${
                  orderType === opt.id
                    ? 'bg-[#2B1710] text-[#E6B15C]'
                    : 'bg-[#F6EFE4] border border-[#2B1710]/12 text-[#44261B]'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Order Source</label>
              <select
                value={orderSource}
                onChange={(e) => setOrderSource(e.target.value as 'POS' | 'PHONE')}
                className="w-full px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
              >
                <option value="POS">POS Counter / Waiter</option>
                <option value="PHONE">Phone Call Order</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">
                {orderType === 'DINE_IN' ? 'Select Dining Table' : 'Billing Target'}
              </label>
              <select
                value={selectedTableId}
                onChange={(e) => setSelectedTableId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} ({t.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Guest Name (opt.)"
              className="w-full px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (opt.)"
              className="w-full px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
            />
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {menuItems.map((it) => {
              const outOfStock = !it.isAvailable || (typeof it.stockQty === 'number' && it.stockQty <= 0);
              const lowStock =
                !outOfStock &&
                typeof it.stockQty === 'number' &&
                it.stockQty <= (it.lowStockThreshold ?? 5);
              const inCart = posCart[it.id] || 0;

              return (
                <div
                  key={it.id}
                  className={`flex items-center justify-between p-3 rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/10 text-xs ${
                    outOfStock ? 'opacity-55' : ''
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-[#2B1710] truncate">{it.name}</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono font-semibold text-[#B4532A]">{formatPaise(it.price_paise)}</span>
                      {outOfStock ? (
                        <span className="text-[10px] font-bold text-[#DC2626]">Sold Out</span>
                      ) : lowStock ? (
                        <span className="text-[10px] font-bold text-[#B4532A]">Only {it.stockQty} left</span>
                      ) : typeof it.stockQty === 'number' ? (
                        <span className="text-[10px] text-[#6B4E42]">{it.stockQty} in stock</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={inCart === 0}
                      onClick={() => adjustCartQty(it, -1)}
                      className="w-7 h-7 rounded-full bg-[#EFE5D5] text-[#2B1710] font-bold cursor-pointer disabled:opacity-40"
                    >
                      -
                    </button>
                    <span className="font-mono font-bold w-4 text-center tabular-nums">{inCart}</span>
                    <button
                      type="button"
                      disabled={outOfStock || (typeof it.stockQty === 'number' && inCart >= it.stockQty)}
                      onClick={() => adjustCartQty(it, 1)}
                      className="w-7 h-7 rounded-full bg-[#2B1710] text-[#E6B15C] font-bold cursor-pointer disabled:opacity-40"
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
            value={orderNotes}
            onChange={(e) => setOrderNotes(e.target.value)}
            placeholder="Kitchen prep / packing instructions (optional)..."
            className="w-full px-3 py-2 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
          />

          <button
            type="button"
            disabled={submittingOrder || selectedItemsSummary.count === 0}
            onClick={createManualOrder}
            className="w-full py-3 rounded-full bg-[#2B1710] hover:bg-[#44261B] text-[#F6EFE4] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4 text-[#E6B15C]" />
            <span>
              {submittingOrder
                ? 'Dispatching...'
                : `Send ${orderType.replace(/_/g, ' ')} Order to Kitchen`}
            </span>
          </button>

          <div className="border-t border-[#2B1710]/10 pt-4 space-y-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#44261B]">Discount (₹)</label>
              <input
                type="number"
                min={0}
                value={discountRupees}
                onChange={(e) => setDiscountRupees(Number(e.target.value))}
                className="w-28 px-3 py-1.5 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs font-mono text-[#2B1710]"
              />
            </div>
            <button
              type="button"
              onClick={generateTableBill}
              className="w-full py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Receipt className="w-4 h-4" /> Generate GST Invoice for Selected Table / Counter
            </button>
          </div>
        </motion.section>

        {/* Right: Active Invoices, Cash Reconciliation & Recent POS/QR Orders */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="lg:col-span-7 space-y-6"
        >
          <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-3">
            <h2 className="font-editorial text-lg text-[#2B1710]">2. Cash &amp; Digital Reconciliation</h2>
            {reconciliation.length === 0 ? (
              <p className="text-xs text-[#6B4E42]">No settled payments recorded yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {reconciliation.map((r) => (
                  <div key={r.method} className="rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/10 p-3.5">
                    <div className="text-[11px] text-[#6B4E42] font-semibold">
                      {r.method} ({r.tx_count})
                    </div>
                    <div className="text-base font-extrabold font-mono tabular-nums text-[#15803D] mt-1">
                      {formatPaise(r.collected_paise - r.refunded_paise)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-4">
            <h2 className="font-editorial text-lg text-[#2B1710]">3. Table &amp; Counter GST Invoices</h2>
            {bills.length === 0 ? (
              <p className="text-xs text-[#6B4E42] py-6 text-center">No invoices generated yet.</p>
            ) : (
              <div className="space-y-3">
                {bills.map((b) => {
                  const due = Math.max(0, b.total_paise - b.paid_paise);
                  const latestPay = b.payments?.[0];
                  return (
                    <div key={b.id} className="rounded-2xl bg-[#F6EFE4] border border-[#2B1710]/12 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-extrabold text-sm text-[#2B1710]">{b.invoice_number}</span>
                          <span className="text-xs text-[#6B4E42] ml-2">
                            {b.table_code === 'COUNTER' ? 'Counter Takeaway' : `Table ${b.table_code}`} · {b.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-[#B4532A]">
                            {formatPaise(b.total_paise)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPrintBill(b)}
                            className="p-2 rounded-full bg-[#EFE5D5] text-[#2B1710] hover:bg-[#2B1710] hover:text-[#F6EFE4] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] text-[#6B4E42] font-mono">
                        Sub {formatPaise(b.subtotal_paise)} · CGST {formatPaise(b.cgst_paise)} · SGST{' '}
                        {formatPaise(b.sgst_paise)} · Paid {formatPaise(b.paid_paise)}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {due > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => collectPayment(b, 'CASH')}
                              className="px-4 py-2 rounded-full bg-[#15803D] text-[#F6EFE4] font-bold text-xs cursor-pointer"
                            >
                              Collect Cash ({formatPaise(due)})
                            </button>
                            <button
                              type="button"
                              onClick={() => setUpiQrModal({ bill: b, duePaise: due })}
                              className="px-4 py-2 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Show UPI QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => collectPayment(b, 'CARD')}
                              className="px-4 py-2 rounded-full bg-[#2B1710] text-[#F6EFE4] font-bold text-xs cursor-pointer"
                            >
                              Card
                            </button>
                          </>
                        )}
                        {latestPay && latestPay.amount_paise - latestPay.refunded_paise > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const max = latestPay.amount_paise - latestPay.refunded_paise;
                              setRefundModal({ billId: b.id, paymentId: latestPay.id, maxPaise: max });
                              setRefundRupees(max / 100);
                            }}
                            className="px-4 py-2 rounded-full bg-[#DC2626]/10 text-[#DC2626] font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Refund
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-6 space-y-3">
            <h2 className="font-editorial text-lg text-[#2B1710]">4. Recent Floor &amp; Counter Orders</h2>
            {orders.length === 0 ? (
              <p className="text-xs text-[#6B4E42]">No offline POS or QR orders placed yet.</p>
            ) : (
              <div className="divide-y divide-[#2B1710]/10 text-xs">
                {orders.slice(0, 8).map((ord) => (
                  <div key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#2B1710]">{ord.order_number}</span>
                      <span className="text-[#6B4E42] ml-2">
                        {ord.order_source || ord.source} · {ord.order_type || 'DINE_IN'} ·{' '}
                        {ord.table_code === 'COUNTER' ? 'Counter' : `Table ${ord.table_code || ord.tableCode || '—'}`}
                        {ord.customer_name ? ` · ${ord.customer_name}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#B4532A]">{ord.status}</span>
                      <span className="font-mono font-bold tabular-nums">{formatPaise(ord.total_paise)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.section>
      </main>

      {/* Thermal Invoice Print Modal */}
      {printBill && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white text-black p-6 font-mono text-xs space-y-3">
            <div className="text-center border-b border-dashed border-black pb-2">
              <div className="font-bold text-sm">TAX INVOICE · ÉLÉGANCE POS</div>
              <div>Invoice: {printBill.invoice_number}</div>
              <div>{printBill.table_code === 'COUNTER' ? 'Counter Walk-In' : `Table: ${printBill.table_code}`}</div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatPaise(printBill.subtotal_paise)}</span>
              </div>
              <div className="flex justify-between">
                <span>CGST (2.5%)</span>
                <span>{formatPaise(printBill.cgst_paise)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST (2.5%)</span>
                <span>{formatPaise(printBill.sgst_paise)}</span>
              </div>
              {printBill.discount_paise > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatPaise(printBill.discount_paise)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold border-t border-black pt-1">
                <span>TOTAL</span>
                <span>{formatPaise(printBill.total_paise)}</span>
              </div>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 rounded-lg bg-black text-white font-bold cursor-pointer"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setPrintBill(null)}
                className="px-3 py-2 rounded-lg border border-black cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POS Merchant UPI QR Modal */}
      {upiQrModal && (
        <div className="fixed inset-0 z-50 bg-[#2B1710]/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#FAF5ED] border border-[#E6B15C]/45 p-6 text-center space-y-4 text-[#2B1710] shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="text-left">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                  Counter UPI Collection
                </p>
                <h3 className="font-editorial text-lg font-bold">{MERCHANT_INFO.upiPayeeName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setUpiQrModal(null)}
                className="p-1.5 rounded-full border border-[#2B1710]/15 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={MERCHANT_INFO.upiQrImageUrl}
              alt={`${MERCHANT_INFO.upiPayeeName} UPI QR`}
              className="mx-auto w-56 rounded-2xl border border-[#2B1710]/15 bg-white p-1.5 shadow-sm object-cover"
            />
            <div className="space-y-1">
              <div className="font-mono text-xl font-extrabold text-[#B4532A]">
                {formatPaise(upiQrModal.duePaise)}
              </div>
              <div className="text-xs font-mono font-semibold text-[#2B1710]">
                UPI ID: {MERCHANT_INFO.upiId}
              </div>
              <div className="text-[11px] text-[#6B4E42]">Invoice: {upiQrModal.bill.invoice_number}</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await collectPayment(upiQrModal.bill, 'UPI');
                  setUpiQrModal(null);
                }}
                className="flex-1 py-2.5 rounded-full bg-emerald-700 text-[#F6EFE4] font-bold text-xs cursor-pointer"
              >
                Confirm UPI Received
              </button>
              <button
                type="button"
                onClick={() => setUpiQrModal(null)}
                className="px-4 py-2.5 rounded-full bg-[#EFE5D5] text-xs font-semibold text-[#2B1710] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundModal && (
        <div className="fixed inset-0 z-50 bg-[#2B1710]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitRefund}
            className="w-full max-w-sm rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/15 p-6 space-y-4 text-[#2B1710]"
          >
            <h3 className="font-editorial text-base">Issue Payment Refund</h3>
            <p className="text-xs text-[#6B4E42]">
              Max refundable: {formatPaise(refundModal.maxPaise)}. Order status remains unchanged.
            </p>
            <input
              type="number"
              min={1}
              max={refundModal.maxPaise / 100}
              value={refundRupees}
              onChange={(e) => setRefundRupees(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-sm font-mono text-[#2B1710]"
            />
            <input
              type="text"
              required
              minLength={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Refund reason (required for audit)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6EFE4] border border-[#2B1710]/15 text-xs text-[#2B1710]"
            />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 py-2.5 rounded-full bg-[#DC2626] text-white font-bold text-xs cursor-pointer">
                Confirm Refund
              </button>
              <button
                type="button"
                onClick={() => setRefundModal(null)}
                className="px-4 py-2.5 rounded-full bg-[#EFE5D5] text-xs font-semibold text-[#2B1710] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
