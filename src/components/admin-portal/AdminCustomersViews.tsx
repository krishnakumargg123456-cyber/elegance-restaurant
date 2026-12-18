import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  MapPin,
  MessageSquareHeart,
  Phone,
  RefreshCw,
  Star,
  User,
  Users,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import { LuxuryEmptyState, LuxuryLoadingSkeleton } from '../dashboards/EleganceDashboardShell';
import { ReviewsPanel } from '../dashboards/EleganceManagementPanels';
import { formatShortTime } from './adminTypes';

interface CustomerListRow {
  customerKey: string;
  userId: string | null;
  name: string;
  email: string | null;
  phone: string;
  total_orders: number;
  total_reservations: number;
  total_spent_paise: number | null;
  segment: 'VIP' | 'LOYAL' | 'NEW' | 'AT_RISK';
  last_order_at: string | null;
  created_at: string | null;
}

interface CustomerDetailPayload {
  revenueAuthorized: boolean;
  customer: {
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    preferredCuisine: string;
    defaultAddress: string | null;
    totalOrders: number;
    totalReservations: number;
    segment: 'VIP' | 'LOYAL' | 'NEW' | 'AT_RISK';
    totalSpentPaise: number | null;
  };
  spendSeries: Array<{ label: string; date: string; amountPaise: number | null }>;
  orders: Array<Record<string, unknown>>;
  reservations: Array<Record<string, unknown>>;
  reviews: Array<Record<string, unknown>>;
}

/* ============================================================================
 * 1. CUSTOMER DIRECTORY, SEGMENTS & LIVE PROFILE (Reference 00:17–00:19)
 * ============================================================================ */
