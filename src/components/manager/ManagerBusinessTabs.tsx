import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CreditCard,
  Download,
  Minus,
  Package,
  Plus,
  Truck,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../../lib/api';
import {
  canManagerDo,
  formatMoneyOrMasked,
  ManagerEmptyState,
  ManagerModal,
  ManagerStatusBadge,
  type ManagerBranch,
  type ManagerPolicy,
} from './managerTypes';

// ============================================================================
// 12. POS SUPERVISION (Discount & Refund Capped by Owner Limits)
// ============================================================================
export function ManagerPosModule({
  restaurantId,
  branchScopeId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [bills, setBills] = useState<Array<Record<string, unknown>>>([]);
  const [breakdown, setBreakdown] = useState<Array<Record<string, unknown>> | null>(null);
  const [loading, setLoading] = useState(true);

  const [discountBill, setDiscountBill] = useState<Record<string, unknown> | null>(null);
  const [discountInr, setDiscountInr] = useState('0');
  const [discountReason, setDiscountReason] = useState('');

  const [refundBill, setRefundBill] = useState<Record<string, unknown> | null>(null);
  const [refundPaymentId, setRefundPaymentId] = useState('');
  const [refundInr, setRefundInr] = useState('0');
  const [refundReason, setRefundReason] = useState('');

  const canEdit = canManagerDo(policy, 'pos', 'edit');
  const canApproveRefund = canManagerDo(policy, 'pos', 'approve');

  const loadPos = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{
        bills: Array<Record<string, unknown>>;
        paymentBreakdown: Array<Record<string, unknown>> | null;
      }>(`/api/manager/${restaurantId}/pos${qs}`);
      setBills(res.bills);
      setBreakdown(res.paymentBreakdown);
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId]);

  useEffect(() => {
    loadPos();
  }, [loadPos, refreshSignal]);

  if (loading) return <div className="h-56 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      {/* Owner Authority Caps Summary */}
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <span className="text-[#6B4E42]">Discount Cap: </span>
            <span className="font-mono font-bold text-[#2B1710]">{(policy.discountLimitBps / 100).toFixed(1)}%</span>
          </div>
          <div>
            <span className="text-[#6B4E42]">Refund Approval Limit: </span>
            <span className="font-mono font-bold text-[#2B1710]">
              {policy.refundLimitPaise > 0 ? formatMoneyOrMasked(policy.refundLimitPaise) : 'Disabled by Owner'}
            </span>
          </div>
        </div>
        {!policy.financialAccess && (
          <span className="text-[11px] text-[#6B4E42]">Financial breakdown restricted by Restaurant Owner</span>
        )}
      </div>

      {policy.financialAccess && breakdown && breakdown.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {breakdown.map((b) => (
            <div key={String(b.method)} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4">
              <div className="text-[11px] font-bold uppercase text-[#6B4E42]">{String(b.method)} Payments</div>
              <div className="text-xl font-extrabold font-mono text-[#2B1710] mt-1 tabular-nums">
                {formatMoneyOrMasked(Number(b.total_paise || 0))}
              </div>
              <div className="text-[11px] text-[#6B4E42] mt-0.5 font-mono">
                {Number(b.count || 0)} tx · Refunded {formatMoneyOrMasked(Number(b.refunded_paise || 0))}
              </div>
            </div>
          ))}
        </div>
      )}

      {bills.length === 0 ? (
        <ManagerEmptyState
          icon={<CreditCard className="w-5 h-5" />}
          title="No POS Bills Generated"
          description="Bills created at the POS or prepared by dining tables in your assigned branches appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Invoice</th>
                <th className="text-left px-4 py-3 font-bold">Table / Branch</th>
                <th className="text-right px-4 py-3 font-bold">Subtotal</th>
                <th className="text-right px-4 py-3 font-bold">Discount</th>
                <th className="text-right px-4 py-3 font-bold">Total</th>
                <th className="text-left px-4 py-3 font-bold">Status</th>
                <th className="text-right px-4 py-3 font-bold">Manager Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5D5]">
              {bills.map((b) => {
                const st = String(b.status || 'UNPAID');
                const payments = (b.payments as Array<{ id: string; method: string; amount_paise: number; refunded_paise: number }>) || [];
                return (
                  <tr key={String(b.id)} className="hover:bg-[#F6EFE4]">
                    <td className="px-4 py-3 font-mono font-bold text-[#2B1710]">{String(b.invoice_number)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2B1710]">Table {String(b.table_code)}</div>
                      <div className="text-[11px] text-[#6B4E42]">{String(b.branch_name)}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatMoneyOrMasked(Number(b.subtotal_paise || 0))}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D97706]">
                      {Number(b.discount_paise || 0) > 0 ? `-${formatMoneyOrMasked(Number(b.discount_paise))}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#2B1710]">
                      {formatMoneyOrMasked(Number(b.total_paise || 0))}
                    </td>
                    <td className="px-4 py-3">
                      <ManagerStatusBadge status={st} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && ['UNPAID', 'PARTIALLY_PAID'].includes(st) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDiscountBill(b);
                              setDiscountInr(String(Math.round(Number(b.discount_paise || 0) / 100)));
                              setDiscountReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] font-semibold hover:bg-[#F6EFE4] cursor-pointer"
                          >
                            Discount
                          </button>
                        )}
                        {canApproveRefund && policy.refundLimitPaise > 0 && payments.length > 0 && st !== 'REFUNDED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundBill(b);
                              setRefundPaymentId(payments[0].id);
                              setRefundInr('0');
                              setRefundReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-[#FECACA] text-[#DC4545] hover:bg-[#FEF2F2] font-semibold cursor-pointer"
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

      {/* Discount Modal */}
      <ManagerModal
        open={Boolean(discountBill)}
        onClose={() => setDiscountBill(null)}
        title={`Apply Bill Discount (${String(discountBill?.invoice_number || '')})`}
        subtitle={`Owner-assigned cap: ${(policy.discountLimitBps / 100).toFixed(1)}% of subtotal.`}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!discountBill) return;
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/pos/bills/${discountBill.id}/discount`, {
                method: 'POST',
                body: {
                  discountPaise: Math.max(0, Math.round(Number(discountInr || 0) * 100)),
                  reason: discountReason,
                },
              });
              setDiscountBill(null);
              await loadPos();
            }, 'Bill discount updated.');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Discount Amount (₹)</label>
            <input type="number" min={0} step="0.01" required value={discountInr} onChange={(e) => setDiscountInr(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Audit Reason</label>
            <input required minLength={3} value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="e.g. Guest wait-time courtesy" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDiscountBill(null)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
              Apply Discount
            </button>
          </div>
        </form>
      </ManagerModal>

      {/* Refund Modal */}
      <ManagerModal
        open={Boolean(refundBill)}
        onClose={() => setRefundBill(null)}
        title={`Approve Refund (${String(refundBill?.invoice_number || '')})`}
        subtitle={`Owner-assigned maximum refund authority: ${formatMoneyOrMasked(policy.refundLimitPaise)}.`}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!refundBill) return;
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/pos/bills/${refundBill.id}/refund`, {
                method: 'POST',
                body: {
                  paymentId: refundPaymentId,
                  amountPaise: Math.max(1, Math.round(Number(refundInr || 0) * 100)),
                  reason: refundReason,
                },
              });
              setRefundBill(null);
              await loadPos();
            }, 'Refund recorded with audit log.');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Payment Transaction</label>
            <select value={refundPaymentId} onChange={(e) => setRefundPaymentId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono">
              {((refundBill?.payments as Array<{ id: string; method: string; amount_paise: number }>) || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.method} · {formatMoneyOrMasked(p.amount_paise)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Refund Amount (₹) *</label>
            <input type="number" min={1} step="0.01" required value={refundInr} onChange={(e) => setRefundInr(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Mandatory Audit Reason *</label>
            <input required minLength={3} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Incorrect dish billed" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRefundBill(null)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#DC4545] text-white font-bold cursor-pointer">
              Approve Refund
            </button>
          </div>
        </form>
      </ManagerModal>
    </div>
  );
}

// ============================================================================
// 13. INVENTORY OVERVIEW
// ============================================================================
export function ManagerInventoryModule({
  restaurantId,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [ingredients, setIngredients] = useState<Array<Record<string, unknown>>>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const canEdit = canManagerDo(policy, 'inventory', 'edit');

  const loadInv = useCallback(async () => {
    try {
      const res = await apiRequest<{ ingredients: Array<Record<string, unknown>>; transactions: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/inventory`
      );
      setIngredients(res.ingredients);
      setTransactions(res.transactions);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadInv();
  }, [loadInv, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      {ingredients.length === 0 ? (
        <ManagerEmptyState
          icon={<Package className="w-5 h-5" />}
          title="No Ingredients Tracked"
          description="Inventory items configured by the Restaurant Owner appear here for daily stock counts and alerts."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Ingredient</th>
                <th className="text-right px-4 py-3 font-bold">Current Stock</th>
                <th className="text-right px-4 py-3 font-bold">Reorder Level</th>
                {policy.financialAccess && <th className="text-right px-4 py-3 font-bold">Unit Cost</th>}
                {canEdit && <th className="text-right px-4 py-3 font-bold">Quick Adjust</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5D5]">
              {ingredients.map((ing) => {
                const low = Number(ing.stock_qty) <= Number(ing.reorder_level);
                return (
                  <tr key={String(ing.id)} className="hover:bg-[#F6EFE4]">
                    <td className="px-4 py-3 font-bold text-[#2B1710] flex items-center gap-2">
                      {low && <AlertTriangle className="w-3.5 h-3.5 text-[#DC4545]" />}
                      {String(ing.name)}
                    </td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums font-bold ${low ? 'text-[#DC4545]' : 'text-[#2B1710]'}`}>
                      {Number(ing.stock_qty)} {String(ing.unit)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6B4E42]">
                      {Number(ing.reorder_level)} {String(ing.unit)}
                    </td>
                    {policy.financialAccess && (
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatMoneyOrMasked(ing.unit_cost_paise as number | null)}
                      </td>
                    )}
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onRunAction(
                                () =>
                                  apiRequest(`/api/manager/${restaurantId}/inventory/${ing.id}/adjust`, {
                                    method: 'POST',
                                    body: { deltaQty: -1, reason: 'Daily kitchen usage / wastage adjustment' },
                                  }),
                                `Reduced ${String(ing.name)} by 1 ${String(ing.unit)}.`
                              ).then(loadInv)
                            }
                            className="p-1.5 rounded-lg border border-[#E5D9C8] hover:bg-[#FEF2F2] text-[#DC4545] cursor-pointer"
                            title="Consume 1 unit"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRunAction(
                                () =>
                                  apiRequest(`/api/manager/${restaurantId}/inventory/${ing.id}/adjust`, {
                                    method: 'POST',
                                    body: { deltaQty: 5, reason: 'Manager restock entry' },
                                  }),
                                `Added 5 ${String(ing.unit)} to ${String(ing.name)}.`
                              ).then(loadInv)
                            }
                            className="p-1.5 rounded-lg border border-[#E5D9C8] hover:bg-[#ECFDF5] text-[#16A36A] cursor-pointer"
                            title="Restock +5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {transactions.length > 0 && (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5D9C8] text-sm font-bold text-[#2B1710]">Recent Stock Movements</div>
          <div className="divide-y divide-[#EFE5D5]">
            {transactions.slice(0, 10).map((tx) => (
              <div key={String(tx.id)} className="px-5 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#2B1710]">{String(tx.ingredient_name)}</span>
                  <span className="text-[#6B4E42] ml-2">{String(tx.reason)}</span>
                </div>
                <span className={`font-mono font-bold tabular-nums ${Number(tx.delta_qty) >= 0 ? 'text-[#16A36A]' : 'text-[#DC4545]'}`}>
                  {Number(tx.delta_qty) >= 0 ? '+' : ''}
                  {Number(tx.delta_qty)} {String(tx.unit)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 14. SUPPLIERS & PURCHASE REQUESTS
// ============================================================================
export function ManagerSuppliersModule({
  restaurantId,
  branches,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [suppliers, setSuppliers] = useState<Array<Record<string, unknown>>>([]);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [vendorName, setVendorName] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [totalInr, setTotalInr] = useState('1500');

  const canCreatePo = canManagerDo(policy, 'suppliers', 'create') && (policy.isOwner || policy.maxPoLimitPaise > 0);
  const canReceivePo = canManagerDo(policy, 'suppliers', 'approve');

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<{ suppliers: Array<Record<string, unknown>>; purchaseOrders: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/suppliers`
      );
      setSuppliers(res.suppliers);
      setOrders(res.purchaseOrders);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#2B1710]">Suppliers & Purchase Order Tracking</h3>
          <p className="text-xs text-[#6B4E42]">
            Max Purchase Request Limit:{' '}
            <span className="font-mono font-bold text-[#2B1710]">
              {policy.maxPoLimitPaise > 0 ? formatMoneyOrMasked(policy.maxPoLimitPaise) : 'Requires Owner approval'}
            </span>
          </p>
        </div>
        {canCreatePo && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Request Purchase Order
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5D9C8] text-sm font-bold text-[#2B1710] flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#B4532A]" /> Approved Restaurant Suppliers
          </div>
          {suppliers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B4E42]">No suppliers registered yet.</div>
          ) : (
            <div className="divide-y divide-[#EFE5D5]">
              {suppliers.map((s) => (
                <div key={String(s.id)} className="px-5 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">{String(s.name)}</div>
                    <div className="text-[11px] text-[#6B4E42]">{s.phone ? String(s.phone) : 'No contact'}</div>
                  </div>
                  {s.outstanding_paise !== null && (
                    <span className="font-mono font-bold text-[#D97706]">{formatMoneyOrMasked(Number(s.outstanding_paise))}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5D9C8] text-sm font-bold text-[#2B1710]">Purchase Orders</div>
          {orders.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B4E42]">No purchase requests logged yet.</div>
          ) : (
            <div className="divide-y divide-[#EFE5D5]">
              {orders.map((po) => (
                <div key={String(po.id)} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">{String(po.vendor_name)}</div>
                    <div className="text-[11px] font-mono text-[#6B4E42]">
                      {String(po.purchase_date)} {po.total_paise !== null ? `· ${formatMoneyOrMasked(Number(po.total_paise))}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ManagerStatusBadge status={String(po.received_status || 'PENDING')} />
                    {canReceivePo && String(po.received_status) !== 'RECEIVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/purchase-orders/${po.id}/receive`, {
                                method: 'PATCH',
                                body: { receivedStatus: 'RECEIVED' },
                              }),
                            'Delivery marked received.'
                          ).then(loadData)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#16A36A] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Mark Received
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ManagerModal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Purchase Request">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/purchase-requests`, {
                method: 'POST',
                body: {
                  branchId: branchId || branches[0]?.id,
                  vendorName,
                  itemsSummary,
                  totalPaise: Math.max(100, Math.round(Number(totalInr || 0) * 100)),
                  purchaseDate: new Date().toISOString().slice(0, 10),
                },
              });
              setModalOpen(false);
              setVendorName('');
              setItemsSummary('');
              await loadData();
            }, 'Purchase order request submitted.');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Branch</label>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Vendor / Supplier Name *</label>
            <input required value={vendorName} onChange={(e) => setVendorName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Items Needed *</label>
            <input required value={itemsSummary} onChange={(e) => setItemsSummary(e.target.value)} placeholder="e.g. 20kg Basmati Rice, 10L Cooking Oil" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Estimated Amount (₹) *</label>
            <input type="number" min={1} required value={totalInr} onChange={(e) => setTotalInr(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
              Submit Request
            </button>
          </div>
        </form>
      </ManagerModal>
    </div>
  );
}

// ============================================================================
// 15. OPERATIONAL REPORTS (Export Gated by Owner Permission)
// ============================================================================
export function ManagerReportsModule({
  restaurantId,
  branchScopeId,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  refreshSignal: number;
}) {
  const [range, setRange] = useState<'today' | '7d' | '30d'>('7d');
  const [data, setData] = useState<{
    orders: Array<Record<string, unknown>>;
    dailyCounts: Array<Record<string, unknown>>;
    canExport: boolean;
    financialAccess: boolean;
  } | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ range });
    if (branchScopeId !== 'ALL') qs.set('branchId', branchScopeId);
    apiRequest<typeof data>(`/api/manager/${restaurantId}/reports?${qs.toString()}`).then(setData);
  }, [restaurantId, branchScopeId, range, refreshSignal]);

  async function downloadCsv() {
    const token = getAuthToken();
    const qs = new URLSearchParams({ range, format: 'csv' });
    if (branchScopeId !== 'ALL') qs.set('branchId', branchScopeId);
    const res = await fetch(`/api/manager/${restaurantId}/reports?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanju-manager-ops-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!data) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['today', '7d', '30d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                range === r ? 'bg-[#B4532A] text-white' : 'bg-[#F6EFE4] text-[#44261B]'
              }`}
            >
              {r === 'today' ? 'Today' : r === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
            </button>
          ))}
        </div>

        {data.canExport ? (
          <button
            type="button"
            onClick={downloadCsv}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        ) : (
          <span className="text-xs text-[#6B4E42]">CSV export disabled by Restaurant Owner</span>
        )}
      </div>

      {data.dailyCounts.length === 0 ? (
        <ManagerEmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="No Report Data for Period"
          description="Operational counts for QR, POS, completed, and cancelled orders will appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Date</th>
                <th className="text-right px-4 py-3 font-bold">Total Orders</th>
                <th className="text-right px-4 py-3 font-bold">QR Orders</th>
                <th className="text-right px-4 py-3 font-bold">POS Orders</th>
                <th className="text-right px-4 py-3 font-bold">Completed</th>
                <th className="text-right px-4 py-3 font-bold">Cancelled</th>
                {data.financialAccess && <th className="text-right px-4 py-3 font-bold">Revenue</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5D5]">
              {data.dailyCounts.map((d) => (
                <tr key={String(d.day)} className="hover:bg-[#F6EFE4]">
                  <td className="px-4 py-3 font-mono font-bold text-[#2B1710]">{String(d.day)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">{Number(d.orders || 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(d.qr_orders || 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(d.pos_orders || 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A36A]">{Number(d.completed || 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC4545]">{Number(d.cancelled || 0)}</td>
                  {data.financialAccess && (
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#2B1710]">
                      {formatMoneyOrMasked(d.revenue_paise as number | null)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
