import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Copy,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  UserCog,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/api';
import { formatPaise } from '../../types/sanju';
import { AdminModal, StatusBadge } from './adminTypes';

interface AnalyticsPayload {
  geographic: Array<{ city: string; count: number }>;
  ordersByRestaurant: Array<{ id: string; name: string; city: string | null; order_count: number; gmv_paise: number }>;
  staffByRole: Array<{ role: string; count: number }>;
  customers: { total: number; repeat: number };
  peakHours: Array<{ hour_slot: string; orders: number }>;
}

interface PlatformUserRow {
  role_id: string;
  role: 'SUPER_ADMIN' | 'SUPPORT';
  department: 'PLATFORM' | 'SUPPORT_STAFF' | 'INTERNAL_OPERATIONS';
  permissions_json: string;
  role_status: 'ACTIVE' | 'INACTIVE';
  assigned_at: string;
  user_id: string;
  full_name: string;
  email: string;
  user_status: string;
  mfa_enabled: number;
  last_login_at: string | null;
}

const PERMISSION_PRESETS = [
  'MANAGE_TICKETS',
  'VIEW_RESTAURANTS',
  'VIEW_ANALYTICS',
  'VIEW_AUDIT_LOGS',
  'MANAGE_BILLING',
  'SECURITY_TRIAGE',
];

