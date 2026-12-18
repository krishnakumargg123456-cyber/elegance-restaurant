import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  FileText,
  IndianRupee,
  Plus,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import { AdminModal, StatusBadge, exportCsvFile, type AdminOverviewPayload } from './adminTypes';

interface SubscriptionRow {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_status: string;
  plan_code: string;
  plan_name: string;
  status: string;
  billing_cycle: 'MONTHLY' | 'ANNUAL';
  auto_renew: number;
  monthly_price_paise: number;
  annual_price_paise: number;
  renews_at: string | null;
  trial_ends_at: string | null;
  owner_name: string | null;
  owner_email: string | null;
}

interface TransactionRow {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  owner_name: string | null;
  owner_email: string | null;
  plan_code: string | null;
  amount_paise: number;
  payment_method: string;
  payment_provider: string;
  status: string;
  invoice_number: string;
  gateway_reference: string | null;
  notes: string | null;
  created_at: string;
}

interface TransactionSummary {
  monthly_revenue_paise: number;
  annual_revenue_paise: number;
  outstanding_paise: number;
  failed_paise: number;
  refunded_paise: number;
}

export function AdminSubscriptionsAndRevenueTab({
  mode,
  overview,
  onToast,
  onReloadOverview,
}: {
  mode: 'subscriptions' | 'revenue';
  overview: AdminOverviewPayload;
  onToast: (msg: string, isError?: boolean) => void;
  onReloadOverview: () => Promise<void>;
}) {
  const [plans, setPlans] = useState(overview.plans);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [txSummary, setTxSummary] = useState<TransactionSummary>({
    monthly_revenue_paise: 0,
    annual_revenue_paise: 0,
    outstanding_paise: 0,
    failed_paise: 0,
    refunded_paise: 0,
  });

  // Modals
  const [editingPlan, setEditingPlan] = useState<AdminOverviewPayload['plans'][number] | null>(null);
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    monthlyRupees: 0,
    annualRupees: 0,
    trialDays: 14,
    maxBranches: 1,
    maxStaff: 10,
    storageLimitMb: 1024,
    orderLimitMonthly: 5000,
    isActive: true,
    featuresText: '',
  });

  const [editingSub, setEditingSub] = useState<SubscriptionRow | null>(null);
  const [subForm, setSubForm] = useState({
    planCode: '',
    status: 'TRIAL' as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'ANNUAL',
    extendDays: '',
    autoRenew: true,
    verifiedPaymentRef: '',
    reason: '',
  });

  const [recordTxOpen, setRecordTxOpen] = useState(false);
  const [txForm, setTxForm] = useState({
    restaurantId: overview.restaurants[0]?.id || '',
    amountRupees: 2999,
    paymentMethod: 'RAZORPAY' as 'RAZORPAY' | 'CASHFREE' | 'UPI' | 'CARD' | 'BANK_TRANSFER',
    paymentProvider: 'RAZORPAY',
    status: 'SUCCESSFUL' as 'SUCCESSFUL' | 'PENDING' | 'FAILED',
    gatewayReference: '',
    notes: '',
  });
  const [invoiceTx, setInvoiceTx] = useState<TransactionRow | null>(null);
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [subStatusFilter, setSubStatusFilter] = useState('ALL');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      if (mode === 'subscriptions') {
        const res = await apiRequest<{ plans: AdminOverviewPayload['plans']; subscriptions: SubscriptionRow[] }>(
          '/api/admin/subscriptions'
        );
        setPlans(res.plans);
        setSubscriptions(res.subscriptions);
      } else {
        const res = await apiRequest<{ transactions: TransactionRow[]; summary: TransactionSummary }>(
          '/api/admin/transactions'
        );
        setTransactions(res.transactions);
        setTxSummary(res.summary);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load billing telemetry', true);
    }
  }, [mode, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openPlanModal(p: AdminOverviewPayload['plans'][number]) {
    let parsedFeatures: string[] = [];
    try {
      parsedFeatures = JSON.parse(p.features_json || '[]');
    } catch {
      parsedFeatures = [];
    }
    setEditingPlan(p);
    setPlanForm({
      name: p.name,
      description: p.description || '',
      monthlyRupees: Math.round(p.monthly_price_paise / 100),
      annualRupees: Math.round((p.annual_price_paise || p.monthly_price_paise * 10) / 100),
      trialDays: p.trial_days ?? 14,
      maxBranches: p.max_branches,
      maxStaff: p.max_staff,
      storageLimitMb: p.storage_limit_mb ?? 1024,
      orderLimitMonthly: p.order_limit_monthly ?? 5000,
      isActive: p.is_active !== 0,
      featuresText: parsedFeatures.join('\n'),
    });
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/plans/${editingPlan.code}`, {
        method: 'PATCH',
        body: {
          name: planForm.name,
          description: planForm.description,
          monthlyPricePaise: Math.round(planForm.monthlyRupees * 100),
          annualPricePaise: Math.round(planForm.annualRupees * 100),
          trialDays: Number(planForm.trialDays),
          maxBranches: Number(planForm.maxBranches),
          maxStaff: Number(planForm.maxStaff),
          storageLimitMb: Number(planForm.storageLimitMb),
          orderLimitMonthly: Number(planForm.orderLimitMonthly),
          isActive: planForm.isActive,
          features: planForm.featuresText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      setEditingPlan(null);
      await Promise.all([loadData(), onReloadOverview()]);
      onToast(`Plan ${planForm.name} updated.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update plan', true);
    } finally {
      setBusy(false);
    }
  }

  function openSubModal(sub: SubscriptionRow) {
    setEditingSub(sub);
    setSubForm({
      planCode: sub.plan_code,
      status: (['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED'].includes(sub.status)
        ? sub.status
        : 'TRIAL') as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED',
      billingCycle: sub.billing_cycle || 'MONTHLY',
      extendDays: '',
      autoRenew: Boolean(sub.auto_renew),
      verifiedPaymentRef: '',
      reason: '',
    });
  }

  async function saveSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSub) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/subscriptions/${editingSub.id}`, {
        method: 'PATCH',
        body: {
          planCode: subForm.planCode,
          status: subForm.status,
          billingCycle: subForm.billingCycle,
          extendDays: subForm.extendDays ? Number(subForm.extendDays) : undefined,
          autoRenew: subForm.autoRenew,
          verifiedPaymentRef: subForm.verifiedPaymentRef.trim() || undefined,
          reason: subForm.reason.trim() || undefined,
        },
      });
      setEditingSub(null);
      await Promise.all([loadData(), onReloadOverview()]);
      onToast(`Subscription for ${editingSub.restaurant_name} updated.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Subscription update rejected', true);
    } finally {
      setBusy(false);
    }
  }

  async function submitTransaction(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ id: string; invoiceNumber: string }>('/api/admin/transactions', {
        method: 'POST',
        body: {
          restaurantId: txForm.restaurantId,
          amountPaise: Math.round(txForm.amountRupees * 100),
          paymentMethod: txForm.paymentMethod,
          paymentProvider: txForm.paymentProvider,
          status: txForm.status,
          gatewayReference: txForm.gatewayReference,
          notes: txForm.notes || undefined,
        },
      });
      setRecordTxOpen(false);
      setTxForm((prev) => ({ ...prev, gatewayReference: '', notes: '' }));
      await Promise.all([loadData(), onReloadOverview()]);
      onToast(`SaaS billing transaction ${res.invoiceNumber} recorded.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not record transaction', true);
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'subscriptions') {
    const filteredSubs = subscriptions.filter((s) => subStatusFilter === 'ALL' || s.status === subStatusFilter);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#F6EFE4]">Subscriptions & SaaS Plans</h1>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Configure recurring SaaS tiers, limits, trial extensions, and payment-verified subscription activation.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-xs text-[#D8C7B4]">Active Paid Subscriptions</div>
            <div className="text-2xl font-extrabold font-mono text-[#22C55E] mt-1">
              {overview.kpis.activeSubscriptions}
            </div>
          </div>
          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-xs text-[#D8C7B4]">In Trial Window</div>
            <div className="text-2xl font-extrabold font-mono text-[#F59E0B] mt-1">
              {overview.kpis.trialSubscriptions}
            </div>
          </div>
          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-xs text-[#D8C7B4]">Platform MRR</div>
            <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1">
              {formatPaise(overview.kpis.mrrPaise)}
            </div>
          </div>
          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-xs text-[#D8C7B4]">Past Due / Cancelled</div>
            <div className="text-2xl font-extrabold font-mono text-[#EF4444] mt-1">
              {overview.kpis.expiredSubscriptions}
            </div>
          </div>
        </div>

        {/* Configurable Plans Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-[#F6EFE4]">Configurable SaaS Tiers</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((p) => {
              let features: string[] = [];
              try {
                features = JSON.parse(p.features_json || '[]');
              } catch {
                features = [];
              }
              return (
                <div
                  key={p.code}
                  className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono text-[#E6B15C] font-bold">{p.code}</span>
                        <h3 className="text-base font-bold text-[#F6EFE4]">{p.name}</h3>
                      </div>
                      <StatusBadge value={p.is_active !== 0 ? 'ACTIVE' : 'INACTIVE'} />
                    </div>
                    {p.description && <p className="text-xs text-[#D8C7B4]">{p.description}</p>}
                    <div className="flex items-baseline gap-3">
                      <span className="text-xl font-extrabold font-mono text-[#F6EFE4]">
                        {formatPaise(p.monthly_price_paise)}
                        <span className="text-[11px] font-normal text-[#D8C7B4]">/mo</span>
                      </span>
                      <span className="text-xs font-mono text-[#D8C7B4]">
                        ({formatPaise(p.annual_price_paise || p.monthly_price_paise * 10)}/yr)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#D8C7B4] bg-[#1C0E09] p-3 rounded-xl border border-[#4E2F23]">
                      <div>Branches: <strong className="text-[#F6EFE4]">{p.max_branches}</strong></div>
                      <div>Staff: <strong className="text-[#F6EFE4]">{p.max_staff}</strong></div>
                      <div>Trial: <strong className="text-[#F6EFE4]">{p.trial_days ?? 14}d</strong></div>
                      <div>Orders/mo: <strong className="text-[#F6EFE4]">{p.order_limit_monthly ?? 'Unlimited'}</strong></div>
                    </div>
                    {features.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-[#D8C7B4]">
                        {features.slice(0, 4).map((f) => (
                          <li key={f} className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3 h-3 text-[#22C55E] shrink-0" />
                            <span className="truncate">{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPlanModal(p)}
                    className="w-full py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] hover:border-[#E6B15C] text-xs font-bold text-[#F6EFE4] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Configure Plan & Limits
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Restaurant Subscription Lifecycle Table */}
        <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
          <div className="p-5 border-b border-[#4E2F23] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#F6EFE4]">Restaurant Subscriptions ({filteredSubs.length})</h2>
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'ACTIVE', 'TRIAL', 'PAST_DUE', 'CANCELLED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    subStatusFilter === st ? 'bg-[#B4532A] text-white' : 'bg-[#1C0E09] text-[#D8C7B4]'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Restaurant</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Plan & Cycle</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Renewal / Trial End</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4E2F23]">
                {filteredSubs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#D8C7B4]">
                      No subscriptions match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredSubs.map((s) => (
                    <tr key={s.id} className="hover:bg-[#1C0E09]/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#F6EFE4]">{s.restaurant_name}</div>
                        <div className="text-[11px] font-mono text-[#D8C7B4]">{s.restaurant_slug}</div>
                      </td>
                      <td className="px-4 py-3 text-[#D8C7B4]">
                        <div>{s.owner_name || 'Unassigned'}</div>
                        <div className="text-[11px]">{s.owner_email || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-[#E6B15C]">{s.plan_name}</span>
                        <div className="text-[11px] text-[#D8C7B4]">{s.billing_cycle}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={s.status} />
                      </td>
                      <td className="px-4 py-3 text-[#D8C7B4] font-mono text-[11px]">
                        {s.status === 'TRIAL' ? s.trial_ends_at || '—' : s.renews_at || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openSubModal(s)}
                          className="px-3 py-1.5 rounded-lg bg-[#B4532A]/20 border border-[#E6B15C]/40 text-[#F4D08A] hover:text-white font-semibold cursor-pointer"
                        >
                          Manage Plan
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Edit Plan Modal */}
        {editingPlan && (
          <AdminModal title={`Configure Plan: ${editingPlan.code}`} onClose={() => setEditingPlan(null)}>
            <form onSubmit={savePlan} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Plan Name</label>
                  <input
                    type="text"
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Trial Days</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={planForm.trialDays}
                    onChange={(e) => setPlanForm({ ...planForm, trialDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Monthly Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.monthlyRupees}
                    onChange={(e) => setPlanForm({ ...planForm, monthlyRupees: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Annual Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.annualRupees}
                    onChange={(e) => setPlanForm({ ...planForm, annualRupees: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Max Branches</label>
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxBranches}
                    onChange={(e) => setPlanForm({ ...planForm, maxBranches: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Max Staff</label>
                  <input
                    type="number"
                    min={1}
                    value={planForm.maxStaff}
                    onChange={(e) => setPlanForm({ ...planForm, maxStaff: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Storage Limit (MB)</label>
                  <input
                    type="number"
                    min={128}
                    value={planForm.storageLimitMb}
                    onChange={(e) => setPlanForm({ ...planForm, storageLimitMb: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Monthly Order Cap</label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.orderLimitMonthly}
                    onChange={(e) => setPlanForm({ ...planForm, orderLimitMonthly: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Plan Description</label>
                <input
                  type="text"
                  value={planForm.description}
                  onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Feature Inclusions (one per line)</label>
                <textarea
                  rows={4}
                  value={planForm.featuresText}
                  onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#F6EFE4]">
                <input
                  type="checkbox"
                  checked={planForm.isActive}
                  onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
                />
                Plan is publicly available for assignment
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Plan Config'}
                </button>
              </div>
            </form>
          </AdminModal>
        )}

        {/* Manage Restaurant Subscription Modal */}
        {editingSub && (
          <AdminModal
            title={`Manage Subscription: ${editingSub.restaurant_name}`}
            subtitle="Activating a non-active subscription requires a verified payment reference or recorded successful billing transaction."
            onClose={() => setEditingSub(null)}
          >
            <form onSubmit={saveSubscription} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Subscription Plan</label>
                  <select
                    value={subForm.planCode}
                    onChange={(e) => setSubForm({ ...subForm, planCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                  >
                    {plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} ({formatPaise(p.monthly_price_paise)}/mo)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Status</label>
                  <select
                    value={subForm.status}
                    onChange={(e) => setSubForm({ ...subForm, status: e.target.value as typeof subForm.status })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                  >
                    <option value="TRIAL">TRIAL</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PAST_DUE">PAST_DUE</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Billing Cycle</label>
                  <select
                    value={subForm.billingCycle}
                    onChange={(e) => setSubForm({ ...subForm, billingCycle: e.target.value as 'MONTHLY' | 'ANNUAL' })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="ANNUAL">ANNUAL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Extend Validity (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    placeholder="e.g. 30"
                    value={subForm.extendDays}
                    onChange={(e) => setSubForm({ ...subForm, extendDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
              </div>
              {subForm.status === 'ACTIVE' && editingSub.status !== 'ACTIVE' && (
                <div>
                  <label className="block text-[11px] text-[#E6B15C] font-semibold mb-1">
                    Verified Gateway Payment Reference (required if no successful billing record exists yet)
                  </label>
                  <input
                    type="text"
                    value={subForm.verifiedPaymentRef}
                    onChange={(e) => setSubForm({ ...subForm, verifiedPaymentRef: e.target.value })}
                    placeholder="e.g. pay_RzpVerified99182"
                    className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#E6B15C]/40 text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Audit Reason</label>
                <input
                  type="text"
                  value={subForm.reason}
                  onChange={(e) => setSubForm({ ...subForm, reason: e.target.value })}
                  placeholder="Optional billing or upgrade note"
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#F6EFE4]">
                <input
                  type="checkbox"
                  checked={subForm.autoRenew}
                  onChange={(e) => setSubForm({ ...subForm, autoRenew: e.target.checked })}
                />
                Auto-renew subscription on expiry
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSub(null)}
                  className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Updating...' : 'Apply Subscription Update'}
                </button>
              </div>
            </form>
          </AdminModal>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE: REVENUE & PLATFORM SaaS TRANSACTIONS
  // =========================================================================
  const filteredTx = transactions.filter((t) => txStatusFilter === 'ALL' || t.status === txStatusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Platform SaaS Revenue & Billing Ledger</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Tracks SANJU subscription billing invoices only. Restaurant diner GMV stays strictly separate in Analytics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportCsvFile(
                'sanju-platform-transactions.csv',
                ['Invoice', 'Restaurant', 'Plan', 'Amount (INR)', 'Method', 'Status', 'Gateway Ref', 'Created At'],
                filteredTx.map((t) => [
                  t.invoice_number,
                  t.restaurant_name,
                  t.plan_code || '',
                  (t.amount_paise / 100).toFixed(2),
                  t.payment_method,
                  t.status,
                  t.gateway_reference || '',
                  t.created_at,
                ])
              )
            }
            className="px-3.5 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] cursor-pointer"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setRecordTxOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Record SaaS Payment
          </button>
        </div>
      </div>

      {/* Revenue KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: '30-Day SaaS Revenue', value: formatPaise(txSummary.monthly_revenue_paise), color: 'text-[#22C55E]' },
          { label: 'Annual Collected', value: formatPaise(txSummary.annual_revenue_paise), color: 'text-[#E6B15C]' },
          { label: 'Pending Invoices', value: formatPaise(txSummary.outstanding_paise), color: 'text-[#F59E0B]' },
          { label: 'Failed Charges', value: formatPaise(txSummary.failed_paise), color: 'text-[#EF4444]' },
          { label: 'Refunded Billing', value: formatPaise(txSummary.refunded_paise), color: 'text-[#D8C7B4]' },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
            <div className="text-[11px] text-[#D8C7B4] flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-[#E6B15C]" /> {card.label}
            </div>
            <div className={`text-xl font-extrabold font-mono mt-1.5 ${card.color}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="p-5 border-b border-[#4E2F23] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#E6B15C]" /> Subscription Transactions ({filteredTx.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'SUCCESSFUL', 'PENDING', 'FAILED', 'REFUNDED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTxStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  txStatusFilter === st ? 'bg-[#B4532A] text-white' : 'bg-[#1C0E09] text-[#D8C7B4]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Restaurant & Owner</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Method & Reference</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold text-right">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E2F23]">
              {filteredTx.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#D8C7B4]">
                    No platform subscription billing transactions recorded yet. Record a verified payment when onboarding a paid tenant.
                  </td>
                </tr>
              ) : (
                filteredTx.map((t) => (
                  <tr key={t.id} className="hover:bg-[#1C0E09]/60">
                    <td className="px-4 py-3 font-mono font-bold text-[#F6EFE4]">{t.invoice_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#F6EFE4]">{t.restaurant_name}</div>
                      <div className="text-[11px] text-[#D8C7B4]">{t.owner_name || t.owner_email || '—'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#E6B15C]">{formatPaise(t.amount_paise)}</td>
                    <td className="px-4 py-3">
                      <div className="text-[#F6EFE4]">{t.payment_method}</div>
                      <div className="text-[11px] font-mono text-[#D8C7B4]">{t.gateway_reference || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#D8C7B4]">{t.created_at}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInvoiceTx(t)}
                        className="px-2.5 py-1 rounded-lg bg-[#1C0E09] border border-[#4E2F23] hover:border-[#E6B15C] text-[#F4D08A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Transaction Modal */}
      {recordTxOpen && (
        <AdminModal
          title="Record Verified SaaS Subscription Payment"
          subtitle="Records platform subscription billing and activates the tenant subscription if marked SUCCESSFUL."
          onClose={() => setRecordTxOpen(false)}
        >
          <form onSubmit={submitTransaction} className="space-y-4">
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Restaurant Tenant</label>
              <select
                required
                value={txForm.restaurantId}
                onChange={(e) => setTxForm({ ...txForm, restaurantId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              >
                {overview.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.plan_code || 'TRIAL'})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Amount (₹)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={txForm.amountRupees}
                  onChange={(e) => setTxForm({ ...txForm, amountRupees: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Payment Method</label>
                <select
                  value={txForm.paymentMethod}
                  onChange={(e) => setTxForm({ ...txForm, paymentMethod: e.target.value as typeof txForm.paymentMethod })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="RAZORPAY">RAZORPAY</option>
                  <option value="CASHFREE">CASHFREE</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">CARD</option>
                  <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Payment Status</label>
                <select
                  value={txForm.status}
                  onChange={(e) => setTxForm({ ...txForm, status: e.target.value as typeof txForm.status })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="SUCCESSFUL">SUCCESSFUL</option>
                  <option value="PENDING">PENDING</option>
                  <option value="FAILED">FAILED</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Gateway Transaction Reference</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={txForm.gatewayReference}
                  onChange={(e) => setTxForm({ ...txForm, gatewayReference: e.target.value })}
                  placeholder="e.g. pay_Q89xK12mN"
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Billing Notes</label>
              <input
                type="text"
                value={txForm.notes}
                onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
                placeholder="Annual / Monthly subscription settlement"
                className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRecordTxOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Printable Invoice Modal */}
      {invoiceTx && (
        <AdminModal title={`SaaS Tax Invoice — ${invoiceTx.invoice_number}`} onClose={() => setInvoiceTx(null)}>
          <div className="space-y-4 text-xs">
            <div className="p-5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] space-y-4">
              <div className="flex justify-between items-start border-b border-[#4E2F23] pb-4">
                <div>
                  <div className="text-base font-extrabold text-[#E6B15C]">SANJU PLATFORM</div>
                  <div className="text-[11px] text-[#D8C7B4]">Smart Restaurant Management SaaS</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-[#F6EFE4]">{invoiceTx.invoice_number}</div>
                  <div className="text-[11px] text-[#D8C7B4]">{invoiceTx.created_at}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-[11px] text-[#D8C7B4]">Billed Tenant</div>
                  <div className="font-bold text-[#F6EFE4] mt-0.5">{invoiceTx.restaurant_name}</div>
                  <div className="text-[#D8C7B4]">{invoiceTx.owner_name || invoiceTx.owner_email || '—'}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[#D8C7B4]">Payment Status</div>
                  <div className="mt-1">
                    <StatusBadge value={invoiceTx.status} />
                  </div>
                </div>
              </div>
              <div className="border-t border-[#4E2F23] pt-3 flex justify-between items-center">
                <span className="text-[#D8C7B4]">
                  SANJU {invoiceTx.plan_code || 'SaaS'} Subscription ({invoiceTx.payment_method})
                </span>
                <span className="text-lg font-extrabold font-mono text-[#F6EFE4]">
                  {formatPaise(invoiceTx.amount_paise)}
                </span>
              </div>
              {invoiceTx.gateway_reference && (
                <div className="text-[11px] font-mono text-[#D8C7B4]">
                  Gateway Ref: {invoiceTx.gateway_reference}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setInvoiceTx(null)}
                className="px-4 py-2 rounded-xl border border-[#4E2F23] text-[#D8C7B4] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
