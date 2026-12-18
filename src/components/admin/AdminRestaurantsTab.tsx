import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  KeyRound,
  PauseCircle,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import {
  AdminModal,
  ConfirmActionModal,
  exportCsvFile,
  StatusBadge,
  type AdminOverviewPayload,
  type AdminRestaurant,
} from './adminTypes';

interface RestaurantDetailPayload {
  restaurant: AdminRestaurant & Record<string, unknown>;
  owners: Array<{ id: string; full_name: string; email: string; phone: string | null; status: string; mfa_enabled: number; last_login_at: string | null; created_at: string }>;
  staff: Array<{ id: string; full_name: string; email: string | null; username: string | null; role: string; status: string; membership_status: string; mfa_enabled: number }>;
  branches: Array<{ id: string; name: string; address: string; phone: string | null; is_primary: number }>;
  metrics: { total_orders: number; completed_orders: number; cancelled_orders: number; gmv_paise: number; tableCount: number; menuItemCount: number };
  recentOrders: Array<{ id: string; order_number: string; source: string; status: string; total_paise: number; created_at: string }>;
  auditHistory: Array<{ id: string; action: string; target_type: string; reason: string | null; actor_name: string | null; created_at: string }>;
  tickets: Array<{ id: string; subject: string; priority: string; status: string; created_at: string }>;
  securityEvents: Array<{ id: string; event_type: string; severity: string; email: string | null; ip_address: string | null; created_at: string }>;
}

const DETAIL_TABS = [
  'Overview',
  'Restaurant Information',
  'Owner Account',
  'Subscription',
  'Staff Summary',
  'Orders & Operations',
  'Usage Analytics',
  'Activity History',
  'Security',
  'Support History',
] as const;