export function AdminAnalyticsAndUsersTab({
  mode,
  onToast,
}: {
  mode: 'analytics' | 'platform-users';
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [platformUsers, setPlatformUsers] = useState<PlatformUserRow[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PlatformUserRow | null>(null);
  const [issuedLink, setIssuedLink] = useState<{ title: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    role: 'SUPPORT' as 'SUPER_ADMIN' | 'SUPPORT',
    department: 'SUPPORT_STAFF' as 'PLATFORM' | 'SUPPORT_STAFF' | 'INTERNAL_OPERATIONS',
    permissions: ['MANAGE_TICKETS', 'VIEW_RESTAURANTS'],
  });

  const [editForm, setEditForm] = useState({
    role: 'SUPPORT' as 'SUPER_ADMIN' | 'SUPPORT',
    department: 'SUPPORT_STAFF' as 'PLATFORM' | 'SUPPORT_STAFF' | 'INTERNAL_OPERATIONS',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    permissions: [] as string[],
  });

  const loadData = useCallback(async () => {
    try {
      if (mode === 'analytics') {
        const res = await apiRequest<AnalyticsPayload>('/api/admin/analytics');
        setAnalytics(res);
      } else {
        const res = await apiRequest<{ users: PlatformUserRow[] }>('/api/admin/platform-users');
        setPlatformUsers(res.users);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load data', true);
    }
  }, [mode, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function createInternalUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ userId: string; activationPath: string }>('/api/admin/platform-users', {
        method: 'POST',
        body: newUserForm,
      });
      setAddOpen(false);
      setIssuedLink({
        title: `Internal Platform Staff Activation Link (${newUserForm.email})`,
        url: `${window.location.origin}${res.activationPath}`,
      });
      setNewUserForm({
        fullName: '',
        email: '',
        role: 'SUPPORT',
        department: 'SUPPORT_STAFF',
        permissions: ['MANAGE_TICKETS', 'VIEW_RESTAURANTS'],
      });
      await loadData();
      onToast('Internal SANJU team member provisioned.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create platform user', true);
    } finally {
      setBusy(false);
    }
  }

  function openEditUser(u: PlatformUserRow) {
    let perms: string[] = [];
    try {
      perms = JSON.parse(u.permissions_json || '[]');
    } catch {
      perms = [];
    }
    setEditingUser(u);
    setEditForm({
      role: u.role,
      department: u.department || 'SUPPORT_STAFF',
      status: u.role_status || 'ACTIVE',
      permissions: perms,
    });
  }

  async function saveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/platform-users/${editingUser.user_id}`, {
        method: 'PATCH',
        body: editForm,
      });
      setEditingUser(null);
      await loadData();
      onToast(`Permissions updated for ${editingUser.full_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', true);
    } finally {
      setBusy(false);
    }
  }

  async function revokeUserSessions(u: PlatformUserRow) {
    try {
      await apiRequest(`/api/admin/users/${u.user_id}/revoke-sessions`, {
        method: 'POST',
        body: { reason: 'Platform staff session revocation' },
      });
      onToast(`Active sessions revoked for ${u.full_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not revoke sessions', true);
    }
  }

  if (mode === 'analytics') {
    const repeatPct =
      analytics && analytics.customers.total > 0
        ? Math.round((analytics.customers.repeat / analytics.customers.total) * 100)
        : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#F6EFE4]">Global Operational Analytics</h1>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Cross-tenant geographic footprint, restaurant GMV leaderboard, hourly kitchen peaks, and repeat diner metrics.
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

        {analytics && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
                <div className="text-xs text-[#D8C7B4]">Verified Diner Profiles</div>
                <div className="text-2xl font-extrabold font-mono text-[#F6EFE4] mt-1">{analytics.customers.total}</div>
              </div>
              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
                <div className="text-xs text-[#D8C7B4]">Repeat Order Guests</div>
                <div className="text-2xl font-extrabold font-mono text-[#22C55E] mt-1">
                  {analytics.customers.repeat} <span className="text-xs text-[#D8C7B4]">({repeatPct}%)</span>
                </div>
              </div>
              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
                <div className="text-xs text-[#D8C7B4]">Cities Covered</div>
                <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1">
                  {analytics.geographic.length}
                </div>
              </div>
              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
                <div className="text-xs text-[#D8C7B4]">Active Tenant Staff</div>
                <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1">
                  {analytics.staffByRole.reduce((sum, s) => sum + s.count, 0)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#E6B15C]" /> Restaurants by City
                </h2>
                {analytics.geographic.length === 0 ? (
                  <p className="text-xs text-[#D8C7B4] py-12 text-center">No geographic data available yet.</p>
                ) : (
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.geographic}>
                        <CartesianGrid stroke="#4E2F23" strokeDasharray="3 3" />
                        <XAxis dataKey="city" stroke="#D8C7B4" fontSize={11} />
                        <YAxis stroke="#D8C7B4" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#2B1710', border: '1px solid #4E2F23', borderRadius: 12, fontSize: 12 }} />
                        <Bar dataKey="count" fill="#E6B15C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-4">
                <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#E6B15C]" /> Peak Order Hours (UTC)
                </h2>
                {analytics.peakHours.length === 0 ? (
                  <p className="text-xs text-[#D8C7B4] py-12 text-center">No diner orders recorded yet.</p>
                ) : (
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.peakHours}>
                        <CartesianGrid stroke="#4E2F23" strokeDasharray="3 3" />
                        <XAxis dataKey="hour_slot" stroke="#D8C7B4" fontSize={11} />
                        <YAxis stroke="#D8C7B4" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#2B1710', border: '1px solid #4E2F23', borderRadius: 12, fontSize: 12 }} />
                        <Area type="monotone" dataKey="orders" stroke="#E6B15C" fill="#E6B15C" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
                <div className="p-5 border-b border-[#4E2F23]">
                  <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#22C55E]" /> Top Restaurants by Order Volume & Tenant GMV
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Restaurant</th>
                        <th className="px-4 py-3 font-semibold">City</th>
                        <th className="px-4 py-3 font-semibold text-right">Orders</th>
                        <th className="px-4 py-3 font-semibold text-right">Tenant GMV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#4E2F23]">
                      {analytics.ordersByRestaurant.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-3 font-bold text-[#F6EFE4]">{r.name}</td>
                          <td className="px-4 py-3 text-[#D8C7B4]">{r.city || '—'}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#F6EFE4]">{r.order_count}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#E6B15C]">{formatPaise(r.gmv_paise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#E6B15C]" /> Active Staff by Role
                </h2>
                <div className="space-y-2">
                  {analytics.staffByRole.map((s) => (
                    <div
                      key={s.role}
                      className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[#F6EFE4]">{s.role}</span>
                      <span className="font-mono font-bold text-[#E6B15C]">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE: PLATFORM INTERNAL USERS
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Internal SANJU Platform Users</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Super Admins, Support Agents, and Internal Operations staff. Strictly isolated from restaurant tenant staff.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="px-4 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Internal User
        </button>
      </div>

      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
              <tr>
                <th className="px-4 py-3 font-semibold">Team Member</th>
                <th className="px-4 py-3 font-semibold">Platform Role</th>
                <th className="px-4 py-3 font-semibold">Department</th>
                <th className="px-4 py-3 font-semibold">MFA</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E2F23]">
              {platformUsers.map((u) => (
                <tr key={u.user_id} className="hover:bg-[#1C0E09]/60">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#F6EFE4]">{u.full_name}</div>
                    <div className="text-[11px] text-[#D8C7B4]">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 font-bold text-[#E6B15C]">
                      <Shield className="w-3.5 h-3.5" /> {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#D8C7B4]">{u.department || 'PLATFORM'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={u.mfa_enabled ? 'ACTIVE' : 'PENDING'} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={u.role_status || 'ACTIVE'} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditUser(u)}
                      className="px-2.5 py-1 rounded-lg bg-[#1C0E09] border border-[#4E2F23] hover:border-[#E6B15C] text-[#F4D08A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserCog className="w-3.5 h-3.5" /> Role & Access
                    </button>
                    <button
                      type="button"
                      onClick={() => revokeUserSessions(u)}
                      className="px-2.5 py-1 rounded-lg bg-[#EF4444]/15 text-[#EF4444] font-semibold cursor-pointer"
                    >
                      Revoke Sessions
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Internal User Modal */}
      {addOpen && (
        <AdminModal title="Provision Internal Platform User" onClose={() => setAddOpen(false)}>
          <form onSubmit={createInternalUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newUserForm.fullName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Platform Role</label>
                <select
                  value={newUserForm.role}
                  onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as 'SUPER_ADMIN' | 'SUPPORT' })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="SUPPORT">SUPPORT</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Department</label>
                <select
                  value={newUserForm.department}
                  onChange={(e) =>
                    setNewUserForm({
                      ...newUserForm,
                      department: e.target.value as 'PLATFORM' | 'SUPPORT_STAFF' | 'INTERNAL_OPERATIONS',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="SUPPORT_STAFF">Support Staff</option>
                  <option value="INTERNAL_OPERATIONS">Internal Operations</option>
                  <option value="PLATFORM">Platform Engineering</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-2">Granular Permissions</label>
              <div className="grid grid-cols-2 gap-2">
                {PERMISSION_PRESETS.map((perm) => {
                  const active = newUserForm.permissions.includes(perm);
                  return (
                    <label key={perm} className="flex items-center gap-2 text-xs text-[#F6EFE4] bg-[#1C0E09] p-2 rounded-lg border border-[#4E2F23]">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          setNewUserForm({
                            ...newUserForm,
                            permissions: active
                              ? newUserForm.permissions.filter((p) => p !== perm)
                              : [...newUserForm.permissions, perm],
                          })
                        }
                      />
                      {perm}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Creating...' : 'Create & Issue Activation Link'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* Edit Internal User Modal */}
      {editingUser && (
        <AdminModal title={`Update Access: ${editingUser.full_name}`} onClose={() => setEditingUser(null)}>
          <form onSubmit={saveEditUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as 'SUPER_ADMIN' | 'SUPPORT' })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="SUPPORT">SUPPORT</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Department</label>
                <select
                  value={editForm.department}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      department: e.target.value as 'PLATFORM' | 'SUPPORT_STAFF' | 'INTERNAL_OPERATIONS',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="SUPPORT_STAFF">Support Staff</option>
                  <option value="INTERNAL_OPERATIONS">Internal Operations</option>
                  <option value="PLATFORM">Platform Engineering</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
                  className="w-full px-3 py-2 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PERMISSION_PRESETS.map((perm) => {
                const active = editForm.permissions.includes(perm);
                return (
                  <label key={perm} className="flex items-center gap-2 text-xs text-[#F6EFE4] bg-[#1C0E09] p-2 rounded-lg border border-[#4E2F23]">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() =>
                        setEditForm({
                          ...editForm,
                          permissions: active
                            ? editForm.permissions.filter((p) => p !== perm)
                            : [...editForm.permissions, perm],
                        })
                      }
                    />
                    {perm}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Access Rules'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {/* One-time Activation Link Modal */}
      {issuedLink && (
        <AdminModal title={issuedLink.title} onClose={() => setIssuedLink(null)} maxWidth="max-w-lg">
          <div className="space-y-4">
            <p className="text-xs text-[#D8C7B4]">
              Share this single-use 48-hour onboarding URL directly with the team member. Plaintext passwords are never stored.
            </p>
            <div className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] font-mono text-[11px] text-[#22C55E] break-all select-all">
              {issuedLink.url}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedLink.url);
                  onToast('Activation link copied to clipboard.');
                }}
                className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Link
              </button>
              <button
                type="button"
                onClick={() => setIssuedLink(null)}
                className="px-4 py-2 rounded-xl border border-[#4E2F23] text-xs text-[#D8C7B4] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
