import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { ConfirmDialog, OwnerEmptyState, OwnerModal, OwnerStatusBadge, type OwnerBranch } from './ownerTypes';

type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'manage';
type PermissionMatrix = Record<string, Partial<Record<PermissionAction, boolean>>>;

interface ModuleDef {
  id: string;
  label: string;
  group: string;
  actions: PermissionAction[];
}

interface ManagerPolicy {
  membershipId: string;
  assignedBranchIds: string[];
  permissions: PermissionMatrix;
  financialAccess: boolean;
  refundLimitPaise: number;
  discountLimitBps: number;
  maxPoLimitPaise: number;
  workHoursStart: string | null;
  workHoursEnd: string | null;
  allowedDays: string[];
  canCreateStaff: boolean;
  canEditStaff: boolean;
  canCreateAnnouncements: boolean;
  notes: string | null;
}

interface ManagerRecord {
  membership_id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  username: string | null;
  phone: string | null;
  status: string;
  last_login_at: string | null;
  branchIds: string[];
  policy: ManagerPolicy;
  activeSessions: Array<{ id: string; ip_address: string | null; device_label: string | null; last_seen_at: string; created_at: string }>;
  loginHistory: Array<{ id: string; event_type: string; severity: string; ip_address: string | null; created_at: string }>;
  recentActivity: Array<{ id: string; action: string; target_type: string; target_id: string | null; result: string; reason: string | null; created_at: string }>;
}

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const ACTION_COLUMNS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage'];