export function AdminCustomersView({
  searchQuery,
  revenueAuthorized,
  refreshKey,
}: {
  searchQuery: string;
  revenueAuthorized: boolean;
  refreshKey: number;
}) {
  const [customers, setCustomers] = useState<CustomerListRow[]>([]);
  const [segments, setSegments] = useState({ all: 0, VIP: 0, LOYAL: 0, NEW: 0, AT_RISK: 0 });
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | 'VIP' | 'LOYAL' | 'NEW' | 'AT_RISK'>('ALL');
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [profileTab, setProfileTab] = useState<'orders' | 'reservations' | 'reviews'>('orders');

  const loadList = useCallback(() => {
    setLoading(true);
    apiRequest<{
      customers: CustomerListRow[];
      segments: { all: number; VIP: number; LOYAL: number; NEW: number; AT_RISK: number };
    }>('/api/admin/restaurant/customers')
      .then((res) => {
        const list = res.customers || [];
        setCustomers(list);
        if (res.segments) setSegments(res.segments);
        if (list.length > 0 && !selectedKey) {
          setSelectedKey(list[0].customerKey);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedKey]);

  useEffect(() => {
    loadList();
  }, [loadList, refreshKey]);

  useEffect(() => {
    if (!selectedKey) return;
    setDetailLoading(true);
    apiRequest<CustomerDetailPayload>(`/api/elegance/admin/customers/${encodeURIComponent(selectedKey)}`)
      .then(setDetail)
      .catch(() => {})
      .finally(() => setDetailLoading(false));
  }, [selectedKey]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = customers.filter((c) => {
    if (segmentFilter !== 'ALL' && c.segment !== segmentFilter) return false;
    if (!q) return true;
    return (
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.phone || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q)
    );
  });

  const segmentCards = [
    {
      id: 'VIP' as const,
      title: 'VIP Diners',
      subtitle: '3+ orders or high spend',
      count: segments.VIP,
      bg: 'bg-[#1A2954] text-white',
    },
    {
      id: 'LOYAL' as const,
      title: 'Loyal Repeat',
      subtitle: 'Returning regulars',
      count: segments.LOYAL,
      bg: 'bg-[#C6A15B] text-[#111111]',
    },
    {
      id: 'NEW' as const,
      title: 'New Guests',
      subtitle: 'Recent first-time diners',
      count: segments.NEW,
      bg: 'bg-[#5F6C50] text-white',
    },
    {
      id: 'AT_RISK' as const,
      title: 'At-Risk',
      subtitle: '30+ days since last order',
      count: segments.AT_RISK,
      bg: 'bg-[#B85D3B] text-white',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Customer Segments</h1>
          <p className="text-xs text-[#74785A] mt-0.5 tabular-nums">
            {segments.all} registered &amp; guest profiles across dining and delivery
          </p>
        </div>

        <div className="flex items-center gap-2">
          {segmentFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSegmentFilter('ALL')}
              className="rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium text-[#111111] cursor-pointer"
            >
              Show All ({segments.all})
            </button>
          )}
          <button
            type="button"
            onClick={loadList}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4 Colorful Segment Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {segmentCards.map((card) => {
          const active = segmentFilter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setSegmentFilter((cur) => (cur === card.id ? 'ALL' : card.id))}
              className={`rounded-2xl p-5 text-left transition-all cursor-pointer ${card.bg} ${
                active ? 'ring-2 ring-[#111111] ring-offset-2' : 'hover:-translate-y-0.5'
              }`}
            >
              <p className="text-xs font-semibold opacity-90">{card.title}</p>
              <p className="mt-2 font-luxury text-3xl tabular-nums">{card.count}</p>
              <p className="mt-1 text-[11px] opacity-80">{card.subtitle}</p>
            </button>
          );
        })}
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<Users className="h-5 w-5" />}
          title="No Matching Customers"
          description="Guest profiles from online orders, table bookings, and accounts will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Customer Directory Table */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E7E0D3] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] text-[11px] font-medium text-[#74785A] border-b border-[#E7E0D3]">
                  <tr>
                    <th className="px-4 py-3">Guest</th>
                    <th className="px-4 py-3">Segment</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">
                      {revenueAuthorized ? 'Lifetime Spend' : 'Bookings'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E0D3]/65">
                  {filtered.map((c) => {
                    const isSelected = selectedKey === c.customerKey;
                    return (
                      <tr
                        key={c.customerKey}
                        onClick={() => setSelectedKey(c.customerKey)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#FFFDF8]' : 'hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#111111]">{c.name}</p>
                          <p className="text-[11px] text-[#74785A]">{c.phone || c.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#9C7632]">
                          {c.segment.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111111]">
                          {c.total_orders}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#111111]">
                          {revenueAuthorized && c.total_spent_paise !== null
                            ? formatPaise(c.total_spent_paise)
                            : c.total_reservations}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Live Profile Card + Spend Sparkline */}
          <div className="lg:col-span-5 rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-5 lg:sticky lg:top-20">
            {detailLoading || !detail ? (
              <div className="py-12 text-center text-xs text-[#74785A]">
                {selectedKey ? 'Loading guest profile...' : 'Select a guest to inspect history'}
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#111111] font-luxury text-lg text-[#C6A15B] shrink-0">
                      {detail.customer.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-luxury text-xl text-[#111111]">{detail.customer.name}</h3>
                      <p className="text-[11px] text-[#74785A]">
                        {detail.customer.segment.replace('_', ' ')} ·{' '}
                        {detail.customer.preferredCuisine} cuisine
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#242424]">
                  {detail.customer.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-[#C6A15B]" />
                      <span>{detail.customer.phone}</span>
                    </p>
                  )}
                  {detail.customer.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-[#C6A15B]" />
                      <span>{detail.customer.email}</span>
                    </p>
                  )}
                  {detail.customer.defaultAddress && (
                    <p className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 text-[#C6A15B] shrink-0 mt-0.5" />
                      <span>{detail.customer.defaultAddress}</span>
                    </p>
                  )}
                </div>

                {/* Lifetime Spend Sparkline (Dark Charcoal Mini Card) */}
                <div className="rounded-xl bg-[#111111] text-[#F8F5EF] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#D9BD80]">
                      {detail.revenueAuthorized ? 'Lifetime Dining Spend' : 'Total Engagement'}
                    </span>
                    <span className="text-[11px] text-white/70 tabular-nums">
                      {detail.customer.totalOrders} orders · {detail.customer.totalReservations} bookings
                    </span>
                  </div>
                  <p className="font-luxury text-2xl text-white tabular-nums">
                    {detail.revenueAuthorized && detail.customer.totalSpentPaise !== null
                      ? formatPaise(detail.customer.totalSpentPaise)
                      : `${detail.customer.totalOrders} Completed Visits`}
                  </p>
                  {detail.spendSeries.length > 0 && (
                    <div className="h-16 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={detail.spendSeries.map((s) => ({
                            label: s.label,
                            val: detail.revenueAuthorized
                              ? Math.round(Number(s.amountPaise || 0) / 100)
                              : 1,
                          }))}
                        >
                          <RechartsTooltip
                            contentStyle={{
                              background: '#1C1C1A',
                              border: '1px solid rgba(198,161,91,0.3)',
                              borderRadius: '8px',
                              fontSize: '11px',
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="val"
                            stroke="#C6A15B"
                            strokeWidth={2}
                            fill="#C6A15B"
                            fillOpacity={0.2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* Profile History Tabs */}
                <div className="space-y-3">
                  <div className="flex gap-1 border-b border-[#E7E0D3] pb-2">
                    {(['orders', 'reservations', 'reviews'] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setProfileTab(pt)}
                        className={`rounded-lg px-3 py-1 text-[11px] font-medium capitalize cursor-pointer ${
                          profileTab === pt
                            ? 'bg-[#111111] text-[#F8F5EF]'
                            : 'text-[#74785A] hover:text-[#111111]'
                        }`}
                      >
                        {pt} (
                        {pt === 'orders'
                          ? detail.orders.length
                          : pt === 'reservations'
                          ? detail.reservations.length
                          : detail.reviews.length}
                        )
                      </button>
                    ))}
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-[#E7E0D3]/60 text-xs">
                    {profileTab === 'orders' &&
                      (detail.orders.length === 0 ? (
                        <p className="py-4 text-center text-[#74785A]">No orders recorded yet.</p>
                      ) : (
                        detail.orders.map((o) => (
                          <div key={String(o.id)} className="py-2.5 flex justify-between gap-2">
                            <div>
                              <p className="font-mono font-semibold text-[#111111]">
                                #{String(o.order_number)}
                              </p>
                              <p className="text-[11px] text-[#74785A]">
                                {String(o.order_type)} · {formatShortTime(String(o.created_at))}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-medium text-[#111111]">
                                {String(o.status).replace(/_/g, ' ')}
                              </p>
                              {detail.revenueAuthorized && o.total_paise !== null && (
                                <p className="font-mono text-[11px] text-[#9C7632] tabular-nums">
                                  {formatPaise(Number(o.total_paise || 0))}
                                </p>
                              )}
                            </div>
                          </div>
                        ))
                      ))}

                    {profileTab === 'reservations' &&
                      (detail.reservations.length === 0 ? (
                        <p className="py-4 text-center text-[#74785A]">No table bookings found.</p>
                      ) : (
                        detail.reservations.map((r) => (
                          <div key={String(r.id)} className="py-2.5 flex justify-between gap-2">
                            <div>
                              <p className="font-medium text-[#111111]">{String(r.reserved_for)}</p>
                              <p className="text-[11px] text-[#74785A]">
                                {Number(r.party_size)} guests · {String(r.seating_zone || 'Main Hall')}
                              </p>
                            </div>
                            <span className="text-[11px] font-medium text-[#9C7632]">
                              {String(r.status)}
                            </span>
                          </div>
                        ))
                      ))}

                    {profileTab === 'reviews' &&
                      (detail.reviews.length === 0 ? (
                        <p className="py-4 text-center text-[#74785A]">No guest reviews submitted.</p>
                      ) : (
                        detail.reviews.map((rv) => (
                          <div key={String(rv.id)} className="py-2.5 space-y-1">
                            <div className="flex justify-between">
                              <span className="font-medium text-[#111111]">
                                {String(rv.dish_name || 'Dining')}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[#C6A15B]">
                                <Star className="h-3 w-3 fill-[#C6A15B]" />
                                {Number(rv.rating || 5)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#74785A]">{String(rv.comment)}</p>
                          </div>
                        ))
                      ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. REVIEWS MODERATION VIEW
 * ============================================================================ */
export function AdminReviewsView({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">Guest Reviews</h1>
        <p className="text-xs text-[#74785A] mt-0.5">
          Respond to verified diners, feature praise, and moderate guest ratings
        </p>
      </div>
      <ReviewsPanel onNotify={onNotify} />
    </div>
  );
}

/* ============================================================================
 * 3. SUPPORT & CUSTOMER FEEDBACK DESK
 * ============================================================================ */
export function AdminFeedbackView({
  refreshKey,
  onNotify,
  onAfterMutation,
}: {
  refreshKey: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onAfterMutation: () => void;
}) {
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ requests: Array<Record<string, unknown>> }>('/api/admin/restaurant/feedback')
      .then((res) => setRequests(res.requests || []))
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Unable to load feedback.'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function updateRequest(id: string, status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED') {
    try {
      await apiRequest(`/api/elegance/manager/requests/${id}`, {
        method: 'PATCH',
        body: { status, resolutionNote: notes[id] || undefined },
      });
      onNotify('success', `Inquiry marked ${status.replace('_', ' ')}.`);
      load();
      onAfterMutation();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update inquiry.');
    }
  }

  const filtered = requests.filter((r) => filter === 'ALL' || String(r.status) === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-luxury text-2xl sm:text-3xl text-[#111111]">
            Support &amp; Guest Feedback
          </h1>
          <p className="text-xs text-[#74785A] mt-0.5">
            Track concierge requests, delivery inquiries, and dining feedback
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D3] bg-white px-3.5 py-2 text-xs font-medium cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#C6A15B]" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-medium cursor-pointer ${
              filter === st
                ? 'bg-[#111111] text-[#C6A15B]'
                : 'bg-white border border-[#E7E0D3] text-[#242424]'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <LuxuryLoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <LuxuryEmptyState
          icon={<MessageSquareHeart className="h-5 w-5" />}
          title="No Support Inquiries"
          description="Guest support submissions and special dietary inquiries will appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const id = String(req.id);
            const status = String(req.status || 'OPEN');
            return (
              <div key={id} className="rounded-2xl border border-[#E7E0D3] bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">{String(req.subject)}</p>
                    <p className="text-[11px] text-[#74785A]">
                      {String(req.customer_name)}
                      {req.customer_phone ? ` · ${String(req.customer_phone)}` : ''}
                      {req.order_number ? ` · Order #${String(req.order_number)}` : ''} ·{' '}
                      {String(req.type || 'REQUEST')}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      status === 'RESOLVED'
                        ? 'text-[#5F6C50]'
                        : status === 'IN_PROGRESS'
                        ? 'text-[#9C7632]'
                        : 'text-[#B85D3B]'
                    }`}
                  >
                    {status.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#242424]">{String(req.message)}</p>

                {Boolean(req.resolution_note) && (
                  <div className="rounded-xl bg-[#FAF8F4] p-3 text-xs text-[#5F6C50] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Resolution Note: {String(req.resolution_note)}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={notes[id] ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [id]: e.target.value }))}
                    placeholder="Add hospitality resolution note..."
                    className="flex-1 rounded-xl border border-[#E7E0D3] bg-[#FAF8F4] px-3 py-2 text-xs"
                  />
                  <div className="flex gap-1.5">
                    {status !== 'IN_PROGRESS' && status !== 'RESOLVED' && (
                      <button
                        type="button"
                        onClick={() => updateRequest(id, 'IN_PROGRESS')}
                        className="rounded-xl border border-[#E7E0D3] bg-white px-3 py-2 text-xs font-medium cursor-pointer"
                      >
                        In Progress
                      </button>
                    )}
                    {status !== 'RESOLVED' && (
                      <button
                        type="button"
                        onClick={() => updateRequest(id, 'RESOLVED')}
                        className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
