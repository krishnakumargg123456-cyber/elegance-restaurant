import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Download,
  Flag,
  MessageSquareReply,
  Printer,
  Star,
  Tag,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import {
  OwnerEmptyState,
  OwnerModal,
  OwnerStatusBadge,
  type OwnerBranch,
  type OwnerDateRange,
} from './ownerTypes';

export function OwnerCustomersModule({ restaurantId }: { restaurantId: string }) {
  const [customers, setCustomers] = useState<
    Array<{
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      total_orders: number;
      total_spend_paise: number;
      last_order_at: string;
      loyalty_points: number;
      loyalty_tier: string;
    }>
  >([]);
  const [segment, setSegment] = useState<'ALL' | 'VIP' | 'NEW' | 'REPEAT'>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<(typeof customers)[number] | null>(null);

  useEffect(() => {
    apiRequest<{ customers: typeof customers }>(`/api/owner/${restaurantId}/customers`)
      .then((res) => setCustomers(res.customers))
      .catch(() => {});
  }, [restaurantId]);

  const filtered = customers.filter((c) => {
    if (segment === 'VIP' && c.total_spend_paise < 250000) return false;
    if (segment === 'NEW' && c.total_orders > 1) return false;
    if (segment === 'REPEAT' && c.total_orders < 2) return false;
    if (
      search &&
      !c.name.toLowerCase().includes(search.toLowerCase()) &&
      !(c.phone || '').includes(search)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'VIP', 'REPEAT', 'NEW'] as const).map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => setSegment(seg)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                segment === seg ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
              }`}
            >
              {seg === 'ALL' ? `All Guests (${customers.length})` : seg === 'VIP' ? 'VIP Spenders' : seg === 'REPEAT' ? 'Repeat Guests' : 'First-Time Guests'}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name or phone..."
          className="px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs w-64"
        />
      </div>

      {filtered.length === 0 ? (
        <OwnerEmptyState
          icon={<Users className="w-5 h-5" />}
          title="No guest profiles found"
          description="Customers appear automatically after ordering via table QR or POS."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42] font-semibold">
                <tr>
                  <th className="px-5 py-3.5">Guest Name</th>
                  <th className="px-4 py-3.5">Phone</th>
                  <th className="px-4 py-3.5 text-right">Orders</th>
                  <th className="px-4 py-3.5 text-right">Total Spend</th>
                  <th className="px-4 py-3.5">Loyalty Tier</th>
                  <th className="px-5 py-3.5 text-right">Last Visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5D5]">
                {filtered.map((c) => (
                  <tr key={c.id} onClick={() => setSelected(c)} className="hover:bg-[#F6EFE4] cursor-pointer">
                    <td className="px-5 py-3.5 font-bold text-[#2B1710]">{c.name}</td>
                    <td className="px-4 py-3.5 font-mono text-[#44261B]">{c.phone || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-[#B4532A]">{c.total_orders}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-[#2B1710]">{formatPaise(c.total_spend_paise)}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] font-bold text-[#E6B15C]">{c.loyalty_tier} ({c.loyalty_points} pts)</td>
                    <td className="px-5 py-3.5 text-right font-mono text-[#6B4E42]">{new Date(c.last_order_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <OwnerModal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name || 'Guest Details'}>
        {selected && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">Phone Number</span>
              <span className="font-mono font-bold">{selected.phone || 'Not provided'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">Lifetime Orders</span>
              <span className="font-mono font-bold">{selected.total_orders}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#EFE5D5]">
              <span className="text-[#6B4E42]">Lifetime Spend</span>
              <span className="font-mono font-bold text-[#16A34A]">{formatPaise(selected.total_spend_paise)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#6B4E42]">Loyalty Balance</span>
              <span className="font-mono font-bold text-[#B4532A]">{selected.loyalty_points} pts ({selected.loyalty_tier})</span>
            </div>
          </div>
        )}
      </OwnerModal>
    </div>
  );
}

export function OwnerReviewsModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [reviews, setReviews] = useState<
    Array<{
      id: string;
      rating: number;
      comment: string | null;
      customer_name: string | null;
      reply_text?: string | null;
      is_abused_reported?: number;
      created_at: string;
    }>
  >([]);
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadReviews = () => {
    apiRequest<{ reviews: typeof reviews }>(`/api/restaurants/${restaurantId}/engagement`)
      .then((res) => setReviews(res.reviews))
      .catch(() => {});
  };

  useEffect(() => {
    loadReviews();
  }, [restaurantId]);

  const filtered = reviews.filter((r) => ratingFilter === 0 || r.rating === ratingFilter);
  const avg = reviews.length > 0 ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : '0.0';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Guest Reviews & Feedback</h2>
          <p className="text-xs text-[#6B4E42]">
            Average Rating: <strong className="font-mono text-[#E6B15C]">{avg} / 5</strong> across {reviews.length} review(s)
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[0, 5, 4, 3, 2, 1].map((rt) => (
            <button
              key={rt}
              type="button"
              onClick={() => setRatingFilter(rt)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                ratingFilter === rt ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
              }`}
            >
              {rt === 0 ? 'All' : `${rt} ★`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <OwnerEmptyState
          icon={<Star className="w-5 h-5" />}
          title="No guest reviews yet"
          description="Verified diner feedback submitted after QR table checkout appears here."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((rv) => (
            <div key={rv.id} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-sm text-[#2B1710]">{rv.customer_name || 'Verified Guest'}</span>
                  <span className="font-mono font-bold text-xs text-[#E6B15C]">{'★'.repeat(rv.rating)}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#6B4E42]">
                  <span className="font-mono">{new Date(rv.created_at).toLocaleDateString()}</span>
                  {!rv.is_abused_reported && (
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(async () => {
                          await apiRequest(`/api/owner/${restaurantId}/reviews/${rv.id}/report`, { method: 'PATCH' });
                          loadReviews();
                        }, 'Review flagged for moderation.')
                      }
                      className="text-[#DC2626] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3 h-3" /> Report
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-[#44261B]">{rv.comment || 'Guest submitted a star rating.'}</p>

              {rv.reply_text ? (
                <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] p-3 text-xs text-[#2B1710]">
                  <strong className="text-[#B4532A]">Owner Reply:</strong> {rv.reply_text}
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyDrafts[rv.id] || ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [rv.id]: e.target.value })}
                    placeholder="Write an official response..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(async () => {
                        await apiRequest(`/api/owner/${restaurantId}/reviews/${rv.id}/reply`, {
                          method: 'POST',
                          body: { replyText: replyDrafts[rv.id] || '' },
                        });
                        loadReviews();
                      }, 'Reply published.')
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquareReply className="w-3.5 h-3.5" /> Reply
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OwnerCouponsModule({
  restaurantId,
  onRunAction,
}: {
  restaurantId: string;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [coupons, setCoupons] = useState<
    Array<{ id: string; code: string; discount_type: string; discount_value: number; min_order_paise: number; used_count: number; is_active: number }>
  >([]);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT_PAISE'>('PERCENT');
  const [discountVal, setDiscountVal] = useState(15);
  const [minOrderRupees, setMinOrderRupees] = useState(500);

  const loadCoupons = () => {
    apiRequest<{ coupons: typeof coupons }>(`/api/restaurants/${restaurantId}/engagement`)
      .then((res) => setCoupons(res.coupons))
      .catch(() => {});
  };

  useEffect(() => {
    loadCoupons();
  }, [restaurantId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(async () => {
            await apiRequest(`/api/restaurants/${restaurantId}/coupons`, {
              method: 'POST',
              body: {
                code: code.toUpperCase(),
                discountType,
                discountValue: discountType === 'FLAT_PAISE' ? discountVal * 100 : discountVal,
                minOrderPaise: minOrderRupees * 100,
              },
            });
            setCode('');
            loadCoupons();
          }, 'Promo coupon created.');
        }}
        className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 h-fit"
      >
        <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#B4532A]" /> Create Promo Coupon
        </h3>
        <input type="text" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code (e.g. WELCOME15)" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono uppercase" />
        <div className="grid grid-cols-2 gap-2.5">
          <select value={discountType} onChange={(e) => setDiscountType(e.target.value as typeof discountType)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs">
            <option value="PERCENT">Percentage (%)</option>
            <option value="FLAT_PAISE">Flat Discount (₹)</option>
          </select>
          <input type="number" min={1} value={discountVal} onChange={(e) => setDiscountVal(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Minimum Order (₹)</label>
          <input type="number" min={0} value={minOrderRupees} onChange={(e) => setMinOrderRupees(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
          Publish Coupon
        </button>
      </form>

      <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Active & Scheduled Coupons ({coupons.length})</h3>
        {coupons.length === 0 ? (
          <OwnerEmptyState icon={<Tag className="w-5 h-5" />} title="No coupons configured" description="Launch discount codes guests can apply right inside QR checkout." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {coupons.map((cpn) => (
              <div key={cpn.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono font-extrabold text-sm text-[#2B1710]">{cpn.code}</div>
                  <div className="text-xs text-[#B4532A] font-semibold mt-0.5">
                    {cpn.discount_type === 'PERCENT' ? `${cpn.discount_value}% OFF` : `${formatPaise(cpn.discount_value)} OFF`} · Min {formatPaise(cpn.min_order_paise)}
                  </div>
                  <div className="text-[11px] text-[#6B4E42] font-mono mt-0.5">{cpn.used_count} redemptions</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onRunAction(async () => {
                      await apiRequest(`/api/owner/${restaurantId}/coupons/${cpn.id}`, {
                        method: 'PATCH',
                        body: { isActive: !cpn.is_active },
                      });
                      loadCoupons();
                    }, `Coupon ${cpn.code} ${!cpn.is_active ? 'activated' : 'paused'}.`)
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    cpn.is_active ? 'bg-[#ECFDF5] text-[#15803D]' : 'bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {cpn.is_active ? 'Active' : 'Paused'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnerLoyaltyModule({
  restaurantId,
  settingsRow,
  mfaEnabled,
  onRunAction,
}: {
  restaurantId: string;
  settingsRow: Record<string, unknown>;
  mfaEnabled: boolean;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
}) {
  const [accounts, setAccounts] = useState<Array<{ id: string; customer_name: string; phone: string | null; points_balance: number; tier: string }>>([]);
  const [enabled, setEnabled] = useState(Boolean(settingsRow.loyalty_enabled ?? 1));
  const [ptsPer100, setPtsPer100] = useState(Number(settingsRow.loyalty_points_per_100 ?? 5));
  const [redeemThreshold, setRedeemThreshold] = useState(Number(settingsRow.loyalty_redeem_threshold ?? 100));

  useEffect(() => {
    apiRequest<{ loyaltyAccounts: typeof accounts }>(`/api/restaurants/${restaurantId}/engagement`)
      .then((res) => setAccounts(res.loyaltyAccounts))
      .catch(() => {});
  }, [restaurantId]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(
            () =>
              apiRequest(`/api/owner/${restaurantId}/loyalty/settings`, {
                method: 'PUT',
                body: { loyaltyEnabled: enabled, pointsPer100: ptsPer100, redeemThreshold },
              }),
            'Loyalty program rules saved.'
          );
        }}
        className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-4 h-fit"
      >
        <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#E6B15C]" /> Loyalty Rewards Rules
        </h3>
        <label className="flex items-center justify-between text-xs font-semibold text-[#2B1710] cursor-pointer">
          <span>Enable Guest Points Program</span>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="accent-[#B4532A]" />
        </label>
        <div>
          <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Points Earned per ₹100 Spent</label>
          <input type="number" min={1} max={500} value={ptsPer100} onChange={(e) => setPtsPer100(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Minimum Points to Redeem</label>
          <input type="number" min={10} max={50000} value={redeemThreshold} onChange={(e) => setRedeemThreshold(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
        </div>
        <button type="submit" disabled={!mfaEnabled} className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
          {mfaEnabled ? 'Save Loyalty Configuration' : 'MFA Required to Edit'}
        </button>
      </form>

      <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Enrolled Loyalty Members ({accounts.length})</h3>
        {accounts.length === 0 ? (
          <OwnerEmptyState icon={<Award className="w-5 h-5" />} title="No loyalty members enrolled yet" description="Repeat guests accumulate loyalty points automatically at checkout." />
        ) : (
          <div className="space-y-2.5">
            {accounts.map((acc) => (
              <div key={acc.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#2B1710]">{acc.customer_name}</div>
                  <div className="text-[11px] font-mono text-[#6B4E42]">{acc.phone || 'Verified Guest'}</div>
                </div>
                <div className="flex items-center gap-3">
                  <OwnerStatusBadge status={acc.tier} />
                  <span className="font-mono font-extrabold text-[#B4532A]">{acc.points_balance} pts</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OwnerAnalyticsModule({
  restaurantId,
  branches,
  dateRange,
  onDateRangeChange,
}: {
  restaurantId: string;
  branches: OwnerBranch[];
  dateRange: OwnerDateRange;
  onDateRangeChange: (r: OwnerDateRange) => void;
}) {
  const [branchId, setBranchId] = useState('ALL');
  const [channel, setChannel] = useState<'ALL' | 'QR' | 'POS'>('ALL');
  const [report, setReport] = useState<{
    orders: Array<{ order_number: string; branch_name: string; table_code: string; source: string; status: string; total_paise: number; gst_paise: number; created_at: string }>;
    categoryPerf: Array<{ category_name: string; qty_sold: number; revenue_paise: number }>;
    paymentMethods: Array<{ method: string; count: number; total_paise: number; refunded_paise: number }>;
  }>({ orders: [], categoryPerf: [], paymentMethods: [] });

  useEffect(() => {
    const qs = new URLSearchParams({ range: dateRange });
    if (branchId !== 'ALL') qs.set('branchId', branchId);
    if (channel !== 'ALL') qs.set('channel', channel);
    apiRequest<typeof report>(`/api/owner/${restaurantId}/reports?${qs.toString()}`)
      .then((res) => setReport(res))
      .catch(() => {});
  }, [restaurantId, dateRange, branchId, channel]);

  const downloadCsv = async () => {
    const qs = new URLSearchParams({ range: dateRange, format: 'csv' });
    if (branchId !== 'ALL') qs.set('branchId', branchId);
    if (channel !== 'ALL') qs.set('channel', channel);
    const resp = await fetch(`/api/owner/${restaurantId}/reports?${qs.toString()}`, { credentials: 'include' });
    if (!resp.ok) return;
    const text = await resp.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanju-report-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select value={dateRange} onChange={(e) => onDateRangeChange(e.target.value as OwnerDateRange)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-semibold">
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="month">This Month</option>
            <option value="90d">Last 90 Days</option>
            <option value="12m">Last 12 Months</option>
          </select>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-semibold">
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} className="px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-semibold">
            <option value="ALL">All Channels</option>
            <option value="QR">QR Table Orders</option>
            <option value="POS">POS Counter Orders</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadCsv}
            className="px-3.5 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV Report
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-[#2B1710] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <h3 className="text-base font-bold text-[#2B1710] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#B4532A]" /> Menu Category Performance
          </h3>
          {report.categoryPerf.length === 0 ? (
            <p className="text-xs text-[#6B4E42]">No category sales in selected period.</p>
          ) : (
            <div className="space-y-2.5">
              {report.categoryPerf.map((c) => (
                <div key={c.category_name} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex justify-between text-xs">
                  <span className="font-bold text-[#2B1710]">{c.category_name}</span>
                  <span className="font-mono">
                    <strong className="text-[#B4532A]">{c.qty_sold} items</strong> · {formatPaise(c.revenue_paise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <h3 className="text-base font-bold text-[#2B1710]">Payment Methods Breakdown</h3>
          {report.paymentMethods.length === 0 ? (
            <p className="text-xs text-[#6B4E42]">No captured payments in selected period.</p>
          ) : (
            <div className="space-y-2.5">
              {report.paymentMethods.map((pm) => (
                <div key={pm.method} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex justify-between text-xs">
                  <span className="font-bold text-[#2B1710]">{pm.method} ({pm.count} payments)</span>
                  <span className="font-mono font-bold text-[#16A34A]">{formatPaise(pm.total_paise)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
        <h3 className="text-base font-bold text-[#2B1710]">Detailed Order Statement ({report.orders.length})</h3>
        {report.orders.length === 0 ? (
          <OwnerEmptyState icon={<BarChart3 className="w-5 h-5" />} title="No orders in selected filter" description="Expand the date window or switch channel filter to inspect detailed records." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42] font-semibold">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3 text-right">GST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE5D5]">
                {report.orders.slice(0, 40).map((r) => (
                  <tr key={r.order_number + r.created_at} className="hover:bg-[#F6EFE4]">
                    <td className="px-4 py-3 font-mono font-bold text-[#2B1710]">{r.order_number}</td>
                    <td className="px-4 py-3 text-[#44261B]">{r.branch_name}</td>
                    <td className="px-4 py-3 font-mono text-[#B4532A]">{r.table_code}</td>
                    <td className="px-4 py-3">{r.source}</td>
                    <td className="px-4 py-3 text-right font-mono">{formatPaise(r.gst_paise)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#2B1710]">{formatPaise(r.total_paise)}</td>
                    <td className="px-4 py-3"><OwnerStatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