export function OwnerAccessControlModule({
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
  const [managers, setManagers] = useState<ManagerRecord[]>([]);
  const [modules, setModules] = useState<ModuleDef[]>([]);
  const [defaultPreset, setDefaultPreset] = useState<PermissionMatrix>({});
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  // Editable draft state for selected manager
  const [draftBranchIds, setDraftBranchIds] = useState<string[]>([]);
  const [draftPerms, setDraftPerms] = useState<PermissionMatrix>({});
  const [draftFinancial, setDraftFinancial] = useState(false);
  const [draftRefundInr, setDraftRefundInr] = useState('0');
  const [draftDiscountPct, setDraftDiscountPct] = useState('0');
  const [draftPoInr, setDraftPoInr] = useState('0');
  const [draftHoursStart, setDraftHoursStart] = useState('');
  const [draftHoursEnd, setDraftHoursEnd] = useState('');
  const [draftDays, setDraftDays] = useState<string[]>(WEEKDAYS);
  const [draftCanCreateStaff, setDraftCanCreateStaff] = useState(false);
  const [draftCanEditStaff, setDraftCanEditStaff] = useState(false);
  const [draftCanAnnounce, setDraftCanAnnounce] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [subTab, setSubTab] = useState<'permissions' | 'limits' | 'sessions'>('permissions');

  // Invite Manager modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invUsername, setInvUsername] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invPass, setInvPass] = useState('');
  const [invBranches, setInvBranches] = useState<string[]>(branches[0]?.id ? [branches[0].id] : []);
  const [invFinancial, setInvFinancial] = useState(false);
  const [invRefundInr, setInvRefundInr] = useState('0');
  const [invDiscountPct, setInvDiscountPct] = useState('10');

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!mfaEnabled) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{
        managers: ManagerRecord[];
        modules: ModuleDef[];
        defaultPreset: PermissionMatrix;
      }>(`/api/owner/${restaurantId}/managers/access-control`);
      setManagers(res.managers);
      setModules(res.modules);
      setDefaultPreset(res.defaultPreset);
      setLoadErr('');
      if (res.managers.length > 0 && (!selectedId || !res.managers.some((m) => m.membership_id === selectedId))) {
        setSelectedId(res.managers[0].membership_id);
      }
    } catch (err) {
      setLoadErr(err instanceof Error ? err.message : 'Unable to load Manager Access Control');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, mfaEnabled, selectedId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedManager = managers.find((m) => m.membership_id === selectedId) || null;

  useEffect(() => {
    if (!selectedManager) return;
    const p = selectedManager.policy;
    setDraftBranchIds(p.assignedBranchIds || selectedManager.branchIds || []);
    setDraftPerms(JSON.parse(JSON.stringify(p.permissions || {})));
    setDraftFinancial(Boolean(p.financialAccess));
    setDraftRefundInr(String(Math.round((p.refundLimitPaise || 0) / 100)));
    setDraftDiscountPct(String(((p.discountLimitBps || 0) / 100).toFixed(1).replace(/\.0$/, '')));
    setDraftPoInr(String(Math.round((p.maxPoLimitPaise || 0) / 100)));
    setDraftHoursStart(p.workHoursStart || '');
    setDraftHoursEnd(p.workHoursEnd || '');
    setDraftDays(p.allowedDays && p.allowedDays.length > 0 ? p.allowedDays : WEEKDAYS);
    setDraftCanCreateStaff(Boolean(p.canCreateStaff));
    setDraftCanEditStaff(Boolean(p.canEditStaff));
    setDraftCanAnnounce(Boolean(p.canCreateAnnouncements));
    setDraftNotes(p.notes || '');
  }, [selectedManager]);

  if (!mfaEnabled) {
    return (
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-8 text-center space-y-3">
        <Lock className="w-9 h-9 text-[#D97706] mx-auto" />
        <h3 className="text-base font-bold text-[#2B1710]">TOTP MFA Required for Manager Access Control</h3>
        <p className="text-xs text-[#6B4E42] max-w-md mx-auto">
          Activate multi-factor authentication on your Owner profile before delegating Manager permissions, branch access, refund limits, or session revocation.
        </p>
      </div>
    );
  }

  function applyPreset(preset: 'OPS' | 'SUPERVISOR' | 'FULL_OPS') {
    const next: PermissionMatrix = {};
    for (const mod of modules) {
      const row: Partial<Record<PermissionAction, boolean>> = {};
      for (const act of mod.actions) {
        if (preset === 'SUPERVISOR') {
          row[act] = act === 'view';
        } else if (preset === 'OPS') {
          row[act] = Boolean(defaultPreset[mod.id]?.[act]);
        } else {
          row[act] = mod.id !== 'staff' ? true : act === 'view';
        }
      }
      next[mod.id] = row;
    }
    setDraftPerms(next);
  }

  function togglePerm(modId: string, act: PermissionAction) {
    setDraftPerms((prev) => ({
      ...prev,
      [modId]: {
        ...(prev[modId] || {}),
        [act]: !prev[modId]?.[act],
      },
    }));
  }

  async function savePermissions() {
    if (!selectedManager) return;
    await onRunAction(async () => {
      await apiRequest(`/api/owner/${restaurantId}/managers/${selectedManager.membership_id}/permissions`, {
        method: 'PUT',
        body: {
          branchIds: draftBranchIds,
          permissions: draftPerms,
          financialAccess: draftFinancial,
          refundLimitPaise: Math.max(0, Math.round(Number(draftRefundInr || 0) * 100)),
          discountLimitBps: Math.min(10000, Math.max(0, Math.round(Number(draftDiscountPct || 0) * 100))),
          maxPoLimitPaise: Math.max(0, Math.round(Number(draftPoInr || 0) * 100)),
          workHoursStart: draftHoursStart.trim() || null,
          workHoursEnd: draftHoursEnd.trim() || null,
          allowedDays: draftDays,
          canCreateStaff: draftCanCreateStaff,
          canEditStaff: draftCanEditStaff,
          canCreateAnnouncements: draftCanAnnounce,
          notes: draftNotes.trim() || null,
        },
      });
      await loadData();
    }, `Updated permissions & access rules for ${selectedManager.full_name}.`);
  }

  const groupedModules = modules.reduce<Record<string, ModuleDef[]>>((acc, m) => {
    if (!acc[m.group]) acc[m.group] = [];
    acc[m.group].push(m);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-[#2B1710] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#B4532A]" />
            Manager & Staff Access Control
          </h2>
          <p className="text-xs text-[#6B4E42] mt-0.5">
            Delegate branch-scoped operational modules, approval limits, shift schedules, and session revocation. Managers can never alter Owner credentials or access unassigned branches.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadData()}
            className="px-3 py-2 rounded-xl border border-[#E5D9C8] text-xs font-semibold text-[#44261B] hover:bg-[#F6EFE4] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setInvBranches(branches[0]?.id ? [branches[0].id] : []);
              setInviteOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#933F1D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" /> Invite Manager
          </button>
        </div>
      </div>

      {loadErr && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-semibold text-[#B91C1C]">
          {loadErr}
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : managers.length === 0 ? (
        <OwnerEmptyState
          icon={<UserPlus className="w-5 h-5" />}
          title="No Managers Assigned Yet"
          description="Invite a branch Manager with granular Owner-controlled module permissions, refund limits, and shift-hour rules."
          action={
            <button
              type="button"
              onClick={() => {
                setInvBranches(branches[0]?.id ? [branches[0].id] : []);
                setInviteOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
            >
              + Invite First Manager
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Manager Selector */}
          <div className="xl:col-span-4 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5D9C8] bg-[#F6EFE4] text-[11px] font-bold uppercase tracking-wider text-[#6B4E42]">
              Assigned Managers ({managers.length})
            </div>
            <div className="divide-y divide-[#EFE5D5]">
              {managers.map((m) => {
                const active = m.membership_id === selectedId;
                return (
                  <button
                    key={m.membership_id}
                    type="button"
                    onClick={() => setSelectedId(m.membership_id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      active ? 'bg-[#EFE5D5]' : 'hover:bg-[#F6EFE4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2B1710] truncate">{m.full_name}</div>
                        <div className="text-[11px] font-mono text-[#6B4E42] truncate">
                          {m.email || m.username || 'No login identifier'}
                        </div>
                      </div>
                      <OwnerStatusBadge status={m.status} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#44261B]">
                      <span>{m.branchIds.length} branch(es)</span>
                      <span>·</span>
                      <span>{m.policy?.financialAccess ? 'Financial visible' : 'Financial hidden'}</span>
                      <span>·</span>
                      <span className="font-mono">{m.activeSessions.length} active session(s)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Permission & Policy Editor */}
          {selectedManager && (
            <div className="xl:col-span-8 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
              {/* Selected Manager Header */}
              <div className="p-5 border-b border-[#E5D9C8] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-extrabold text-[#2B1710]">{selectedManager.full_name}</h3>
                    <OwnerStatusBadge status={selectedManager.status} />
                  </div>
                  <div className="text-xs text-[#6B4E42] mt-0.5 font-mono">
                    {selectedManager.email || selectedManager.username} · Last login: {selectedManager.last_login_at ? new Date(selectedManager.last_login_at).toLocaleString() : 'Never'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedManager.status === 'ACTIVE' ? (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Suspend ${selectedManager.full_name}?`,
                          description: 'Suspending immediately revokes all active Manager sessions and disconnects live Socket.IO rooms.',
                          confirmLabel: 'Suspend Manager',
                          danger: true,
                          action: async () => {
                            await onRunAction(async () => {
                              await apiRequest(`/api/owner/${restaurantId}/managers/${selectedManager.membership_id}/permissions`, {
                                method: 'PUT',
                                body: { status: 'SUSPENDED' },
                              });
                              await loadData();
                            }, `${selectedManager.full_name} suspended & disconnected.`);
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded-xl border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" /> Suspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(async () => {
                          await apiRequest(`/api/owner/${restaurantId}/managers/${selectedManager.membership_id}/permissions`, {
                            method: 'PUT',
                            body: { status: 'ACTIVE' },
                          });
                          await loadData();
                        }, `${selectedManager.full_name} reactivated.`)
                      }
                      className="px-3 py-1.5 rounded-xl border border-[#BBF7D0] text-[#15803D] hover:bg-[#ECFDF5] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Activate
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onRunAction(async () => {
                        await apiRequest(`/api/owner/${restaurantId}/managers/${selectedManager.membership_id}/revoke-sessions`, {
                          method: 'POST',
                        });
                        await loadData();
                      }, 'All active Manager sessions revoked immediately.')
                    }
                    className="px-3 py-1.5 rounded-xl border border-[#E5D9C8] text-[#44261B] hover:bg-[#F6EFE4] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Revoke Sessions
                  </button>

                  <button
                    type="button"
                    onClick={savePermissions}
                    className="px-4 py-1.5 rounded-xl bg-[#B4532A] hover:bg-[#933F1D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Save Changes
                  </button>
                </div>
              </div>

              {/* Sub-navigation tabs */}
              <div className="px-5 pt-3 border-b border-[#E5D9C8] flex items-center gap-5 text-xs font-bold">
                {[
                  { id: 'permissions', label: 'Branches & Module Matrix' },
                  { id: 'limits', label: 'Financial Limits & Shift Hours' },
                  { id: 'sessions', label: `Sessions & Audit (${selectedManager.activeSessions.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id as typeof subTab)}
                    className={`pb-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      subTab === t.id
                        ? 'border-[#B4532A] text-[#B4532A]'
                        : 'border-transparent text-[#6B4E42] hover:text-[#2B1710]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="p-5 space-y-5">
                {subTab === 'permissions' && (
                  <>
                    {/* Branch Assignment */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-bold text-[#2B1710] flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#B4532A]" /> Assigned Restaurant Branches
                        </label>
                        <span className="text-[11px] text-[#6B4E42]">Manager can ONLY view & operate checked branches</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {branches.map((br) => {
                          const checked = draftBranchIds.includes(br.id);
                          return (
                            <label
                              key={br.id}
                              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
                                checked
                                  ? 'bg-[#EFE5D5] border-[#E6B15C] text-[#933F1D]'
                                  : 'bg-[#F6EFE4] border-[#E5D9C8] text-[#44261B]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setDraftBranchIds((prev) =>
                                    prev.includes(br.id) ? prev.filter((id) => id !== br.id) : [...prev, br.id]
                                  )
                                }
                                className="accent-[#B4532A]"
                              />
                              {br.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick Presets */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE5D5]">
                      <div className="text-xs font-bold text-[#2B1710]">Module Permissions Matrix (22 Modules)</div>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => applyPreset('OPS')}
                          className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] font-semibold text-[#44261B] hover:bg-[#F6EFE4] cursor-pointer"
                        >
                          Default Operations
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPreset('SUPERVISOR')}
                          className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] font-semibold text-[#44261B] hover:bg-[#F6EFE4] cursor-pointer"
                        >
                          View-Only Supervisor
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPreset('FULL_OPS')}
                          className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] bg-[#EFE5D5] font-semibold text-[#B4532A] cursor-pointer"
                        >
                          Enable All Ops
                        </button>
                      </div>
                    </div>

                    {/* Matrix Table */}
                    <div className="overflow-x-auto border border-[#E5D9C8] rounded-xl">
                      <table className="w-full text-xs">
                        <thead className="bg-[#F6EFE4] text-[#6B4E42] border-b border-[#E5D9C8]">
                          <tr>
                            <th className="text-left px-3 py-2.5 font-bold">Module</th>
                            {ACTION_COLUMNS.map((act) => (
                              <th key={act} className="text-center px-2 py-2.5 font-bold uppercase text-[10px]">
                                {act}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE5D5]">
                          {Object.entries(groupedModules).map(([groupName, mods]) => (
                            <Fragment key={`grp_${groupName}`}>
                              <tr className="bg-[#F6EFE4]/70">
                                <td colSpan={8} className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#B4532A]">
                                  {groupName}
                                </td>
                              </tr>
                              {mods.map((mod) => (
                                <tr key={mod.id} className="hover:bg-[#F6EFE4]">
                                  <td className="px-3 py-2 font-semibold text-[#2B1710] whitespace-nowrap">{mod.label}</td>
                                  {ACTION_COLUMNS.map((act) => {
                                    const supported = mod.actions.includes(act);
                                    const checked = Boolean(draftPerms[mod.id]?.[act]);
                                    return (
                                      <td key={act} className="text-center px-2 py-2">
                                        {supported ? (
                                          <input
                                            type="checkbox"
                                            aria-label={`${mod.label} ${act}`}
                                            checked={checked}
                                            onChange={() => togglePerm(mod.id, act)}
                                            className="w-3.5 h-3.5 accent-[#B4532A] cursor-pointer"
                                          />
                                        ) : (
                                          <span className="text-[#DFD1BE]">—</span>
                                        )}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {subTab === 'limits' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <label className="p-4 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftFinancial}
                          onChange={(e) => setDraftFinancial(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#B4532A]"
                        />
                        <div>
                          <div className="text-xs font-bold text-[#2B1710]">Allow Financial Visibility</div>
                          <div className="text-[11px] text-[#6B4E42] mt-0.5">
                            When disabled, sales revenue, AOV, supplier dues, and financial columns in reports are hidden & stripped by the server.
                          </div>
                        </div>
                      </label>

                      <label className="p-4 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftCanCreateStaff}
                          onChange={(e) => setDraftCanCreateStaff(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#B4532A]"
                        />
                        <div>
                          <div className="text-xs font-bold text-[#2B1710]">Allow Operational Staff Onboarding</div>
                          <div className="text-[11px] text-[#6B4E42] mt-0.5">
                            Lets Manager add Waiters, Kitchen, and POS cashiers in their assigned branches (never Owners or Managers).
                          </div>
                        </div>
                      </label>

                      <label className="p-4 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftCanEditStaff}
                          onChange={(e) => setDraftCanEditStaff(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#B4532A]"
                        />
                        <div>
                          <div className="text-xs font-bold text-[#2B1710]">Allow Staff Status Management</div>
                          <div className="text-[11px] text-[#6B4E42] mt-0.5">
                            Lets Manager suspend or reassign Kitchen, Waiter, and POS accounts within assigned branches.
                          </div>
                        </div>
                      </label>

                      <label className="p-4 rounded-xl border border-[#E5D9C8] bg-[#F6EFE4] flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftCanAnnounce}
                          onChange={(e) => setDraftCanAnnounce(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#B4532A]"
                        />
                        <div>
                          <div className="text-xs font-bold text-[#2B1710]">Allow Staff Announcements</div>
                          <div className="text-[11px] text-[#6B4E42] mt-0.5">
                            Lets Manager broadcast shift briefings and urgent floor alerts.
                          </div>
                        </div>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#EFE5D5]">
                      <div>
                        <label className="block text-[11px] font-bold text-[#44261B] mb-1">Max Refund Approval Limit (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={draftRefundInr}
                          onChange={(e) => setDraftRefundInr(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]"
                        />
                        <p className="text-[10px] text-[#6B4E42] mt-1">Set 0 to block all Manager refunds.</p>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#44261B] mb-1">Max Discount Cap (%)</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={draftDiscountPct}
                          onChange={(e) => setDraftDiscountPct(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]"
                        />
                        <p className="text-[10px] text-[#6B4E42] mt-1">Percent cap per bill subtotal.</p>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#44261B] mb-1">Max PO Request Limit (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={draftPoInr}
                          onChange={(e) => setDraftPoInr(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]"
                        />
                        <p className="text-[10px] text-[#6B4E42] mt-1">Purchase requests above this are blocked.</p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#EFE5D5] space-y-3">
                      <div className="text-xs font-bold text-[#2B1710] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#B4532A]" /> Shift Working-Hours & Day Access Control
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Shift Start Time (24h HH:MM)</label>
                          <input
                            type="time"
                            value={draftHoursStart}
                            onChange={(e) => setDraftHoursStart(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Shift End Time (24h HH:MM)</label>
                          <input
                            type="time"
                            value={draftHoursEnd}
                            onChange={(e) => setDraftHoursEnd(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs font-mono text-[#2B1710]"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAYS.map((day) => {
                          const on = draftDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() =>
                                setDraftDays((prev) =>
                                  prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day]
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                                on ? 'bg-[#B4532A] border-[#B4532A] text-white' : 'bg-[#F6EFE4] border-[#E5D9C8] text-[#6B4E42]'
                              }`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#44261B] mb-1">Owner Governance Notes</label>
                        <input
                          type="text"
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="Internal note on branch delegation or temporary limits"
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] text-xs text-[#2B1710]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {subTab === 'sessions' && (
                  <div className="space-y-5">
                    <div>
                      <h4 className="text-xs font-bold text-[#2B1710] mb-2">Active Device Sessions</h4>
                      {selectedManager.activeSessions.length === 0 ? (
                        <div className="text-xs text-[#6B4E42] p-4 rounded-xl bg-[#F6EFE4] border border-[#E5D9C8]">
                          No active sessions right now.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#EFE5D5] border border-[#E5D9C8] rounded-xl">
                          {selectedManager.activeSessions.map((s) => (
                            <div key={s.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                              <div>
                                <div className="font-semibold text-[#2B1710]">{s.device_label || 'Browser Session'}</div>
                                <div className="text-[11px] font-mono text-[#6B4E42]">
                                  IP {s.ip_address || 'unknown'} · Seen {new Date(s.last_seen_at).toLocaleString()}
                                </div>
                              </div>
                              <OwnerStatusBadge status="ACTIVE" />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h4 className="text-xs font-bold text-[#2B1710] mb-2 flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-[#B4532A]" /> Recent Manager Actions
                        </h4>
                        <div className="border border-[#E5D9C8] rounded-xl divide-y divide-[#EFE5D5] max-h-64 overflow-y-auto">
                          {selectedManager.recentActivity.length === 0 ? (
                            <div className="p-4 text-xs text-[#6B4E42]">No recorded actions yet.</div>
                          ) : (
                            selectedManager.recentActivity.map((a) => (
                              <div key={a.id} className="p-3 text-xs flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-mono font-semibold text-[#2B1710]">{a.action}</div>
                                  <div className="text-[11px] text-[#6B4E42]">
                                    {a.target_type} {a.reason ? `· ${a.reason}` : ''}
                                  </div>
                                </div>
                                <OwnerStatusBadge status={a.result === 'DENIED' ? 'SUSPENDED' : 'ACTIVE'} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold text-[#2B1710] mb-2 flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 text-[#D97706]" /> Login & Security Events
                        </h4>
                        <div className="border border-[#E5D9C8] rounded-xl divide-y divide-[#EFE5D5] max-h-64 overflow-y-auto">
                          {selectedManager.loginHistory.length === 0 ? (
                            <div className="p-4 text-xs text-[#6B4E42]">No login history recorded yet.</div>
                          ) : (
                            selectedManager.loginHistory.map((ev) => (
                              <div key={ev.id} className="p-3 text-xs flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-mono font-semibold text-[#2B1710]">{ev.event_type}</div>
                                  <div className="text-[11px] font-mono text-[#6B4E42]">
                                    {ev.ip_address || 'unknown'} · {new Date(ev.created_at).toLocaleString()}
                                  </div>
                                </div>
                                <OwnerStatusBadge status={ev.severity === 'CRITICAL' ? 'HIGH' : ev.severity === 'WARNING' ? 'PENDING' : 'ACTIVE'} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Invite Manager Modal */}
      <OwnerModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Branch Manager"
        subtitle="Create a Manager account with Owner-assigned branch isolation, financial visibility, and approval limits."
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/owner/${restaurantId}/managers/invite`, {
                method: 'POST',
                body: {
                  fullName: invName,
                  username: invUsername || undefined,
                  email: invEmail || undefined,
                  phone: invPhone || undefined,
                  tempPassword: invPass,
                  branchIds: invBranches,
                  financialAccess: invFinancial,
                  refundLimitPaise: Math.max(0, Math.round(Number(invRefundInr || 0) * 100)),
                  discountLimitBps: Math.min(10000, Math.max(0, Math.round(Number(invDiscountPct || 0) * 100))),
                },
              });
              setInviteOpen(false);
              setInvName('');
              setInvUsername('');
              setInvEmail('');
              setInvPhone('');
              setInvPass('');
              await loadData();
            }, 'Manager account created with custom Owner permissions.');
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Full Name *</label>
              <input
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="e.g. Rohan Deshmukh"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Username *</label>
              <input
                required
                value={invUsername}
                onChange={(e) => setInvUsername(e.target.value)}
                placeholder="e.g. rohan.mgr"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Email (optional)</label>
              <input
                type="email"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="rohan@restaurant.in"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Temporary Password *</label>
              <input
                required
                minLength={8}
                type="password"
                value={invPass}
                onChange={(e) => setInvPass(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#44261B] mb-1.5">Assigned Branches *</label>
            <div className="flex flex-wrap gap-2">
              {branches.map((br) => {
                const checked = invBranches.includes(br.id);
                return (
                  <label key={br.id} className="px-3 py-1.5 rounded-xl border border-[#E5D9C8] inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setInvBranches((prev) =>
                          prev.includes(br.id) ? prev.filter((id) => id !== br.id) : [...prev, br.id]
                        )
                      }
                      className="accent-[#B4532A]"
                    />
                    {br.name}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Refund Limit (₹)</label>
              <input
                type="number"
                min={0}
                value={invRefundInr}
                onChange={(e) => setInvRefundInr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Discount Cap (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={invDiscountPct}
                onChange={(e) => setInvDiscountPct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 p-3 rounded-xl bg-[#F6EFE4] border border-[#E5D9C8] cursor-pointer">
            <input
              type="checkbox"
              checked={invFinancial}
              onChange={(e) => setInvFinancial(e.target.checked)}
              className="accent-[#B4532A]"
            />
            <span className="font-semibold text-[#2B1710]">Allow manager to view financial totals & revenue reports</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold text-[#44261B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={invBranches.length === 0}
              className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#933F1D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Create Manager
            </button>
          </div>
        </form>
      </OwnerModal>

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          onClose={() => setConfirmState(null)}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          onConfirm={confirmState.action}
        />
      )}
    </div>
  );
}
