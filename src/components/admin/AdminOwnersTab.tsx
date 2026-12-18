import { useCallback, useEffect, useState } from 'react';
import { Copy, History, KeyRound, Mail, Plus, Search, ShieldOff, UserCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { AdminModal, StatusBadge, type AdminOverviewPayload } from './adminTypes';

interface OwnerRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: string;
  mfa_enabled: number;
  last_login_at: string | null;
  created_at: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_status: string;
}

export function AdminOwnersTab({
  overview,
  addOwnerOpen,
  onSetAddOwnerOpen,
  onToast,
  onReloadOverview,
}: {
  overview: AdminOverviewPayload;
  addOwnerOpen: boolean;
  onSetAddOwnerOpen: (open: boolean) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onReloadOverview: () => Promise<void>;
}) {
  const [owners, setOwners] = useState<OwnerRow[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', restaurantId: overview.restaurants[0]?.id || '' });
  const [issuedLink, setIssuedLink] = useState<{ title: string; url: string } | null>(null);
  const [credModal, setCredModal] = useState<{ owner: OwnerRow; action: 'PASSWORD_RESET' | 'EMAIL_CHANGE' } | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [credReason, setCredReason] = useState('');
  const [historyModal, setHistoryModal] = useState<{ owner: OwnerRow; events: Array<Record<string, unknown>>; sessions: Array<Record<string, unknown>> } | null>(null);

  const loadOwners = useCallback(async () => {
    try {
      const res = await apiRequest<{ owners: OwnerRow[] }>('/api/admin/owners');
      setOwners(res.owners);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load owners', true);
    }
  }, [onToast]);

  useEffect(() => {
    loadOwners();
  }, [loadOwners]);

  async function handleProvisionOwner(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ userId: string; activationPath: string }>('/api/admin/owners', {
        method: 'POST',
        body: form,
      });
      onSetAddOwnerOpen(false);
      setIssuedLink({ title: `Owner Activation Link for ${form.email}`, url: `${window.location.origin}${res.activationPath}` });
      setForm({ fullName: '', email: '', phone: '', restaurantId: overview.restaurants[0]?.id || '' });
      await Promise.all([loadOwners(), onReloadOverview()]);
      onToast('Owner provisioned securely.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not provision owner', true);
    }
  }

  async function handleCredentialAction(e: React.FormEvent) {
    e.preventDefault();
    if (!credModal) return;
    try {
      const res = await apiRequest<{ activationPath: string }>(`/api/admin/owners/${credModal.owner.id}/credential-action`, {
        method: 'POST',
        body: {
          action: credModal.action,
          newEmail: credModal.action === 'EMAIL_CHANGE' ? newEmail : undefined,
          reason: credReason,
          revokeSessions: true,
        },
      });
      setIssuedLink({
        title: `${credModal.action === 'EMAIL_CHANGE' ? 'Email Change Verification' : 'Password Reset'} Link for ${credModal.owner.full_name}`,
        url: `${window.location.origin}${res.activationPath}`,
      });
      setCredModal(null);
      setCredReason('');
      setNewEmail('');
      await loadOwners();
      onToast('Credential action token issued and active sessions revoked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Credential action failed', true);
    }
  }

  async function toggleOwnerStatus(owner: OwnerRow) {
    const next = owner.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    try {
      await apiRequest(`/api/admin/owners/${owner.id}/status`, {
        method: 'POST',
        body: { status: next, reason: `Status set to ${next} from Owner Directory` },
      });
      await loadOwners();
      onToast(`Owner ${owner.full_name} marked ${next}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed', true);
    }
  }

  async function revokeOwnerSessions(owner: OwnerRow) {
    try {
      await apiRequest(`/api/admin/users/${owner.id}/revoke-sessions`, {
        method: 'POST',
        body: { reason: 'Forced reauthentication by Super Admin' },
      });
      onToast(`All active sessions revoked for ${owner.full_name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to revoke sessions', true);
    }
  }

  async function openHistory(owner: OwnerRow) {
    try {
      const res = await apiRequest<{ events: Array<Record<string, unknown>>; sessions: Array<Record<string, unknown>> }>(
        `/api/admin/users/${owner.id}/login-history`
      );
      setHistoryModal({ owner, events: res.events, sessions: res.sessions });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to fetch history', true);
    }
  }

  const filtered = owners.filter((o) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.full_name.toLowerCase().includes(q) ||
      o.email.toLowerCase().includes(q) ||
      o.restaurant_name.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Owner Account Management</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Exclusive Super Admin governance for Restaurant Owner accounts, credential resets, and session revocation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSetAddOwnerOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Provision Owner Account
        </button>
      </div>

      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4 flex items-center gap-3">
        <Search className="w-4 h-4 text-[#D8C7B4]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Owner name, login email, ID, or assigned restaurant..."
          className="flex-1 bg-transparent text-xs text-[#F6EFE4] focus:outline-none"
        />
      </div>

      <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
              <tr>
                <th className="py-3 px-4">Owner Name</th>
                <th className="py-3 px-3">Login Email</th>
                <th className="py-3 px-3">Assigned Restaurant</th>
                <th className="py-3 px-3">Account Status</th>
                <th className="py-3 px-3">MFA</th>
                <th className="py-3 px-3">Last Login</th>
                <th className="py-3 px-4 text-right">Security Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E2F23]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#D8C7B4]">
                    No restaurant Owner accounts provisioned yet.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={`${o.id}-${o.restaurant_id}`} className="hover:bg-[#2B1710]">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#F6EFE4]">{o.full_name}</div>
                      <div className="text-[11px] font-mono text-[#D8C7B4]">{o.id}</div>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-[#F6EFE4]">{o.email}</td>
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#E6B15C]">{o.restaurant_name}</div>
                      <div className="text-[11px] text-[#D8C7B4]">{o.restaurant_id}</div>
                    </td>
                    <td className="py-3.5 px-3"><StatusBadge value={o.status} /></td>
                    <td className="py-3.5 px-3"><StatusBadge value={o.mfa_enabled ? 'ACTIVE' : 'PENDING'} /></td>
                    <td className="py-3.5 px-3 font-mono text-[11px] text-[#D8C7B4]">{o.last_login_at || 'Never'}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCredModal({ owner: o, action: 'PASSWORD_RESET' })}
                          title="Initiate Password Reset"
                          className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#E6B15C] hover:text-white cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCredModal({ owner: o, action: 'EMAIL_CHANGE' })}
                          title="Initiate Email Change"
                          className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#E6B15C] hover:text-white cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => revokeOwnerSessions(o)}
                          title="Revoke Active Sessions"
                          className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#F59E0B] hover:text-white cursor-pointer"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openHistory(o)}
                          title="Login History"
                          className="p-1.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#D8C7B4] hover:text-white cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleOwnerStatus(o)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            o.status === 'SUSPENDED'
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : 'bg-[#EF4444]/15 text-[#EF4444]'
                          }`}
                        >
                          {o.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {addOwnerOpen && (
        <AdminModal title="Provision New Owner Account" subtitle="Never stores plaintext passwords — issues secure activation token" onClose={() => onSetAddOwnerOpen(false)}>
          <form onSubmit={handleProvisionOwner} className="space-y-4 text-xs">
            <div>
              <label className="block text-[#D8C7B4] mb-1">Assign to Restaurant *</label>
              <select
                required
                value={form.restaurantId}
                onChange={(e) => setForm({ ...form, restaurantId: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white"
              >
                {overview.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Owner Full Name *</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Owner Login Email *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div>
              <label className="block text-[#D8C7B4] mb-1">Phone Number</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => onSetAddOwnerOpen(false)} className="px-4 py-2 rounded-xl border border-[#4E2F23] text-[#D8C7B4] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <UserCheck className="w-4 h-4" /> Provision Owner
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {credModal && (
        <AdminModal
          title={credModal.action === 'EMAIL_CHANGE' ? 'Initiate Owner Email Change' : 'Initiate Owner Password Reset'}
          subtitle={`${credModal.owner.full_name} (${credModal.owner.email})`}
          onClose={() => setCredModal(null)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleCredentialAction} className="space-y-4 text-xs">
            {credModal.action === 'EMAIL_CHANGE' && (
              <div>
                <label className="block text-[#D8C7B4] mb-1">New Verified Login Email *</label>
                <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
              </div>
            )}
            <div>
              <label className="block text-[#D8C7B4] mb-1">Audit Reason *</label>
              <textarea rows={3} required value={credReason} onChange={(e) => setCredReason(e.target.value)} placeholder="Verified identity request via support ticket..." className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-white" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCredModal(null)} className="px-4 py-2 rounded-xl border border-[#4E2F23] text-[#D8C7B4] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
                Issue Verification Link & Revoke Sessions
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {issuedLink && (
        <AdminModal title={issuedLink.title} onClose={() => setIssuedLink(null)} maxWidth="max-w-lg">
          <div className="space-y-3 text-xs">
            <p className="text-[#D8C7B4]">
              Share this single-use token link securely with the Owner. It expires in 48 hours and forces MFA verification.
            </p>
            <div className="flex items-center gap-2">
              <input readOnly value={issuedLink.url} className="flex-1 px-3 py-2 rounded-lg bg-[#1C0E09] border border-[#4E2F23] font-mono text-[11px] text-[#F6EFE4]" />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedLink.url);
                  onToast('Link copied to clipboard.');
                }}
                className="px-3 py-2 rounded-lg bg-[#B4532A] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
          </div>
        </AdminModal>
      )}

      {historyModal && (
        <AdminModal title={`Login & Session History · ${historyModal.owner.full_name}`} onClose={() => setHistoryModal(null)}>
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-bold text-[#F6EFE4] mb-2">Recent Security Events</h4>
              {historyModal.events.length === 0 ? (
                <div className="text-[#D8C7B4]">No login events recorded yet.</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {historyModal.events.map((ev) => (
                    <div key={String(ev.id)} className="p-2.5 rounded-lg bg-[#1C0E09] border border-[#4E2F23] flex justify-between">
                      <span className="font-mono text-[#F6EFE4]">{String(ev.event_type)}</span>
                      <span className="font-mono text-[#D8C7B4]">{String(ev.ip_address || '')} · {String(ev.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
