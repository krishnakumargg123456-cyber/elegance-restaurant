import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  ClipboardList,
  Clock,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  canManagerDo,
  ManagerEmptyState,
  ManagerModal,
  ManagerStatusBadge,
  type ManagerBranch,
  type ManagerPolicy,
} from './managerTypes';

// ============================================================================
// 8. STAFF DIRECTORY (Respecting Owner-Assigned Staff Governance)
// ============================================================================
export function ManagerStaffModule({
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
  const [staff, setStaff] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'WAITER' | 'KITCHEN' | 'POS'>('WAITER');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [selectedBranches, setSelectedBranches] = useState<string[]>(branches[0]?.id ? [branches[0].id] : []);

  const canCreate = policy.isOwner || (policy.canCreateStaff && canManagerDo(policy, 'staff', 'create'));
  const canEdit = policy.isOwner || (policy.canEditStaff && canManagerDo(policy, 'staff', 'edit'));

  const loadStaff = useCallback(async () => {
    try {
      const res = await apiRequest<{ staff: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/staff`);
      setStaff(res.staff);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff, refreshSignal]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#2B1710]">Branch Operational Staff Directory</h3>
          <p className="text-xs text-[#6B4E42]">
            Managers may view operational staff in assigned branches. Adding or suspending Kitchen/Waiter/POS staff requires Owner delegation.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setSelectedBranches(branches[0]?.id ? [branches[0].id] : []);
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add Operational Staff
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : staff.length === 0 ? (
        <ManagerEmptyState
          icon={<Users className="w-5 h-5" />}
          title="No Operational Staff Listed"
          description="Operational team members assigned to your restaurant branches appear here."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Staff Member</th>
                <th className="text-left px-4 py-3 font-bold">Role</th>
                <th className="text-left px-4 py-3 font-bold">Login Identifier</th>
                <th className="text-left px-4 py-3 font-bold">Status</th>
                {canEdit && <th className="text-right px-4 py-3 font-bold">Manage</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5D5]">
              {staff.map((m) => {
                const memberRole = String(m.role || '');
                const operational = ['KITCHEN', 'WAITER', 'POS'].includes(memberRole);
                return (
                  <tr key={String(m.membership_id)} className="hover:bg-[#F6EFE4]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#2B1710]">{String(m.full_name)}</div>
                      {Boolean(m.phone) && <div className="text-[11px] font-mono text-[#6B4E42]">{String(m.phone)}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#B4532A]">{memberRole}</td>
                    <td className="px-4 py-3 font-mono text-[#44261B]">{String(m.email || m.username || '—')}</td>
                    <td className="px-4 py-3">
                      <ManagerStatusBadge status={String(m.status)} />
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        {operational ? (
                          String(m.status) === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() =>
                                onRunAction(
                                  () =>
                                    apiRequest(`/api/manager/${restaurantId}/staff/${m.membership_id}`, {
                                      method: 'PATCH',
                                      body: { status: 'SUSPENDED' },
                                    }),
                                  `Suspended ${String(m.full_name)} and revoked active sessions.`
                                ).then(loadStaff)
                              }
                              className="px-3 py-1.5 rounded-xl border border-[#FECACA] text-[#DC4545] hover:bg-[#FEF2F2] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserX className="w-3 h-3" /> Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onRunAction(
                                  () =>
                                    apiRequest(`/api/manager/${restaurantId}/staff/${m.membership_id}`, {
                                      method: 'PATCH',
                                      body: { status: 'ACTIVE' },
                                    }),
                                  `Reactivated ${String(m.full_name)}.`
                                ).then(loadStaff)
                              }
                              className="px-3 py-1.5 rounded-xl border border-[#BBF7D0] text-[#15803D] hover:bg-[#ECFDF5] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck className="w-3 h-3" /> Activate
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-[#6B4E42]">Owner Controlled</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ManagerModal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Operational Staff (Kitchen / Waiter / POS)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/staff`, {
                method: 'POST',
                body: {
                  fullName,
                  role,
                  username: username || undefined,
                  email: email || undefined,
                  tempPassword,
                  branchIds: selectedBranches,
                },
              });
              setModalOpen(false);
              setFullName('');
              setUsername('');
              setEmail('');
              setTempPassword('');
              await loadStaff();
            }, 'Staff member added to assigned branch.');
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Full Name *</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Operational Role *</label>
              <select value={role} onChange={(e) => setRole(e.target.value as 'WAITER' | 'KITCHEN' | 'POS')} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                <option value="WAITER">Waiter / Captain</option>
                <option value="KITCHEN">Kitchen Chef</option>
                <option value="POS">POS Cashier</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE] font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Temporary Password *</label>
            <input required minLength={8} type="password" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Assigned Branches</label>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <label key={b.id} className="px-3 py-1.5 rounded-xl border border-[#E5D9C8] inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedBranches.includes(b.id)}
                    onChange={() =>
                      setSelectedBranches((prev) => (prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]))
                    }
                    className="accent-[#B4532A]"
                  />
                  {b.name}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
              Create Account
            </button>
          </div>
        </form>
      </ManagerModal>
    </div>
  );
}

