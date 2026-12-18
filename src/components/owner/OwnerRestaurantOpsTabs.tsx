import { useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  LayoutGrid,
  Move,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatPaise, type MenuCategory, type MenuItem } from '../../types/sanju';
import {
  ConfirmDialog,
  LOCAL_HERO_IMAGE,
  OwnerEmptyState,
  OwnerModal,
  OwnerStatusBadge,
  resolveLocalDishImage,
  type OwnerBranch,
  type OwnerCommandCenterPayload,
  type OwnerFloor,
  type OwnerModuleId,
  type OwnerTable,
} from './ownerTypes';

export function OwnerProfileModule({
  restaurantId,
  data,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (path: string) => void;
}) {
  const r = data.restaurant;
  const parsedHours = data.liveStatus.openingHours || {};
  const parsedSocial = (() => {
    try {
      return JSON.parse(String(r.social_links_json || '{}')) as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const parsedDining = (() => {
    try {
      return JSON.parse(String(r.dining_options_json || '{"dineIn":true,"takeaway":true,"qrOrdering":true}')) as Record<
        string,
        boolean
      >;
    } catch {
      return { dineIn: true, takeaway: true, qrOrdering: true };
    }
  })();

  const [name, setName] = useState(String(r.name || ''));
  const [description, setDescription] = useState(String(r.description || ''));
  const [category, setCategory] = useState(String(r.category || 'Fine Dining'));
  const [cuisine, setCuisine] = useState(String(r.cuisine || ''));
  const [phone, setPhone] = useState(String(r.phone || ''));
  const [email, setEmail] = useState(String(r.email || ''));
  const [website, setWebsite] = useState(String(r.website || ''));
  const [city, setCity] = useState(String(r.city || ''));
  const [stateName, setStateName] = useState(String(r.state || ''));
  const [country, setCountry] = useState(String(r.country || 'India'));
  const [postalCode, setPostalCode] = useState(String(r.postal_code || ''));
  const [capacity, setCapacity] = useState(Number(r.capacity || 60));
  const [publicStatus, setPublicStatus] = useState<'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED'>(
    (String(r.public_page_status || 'PUBLISHED') as 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED')
  );
  const [hoursMonSat, setHoursMonSat] = useState(parsedHours.mon || '11:00 AM - 11:30 PM');
  const [hoursSun, setHoursSun] = useState(parsedHours.sun || '11:00 AM - 11:30 PM');
  const [instagram, setInstagram] = useState(parsedSocial.instagram || '');
  const [facebook, setFacebook] = useState(parsedSocial.facebook || '');
  const [dineIn, setDineIn] = useState(Boolean(parsedDining.dineIn ?? true));
  const [takeaway, setTakeaway] = useState(Boolean(parsedDining.takeaway ?? true));
  const [qrOrdering, setQrOrdering] = useState(Boolean(parsedDining.qrOrdering ?? true));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={LOCAL_HERO_IMAGE}
            alt={name}
            className="w-16 h-16 rounded-2xl object-cover border border-[#E5D9C8]"
          />
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-extrabold text-[#2B1710]">{name || 'Restaurant Profile'}</h2>
              <OwnerStatusBadge status={publicStatus} />
            </div>
            <p className="text-xs text-[#6B4E42] mt-0.5">
              Public Menu Slug: <span className="font-mono text-[#B4532A]">/menu/{String(r.slug || '')}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {Boolean(r.slug) && (
            <button
              type="button"
              onClick={() => onNavigateRoute(`/menu/${String(r.slug)}`)}
              className="px-4 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] hover:bg-[#F6EFE4] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Preview Public Page
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onRunAction(
                () =>
                  apiRequest(`/api/owner/${restaurantId}/profile`, {
                    method: 'PUT',
                    body: { publicPageStatus: publicStatus === 'PUBLISHED' ? 'UNPUBLISHED' : 'PUBLISHED' },
                  }),
                publicStatus === 'PUBLISHED' ? 'Public page unpublished.' : 'Public page published.'
              )
            }
            className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
          >
            {publicStatus === 'PUBLISHED' ? 'Unpublish Page' : 'Publish Public Page'}
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAction(
            () =>
              apiRequest(`/api/owner/${restaurantId}/profile`, {
                method: 'PUT',
                body: {
                  name,
                  description,
                  category,
                  cuisine,
                  phone,
                  email,
                  website,
                  city,
                  state: stateName,
                  country,
                  postalCode,
                  capacity: Number(capacity) || 40,
                  publicPageStatus: publicStatus,
                  openingHours: { mon: hoursMonSat, tue: hoursMonSat, wed: hoursMonSat, thu: hoursMonSat, fri: hoursMonSat, sat: hoursMonSat, sun: hoursSun },
                  socialLinks: { instagram, facebook },
                  diningOptions: { dineIn, takeaway, qrOrdering },
                },
              }),
            'Restaurant profile & public page updated.'
          );
        }}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6"
      >
        <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-5">
          <h3 className="text-base font-bold text-[#2B1710]">Basic Details & Location</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Restaurant Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Category</label>
              <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Cuisine Type</label>
              <input type="text" value={cuisine} onChange={(e) => setCuisine(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Seating Capacity</label>
              <input type="number" min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Business Phone</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Public Contact Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Restaurant Description</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-[#EFE5D5]">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">City</label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">State</label>
              <input type="text" value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Country</label>
              <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Postal Code</label>
              <input type="text" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFE5D5]">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Mon–Sat Hours</label>
              <input type="text" value={hoursMonSat} onChange={(e) => setHoursMonSat(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Sunday Hours</label>
              <input type="text" value={hoursSun} onChange={(e) => setHoursSun(e.target.value)} className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#EFE5D5]">
            <div className="flex flex-wrap gap-4 text-xs text-[#2B1710]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dineIn} onChange={(e) => setDineIn(e.target.checked)} className="accent-[#B4532A]" />
                Dine-In Service
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={takeaway} onChange={(e) => setTakeaway(e.target.checked)} className="accent-[#B4532A]" />
                Takeaway Counter
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={qrOrdering} onChange={(e) => setQrOrdering(e.target.checked)} className="accent-[#B4532A]" />
                Table QR Ordering
              </label>
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#B4532A] hover:bg-[#933F1D] text-white text-xs font-bold cursor-pointer">
              Save Restaurant Profile
            </button>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-5">
          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E6B15C]" /> Compliance & Legal Record
            </h3>
            <p className="text-[11px] text-[#6B4E42]">
              Legal entity and tax compliance fields are verified by SANJU Super Admin. Submit a support ticket to request legal updates.
            </p>
            <div className="space-y-2 text-xs pt-2 border-t border-[#EFE5D5]">
              <div className="flex justify-between">
                <span className="text-[#6B4E42]">Legal Name</span>
                <span className="font-semibold text-[#2B1710]">{String(r.legal_name || '—')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B4E42]">GSTIN</span>
                <span className="font-mono font-semibold text-[#2B1710]">{String(r.gstin || 'Not Provided')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B4E42]">FSSAI License</span>
                <span className="font-mono font-semibold text-[#2B1710]">{String(r.fssai_license || '—')}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#B4532A]" /> Web & Social Links
            </h3>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Website URL</label>
              <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Instagram Handle</label>
              <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@restaurant" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Facebook Page</label>
              <input type="text" value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="facebook.com/..." className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Public Status</label>
              <select value={publicStatus} onChange={(e) => setPublicStatus(e.target.value as typeof publicStatus)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]">
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="UNPUBLISHED">UNPUBLISHED</option>
              </select>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

export function OwnerBranchesModule({
  restaurantId,
  data,
  staffMembers,
  onRunAction,
  onOpenUpgrade,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  staffMembers: Array<{ user_id: string; full_name: string; role: string }>;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onOpenUpgrade: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [editingBranch, setEditingBranch] = useState<OwnerBranch | null>(null);

  const maxBranches = data.subscription?.max_branches ?? 1;
  const limitReached = data.branches.length >= maxBranches;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Branch Management</h2>
          <p className="text-xs text-[#6B4E42]">
            {data.branches.length} of {maxBranches} permitted branches on your {data.subscription?.plan_name || 'current'} plan
          </p>
        </div>
        {limitReached ? (
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="px-4 py-2 rounded-xl bg-[#E6B15C] text-[#2B1710] text-xs font-bold cursor-pointer"
          >
            Branch Limit Reached · Upgrade Plan
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add New Branch
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {data.branches.map((b) => (
          <div key={b.id} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#B4532A]" />
                  <h3 className="text-sm font-bold text-[#2B1710]">{b.name}</h3>
                </div>
                <p className="text-xs text-[#6B4E42] mt-1">{b.address}</p>
              </div>
              <OwnerStatusBadge status={b.operating_status || 'ACTIVE'} />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EFE5D5] text-xs">
              <div>
                <div className="text-[11px] text-[#6B4E42]">Orders Today</div>
                <div className="font-mono font-bold text-[#2B1710] mt-0.5">{b.orders_today ?? 0}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B4E42]">Revenue Today</div>
                <div className="font-mono font-bold text-[#16A34A] mt-0.5">{formatPaise(b.revenue_today_paise ?? 0)}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[#EFE5D5]">
              <span className="text-[#6B4E42]">
                Manager: <span className="font-semibold text-[#2B1710]">{b.manager_name || 'Unassigned'}</span>
              </span>
              <button
                type="button"
                onClick={() => setEditingBranch(b)}
                className="text-xs font-bold text-[#B4532A] hover:text-[#933F1D] inline-flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Configure
              </button>
            </div>
          </div>
        ))}
      </div>

      <OwnerModal open={showAdd} onClose={() => setShowAdd(false)} title="Add Restaurant Branch">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAction(
              async () => {
                await apiRequest(`/api/restaurants/${restaurantId}/branches`, {
                  method: 'POST',
                  body: { name, address, phone },
                });
                setName('');
                setAddress('');
                setPhone('');
                setShowAdd(false);
              },
              'Branch created successfully.'
            );
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Branch Name</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bandra West Flagship" className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Address</label>
            <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Full street address" className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Branch Phone</label>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] text-xs font-semibold text-[#44261B] cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">Create Branch</button>
          </div>
        </form>
      </OwnerModal>

      <OwnerModal open={Boolean(editingBranch)} onClose={() => setEditingBranch(null)} title={`Configure ${editingBranch?.name || 'Branch'}`}>
        {editingBranch && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(
                async () => {
                  await apiRequest(`/api/owner/${restaurantId}/branches/${editingBranch.id}`, {
                    method: 'PATCH',
                    body: {
                      name: editingBranch.name,
                      address: editingBranch.address,
                      phone: editingBranch.phone,
                      operatingStatus: editingBranch.operating_status || 'ACTIVE',
                      managerUserId: editingBranch.manager_user_id || '',
                    },
                  });
                  setEditingBranch(null);
                },
                'Branch configuration saved.'
              );
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Branch Name</label>
              <input
                type="text"
                required
                value={editingBranch.name}
                onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Address</label>
              <input
                type="text"
                required
                value={editingBranch.address}
                onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Status</label>
                <select
                  value={editingBranch.operating_status || 'ACTIVE'}
                  onChange={(e) => setEditingBranch({ ...editingBranch, operating_status: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="PAUSED">PAUSED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Assigned Manager</label>
                <select
                  value={editingBranch.manager_user_id || ''}
                  onChange={(e) => setEditingBranch({ ...editingBranch, manager_user_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
                >
                  <option value="">Unassigned</option>
                  {staffMembers
                    .filter((m) => m.role === 'MANAGER' || m.role === 'OWNER')
                    .map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name} ({m.role})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingBranch(null)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] text-xs font-semibold text-[#44261B] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">Save Changes</button>
            </div>
          </form>
        )}
      </OwnerModal>
    </div>
  );
}

export function OwnerTablesModule({
  restaurantId,
  data,
  onRunAction,
  onNavigateModule,
}: {
  restaurantId: string;
  data: OwnerCommandCenterPayload;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateModule: (m: OwnerModuleId) => void;
}) {
  const [subTab, setSubTab] = useState<'designer' | 'reservations'>('designer');
  const [selectedFloorId, setSelectedFloorId] = useState<string>(data.floors[0]?.id || '');
  const [newFloorName, setNewFloorName] = useState('');
  const [newTableCode, setNewTableCode] = useState('');
  const [newTableCap, setNewTableCap] = useState(4);
  const [selectedTable, setSelectedTable] = useState<OwnerTable | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnerTable | null>(null);

  const [reservations, setReservations] = useState<
    Array<{
      id: string;
      customer_name: string;
      customer_phone: string;
      party_size: number;
      reserved_for: string;
      status: string;
      table_code: string | null;
      branch_name: string;
    }>
  >([]);
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resParty, setResParty] = useState(4);
  const [resTime, setResTime] = useState('');
  const [resStatus, setResStatus] = useState<'CONFIRMED' | 'WAITLIST'>('CONFIRMED');

  useEffect(() => {
    if (!selectedFloorId && data.floors[0]) {
      setSelectedFloorId(data.floors[0].id);
    }
  }, [data.floors, selectedFloorId]);

  useEffect(() => {
    apiRequest<{ reservations: typeof reservations }>(`/api/owner/${restaurantId}/reservations`)
      .then((res) => setReservations(res.reservations))
      .catch(() => {});
  }, [restaurantId, subTab]);

  const activeFloorTables = data.tables.filter((t) => !selectedFloorId || t.floor_id === selectedFloorId);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('designer')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'designer' ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
            }`}
          >
            Interactive Floor & Table Designer
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reservations')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'reservations' ? 'bg-[#B4532A] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
            }`}
          >
            Reservations & Waitlist ({reservations.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigateModule('qr')}
          className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] hover:bg-[#F6EFE4] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5 text-[#B4532A]" /> Manage Table QR Standees
        </button>
      </div>

      {subTab === 'designer' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const branchId = data.branches[0]?.id;
                if (!branchId) return;
                onRunAction(
                  async () => {
                    await apiRequest(`/api/restaurants/${restaurantId}/floors`, {
                      method: 'POST',
                      body: { branchId, name: newFloorName },
                    });
                    setNewFloorName('');
                  },
                  'Dining floor/zone added.'
                );
              }}
              className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#2B1710]">Add Floor / Dining Zone</h3>
              <input type="text" required value={newFloorName} onChange={(e) => setNewFloorName(e.target.value)} placeholder="e.g. Rooftop Lounge" className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]" />
              <button type="submit" className="w-full py-2 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">
                Add Floor
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const branchId = data.branches[0]?.id;
                const floorId = selectedFloorId || data.floors[0]?.id;
                if (!branchId || !floorId) return;
                onRunAction(
                  async () => {
                    await apiRequest(`/api/restaurants/${restaurantId}/tables`, {
                      method: 'POST',
                      body: { branchId, floorId, code: newTableCode, capacity: newTableCap },
                    });
                    setNewTableCode('');
                  },
                  'Table & unique QR code created.'
                );
              }}
              className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#2B1710]">Add Table + Auto QR</h3>
              <div className="grid grid-cols-2 gap-3">
                <input type="text" required value={newTableCode} onChange={(e) => setNewTableCode(e.target.value)} placeholder="Code (e.g. T-09)" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
                <input type="number" min={1} max={30} value={newTableCap} onChange={(e) => setNewTableCap(Number(e.target.value))} placeholder="Seats" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
                Create Table
              </button>
            </form>

            {selectedTable && (
              <div className="rounded-2xl bg-[#FAF5ED] border border-[#B4532A]/40 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
                    <Move className="w-4 h-4 text-[#B4532A]" /> Customize {selectedTable.code}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedTable)}
                    className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    title="Delete table"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#6B4E42] mb-1">Table Shape</label>
                    <select
                      value={selectedTable.shape || 'SQUARE'}
                      onChange={(e) =>
                        setSelectedTable({ ...selectedTable, shape: e.target.value as 'SQUARE' | 'ROUND' | 'RECT' })
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs"
                    >
                      <option value="SQUARE">Square</option>
                      <option value="ROUND">Round</option>
                      <option value="RECT">Rectangular</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#6B4E42] mb-1">Seats</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={selectedTable.capacity}
                      onChange={(e) => setSelectedTable({ ...selectedTable, capacity: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#6B4E42] mb-1">Position X (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={700}
                      step={20}
                      value={selectedTable.pos_x ?? 40}
                      onChange={(e) => setSelectedTable({ ...selectedTable, pos_x: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#6B4E42] mb-1">Position Y (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={420}
                      step={20}
                      value={selectedTable.pos_y ?? 40}
                      onChange={(e) => setSelectedTable({ ...selectedTable, pos_y: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(
                        () =>
                          apiRequest(`/api/owner/${restaurantId}/tables/${selectedTable.id}/layout`, {
                            method: 'PATCH',
                            body: {
                              capacity: selectedTable.capacity,
                              shape: selectedTable.shape || 'SQUARE',
                              posX: selectedTable.pos_x ?? 40,
                              posY: selectedTable.pos_y ?? 40,
                              widthPx: selectedTable.shape === 'RECT' ? 140 : 104,
                              heightPx: 92,
                            },
                          }),
                        `Floor layout saved for ${selectedTable.code}.`
                      )
                    }
                    className="flex-1 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
                  >
                    Save Layout
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(
                        () =>
                          apiRequest(`/api/ops/${restaurantId}/tables/${selectedTable.id}`, {
                            method: 'PATCH',
                            body: { status: selectedTable.status === 'AVAILABLE' ? 'RESERVED' : 'AVAILABLE', closeSession: selectedTable.status !== 'AVAILABLE' },
                          }),
                        'Table status updated.'
                      )
                    }
                    className="px-3 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] cursor-pointer"
                  >
                    Toggle Free/Hold
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(data.floors as OwnerFloor[]).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFloorId(f.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      selectedFloorId === f.id ? 'bg-[#2B1710] text-white' : 'bg-[#EFE5D5] text-[#44261B]'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#6B4E42]">Click any table to reposition, resize shape, or update status</span>
            </div>

            {activeFloorTables.length === 0 ? (
              <OwnerEmptyState
                icon={<LayoutGrid className="w-5 h-5" />}
                title="No tables on this floor"
                description="Add a table on the left panel to populate this floor layout."
              />
            ) : (
              <div className="relative min-h-[380px] rounded-2xl border border-[#E5D9C8] bg-[#F6EFE4] p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 content-start">
                {activeFloorTables.map((t) => {
                  const isSel = selectedTable?.id === t.id;
                  const shapeCls = t.shape === 'ROUND' ? 'rounded-full aspect-square flex flex-col items-center justify-center text-center' : 'rounded-2xl';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTable(t)}
                      className={`${shapeCls} border p-4 text-left transition-all cursor-pointer ${
                        isSel
                          ? 'bg-[#FAF5ED] border-[#B4532A] ring-2 ring-[#B4532A]/25 shadow-md'
                          : 'bg-[#FAF5ED] border-[#E5D9C8] hover:border-[#B4532A]/50'
                      }`}
                    >
                      <div className="font-mono font-extrabold text-sm text-[#2B1710]">{t.code}</div>
                      <div className="mt-1">
                        <OwnerStatusBadge status={t.status} />
                      </div>
                      <div className="text-[11px] text-[#6B4E42] mt-1.5">{t.capacity} seats · {t.shape || 'SQUARE'}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const branchId = data.branches[0]?.id;
              if (!branchId) return;
              onRunAction(
                async () => {
                  await apiRequest(`/api/owner/${restaurantId}/reservations`, {
                    method: 'POST',
                    body: {
                      branchId,
                      customerName: resName,
                      customerPhone: resPhone,
                      partySize: resParty,
                      reservedFor: resTime || new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
                      status: resStatus,
                    },
                  });
                  setResName('');
                  setResPhone('');
                  const list = await apiRequest<{ reservations: typeof reservations }>(`/api/owner/${restaurantId}/reservations`);
                  setReservations(list.reservations);
                },
                'Reservation added.'
              );
            }}
            className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-[#2B1710] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#B4532A]" /> New Reservation / Waitlist
            </h3>
            <input type="text" required value={resName} onChange={(e) => setResName(e.target.value)} placeholder="Guest Name" className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
            <input type="text" required value={resPhone} onChange={(e) => setResPhone(e.target.value)} placeholder="Guest Phone (+91 ...)" className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={1} max={30} value={resParty} onChange={(e) => setResParty(Number(e.target.value))} placeholder="Guests" className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
              <select value={resStatus} onChange={(e) => setResStatus(e.target.value as 'CONFIRMED' | 'WAITLIST')} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
                <option value="CONFIRMED">Confirmed</option>
                <option value="WAITLIST">Waitlist</option>
              </select>
            </div>
            <input type="datetime-local" value={resTime} onChange={(e) => setResTime(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">
              Save Booking
            </button>
          </form>

          <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
            <h3 className="text-base font-bold text-[#2B1710]">Upcoming Reservations & Waitlist</h3>
            {reservations.length === 0 ? (
              <OwnerEmptyState
                icon={<CalendarClock className="w-5 h-5" />}
                title="No reservations scheduled"
                description="Add table bookings or walk-in waitlist entries using the form."
              />
            ) : (
              <div className="space-y-2.5">
                {reservations.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#2B1710]">
                        {r.customer_name} · <span className="font-mono">{r.party_size} guests</span>
                      </div>
                      <div className="text-[11px] text-[#6B4E42] font-mono">
                        {r.customer_phone} · {r.reserved_for.replace('T', ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <OwnerStatusBadge status={r.status} />
                      {r.status !== 'SEATED' && r.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() =>
                            onRunAction(async () => {
                              await apiRequest(`/api/owner/${restaurantId}/reservations/${r.id}`, {
                                method: 'PATCH',
                                body: { status: 'SEATED' },
                              });
                              const list = await apiRequest<{ reservations: typeof reservations }>(`/api/owner/${restaurantId}/reservations`);
                              setReservations(list.reservations);
                            }, 'Guest seated.')
                          }
                          className="px-3 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Seat Guest
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete Table ${deleteTarget?.code || ''}?`}
        description="This removes the table and invalidates its active QR token from floor layouts."
        consequence="Tables with active open orders cannot be deleted until billing is settled."
        confirmLabel="Delete Table"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onRunAction(async () => {
            await apiRequest(`/api/owner/${restaurantId}/tables/${deleteTarget.id}`, { method: 'DELETE' });
            if (selectedTable?.id === deleteTarget.id) setSelectedTable(null);
          }, `Table ${deleteTarget.code} deleted.`);
        }}
      />
    </div>
  );
}

export function OwnerMenuModule({
  restaurantId,
  restaurantSlug,
  menu,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  restaurantSlug: string;
  menu: { categories: MenuCategory[]; items: MenuItem[] };
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (p: string) => void;
}) {
  const [catFilter, setCatFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);

  const [itemName, setItemName] = useState('');
  const [itemCatId, setItemCatId] = useState(menu.categories[0]?.id || '');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState(299);
  const [itemPrep, setItemPrep] = useState(15);
  const [itemVeg, setItemVeg] = useState<'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG'>('VEG');

  const openCreateModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCatId(menu.categories[0]?.id || '');
    setItemDesc('');
    setItemPrice(299);
    setItemPrep(15);
    setItemVeg('VEG');
    setShowItemModal(true);
  };

  const openEditModal = (it: MenuItem) => {
    setEditingItem(it);
    setItemName(it.name);
    setItemCatId(it.category_id);
    setItemDesc(it.description);
    setItemPrice(Math.round(it.price_paise / 100));
    setItemPrep(it.prep_minutes);
    setItemVeg(it.isVeg ? 'VEG' : 'NON_VEG');
    setShowItemModal(true);
  };

  const filteredItems = menu.items.filter((it) => {
    if (catFilter !== 'ALL' && it.category_id !== catFilter) return false;
    if (search && !it.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const exportMenuCsv = () => {
    const header = ['Dish Name', 'Category', 'Price (INR)', 'Type', 'Prep (min)', 'Available'];
    const lines = [
      header.join(','),
      ...menu.items.map((i) => {
        const cat = menu.categories.find((c) => c.id === i.category_id)?.name || '';
        return [`"${i.name.replace(/"/g, '""')}"`, `"${cat}"`, (i.price_paise / 100).toFixed(2), i.isVeg ? 'VEG' : 'NON_VEG', i.prep_minutes, i.isAvailable ? 'YES' : 'NO'].join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanju-menu-${restaurantSlug || restaurantId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">Menu Catalog & Pricing</h2>
          <p className="text-xs text-[#6B4E42]">
            {menu.categories.length} categories · {menu.items.length} menu items
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {restaurantSlug && (
            <button
              type="button"
              onClick={() => onNavigateRoute(`/menu/${restaurantSlug}`)}
              className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] hover:bg-[#F6EFE4] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Live QR Menu
            </button>
          )}
          <button
            type="button"
            onClick={exportMenuCsv}
            className="px-3.5 py-2 rounded-xl border border-[#E5D9C8] text-xs font-bold text-[#2B1710] hover:bg-[#F6EFE4] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Menu CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Dish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunAction(
                async () => {
                  await apiRequest(`/api/restaurants/${restaurantId}/menu/categories`, {
                    method: 'POST',
                    body: { name: newCatName },
                  });
                  setNewCatName('');
                },
                'Menu category added.'
              );
            }}
            className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#2B1710]">Menu Categories</h3>
            <div className="flex gap-2">
              <input type="text" required value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New Category (e.g. Biryanis)" className="flex-1 px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs" />
              <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#2B1710] text-white text-xs font-bold cursor-pointer">Add</button>
            </div>
            <div className="space-y-1.5 pt-2">
              <button
                type="button"
                onClick={() => setCatFilter('ALL')}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold cursor-pointer flex justify-between ${
                  catFilter === 'ALL' ? 'bg-[#EFE5D5] text-[#B4532A]' : 'text-[#44261B] hover:bg-[#F6EFE4]'
                }`}
              >
                <span>All Categories</span>
                <span className="font-mono">{menu.items.length}</span>
              </button>
              {menu.categories.map((c) => (
                <div
                  key={c.id}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between ${
                    catFilter === c.id ? 'bg-[#EFE5D5] text-[#B4532A]' : 'text-[#44261B] hover:bg-[#F6EFE4]'
                  }`}
                >
                  <button type="button" onClick={() => setCatFilter(c.id)} className="flex-1 text-left cursor-pointer">
                    {c.name}
                  </button>
                  <span className="font-mono text-[11px]">{menu.items.filter((i) => i.category_id === c.id).length}</span>
                </div>
              ))}
            </div>
          </form>
        </div>

        <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes by name..."
              className="w-full sm:w-72 px-3.5 py-2 rounded-xl border border-[#DFD1BE] text-xs"
            />
            <span className="text-xs text-[#6B4E42] font-mono">{filteredItems.length} item(s)</span>
          </div>

          {filteredItems.length === 0 ? (
            <OwnerEmptyState
              icon={<UtensilsCrossed className="w-5 h-5" />}
              title="No dishes match this filter"
              description="Add dishes to your menu or clear the category filter."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredItems.map((it) => (
                <div key={it.id} className="rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={resolveLocalDishImage(it.name, it.image_url)}
                      alt={it.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#E5D9C8]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#2B1710] truncate">{it.name}</div>
                      <div className="text-[11px] font-mono text-[#B4532A] font-bold">
                        {formatPaise(it.price_paise)} · <span className="text-[#6B4E42] font-normal">{it.prep_minutes}m · {it.isVeg ? 'VEG' : 'NON-VEG'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(
                          () =>
                            apiRequest(`/api/restaurants/${restaurantId}/menu/items/${it.id}`, {
                              method: 'PATCH',
                              body: { isAvailable: !it.isAvailable },
                            }),
                          `Marked ${it.name} as ${!it.isAvailable ? 'Available' : 'Sold Out'}.`
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        it.isAvailable ? 'bg-[#ECFDF5] text-[#15803D]' : 'bg-[#FEF2F2] text-[#B91C1C]'
                      }`}
                    >
                      {it.isAvailable ? 'In Stock' : 'Sold Out'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(it)}
                      className="p-1.5 rounded-lg border border-[#E5D9C8] bg-[#FAF5ED] text-[#44261B] hover:text-[#2B1710] cursor-pointer"
                      aria-label="Edit dish"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(it)}
                      className="p-1.5 rounded-lg border border-[#E5D9C8] bg-[#FAF5ED] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Delete dish"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <OwnerModal
        open={showItemModal}
        onClose={() => setShowItemModal(false)}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Menu Dish'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAction(async () => {
              if (editingItem) {
                await apiRequest(`/api/owner/${restaurantId}/menu/items/${editingItem.id}`, {
                  method: 'PUT',
                  body: {
                    categoryId: itemCatId,
                    name: itemName,
                    description: itemDesc || 'Prepared fresh to order',
                    pricePaise: Math.round(itemPrice * 100),
                    prepMinutes: itemPrep,
                    foodType: itemVeg,
                  },
                });
              } else {
                await apiRequest(`/api/restaurants/${restaurantId}/menu/items`, {
                  method: 'POST',
                  body: {
                    categoryId: itemCatId || menu.categories[0]?.id,
                    name: itemName,
                    description: itemDesc || 'Prepared fresh to order',
                    pricePaise: Math.round(itemPrice * 100),
                    prepMinutes: itemPrep,
                    isVeg: itemVeg === 'VEG' || itemVeg === 'VEGAN',
                  },
                });
              }
              setShowItemModal(false);
            }, editingItem ? 'Menu dish updated.' : 'Menu dish created.');
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Category</label>
              <select value={itemCatId} onChange={(e) => setItemCatId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
                {menu.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Dietary Type</label>
              <select value={itemVeg} onChange={(e) => setItemVeg(e.target.value as typeof itemVeg)} className="w-full px-3 py-2.5 rounded-xl border border-[#DFD1BE] text-xs">
                <option value="VEG">VEG</option>
                <option value="NON_VEG">NON-VEG</option>
                <option value="VEGAN">VEGAN</option>
                <option value="EGG">EGG</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Dish Name</label>
            <input type="text" required value={itemName} onChange={(e) => setItemName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Price (INR ₹)</label>
              <input type="number" required min={1} value={itemPrice} onChange={(e) => setItemPrice(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Prep Time (mins)</label>
              <input type="number" min={1} max={180} value={itemPrep} onChange={(e) => setItemPrep(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs font-mono" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Description</label>
            <textarea rows={2} value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1BE] text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowItemModal(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] text-xs font-semibold text-[#44261B] cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer">Save Dish</button>
          </div>
        </form>
      </OwnerModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name || 'dish'}?`}
        description="This permanently removes the dish from your live digital menu and POS item picker."
        confirmLabel="Delete Dish"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onRunAction(
            () => apiRequest(`/api/owner/${restaurantId}/menu/items/${deleteTarget.id}`, { method: 'DELETE' }),
            'Menu dish removed.'
          );
        }}
      />
    </div>
  );
}

export function OwnerQrModule({
  restaurantId,
  restaurantName,
  tables,
  onRunAction,
  onNavigateRoute,
}: {
  restaurantId: string;
  restaurantName: string;
  tables: OwnerTable[];
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  onNavigateRoute: (path: string) => void;
}) {
  const [qrPreview, setQrPreview] = useState<{ code: string; dataUrl: string; targetUrl: string } | null>(null);
  const [rotateTarget, setRotateTarget] = useState<OwnerTable | null>(null);
  const [copiedId, setCopiedId] = useState('');

  async function openQr(t: OwnerTable) {
    const res = await apiRequest<{ dataUrl: string; targetUrl: string }>(
      `/api/restaurants/${restaurantId}/qr/${t.qr_token}/image`
    );
    setQrPreview({ code: t.code, ...res });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#2B1710]">QR Code & Standee Security Center</h2>
          <p className="text-xs text-[#6B4E42]">
            Opaque cryptographically signed table tokens — download standee PNGs, toggle activation, or rotate compromised tokens.
          </p>
        </div>
        <div className="text-xs font-mono text-[#B4532A] font-bold">
          {tables.reduce((s, t) => s + (t.scan_count || 0), 0)} Total Scans Recorded
        </div>
      </div>

      {tables.length === 0 ? (
        <OwnerEmptyState
          icon={<QrCode className="w-5 h-5" />}
          title="No table QR codes yet"
          description="Create tables inside Floor & Table Management to automatically generate table QR codes."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tables.map((t) => (
            <div key={t.id} className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono font-extrabold text-base text-[#2B1710]">{t.code}</div>
                  <div className="text-[11px] text-[#6B4E42]">{t.floor_name || 'Main Hall'} · {t.capacity} seats</div>
                </div>
                <OwnerStatusBadge status={t.qr_active ? 'ACTIVE' : 'PAUSED'} />
              </div>

              <div className="rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono text-[#44261B]">
                <span className="truncate">{t.qr_token}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/q/${t.qr_token}`);
                    setCopiedId(t.id);
                    setTimeout(() => setCopiedId(''), 1800);
                  }}
                  className="text-[#B4532A] font-bold shrink-0 cursor-pointer"
                >
                  {copiedId === t.id ? <Check className="w-3.5 h-3.5" /> : 'Copy URL'}
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-[#6B4E42]">
                <span>Scans: <strong className="font-mono text-[#2B1710]">{t.scan_count}</strong></span>
                <button
                  type="button"
                  onClick={() =>
                    onRunAction(
                      () =>
                        apiRequest(`/api/restaurants/${restaurantId}/qr/${t.qr_id}/status`, {
                          method: 'PATCH',
                          body: { isActive: !t.qr_active },
                        }),
                      `QR for ${t.code} ${!t.qr_active ? 'activated' : 'paused'}.`
                    )
                  }
                  className="text-xs font-bold text-[#B4532A] cursor-pointer"
                >
                  {t.qr_active ? 'Pause QR' : 'Activate QR'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openQr(t)}
                  className="py-2 rounded-xl bg-[#B4532A] text-white text-[11px] font-bold cursor-pointer"
                >
                  View / PNG
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateRoute(`/q/${t.qr_token}`)}
                  className="py-2 rounded-xl border border-[#E5D9C8] text-[#2B1710] text-[11px] font-bold cursor-pointer"
                >
                  Test Scan
                </button>
                <button
                  type="button"
                  onClick={() => setRotateTarget(t)}
                  className="py-2 rounded-xl border border-[#E5D9C8] text-[#44261B] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Rotate
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <OwnerModal
        open={Boolean(qrPreview)}
        onClose={() => setQrPreview(null)}
        title={`${restaurantName} · Table ${qrPreview?.code || ''}`}
        subtitle="Print or download high-resolution QR code for table tent standee"
        maxWidthClass="max-w-sm"
      >
        {qrPreview && (
          <div className="space-y-4 text-center">
            <img src={qrPreview.dataUrl} alt={qrPreview.code} className="w-56 h-56 mx-auto rounded-2xl border border-[#E5D9C8] p-2 bg-white" />
            <div className="text-[11px] font-mono text-[#6B4E42] break-all">{qrPreview.targetUrl}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={qrPreview.dataUrl}
                download={`sanju-qr-${qrPreview.code}.png`}
                className="py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download PNG
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 rounded-xl border border-[#E5D9C8] text-[#2B1710] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Standee
              </button>
            </div>
          </div>
        )}
      </OwnerModal>

      <ConfirmDialog
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title={`Regenerate QR Token for ${rotateTarget?.code || ''}?`}
        description="The previous printed QR token will stop working immediately."
        consequence="Make sure to replace the physical table standee after rotating this QR token."
        confirmLabel="Rotate QR Token"
        danger={false}
        onConfirm={async () => {
          if (!rotateTarget) return;
          await onRunAction(
            () => apiRequest(`/api/restaurants/${restaurantId}/qr/${rotateTarget.qr_id}/regenerate`, { method: 'POST' }),
            `New QR token issued for ${rotateTarget.code}.`
          );
        }}
      />
    </div>
  );
}