export function AdminRestaurantsTab({
  overview,
  wizardOpen,
  onSetWizardOpen,
  selectedRestaurantId,
  onSelectRestaurantId,
  onReload,
  onToast,
}: {
  overview: AdminOverviewPayload;
  wizardOpen: boolean;
  onSetWizardOpen: (open: boolean) => void;
  selectedRestaurantId: string | null;
  onSelectRestaurantId: (id: string | null) => void;
  onReload: () => Promise<void>;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'created_at' | 'name' | 'order_count' | 'gmv_paise'>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    owner: true,
    contact: true,
    location: true,
    plan: true,
    status: true,
    dates: true,
  });

  // Restaurant Detail State
  const [detail, setDetail] = useState<RestaurantDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<(typeof DETAIL_TABS)[number]>('Overview');

  // Edit Restaurant Modal
  const [editingRest, setEditingRest] = useState<AdminRestaurant | null>(null);
  const [editForm, setEditForm] = useState({ name: '', cuisine: '', phone: '', email: '', city: '', state: '', website: '', gstin: '', fssaiLicense: '' });

  // Confirmation Modal (Status / Bulk)
  const [confirmState, setConfirmState] = useState<{
    mode: 'single' | 'bulk';
    ids: string[];
    status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    title: string;
    description: string;
    danger?: boolean;
  } | null>(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);

  // 4-Step Add Restaurant Wizard State
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizSubmitting, setWizSubmitting] = useState(false);
  const [wizResult, setWizResult] = useState<{ restaurantId: string; slug: string; activationToken: string; activationPath: string } | null>(null);
  const [wiz, setWiz] = useState({
    name: '',
    description: '',
    cuisine: 'Multi-Cuisine',
    phone: '',
    email: '',
    website: '',
    gstin: '',
    fssaiLicense: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    postalCode: '',
    ownerFullName: '',
    ownerEmail: '',
    ownerPhone: '',
    activationMethod: 'ACTIVATION_LINK' as 'ACTIVATION_LINK' | 'INVITE_EMAIL',
    planCode: overview.plans[1]?.code || 'GROWTH',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'ANNUAL',
    trialDays: 14,
    autoRenew: true,
    initialStatus: 'TRIAL' as 'TRIAL' | 'ACTIVE',
  });

  const cities = useMemo(() => {
    const set = new Set<string>();
    overview.restaurants.forEach((r) => {
      if (r.city) set.add(r.city);
    });
    return Array.from(set).sort();
  }, [overview.restaurants]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.restaurants
      .filter((r) => {
        if (q) {
          const matches =
            r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            (r.owner_name || '').toLowerCase().includes(q) ||
            (r.owner_email || '').toLowerCase().includes(q) ||
            (r.phone || '').toLowerCase().includes(q);
          if (!matches) return false;
        }
        if (statusFilter === 'ACTIVE' && (r.status !== 'ACTIVE' || r.operational_state === 'INACTIVE')) return false;
        if (statusFilter === 'INACTIVE' && r.operational_state !== 'INACTIVE' && r.status !== 'PENDING_VERIFICATION') return false;
        if (statusFilter === 'SUSPENDED' && r.status !== 'SUSPENDED') return false;
        if (statusFilter === 'TRIAL' && r.sub_status !== 'TRIAL') return false;
        if (statusFilter === 'EXPIRED' && !['PAST_DUE', 'CANCELLED'].includes(String(r.sub_status || ''))) return false;
        if (planFilter !== 'ALL' && r.plan_code !== planFilter) return false;
        if (cityFilter !== 'ALL' && r.city !== cityFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const av = a[sortBy] ?? '';
        const bv = b[sortBy] ?? '';
        if (typeof av === 'number' && typeof bv === 'number') {
          return sortDir === 'asc' ? av - bv : bv - av;
        }
        return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      });
  }, [overview.restaurants, search, statusFilter, planFilter, cityFilter, sortBy, sortDir]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function openRestaurantDetail(id: string) {
    onSelectRestaurantId(id);
    setDetailTab('Overview');
    setDetailLoading(true);
    try {
      const res = await apiRequest<RestaurantDetailPayload>(`/api/admin/restaurants/${id}`);
      setDetail(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load restaurant details', true);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleConfirmStatus() {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      if (confirmState.mode === 'single') {
        await apiRequest(`/api/admin/restaurants/${confirmState.ids[0]}/status`, {
          method: 'PATCH',
          body: { status: confirmState.status, reason: confirmReason },
        });
      } else {
        await apiRequest(`/api/admin/restaurants/bulk-status`, {
          method: 'POST',
          body: { restaurantIds: confirmState.ids, status: confirmState.status, reason: confirmReason },
        });
        setSelectedIds([]);
      }
      onToast(`Restaurant status updated to ${confirmState.status}.`);
      setConfirmState(null);
      setConfirmReason('');
      await onReload();
      if (selectedRestaurantId && confirmState.ids.includes(selectedRestaurantId)) {
        await openRestaurantDetail(selectedRestaurantId);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed', true);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleWizardSubmit() {
    setWizSubmitting(true);
    try {
      const res = await apiRequest<{ restaurantId: string; slug: string; activationToken: string; activationPath: string }>(
        '/api/admin/restaurants',
        { method: 'POST', body: wiz }
      );
      setWizResult(res);
      onToast(`${wiz.name} provisioned and Owner invite created.`);
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to provision restaurant', true);
    } finally {
      setWizSubmitting(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRest) return;
    try {
      await apiRequest(`/api/admin/restaurants/${editingRest.id}`, {
        method: 'PATCH',
        body: editForm,
      });
      onToast('Restaurant details updated.');
      setEditingRest(null);
      await onReload();
      if (selectedRestaurantId === editingRest.id) {
        await openRestaurantDetail(editingRest.id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', true);
    }
  }

  async function handleResetOwnerFromDetail(ownerId: string) {
    try {
      const res = await apiRequest<{ activationPath: string; activationToken: string }>(
        `/api/admin/owners/${ownerId}/credential-action`,
        {
          method: 'POST',
          body: { action: 'PASSWORD_RESET', reason: 'Initiated by Super Admin from Restaurant Detail view', revokeSessions: true },
        }
      );
      await navigator.clipboard?.writeText(`${window.location.origin}${res.activationPath}`).catch(() => {});
      onToast(`One-time reset link generated (${res.activationPath}) and copied if clipboard permitted.`);
      if (selectedRestaurantId) await openRestaurantDetail(selectedRestaurantId);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not initiate reset', true);
    }
  }

  function exportDirectoryCsv() {
    exportCsvFile(
      'sanju-restaurants.csv',
      ['ID', 'Name', 'Owner', 'Owner Email', 'Phone', 'City', 'Plan', 'Sub Status', 'Restaurant Status', 'Orders', 'GMV (INR)', 'Registered'],
      filtered.map((r) => [
        r.id,
        r.name,
        r.owner_name,
        r.owner_email,
        r.phone,
        r.city,
        r.plan_code,
        r.sub_status,
        r.status,
        r.order_count,
        (r.gmv_paise / 100).toFixed(2),
        r.created_at,
      ])
    );
    onToast('Restaurant directory exported as CSV.');
  }

  // Detail View
  if (selectedRestaurantId) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onSelectRestaurantId(null);
                setDetail(null);
              }}
              className="px-3 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#D8C7B4] hover:text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Directory
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#F6EFE4]">
                {detail?.restaurant.name || 'Loading Restaurant...'}
              </h1>
              <p className="text-xs font-mono text-[#D8C7B4]">
                {selectedRestaurantId} · {detail?.restaurant.city || 'Location unset'}
              </p>
            </div>
          </div>

          {detail && (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={detail.restaurant.operational_state === 'INACTIVE' ? 'INACTIVE' : String(detail.restaurant.status)} />
              <button
                type="button"
                onClick={() => {
                  const r = detail.restaurant;
                  setEditingRest(r);
                  setEditForm({
                    name: r.name || '',
                    cuisine: r.cuisine || '',
                    phone: r.phone || '',
                    email: r.email || '',
                    city: r.city || '',
                    state: r.state || '',
                    website: r.website || '',
                    gstin: r.gstin || '',
                    fssaiLicense: r.fssai_license || '',
                  });
                }}
                className="px-3 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Info
              </button>
              {detail.restaurant.status !== 'ACTIVE' || detail.restaurant.operational_state === 'INACTIVE' ? (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      mode: 'single',
                      ids: [detail.restaurant.id],
                      status: 'ACTIVE',
                      title: 'Activate / Restore Restaurant',
                      description: `Activate ${detail.restaurant.name} so guests and staff can operate immediately.`,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#22C55E] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      mode: 'single',
                      ids: [detail.restaurant.id],
                      status: 'SUSPENDED',
                      title: 'Suspend Restaurant Tenant',
                      description: `Suspending ${detail.restaurant.name} places the tenant on administrative hold.`,
                      danger: true,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" /> Suspend
                </button>
              )}
            </div>
          )}
        </div>

        {/* 10 Detail Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#4E2F23]">
          {DETAIL_TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setDetailTab(t)}
              className={`px-3.5 py-2 rounded-t-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                detailTab === t
                  ? 'bg-[#B4532A] text-white'
                  : 'text-[#D8C7B4] hover:text-white hover:bg-[#2B1710]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {detailLoading || !detail ? (
          <div className="p-10 rounded-2xl bg-[#2B1710] border border-[#4E2F23] text-center text-xs text-[#D8C7B4]">
            Loading tenant data...
          </div>
        ) : (
          <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-5">
            {detailTab === 'Overview' && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-xs text-[#D8C7B4]">Total Orders</div>
                  <div className="text-2xl font-extrabold font-mono text-[#F6EFE4] mt-1">{detail.metrics.total_orders}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-xs text-[#D8C7B4]">Order GMV</div>
                  <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1">{formatPaise(detail.metrics.gmv_paise)}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-xs text-[#D8C7B4]">Active Branches / Tables</div>
                  <div className="text-2xl font-extrabold font-mono text-[#F6EFE4] mt-1">
                    {detail.branches.length} / {detail.metrics.tableCount}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-xs text-[#D8C7B4]">Staff / Menu Items</div>
                  <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1">
                    {detail.staff.length} / {detail.metrics.menuItemCount}
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'Restaurant Information' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {[
                  ['Restaurant Name', detail.restaurant.name],
                  ['Tenant Org ID', detail.restaurant.clerk_org_id],
                  ['Category / Cuisine', detail.restaurant.cuisine || '—'],
                  ['Phone', detail.restaurant.phone || '—'],
                  ['Email', detail.restaurant.email || '—'],
                  ['Website', detail.restaurant.website || '—'],
                  ['Legal Name', detail.restaurant.legal_name || '—'],
                  ['GSTIN / FSSAI', `${detail.restaurant.gstin || 'Exempt'} · ${detail.restaurant.fssai_license || '—'}`],
                  ['City / State / Country', `${detail.restaurant.city || '—'}, ${detail.restaurant.state || '—'}, ${detail.restaurant.country || 'India'}`],
                  ['Legal Address', detail.restaurant.legal_address || '—'],
                ].map(([label, val]) => (
                  <div key={String(label)} className="p-3.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                    <div className="text-[#D8C7B4]">{label}</div>
                    <div className="text-[#F6EFE4] font-semibold mt-1">{String(val)}</div>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'Owner Account' && (
              <div className="space-y-3">
                {detail.owners.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No Owner assigned to this restaurant yet.</div>
                ) : (
                  detail.owners.map((o) => (
                    <div key={o.id} className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-[#F6EFE4]">{o.full_name}</div>
                        <div className="text-xs text-[#D8C7B4]">{o.email} · {o.phone || 'No phone'}</div>
                        <div className="flex items-center gap-2 pt-1">
                          <StatusBadge value={o.status} />
                          <StatusBadge value={o.mfa_enabled ? 'MFA_ENABLED' : 'MFA_PENDING'} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResetOwnerFromDetail(o.id)}
                        className="px-3.5 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Initiate Credential Reset
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'Subscription' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Current Plan</div>
                  <div className="text-base font-bold text-[#E6B15C] mt-1">{detail.restaurant.plan_code || 'Unassigned'}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Subscription Status</div>
                  <div className="mt-1"><StatusBadge value={String(detail.restaurant.sub_status || 'NONE')} /></div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Billing Cycle</div>
                  <div className="text-base font-bold text-[#F6EFE4] mt-1">{String(detail.restaurant.billing_cycle || 'MONTHLY')}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Renewal Date</div>
                  <div className="text-xs font-mono text-[#F6EFE4] mt-1">{String(detail.restaurant.renews_at || '—')}</div>
                </div>
              </div>
            )}

            {detailTab === 'Staff Summary' && (
              <div className="overflow-x-auto">
                {detail.staff.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No team members assigned yet.</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-[#D8C7B4] border-b border-[#4E2F23]">
                      <tr>
                        <th className="py-2 pr-4">Name</th>
                        <th className="py-2 pr-4">Identifier</th>
                        <th className="py-2 pr-4">Role</th>
                        <th className="py-2 pr-4">MFA</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#4E2F23]">
                      {detail.staff.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-4 font-semibold text-[#F6EFE4]">{s.full_name}</td>
                          <td className="py-2.5 pr-4 font-mono text-[#D8C7B4]">{s.email || s.username || '—'}</td>
                          <td className="py-2.5 pr-4"><StatusBadge value={s.role} /></td>
                          <td className="py-2.5 pr-4">{s.mfa_enabled ? 'Enabled' : 'Pending'}</td>
                          <td className="py-2.5"><StatusBadge value={s.membership_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {detailTab === 'Orders & Operations' && (
              <div className="overflow-x-auto">
                {detail.recentOrders.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No orders placed for this tenant yet.</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-[#D8C7B4] border-b border-[#4E2F23]">
                      <tr>
                        <th className="py-2 pr-4">Order #</th>
                        <th className="py-2 pr-4">Source</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4">Total</th>
                        <th className="py-2">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#4E2F23]">
                      {detail.recentOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 pr-4 font-mono font-bold text-[#F6EFE4]">{o.order_number}</td>
                          <td className="py-2.5 pr-4">{o.source}</td>
                          <td className="py-2.5 pr-4"><StatusBadge value={o.status} /></td>
                          <td className="py-2.5 pr-4 font-mono text-[#E6B15C]">{formatPaise(o.total_paise)}</td>
                          <td className="py-2.5 font-mono text-[#D8C7B4]">{o.created_at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {detailTab === 'Usage Analytics' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Completed Orders</div>
                  <div className="text-xl font-bold font-mono text-[#22C55E] mt-1">{detail.metrics.completed_orders || 0}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Cancelled Orders</div>
                  <div className="text-xl font-bold font-mono text-[#EF4444] mt-1">{detail.metrics.cancelled_orders || 0}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                  <div className="text-[#D8C7B4]">Configured Branches</div>
                  <div className="text-xl font-bold font-mono text-[#F6EFE4] mt-1">{detail.branches.length}</div>
                </div>
              </div>
            )}

            {detailTab === 'Activity History' && (
              <div className="space-y-2">
                {detail.auditHistory.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No audit records for this restaurant yet.</div>
                ) : (
                  detail.auditHistory.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#E6B15C]">{a.action}</span>
                        <span className="text-[#D8C7B4]"> · {a.actor_name || 'System'}</span>
                        {a.reason && <span className="text-[#D8C7B4]"> · {a.reason}</span>}
                      </div>
                      <span className="font-mono text-[#D8C7B4]">{a.created_at}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'Security' && (
              <div className="space-y-2">
                {detail.securityEvents.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No security events recorded for this tenant's staff.</div>
                ) : (
                  detail.securityEvents.map((s) => (
                    <div key={s.id} className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <StatusBadge value={s.severity} />
                        <span className="font-mono text-[#F6EFE4]">{s.event_type}</span>
                        <span className="text-[#D8C7B4]">{s.email || ''}</span>
                      </div>
                      <span className="font-mono text-[#D8C7B4]">{s.ip_address || ''} · {s.created_at}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'Support History' && (
              <div className="space-y-2">
                {detail.tickets.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4]">No support tickets raised by this restaurant.</div>
                ) : (
                  detail.tickets.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#F6EFE4]">{t.subject}</div>
                        <div className="text-[#D8C7B4] font-mono mt-0.5">{t.id} · {t.created_at}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge value={t.priority} />
                        <StatusBadge value={t.status} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {confirmState && (
          <ConfirmActionModal
            title={confirmState.title}
            description={confirmState.description}
            confirmLabel={confirmState.status === 'ACTIVE' ? 'Confirm Activation' : 'Confirm Status Change'}
            danger={confirmState.danger}
            reason={confirmReason}
            onReasonChange={setConfirmReason}
            busy={confirmBusy}
            onConfirm={handleConfirmStatus}
            onCancel={() => {
              setConfirmState(null);
              setConfirmReason('');
            }}
          />
        )}
      </div>
    );
  }

  // Main Directory View
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Restaurant Management</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Provision tenants, assign Owners securely, control status, and inspect multi-branch operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={exportDirectoryCsv}
            className="px-3.5 py-2.5 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setStep(1);
              setWizResult(null);
              onSetWizardOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Restaurant
          </button>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#D8C7B4] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, Owner, email, phone..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4] focus:border-[#E6B15C] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="INACTIVE">Inactive / Pending</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="EXPIRED">Expired / Past Due</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
          >
            <option value="ALL">All Plans</option>
            {overview.plans.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
          >
            <option value="ALL">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="lg:col-span-2 relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowColumnsMenu((v) => !v)}
              className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#D8C7B4] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Columns
            </button>
            {showColumnsMenu && (
              <div className="absolute right-0 top-11 z-20 w-44 rounded-xl bg-[#1C0E09] border border-[#4E2F23] p-3 shadow-xl space-y-2 text-xs">
                {Object.entries(visibleCols).map(([k, v]) => (
                  <label key={k} className="flex items-center gap-2 cursor-pointer text-[#F6EFE4] capitalize">
                    <input
                      type="checkbox"
                      checked={v}
                      onChange={() => setVisibleCols((prev) => ({ ...prev, [k]: !prev[k as keyof typeof prev] }))}
                      className="accent-[#B4532A]"
                    />
                    {k}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bulk Actions Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#4E2F23] text-xs">
            <span className="font-semibold text-[#E6B15C]">{selectedIds.length} restaurant(s) selected</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    mode: 'bulk',
                    ids: selectedIds,
                    status: 'ACTIVE',
                    title: 'Bulk Activate Restaurants',
                    description: `Activate ${selectedIds.length} selected restaurant tenant(s).`,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#22C55E] text-[#1C0E09] font-bold cursor-pointer"
              >
                Activate Selected
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    mode: 'bulk',
                    ids: selectedIds,
                    status: 'SUSPENDED',
                    title: 'Bulk Suspend Restaurants',
                    description: `Suspend ${selectedIds.length} selected restaurant tenant(s).`,
                    danger: true,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#EF4444]/20 text-[#EF4444] font-bold cursor-pointer"
              >
                Suspend Selected
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
              <tr>
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all restaurants on page"
                    checked={paged.length > 0 && paged.every((r) => selectedIds.includes(r.id))}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds(Array.from(new Set([...selectedIds, ...paged.map((r) => r.id)])));
                      else setSelectedIds(selectedIds.filter((id) => !paged.some((r) => r.id === id)));
                    }}
                    className="accent-[#B4532A]"
                  />
                </th>
                <th className="py-3 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('name');
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    }}
                    className="font-semibold hover:text-white cursor-pointer"
                  >
                    Restaurant
                  </button>
                </th>
                {visibleCols.owner && <th className="py-3 px-3">Owner</th>}
                {visibleCols.contact && <th className="py-3 px-3">Contact</th>}
                {visibleCols.location && <th className="py-3 px-3">Location</th>}
                {visibleCols.plan && <th className="py-3 px-3">Subscription</th>}
                {visibleCols.status && <th className="py-3 px-3">Status</th>}
                {visibleCols.dates && <th className="py-3 px-3">Registered / Active</th>}
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E2F23]">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#D8C7B4]">
                    No restaurants match the selected filters.
                  </td>
                </tr>
              ) : (
                paged.map((r) => (
                  <tr key={r.id} className="hover:bg-[#2B1710] transition-colors">
                    <td className="py-3.5 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedIds([...selectedIds, r.id]);
                          else setSelectedIds(selectedIds.filter((id) => id !== r.id));
                        }}
                        className="accent-[#B4532A]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#B4532A]/20 border border-[#B4532A]/40 flex items-center justify-center shrink-0 text-[#F4D08A] font-bold">
                          {r.logo_url ? (
                            <img src={r.logo_url} alt={r.name} className="w-full h-full object-cover rounded-lg" />
                          ) : (
                            <Building2 className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <button
                            type="button"
                            onClick={() => openRestaurantDetail(r.id)}
                            className="font-bold text-[#F6EFE4] hover:text-[#E6B15C] text-left cursor-pointer"
                          >
                            {r.name}
                          </button>
                          <div className="text-[11px] font-mono text-[#D8C7B4]">{r.id}</div>
                        </div>
                      </div>
                    </td>
                    {visibleCols.owner && (
                      <td className="py-3.5 px-3">
                        <div className="text-[#F6EFE4] font-medium">{r.owner_name || 'Unassigned'}</div>
                        <div className="text-[11px] text-[#D8C7B4]">{r.owner_email || '—'}</div>
                      </td>
                    )}
                    {visibleCols.contact && <td className="py-3.5 px-3 text-[#D8C7B4] font-mono">{r.phone || '—'}</td>}
                    {visibleCols.location && (
                      <td className="py-3.5 px-3 text-[#D8C7B4]">
                        {r.city ? `${r.city}, ${r.state || ''}` : '—'}
                      </td>
                    )}
                    {visibleCols.plan && (
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-[#E6B15C]">{r.plan_code || 'NONE'}</div>
                        <div className="mt-0.5"><StatusBadge value={r.sub_status || 'NONE'} /></div>
                      </td>
                    )}
                    {visibleCols.status && (
                      <td className="py-3.5 px-3">
                        <StatusBadge value={r.operational_state === 'INACTIVE' ? 'INACTIVE' : r.status} />
                      </td>
                    )}
                    {visibleCols.dates && (
                      <td className="py-3.5 px-3 font-mono text-[11px] text-[#D8C7B4]">
                        <div>Reg: {r.created_at.slice(0, 10)}</div>
                        <div>Orders: {r.order_count}</div>
                      </td>
                    )}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRestaurantDetail(r.id)}
                          title="View Details"
                          className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#D8C7B4] hover:text-white cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {r.status !== 'ACTIVE' || r.operational_state === 'INACTIVE' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                mode: 'single',
                                ids: [r.id],
                                status: 'ACTIVE',
                                title: 'Activate Restaurant',
                                description: `Activate ${r.name} and unlock live operations.`,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#22C55E]/15 text-[#22C55E] font-bold hover:bg-[#22C55E]/25 cursor-pointer"
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                mode: 'single',
                                ids: [r.id],
                                status: 'SUSPENDED',
                                title: 'Suspend Restaurant',
                                description: `Place ${r.name} on suspension hold. Requires audit reason.`,
                                danger: true,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#EF4444]/15 text-[#EF4444] font-bold hover:bg-[#EF4444]/25 cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#4E2F23] flex items-center justify-between text-xs text-[#D8C7B4]">
          <span>
            Showing {paged.length} of {filtered.length} restaurant(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded-lg border border-[#4E2F23] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono text-[#F6EFE4]">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded-lg border border-[#4E2F23] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* 4-Step Add Restaurant Wizard Modal */}
      {wizardOpen && (
        <AdminModal
          title="Provision New Restaurant Tenant"
          subtitle={`Step ${step} of 4 · Isolated organization & Owner account provisioning`}
          onClose={() => onSetWizardOpen(false)}
          maxWidth="max-w-3xl"
        >
          {wizResult ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 text-xs text-[#86EFAC] flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm text-white">Restaurant & Owner Provisioned Successfully</div>
                  <div className="mt-1">
                    Tenant ID: <span className="font-mono">{wizResult.restaurantId}</span> · Slug: <span className="font-mono">{wizResult.slug}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23] space-y-2 text-xs">
                <div className="font-bold text-[#E6B15C]">Secure One-Time Owner Activation Link (No plaintext password stored)</div>
                <p className="text-[#D8C7B4]">
                  Share this one-time activation link with the restaurant Owner so they can set their own password and configure mandatory MFA.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}${wizResult.activationPath}`}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#2B1710] border border-[#4E2F23] font-mono text-[11px] text-[#F6EFE4]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${window.location.origin}${wizResult.activationPath}`);
                      onToast('Activation link copied to clipboard.');
                    }}
                    className="px-3 py-2 rounded-lg bg-[#B4532A] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onSetWizardOpen(false);
                    setWizResult(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] font-bold text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Stepper */}
              <div className="grid grid-cols-4 gap-2 text-[11px] font-semibold">
                {['1. Restaurant Info', '2. Owner Account', '3. Subscription', '4. Confirm'].map((label, i) => (
                  <div
                    key={label}
                    className={`px-3 py-2 rounded-lg border text-center ${
                      step === i + 1
                        ? 'bg-[#B4532A] border-[#E6B15C] text-white'
                        : step > i + 1
                          ? 'bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E]'
                          : 'bg-[#1C0E09] border-[#4E2F23] text-[#D8C7B4]'
                    }`}
                  >
                    {label}
                  </div>
                ))}
              </div>

              {step === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Restaurant Name *</label>
                    <input value={wiz.name} onChange={(e) => setWiz({ ...wiz, name: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Category / Cuisine</label>
                    <input value={wiz.cuisine} onChange={(e) => setWiz({ ...wiz, cuisine: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Contact Phone *</label>
                    <input value={wiz.phone} onChange={(e) => setWiz({ ...wiz, phone: e.target.value })} required placeholder="+91 98200 11223" className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Business Email *</label>
                    <input type="email" value={wiz.email} onChange={(e) => setWiz({ ...wiz, email: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Website (Optional)</label>
                    <input value={wiz.website} onChange={(e) => setWiz({ ...wiz, website: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">GSTIN (Optional) & FSSAI</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input value={wiz.gstin} onChange={(e) => setWiz({ ...wiz, gstin: e.target.value })} placeholder="GSTIN" className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                      <input value={wiz.fssaiLicense} onChange={(e) => setWiz({ ...wiz, fssaiLicense: e.target.value })} placeholder="FSSAI No." className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#D8C7B4] mb-1">Street Address *</label>
                    <input value={wiz.address} onChange={(e) => setWiz({ ...wiz, address: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">City *</label>
                    <input value={wiz.city} onChange={(e) => setWiz({ ...wiz, city: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">State & Postal Code *</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input value={wiz.state} onChange={(e) => setWiz({ ...wiz, state: e.target.value })} placeholder="State" required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                      <input value={wiz.postalCode} onChange={(e) => setWiz({ ...wiz, postalCode: e.target.value })} placeholder="PIN" className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#B4532A]/15 border border-[#E6B15C]/30 text-[#F4D08A] flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#E6B15C]" />
                    <span>
                      Owners cannot self-register or change login credentials directly. SANJU provisions the Owner with role <strong>OWNER</strong>, generates a secure one-time activation link, and requires MFA upon activation.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[#D8C7B4] mb-1">Owner Full Name *</label>
                      <input value={wiz.ownerFullName} onChange={(e) => setWiz({ ...wiz, ownerFullName: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                    </div>
                    <div>
                      <label className="block text-[#D8C7B4] mb-1">Owner Login Email *</label>
                      <input type="email" value={wiz.ownerEmail} onChange={(e) => setWiz({ ...wiz, ownerEmail: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                    </div>
                    <div>
                      <label className="block text-[#D8C7B4] mb-1">Owner Contact Number *</label>
                      <input value={wiz.ownerPhone} onChange={(e) => setWiz({ ...wiz, ownerPhone: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
                    </div>
                    <div>
                      <label className="block text-[#D8C7B4] mb-1">Activation Method</label>
                      <select
                        value={wiz.activationMethod}
                        onChange={(e) => setWiz({ ...wiz, activationMethod: e.target.value as 'ACTIVATION_LINK' | 'INVITE_EMAIL' })}
                        className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white"
                      >
                        <option value="ACTIVATION_LINK">One-Time Password Setup Link (Recommended)</option>
                        <option value="INVITE_EMAIL">Email Invitation Token</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Subscription Plan</label>
                    <select value={wiz.planCode} onChange={(e) => setWiz({ ...wiz, planCode: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white">
                      {overview.plans.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name} ({formatPaise(p.monthly_price_paise)}/mo)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Billing Cycle</label>
                    <select
                      value={wiz.billingCycle}
                      onChange={(e) => setWiz({ ...wiz, billingCycle: e.target.value as 'MONTHLY' | 'ANNUAL' })}
                      className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white"
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="ANNUAL">Annual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Initial Status</label>
                    <select
                      value={wiz.initialStatus}
                      onChange={(e) => setWiz({ ...wiz, initialStatus: e.target.value as 'TRIAL' | 'ACTIVE' })}
                      className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white"
                    >
                      <option value="TRIAL">Trial Evaluation</option>
                      <option value="ACTIVE">Active Tenant</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#D8C7B4] mb-1">Trial Duration (Days)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={wiz.trialDays}
                      onChange={(e) => setWiz({ ...wiz, trialDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer text-[#F6EFE4]">
                    <input type="checkbox" checked={wiz.autoRenew} onChange={(e) => setWiz({ ...wiz, autoRenew: e.target.checked })} className="accent-[#B4532A]" />
                    Enable automatic subscription renewal tracking
                  </label>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23] grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div><span className="text-[#D8C7B4]">Restaurant:</span> <strong className="text-white">{wiz.name}</strong></div>
                    <div><span className="text-[#D8C7B4]">Location:</span> <strong className="text-white">{wiz.city}, {wiz.state}</strong></div>
                    <div><span className="text-[#D8C7B4]">Owner:</span> <strong className="text-white">{wiz.ownerFullName} ({wiz.ownerEmail})</strong></div>
                    <div><span className="text-[#D8C7B4]">Plan:</span> <strong className="text-[#E6B15C]">{wiz.planCode} ({wiz.billingCycle}) · {wiz.initialStatus}</strong></div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-[#4E2F23]">
                <button
                  type="button"
                  disabled={step === 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
                  className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs font-semibold text-[#D8C7B4] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                {step < 4 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
                    className="px-5 py-2.5 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
                  >
                    Continue
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={wizSubmitting}
                    onClick={handleWizardSubmit}
                    className="px-5 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {wizSubmitting ? 'Provisioning...' : 'Confirm & Provision Tenant'}
                  </button>
                )}
              </div>
            </div>
          )}
        </AdminModal>
      )}

      {/* Edit Restaurant Modal */}
      {editingRest && (
        <AdminModal title={`Edit ${editingRest.name}`} onClose={() => setEditingRest(null)}>
          <form onSubmit={handleSaveEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block text-[#D8C7B4] mb-1">Restaurant Name</label>
              <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Cuisine</label>
              <input value={editForm.cuisine} onChange={(e) => setEditForm({ ...editForm, cuisine: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Phone</label>
              <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Email</label>
              <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">City</label>
              <input value={editForm.city} onChange={(e) => setEditForm({ ...editForm, city: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">State</label>
              <input value={editForm.state} onChange={(e) => setEditForm({ ...editForm, state: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">GSTIN</label>
              <input value={editForm.gstin} onChange={(e) => setEditForm({ ...editForm, gstin: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">FSSAI License</label>
              <input value={editForm.fssaiLicense} onChange={(e) => setEditForm({ ...editForm, fssaiLicense: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingRest(null)} className="px-4 py-2 rounded-xl border border-[#4E2F23] text-[#D8C7B4] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] font-bold cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.status === 'ACTIVE' ? 'Confirm Activation' : 'Confirm Status Change'}
          danger={confirmState.danger}
          reason={confirmReason}
          onReasonChange={setConfirmReason}
          busy={confirmBusy}
          onConfirm={handleConfirmStatus}
          onCancel={() => {
            setConfirmState(null);
            setConfirmReason('');
          }}
        />
      )}
    </div>
  );
}