// ============================================================================
// 9. SHIFTS & ATTENDANCE
// ============================================================================
export function ManagerAttendanceModule({
  restaurantId,
  branchScopeId,
  branches,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [attendance, setAttendance] = useState<Array<Record<string, unknown>>>([]);
  const [shifts, setShifts] = useState<Array<Record<string, unknown>>>([]);
  const [staff, setStaff] = useState<Array<{ user_id: string; full_name: string; role: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [attUserId, setAttUserId] = useState('');
  const [attBranchId, setAttBranchId] = useState(branches[0]?.id || '');
  const [attStatus, setAttStatus] = useState('PRESENT');
  const [shiftName, setShiftName] = useState('Evening Floor Shift');

  const canCreate = canManagerDo(policy, 'attendance', 'create');
  const canEdit = canManagerDo(policy, 'attendance', 'edit');

  const loadData = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{ attendance: Array<Record<string, unknown>>; shifts: Array<Record<string, unknown>> }>(
        `/api/manager/${restaurantId}/attendance${qs}`
      );
      setAttendance(res.attendance);
      setShifts(res.shifts);
      if (canManagerDo(policy, 'staff', 'view')) {
        const sRes = await apiRequest<{ staff: Array<{ user_id: string; full_name: string; role: string }> }>(
          `/api/manager/${restaurantId}/staff`
        ).catch(() => ({ staff: [] }));
        setStaff(sRes.staff);
        if (!attUserId && sRes.staff[0]?.user_id) setAttUserId(sRes.staff[0].user_id);
      }
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, policy, attUserId]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return (
    <div className="space-y-5">
      {canCreate && staff.length > 0 && (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs">
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Staff Member</label>
            <select value={attUserId} onChange={(e) => setAttUserId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
              {staff.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {s.full_name} ({s.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Branch</label>
            <select value={attBranchId} onChange={(e) => setAttBranchId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Attendance Status</label>
            <select value={attStatus} onChange={(e) => setAttStatus(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
              {['PRESENT', 'LATE', 'WORKING', 'ABSENT', 'LEAVE'].map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button
              type="button"
              onClick={() =>
                onRunAction(
                  () =>
                    apiRequest(`/api/manager/${restaurantId}/attendance`, {
                      method: 'POST',
                      body: {
                        userId: attUserId,
                        branchId: attBranchId,
                        shiftDate: new Date().toISOString().slice(0, 10),
                        status: attStatus,
                      },
                    }),
                  'Attendance recorded.'
                ).then(loadData)
              }
              className="w-full py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white font-bold cursor-pointer"
            >
              Mark Attendance
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              placeholder="Shift label"
              className="w-full px-2.5 py-2 rounded-xl border border-[#DFD1BE]"
            />
            <button
              type="button"
              onClick={() =>
                onRunAction(
                  () =>
                    apiRequest(`/api/manager/${restaurantId}/shifts`, {
                      method: 'POST',
                      body: { userId: attUserId, branchId: attBranchId, shiftName },
                    }),
                  'Shift started.'
                ).then(loadData)
              }
              className="px-3 py-2 rounded-xl bg-[#16A36A] text-white font-bold cursor-pointer whitespace-nowrap"
            >
              Start Shift
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5D9C8] font-bold text-sm text-[#2B1710] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#B4532A]" /> Active & Recent Shifts
          </div>
          {shifts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B4E42]">No shifts recorded yet.</div>
          ) : (
            <div className="divide-y divide-[#EFE5D5]">
              {shifts.map((s) => (
                <div key={String(s.id)} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">
                      {String(s.full_name)} · {String(s.shift_name)}
                    </div>
                    <div className="text-[11px] font-mono text-[#6B4E42]">
                      {String(s.branch_name)} · {new Date(String(s.started_at)).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ManagerStatusBadge status={String(s.status)} />
                    {canEdit && String(s.status) === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () => apiRequest(`/api/manager/${restaurantId}/shifts/${s.id}/end`, { method: 'PATCH' }),
                            'Shift ended.'
                          ).then(loadData)
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] font-semibold cursor-pointer"
                      >
                        End Shift
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5D9C8] font-bold text-sm text-[#2B1710]">Daily Attendance Log</div>
          {attendance.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B4E42]">No attendance records logged yet.</div>
          ) : (
            <div className="divide-y divide-[#EFE5D5]">
              {attendance.map((a) => (
                <div key={String(a.id)} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#2B1710]">{String(a.full_name)}</div>
                    <div className="text-[11px] font-mono text-[#6B4E42]">
                      {String(a.shift_date)} · {String(a.branch_name)} {a.check_out_at ? '· Checked out' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ManagerStatusBadge status={String(a.status)} />
                    {canEdit && !a.check_out_at && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunAction(
                            () =>
                              apiRequest(`/api/manager/${restaurantId}/attendance/${a.id}`, {
                                method: 'PATCH',
                                body: { checkOutNow: true },
                              }),
                            'Staff checked out.'
                          ).then(loadData)
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E5D9C8] font-semibold cursor-pointer"
                      >
                        Check Out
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
  );
}

// ============================================================================
// 10. STAFF PERFORMANCE
// ============================================================================
export function ManagerStaffPerfModule({
  restaurantId,
  refreshSignal,
}: {
  restaurantId: string;
  refreshSignal: number;
}) {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ staffPerformance: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/staff-perf`)
      .then((res) => setRows(res.staffPerformance))
      .finally(() => setLoading(false));
  }, [restaurantId, refreshSignal]);

  if (loading) return <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />;

  return rows.length === 0 ? (
    <ManagerEmptyState
      icon={<Award className="w-5 h-5" />}
      title="No Staff Performance Data"
      description="Live task completion, service request resolution speed, and attendance counts appear here."
    />
  ) : (
    <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-[#F6EFE4] border-b border-[#E5D9C8] text-[#6B4E42]">
          <tr>
            <th className="text-left px-4 py-3 font-bold">Staff Member</th>
            <th className="text-left px-4 py-3 font-bold">Role</th>
            <th className="text-right px-4 py-3 font-bold">Requests Resolved</th>
            <th className="text-right px-4 py-3 font-bold">Avg Response</th>
            <th className="text-right px-4 py-3 font-bold">Tasks Completed</th>
            <th className="text-right px-4 py-3 font-bold">Open Tasks</th>
            <th className="text-right px-4 py-3 font-bold">Attendance Days</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFE5D5]">
          {rows.map((r) => (
            <tr key={String(r.user_id)} className="hover:bg-[#F6EFE4]">
              <td className="px-4 py-3 font-bold text-[#2B1710]">{String(r.full_name)}</td>
              <td className="px-4 py-3 font-mono text-[#B4532A] font-semibold">{String(r.role)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(r.requests_resolved || 0)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{Math.round(Number(r.avg_response_seconds || 0))}s</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A36A] font-bold">{Number(r.tasks_completed || 0)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D97706]">{Number(r.tasks_open || 0)}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">{Number(r.attendance_days || 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ============================================================================
// 11. STAFF TASK MANAGEMENT
// ============================================================================
export function ManagerTasksModule({
  restaurantId,
  branchScopeId,
  branches,
  policy,
  onRunAction,
  refreshSignal,
}: {
  restaurantId: string;
  branchScopeId: string;
  branches: ManagerBranch[];
  policy: ManagerPolicy;
  onRunAction: (fn: () => Promise<void>, msg: string) => Promise<void>;
  refreshSignal: number;
}) {
  const [tasks, setTasks] = useState<Array<Record<string, unknown>>>([]);
  const [staff, setStaff] = useState<Array<{ user_id: string; full_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [assignee, setAssignee] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');

  const canCreate = canManagerDo(policy, 'tasks', 'create');
  const canEdit = canManagerDo(policy, 'tasks', 'edit');
  const canDelete = canManagerDo(policy, 'tasks', 'delete');

  const loadTasks = useCallback(async () => {
    try {
      const qs = branchScopeId !== 'ALL' ? `?branchId=${encodeURIComponent(branchScopeId)}` : '';
      const res = await apiRequest<{ tasks: Array<Record<string, unknown>> }>(`/api/manager/${restaurantId}/tasks${qs}`);
      setTasks(res.tasks);
      if (canManagerDo(policy, 'staff', 'view')) {
        const sRes = await apiRequest<{ staff: Array<{ user_id: string; full_name: string }> }>(
          `/api/manager/${restaurantId}/staff`
        ).catch(() => ({ staff: [] }));
        setStaff(sRes.staff);
      }
    } finally {
      setLoading(false);
    }
  }, [restaurantId, branchScopeId, policy]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, refreshSignal]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#2B1710]">Operational Checklists & Staff Tasks</h3>
          <p className="text-xs text-[#6B4E42]">Assign opening/closing duties, hygiene checks, and stock prep tasks across branches.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#B4532A] hover:bg-[#B4532A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Assign Task
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-52 rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] animate-pulse" />
      ) : tasks.length === 0 ? (
        <ManagerEmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="No Staff Tasks Assigned"
          description="Create operational checklists and assign them to team members in your branch."
        />
      ) : (
        <div className="rounded-2xl bg-[#FAF5ED] border border-[#E5D9C8] divide-y divide-[#EFE5D5]">
          {tasks.map((t) => {
            const st = String(t.status || 'PENDING');
            return (
              <div key={String(t.id)} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#2B1710] text-sm">{String(t.title)}</span>
                    <ManagerStatusBadge status={String(t.priority)} />
                    <ManagerStatusBadge status={st} />
                  </div>
                  {Boolean(t.description) && <p className="text-[#44261B]">{String(t.description)}</p>}
                  <div className="text-[11px] text-[#6B4E42]">
                    {String(t.branch_name)} · Assignee: {t.assignee_name ? String(t.assignee_name) : 'Unassigned'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <select
                      value={st}
                      onChange={(e) =>
                        onRunAction(
                          () =>
                            apiRequest(`/api/manager/${restaurantId}/tasks/${t.id}`, {
                              method: 'PATCH',
                              body: { status: e.target.value },
                            }),
                          `Task marked ${e.target.value}.`
                        ).then(loadTasks)
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-[#DFD1BE] text-xs font-semibold"
                    >
                      {['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'].map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(
                          () => apiRequest(`/api/manager/${restaurantId}/tasks/${t.id}`, { method: 'DELETE' }),
                          'Task deleted.'
                        ).then(loadTasks)
                      }
                      className="p-1.5 rounded-lg text-[#DC4545] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ManagerModal open={modalOpen} onClose={() => setModalOpen(false)} title="Assign Operational Staff Task">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRunAction(async () => {
              await apiRequest(`/api/manager/${restaurantId}/tasks`, {
                method: 'POST',
                body: {
                  branchId: branchId || branches[0]?.id,
                  assignedToUserId: assignee || null,
                  title,
                  description: description || undefined,
                  priority,
                },
              });
              setModalOpen(false);
              setTitle('');
              setDescription('');
              await loadTasks();
            }, 'Task assigned.');
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Task Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Restock espresso & bar counter before dinner rush" className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
              <label className="block font-semibold text-[#44261B] mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
            </div>
          </div>
          {staff.length > 0 && (
            <div>
              <label className="block font-semibold text-[#44261B] mb-1">Assign Staff Member</label>
              <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]">
                <option value="">Any Available Team Member</option>
                {staff.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block font-semibold text-[#44261B] mb-1">Instructions</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DFD1BE]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E5D9C8] font-semibold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B4532A] text-white font-bold cursor-pointer">
              Create Task
            </button>
          </div>
        </form>
      </ManagerModal>
    </div>
  );
}
