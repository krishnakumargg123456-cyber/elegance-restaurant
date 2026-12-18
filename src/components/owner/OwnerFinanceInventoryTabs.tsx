import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  Download,
  ExternalLink,
  Package,
  Plus,
  Receipt,
  ShieldAlert,
  Truck,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise, type BillRecord, type MenuItem } from '../../types/sanju';
import {
  ConfirmDialog,
  OwnerEmptyState,
  OwnerStatusBadge,
  type OwnerBranch,
  type OwnerTable,
} from './ownerTypes';

export function OwnerPosModule({
  restaurantId,
  tables,
  mfaEnabled,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  tables: OwnerTable[];
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (p: string) => void;
}) {
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [reconciliation, setReconciliation] = useState<
    Array<{ method: string; tx_count: number; collected_paise: number; refunded_paise: number }>
  >([]);
  const [genTableId, setGenTableId] = useState(tables[0]?.id || '');
  const [refundTarget, setRefundTarget] = useState<{ billId: string; paymentId: string; maxPaise: number; invoice: string } | null>(null);

  const loadPos = () => {
    if (!mfaEnabled) return;
    apiRequest<{ bills: BillRecord[]; reconciliation: typeof reconciliation }>(`/api/ops/${restaurantId}/pos/bills`)
      .then((res) => {
        setBills(res.bills);
        setReconciliation(res.reconciliation);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPos();
  }, [restaurantId, mfaEnabled]);

  useEffect(() => {
    if (!genTableId && tables[0]) setGenTableId(tables[0].id);
  }, [tables, genTableId]);

  if (!mfaEnabled) {
    return (
      <OwnerEmptyState
        icon={<ShieldAlert className="w-5 h-5 text-[#F59E0B]" />}
        title="Enable TOTP MFA to Access POS & Billing"
        description="SANJU enforces multi-factor authentication for POS bill settlement, cash reconciliation, and refunds."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">POS Terminal & Daily Reconciliation</h2>
          <p className="text-xs text-[#6B4E42]">Generate GST bills, settle CASH/UPI/CARD payments, and issue audited refunds.</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateRoute(`/pos?restaurantId=${restaurantId}`)}
          className="px-4 py-2 rounded-xl bg-[#2B1710] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#E6B15C]" /> Open Full-Screen POS Terminal
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {['CASH', 'UPI', 'CARD'].map((method) => {
          const rec = reconciliation.find((r) => r.method === method);
          return (
            <div key={method} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5">
              <div className="text-xs font-semibold text-[#6B4E42]">{method} Collections</div>
              <div className="text-2xl font-extrabold font-mono text-[#2B1710] mt-1">
                {formatPaise(rec?.collected_paise || 0)}
              </div>
              <div className="text-[11px] text-[#6B4E42] mt-1 font-mono">
                {rec?.tx_count || 0} tx · Refunded: {formatPaise(rec?.refunded_paise || 0)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#2B1710]">Active & Settled Invoices ({bills.length})</h3>
          <div className="flex items-center gap-2">
            <select value={genTableId} onChange={(e) => setGenTableId(e.target.value)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
              {tables.map((t) => (
                <option key={t.id} value={t.id}>Table {t.code}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                onRunAction(async () => {
                  await apiRequest(`/api/ops/${restaurantId}/pos/bills/generate`, {
                    method: 'POST',
                    body: { tableId: genTableId },
                  });
                  loadPos();
                }, 'Invoice generated for active table orders.')
              }
              className="px-3.5 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
            >
              Generate Bill
            </button>
          </div>
        </div>

        {bills.length === 0 ? (
          <OwnerEmptyState
            icon={<Receipt className="w-5 h-5" />}
            title="No POS bills generated yet"
            description="Select an occupied table with active orders and click Generate Bill."
          />
        ) : (
          <div className="space-y-3">
            {bills.map((b) => {
              const remaining = Math.max(0, b.total_paise - b.paid_paise);
              const firstVerifiedPay = (b.payments || []).find((p) => p.amount_paise > p.refunded_paise);
              return (
                <div key={b.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-sm text-[#2B1710]">{b.invoice_number}</span>
                      <span className="font-mono text-xs text-[#B4532A] font-bold">Table {b.table_code || '—'}</span>
                      <OwnerStatusBadge status={b.status} />
                    </div>
                    <div className="text-xs text-[#6B4E42] font-mono mt-1">
                      Total: {formatPaise(b.total_paise)} (GST {formatPaise(b.cgst_paise + b.sgst_paise)}) · Paid: {formatPaise(b.paid_paise)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {remaining > 0 &&
                      (['CASH', 'UPI', 'CARD'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/ops/${restaurantId}/pos/bills/${b.id}/pay`, {
                                method: 'POST',
                                body: { method: m, amountPaise: remaining },
                              });
                              loadPos();
                            }, `Paid ${formatPaise(remaining)} via ${m}.`)
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Pay {m}
                        </button>
                      ))}
                    {firstVerifiedPay && (
                      <button
                        type="button"
                        onClick={() =>
                          setRefundTarget({
                            billId: b.id,
                            paymentId: firstVerifiedPay.id,
                            maxPaise: firstVerifiedPay.amount_paise - firstVerifiedPay.refunded_paise,
                            invoice: b.invoice_number,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] text-[11px] font-bold cursor-pointer"
                      >
                        Refund
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Refund Invoice ${refundTarget?.invoice || ''}?`}
        description={`This refunds ${formatPaise(refundTarget?.maxPaise || 0)} and creates a permanent refund audit entry.`}
        requireReason
        reasonPlaceholder="Refund reason (required)"
        confirmLabel="Issue Full Refund"
        onConfirm={async (reason) => {
          if (!refundTarget) return;
          await onRunAction(async () => {
            await apiRequest(`/api/ops/${restaurantId}/pos/bills/${refundTarget.billId}/refund`, {
              method: 'POST',
              body: { paymentId: refundTarget.paymentId, amountPaise: refundTarget.maxPaise, reason },
            });
            loadPos();
          }, 'Refund processed.');
        }}
      />
    </div>
  );
}

export function OwnerTransactionsModule({
  restaurantId,
  mfaEnabled,
}: {
  restaurantId: string;
  mfaEnabled: boolean;
}) {
  const [subTab, setSubTab] = useState<'orders' | 'platform'>('orders');
  const [payments, setPayments] = useState<
    Array<{
      id: string;
      invoice_number: string;
      table_code: string;
      method: string;
      status: string;
      amount_paise: number;
      tip_paise: number;
      refunded_paise: number;
      created_at: string;
    }>
  >([]);
  const [subInvoices, setSubInvoices] = useState<
    Array<{ id: string; plan_name: string | null; amount_paise: number; status: string; payment_method: string | null; created_at: string }>
  >([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!mfaEnabled) return;
    apiRequest<{ payments: typeof payments; subscriptionInvoices: typeof subInvoices }>(`/api/owner/${restaurantId}/transactions`)
      .then((res) => {
        setPayments(res.payments);
        setSubInvoices(res.subscriptionInvoices);
      })
      .catch(() => {});
  }, [restaurantId, mfaEnabled]);

  if (!mfaEnabled) {
    return (
      <OwnerEmptyState
        icon={<ShieldAlert className="w-5 h-5 text-[#F59E0B]" />}
        title="Enable TOTP MFA to View Financial Transactions"
        description="Payment settlement logs and tax invoices are MFA-protected."
      />
    );
  }

  const exportTxCsv = () => {
    const header = ['Payment ID', 'Invoice', 'Table', 'Method', 'Amount (INR)', 'Refunded (INR)', 'Status', 'Timestamp'];
    const lines = [
      header.join(','),
      ...payments.map((p) =>
        [p.id, p.invoice_number, p.table_code, p.method, (p.amount_paise / 100).toFixed(2), (p.refunded_paise / 100).toFixed(2), p.status, p.created_at].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanju-transactions-${restaurantId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'orders' ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
            }`}
          >
            Customer Order Payments ({payments.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('platform')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'platform' ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
            }`}
          >
            SANJU Subscription Invoices ({subInvoices.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter invoice or ID..."
            className="px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs"
          />
          <button
            type="button"
            onClick={exportTxCsv}
            className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {subTab === 'orders' ? (
        payments.length === 0 ? (
          <OwnerEmptyState icon={<CreditCard className="w-5 h-5" />} title="No customer payments recorded" description="Settled QR & POS bill payments appear here." />
        ) : (
          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42] font-semibold">
                  <tr>
                    <th className="px-5 py-3.5">Invoice #</th>
                    <th className="px-4 py-3.5">Table</th>
                    <th className="px-4 py-3.5">Method</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-4 py-3.5 text-right">Refunded</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE5D5]">
                  {payments
                    .filter((p) => !search || p.invoice_number.toLowerCase().includes(search.toLowerCase()) || p.id.toLowerCase().includes(search.toLowerCase()))
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-[#F6EFE4]">
                        <td className="px-5 py-3.5 font-mono font-bold text-[#2B1710]">{p.invoice_number}</td>
                        <td className="px-4 py-3.5 font-mono text-[#B4532A]">{p.table_code}</td>
                        <td className="px-4 py-3.5 font-semibold">{p.method}</td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#2B1710]">{formatPaise(p.amount_paise)}</td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#DC2626]">{formatPaise(p.refunded_paise)}</td>
                        <td className="px-4 py-3.5"><OwnerStatusBadge status={p.status} /></td>
                        <td className="px-5 py-3.5 text-right font-mono text-[#6B4E42]">{new Date(p.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : subInvoices.length === 0 ? (
        <OwnerEmptyState icon={<Receipt className="w-5 h-5" />} title="No SANJU subscription invoices yet" description="Platform SaaS billing statements appear here once charged." />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-2.5">
          {subInvoices.map((inv) => (
            <div key={inv.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-[#2B1710]">{inv.plan_name || 'SANJU SaaS Subscription'}</div>
                <div className="text-[11px] font-mono text-[#6B4E42]">{inv.id} · {new Date(inv.created_at).toLocaleDateString()}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold text-[#2B1710]">{formatPaise(inv.amount_paise)}</span>
                <OwnerStatusBadge status={inv.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerExpensesModule({
  restaurantId,
  branches,
  mfaEnabled,
  onRunAction,
}: {
  restaurantId: string;
  branches: OwnerBranch[];
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [expenses, setExpenses] = useState<Array<{ id: string; name: string; category: string; amount_paise: number; expense_date: string; vendor: string | null }>>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<Array<{ id: string; vendor_name: string; total_paise: number; purchase_date: string; approval_status: string; received_status: string }>>([]);
  const [expName, setExpName] = useState('');
  const [expCat, setExpCat] = useState<'RENT' | 'SALARIES' | 'UTILITIES' | 'RAW_MATERIALS' | 'MAINTENANCE' | 'MARKETING' | 'DELIVERY' | 'OTHER'>('RAW_MATERIALS');
  const [expAmt, setExpAmt] = useState(2500);
  const [expVendor, setExpVendor] = useState('');

  const [poVendor, setPoVendor] = useState('');
  const [poSummary, setPoSummary] = useState('');
  const [poAmt, setPoAmt] = useState(5000);

  const loadFinance = () => {
    apiRequest<{ expenses: typeof expenses; purchaseOrders: typeof purchaseOrders }>(`/api/owner/${restaurantId}/finance`)
      .then((res) => {
        setExpenses(res.expenses);
        setPurchaseOrders(res.purchaseOrders);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadFinance();
  }, [restaurantId]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mfaEnabled) return;
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/expenses`, {
                  method: 'POST',
                  body: {
                    branchId: branches[0]?.id,
                    name: expName,
                    category: expCat,
                    amountPaise: Math.round(expAmt * 100),
                    expenseDate: new Date().toISOString().slice(0, 10),
                    vendor: expVendor || undefined,
                  },
                });
                setExpName('');
                setExpVendor('');
                loadFinance();
              }, 'Expense recorded.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#B4532A]" /> Log Operating Expense
            </h3>
            <input type="text" required value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="Expense Title (e.g. Fresh Dairy Supply)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            <div className="grid grid-cols-2 gap-3">
              <select value={expCat} onChange={(e) => setExpCat(e.target.value as typeof expCat)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
                <option value="RAW_MATERIALS">Raw Materials</option>
                <option value="UTILITIES">Utilities</option>
                <option value="RENT">Rent</option>
                <option value="SALARIES">Salaries</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="MARKETING">Marketing</option>
                <option value="OTHER">Other</option>
              </select>
              <input type="number" min={1} required value={expAmt} onChange={(e) => setExpAmt(Number(e.target.value))} placeholder="Amount (₹)" className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <input type="text" value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Vendor Name (optional)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            <button type="submit" disabled={!mfaEnabled} className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
              {mfaEnabled ? 'Record Expense' : 'MFA Required to Record Expense'}
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/purchase-orders`, {
                  method: 'POST',
                  body: {
                    branchId: branches[0]?.id,
                    vendorName: poVendor,
                    itemsSummary: poSummary,
                    totalPaise: Math.round(poAmt * 100),
                    purchaseDate: new Date().toISOString().slice(0, 10),
                  },
                });
                setPoVendor('');
                setPoSummary('');
                loadFinance();
              }, 'Purchase order created.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710]">Create Purchase Order (PO)</h3>
            <input type="text" required value={poVendor} onChange={(e) => setPoVendor(e.target.value)} placeholder="Supplier / Vendor Name" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            <input type="text" required value={poSummary} onChange={(e) => setPoSummary(e.target.value)} placeholder="Items Summary (e.g. 50kg Basmati, 20L Oil)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            <input type="number" min={1} required value={poAmt} onChange={(e) => setPoAmt(Number(e.target.value))} placeholder="PO Total (₹)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
              Issue Purchase Order
            </button>
          </form>
        </div>

        <div className="xl:col-span-7 space-y-5">
          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#2B1710]">Expense Ledger</h3>
              <span className="font-mono text-xs font-bold text-[#DC2626]">
                Total: {formatPaise(expenses.reduce((s, e) => s + e.amount_paise, 0))}
              </span>
            </div>
            {expenses.length === 0 ? (
              <p className="text-xs text-[#6B4E42] py-4">No expenses logged yet.</p>
            ) : (
              <div className="space-y-2">
                {expenses.map((ex) => (
                  <div key={ex.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#2B1710]">{ex.name}</div>
                      <div className="text-[11px] text-[#6B4E42]">{ex.category} · {ex.expense_date}{ex.vendor ? ` · ${ex.vendor}` : ''}</div>
                    </div>
                    <span className="font-mono font-bold text-[#2B1710]">{formatPaise(ex.amount_paise)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#2B1710]">Purchase Orders</h3>
            {purchaseOrders.length === 0 ? (
              <p className="text-xs text-[#6B4E42] py-4">No purchase orders created yet.</p>
            ) : (
              <div className="space-y-2.5">
                {purchaseOrders.map((po) => (
                  <div key={po.id} className="rounded-xl border border-[#E5D9C8] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#2B1710]">{po.vendor_name} · <span className="font-mono">{formatPaise(po.total_paise)}</span></div>
                      <div className="text-[11px] text-[#6B4E42]">{po.purchase_date}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <OwnerStatusBadge status={po.received_status} />
                      {po.received_status !== 'RECEIVED' && (
                        <button
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/owner/${restaurantId}/purchase-orders/${po.id}`, {
                                method: 'PATCH',
                                body: { approvalStatus: 'APPROVED', receivedStatus: 'RECEIVED' },
                              });
                              loadFinance();
                            }, 'Purchase order marked received.')
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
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
      </div>
    </div>
  );
}

export function OwnerInventoryModule({
  restaurantId,
  menuItems,
  onRunAction,
}: {
  restaurantId: string;
  menuItems: MenuItem[];
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [ingredients, setIngredients] = useState<Array<{ id: string; name: string; unit: string; stock_qty: number; reorder_level: number; unit_cost_paise: number }>>([]);
  const [recipes, setRecipes] = useState<Array<{ id: string; dish_name: string; ingredient_name: string; qty_per_serving: number; unit: string }>>([]);

  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingQty, setIngQty] = useState(20);
  const [ingReorder, setIngReorder] = useState(5);

  const [rcpDishId, setRcpDishId] = useState(menuItems[0]?.id || '');
  const [rcpIngId, setRcpIngId] = useState('');
  const [rcpQty, setRcpQty] = useState(0.2);

  const loadInv = () => {
    apiRequest<{ ingredients: typeof ingredients }>(`/api/restaurants/${restaurantId}/inventory`)
      .then((res) => {
        setIngredients(res.ingredients);
        if (!rcpIngId && res.ingredients[0]) setRcpIngId(res.ingredients[0].id);
      })
      .catch(() => {});
    apiRequest<{ recipes: typeof recipes }>(`/api/owner/${restaurantId}/recipes`)
      .then((res) => setRecipes(res.recipes))
      .catch(() => {});
  };

  useEffect(() => {
    loadInv();
  }, [restaurantId]);

  useEffect(() => {
    if (!rcpDishId && menuItems[0]) setRcpDishId(menuItems[0].id);
  }, [menuItems, rcpDishId]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(async () => {
                await apiRequest(`/api/restaurants/${restaurantId}/inventory`, {
                  method: 'POST',
                  body: { name: ingName, unit: ingUnit, stockQty: ingQty, reorderLevel: ingReorder, unitCostPaise: 20000 },
                });
                setIngName('');
                loadInv();
              }, 'Ingredient added.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <Package className="w-4 h-4 text-[#B4532A]" /> Add Stock Ingredient
            </h3>
            <input type="text" required value={ingName} onChange={(e) => setIngName(e.target.value)} placeholder="Ingredient (e.g. Mozzarella)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
            <div className="grid grid-cols-3 gap-2">
              <input type="text" required value={ingUnit} onChange={(e) => setIngUnit(e.target.value)} placeholder="Unit" className="px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
              <input type="number" min={0} step="0.1" value={ingQty} onChange={(e) => setIngQty(Number(e.target.value))} placeholder="Qty" className="px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
              <input type="number" min={0} step="0.1" value={ingReorder} onChange={(e) => setIngReorder(Number(e.target.value))} placeholder="Alert" className="px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">Save Ingredient</button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rcpDishId || !rcpIngId) return;
              const matchedIng = ingredients.find((i) => i.id === rcpIngId);
              onRunAction(async () => {
                await apiRequest(`/api/owner/${restaurantId}/recipes`, {
                  method: 'POST',
                  body: { menuItemId: rcpDishId, ingredientId: rcpIngId, qtyPerServing: rcpQty, unit: matchedIng?.unit || 'kg' },
                });
                loadInv();
              }, 'Recipe ingredient mapped.');
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710]">Map Recipe Ingredient to Dish</h3>
            <select value={rcpDishId} onChange={(e) => setRcpDishId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
              {menuItems.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={rcpIngId} onChange={(e) => setRcpIngId(e.target.value)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                ))}
              </select>
              <input type="number" step="0.05" min="0.01" value={rcpQty} onChange={(e) => setRcpQty(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
              Link Recipe Usage
            </button>
          </form>
        </div>

        <div className="xl:col-span-8 space-y-5">
          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#2B1710]">Current Stock & Low-Stock Thresholds</h3>
            {ingredients.length === 0 ? (
              <OwnerEmptyState icon={<Package className="w-5 h-5" />} title="No ingredients tracked yet" description="Add raw materials to monitor stock levels and prevent dish outages." />
            ) : (
              <div className="space-y-2.5">
                {ingredients.map((ing) => {
                  const isLow = ing.stock_qty <= ing.reorder_level;
                  return (
                    <div key={ing.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#2B1710]">
                          {ing.name}
                          {isLow && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#DC2626]">
                              <AlertTriangle className="w-3.5 h-3.5" /> Low Stock
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6B4E42] font-mono">
                          In Stock: {ing.stock_qty} {ing.unit} · Alert below {ing.reorder_level} {ing.unit}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/restaurants/${restaurantId}/inventory/${ing.id}/adjust`, {
                                method: 'POST',
                                body: { deltaQty: 5, reason: 'Restock batch' },
                              });
                              loadInv();
                            }, `Added +5 ${ing.unit} to ${ing.name}.`)
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#15803D] text-[11px] font-bold cursor-pointer"
                        >
                          +5 {ing.unit}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/restaurants/${restaurantId}/inventory/${ing.id}/adjust`, {
                                method: 'POST',
                                body: { deltaQty: -1, reason: 'Kitchen usage / waste' },
                              });
                              loadInv();
                            }, `Deducted 1 ${ing.unit} from ${ing.name}.`)
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] text-[11px] font-bold cursor-pointer"
                        >
                          -1 {ing.unit}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {recipes.length > 0 && (
            <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-3">
              <h3 className="text-base font-bold text-[#2B1710]">Dish-to-Ingredient Recipe Mappings</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {recipes.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E5D9C8] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#2B1710]">{r.dish_name}</span>{' '}
                      <span className="text-[#6B4E42]">uses {r.qty_per_serving} {r.unit} {r.ingredient_name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(async () => {
                          await apiRequest(`/api/owner/${restaurantId}/recipes/${r.id}`, { method: 'DELETE' });
                          loadInv();
                        }, 'Recipe link removed.')
                      }
                      className="text-[#DC2626] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function OwnerSuppliersModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string; contact_name: string | null; phone: string | null; email: string | null; address: string | null; outstanding_paise: number }>>([]);
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const loadSup = () => {
    apiRequest<{ suppliers: typeof suppliers }>(`/api/owner/${restaurantId}/finance`)
      .then((res) => setSuppliers(res.suppliers))
      .catch(() => {});
  };

  useEffect(() => {
    loadSup();
  }, [restaurantId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(async () => {
            await apiRequest(`/api/owner/${restaurantId}/suppliers`, {
              method: 'POST',
              body: { name, contactName, phone, address },
            });
            setName('');
            setContactName('');
            setPhone('');
            setAddress('');
            loadSup();
          }, 'Supplier added to vendor directory.');
        }}
        className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#B4532A]" /> Add Vendor / Supplier
        </h3>
        <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Supplier Business Name" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contact Person" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (+91 ...)" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
        <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Warehouse / Dispatch Address" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
          Save Supplier
        </button>
      </form>

      <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Registered Restaurant Suppliers ({suppliers.length})</h3>
        {suppliers.length === 0 ? (
          <OwnerEmptyState icon={<Truck className="w-5 h-5" />} title="No suppliers registered" description="Add produce, dairy, beverage, or packaging vendors here." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {suppliers.map((s) => (
              <div key={s.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-4 space-y-1.5 text-xs">
                <div className="font-bold text-sm text-[#2B1710]">{s.name}</div>
                <div className="text-[#44261B]">{s.contact_name || 'Primary Contact'} · <span className="font-mono">{s.phone || '—'}</span></div>
                {s.address && <div className="text-[11px] text-[#6B4E42]">{s.address}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
