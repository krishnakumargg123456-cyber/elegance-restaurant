import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSearch,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { AdminModal, StatusBadge, exportCsvFile, type AdminOverviewPayload } from './adminTypes';

interface AuditRow {
  id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  ip_address: string | null;
  result: string | null;
  reason: string | null;
  metadata_json: string | null;
  created_at: string;
}

interface SecurityPayload {
  mfaAdoption: { total: number; enabled: number };
  failedLogins24h: number;
  crossTenantBlocks: number;
  lockedAccounts: Array<{
    id: string;
    full_name: string;
    email: string;
    failed_login_attempts: number;
    locked_until: string;
  }>;
  activeSessions: Array<{
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    scope: string;
    ip_address: string | null;
    device_label: string | null;
    last_seen_at: string;
    expires_at: string;
  }>;
  securityEvents: Array<{
    id: string;
    user_id: string | null;
    full_name: string | null;
    email: string | null;
    event_type: string;
    severity: string;
    ip_address: string | null;
    details_json: string | null;
    created_at: string;
  }>;
}

export function AdminAuditAndSecurityTab({
  mode,
  overview,
  onToast,
}: {
  mode: 'audit-logs' | 'security';
  overview: AdminOverviewPayload;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [q, setQ] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [restaurantFilter, setRestaurantFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditRow | null>(null);

  const [security, setSecurity] = useState<SecurityPayload | null>(null);

  const loadData = useCallback(async () => {
    try {
      if (mode === 'audit-logs') {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (actionFilter.trim()) params.set('action', actionFilter.trim());
        if (restaurantFilter) params.set('restaurantId', restaurantFilter);
        params.set('limit', '150');
        const res = await apiRequest<{ logs: AuditRow[] }>(`/api/admin/audit-logs?${params.toString()}`);
        setLogs(res.logs);
      } else {
        const res = await apiRequest<SecurityPayload>('/api/admin/security');
        setSecurity(res);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load logs/security telemetry', true);
    }
  }, [mode, q, actionFilter, restaurantFilter, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function revokeSession(sessionId: string) {
    try {
      await apiRequest(`/api/admin/security/sessions/${sessionId}/revoke`, { method: 'POST' });
      await loadData();
      onToast('Session revoked immediately and live sockets disconnected.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not revoke session', true);
    }
  }

  async function unlockAccount(userId: string) {
    try {
      await apiRequest(`/api/admin/security/unlock/${userId}`, { method: 'POST' });
      await loadData();
      onToast('Account lock cleared.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not unlock account', true);
    }
  }

  if (mode === 'audit-logs') {
    const distinctActions = Array.from(new Set(logs.map((l) => l.action))).slice(0, 30);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#F6EFE4]">Immutable Platform Audit Logs</h1>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Append-only compliance trail across provisioning, credentials, billing, and cross-tenant isolation. Edit & delete disabled.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportCsvFile(
                  'sanju-audit-logs.csv',
                  ['Timestamp', 'Actor', 'Role', 'Action', 'Target', 'Restaurant', 'IP', 'Result', 'Reason'],
                  logs.map((l) => [
                    l.created_at,
                    l.actor_email || l.actor_name || 'System',
                    l.actor_role || '',
                    l.action,
                    `${l.target_type}:${l.target_id || ''}`,
                    l.restaurant_name || l.restaurant_id || '',
                    l.ip_address || '',
                    l.result || 'SUCCESS',
                    l.reason || '',
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-[#D8C7B4] hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#D8C7B4] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search action, target ID, actor email, reason..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs text-[#F6EFE4] focus:border-[#E6B15C] focus:outline-none"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs text-[#F6EFE4]"
          >
            <option value="">All Actions</option>
            {distinctActions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            value={restaurantFilter}
            onChange={(e) => setRestaurantFilter(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs text-[#F6EFE4]"
          >
            <option value="">All Restaurants</option>
            {overview.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Audit Table */}
        <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Target / Tenant</th>
                  <th className="px-4 py-3 font-semibold">IP</th>
                  <th className="px-4 py-3 font-semibold">Result</th>
                  <th className="px-4 py-3 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4E2F23]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#D8C7B4]">
                      No matching audit entries found.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#1C0E09]/60">
                      <td className="px-4 py-3 font-mono text-[11px] text-[#D8C7B4] whitespace-nowrap">
                        {l.created_at}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#F6EFE4] font-semibold">{l.actor_name || 'System'}</div>
                        <div className="text-[11px] text-[#D8C7B4]">{l.actor_role || 'SYSTEM'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#F4D08A]">{l.action}</td>
                      <td className="px-4 py-3">
                        <div className="text-[#F6EFE4]">
                          {l.target_type} {l.target_id ? `· ${l.target_id}` : ''}
                        </div>
                        {l.restaurant_name && <div className="text-[11px] text-[#E6B15C]">{l.restaurant_name}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#D8C7B4]">{l.ip_address || '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={l.result === 'DENIED' || l.result === 'FAILED' ? 'FAILED' : 'ACTIVE'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(l)}
                          className="px-2.5 py-1 rounded-lg bg-[#1C0E09] border border-[#4E2F23] text-[#D8C7B4] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileSearch className="w-3.5 h-3.5" /> Inspect
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedLog && (
          <AdminModal title={`Audit Entry: ${selectedLog.action}`} onClose={() => setSelectedLog(null)}>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23]">
                <div><span className="text-[#D8C7B4]">Event ID:</span> <span className="font-mono text-[#F6EFE4]">{selectedLog.id}</span></div>
                <div><span className="text-[#D8C7B4]">Timestamp:</span> <span className="font-mono text-[#F6EFE4]">{selectedLog.created_at}</span></div>
                <div><span className="text-[#D8C7B4]">Actor:</span> <span className="text-[#F6EFE4]">{selectedLog.actor_email || selectedLog.actor_name || 'System'}</span></div>
                <div><span className="text-[#D8C7B4]">IP Address:</span> <span className="font-mono text-[#F6EFE4]">{selectedLog.ip_address || 'unknown'}</span></div>
              </div>
              {selectedLog.reason && (
                <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#FDE68A]">
                  <strong>Reason:</strong> {selectedLog.reason}
                </div>
              )}
              <div>
                <div className="text-[11px] text-[#D8C7B4] mb-1">Structured Metadata</div>
                <pre className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-[11px] font-mono text-[#F4D08A] overflow-x-auto">
                  {selectedLog.metadata_json
                    ? JSON.stringify(JSON.parse(selectedLog.metadata_json), null, 2)
                    : 'No extra metadata'}
                </pre>
              </div>
            </div>
          </AdminModal>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE: SECURITY CENTER
  // =========================================================================
  const mfaPct =
    security && security.mfaAdoption.total > 0
      ? Math.round((security.mfaAdoption.enabled / security.mfaAdoption.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Platform Security Center</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Live MFA posture, failed authentication attempts, locked account recovery, session revocation, and tenant isolation telemetry.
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

      {security && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
              <div className="text-xs text-[#D8C7B4] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#22C55E]" /> Privileged MFA Adoption
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#22C55E] mt-1.5">
                {mfaPct}%{' '}
                <span className="text-xs font-normal text-[#D8C7B4]">
                  ({security.mfaAdoption.enabled}/{security.mfaAdoption.total})
                </span>
              </div>
            </div>
            <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
              <div className="text-xs text-[#D8C7B4] flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#F59E0B]" /> Failed Logins (24h)
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#F59E0B] mt-1.5">{security.failedLogins24h}</div>
            </div>
            <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
              <div className="text-xs text-[#D8C7B4] flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[#EF4444]" /> Locked Accounts
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#EF4444] mt-1.5">
                {security.lockedAccounts.length}
              </div>
            </div>
            <div className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-4">
              <div className="text-xs text-[#D8C7B4] flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#E6B15C]" /> Cross-Tenant Blocks
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#E6B15C] mt-1.5">
                {security.crossTenantBlocks}
              </div>
            </div>
          </div>

          {security.lockedAccounts.length > 0 && (
            <section className="rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#FCA5A5]">Locked Accounts Requiring Review</h2>
              <div className="space-y-2">
                {security.lockedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#F6EFE4]">{acc.full_name} ({acc.email})</div>
                      <div className="text-[#D8C7B4]">
                        {acc.failed_login_attempts} failed attempts · Locked until {acc.locked_until}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => unlockAccount(acc.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#22C55E] text-[#1C0E09] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Unlock Account
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Active Sessions */}
          <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
            <div className="p-5 border-b border-[#4E2F23]">
              <h2 className="text-sm font-bold text-[#F6EFE4]">
                Active Platform & Tenant Sessions ({security.activeSessions.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C0E09] text-[#D8C7B4] border-b border-[#4E2F23]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Scope</th>
                    <th className="px-4 py-3 font-semibold">IP & Device</th>
                    <th className="px-4 py-3 font-semibold">Last Seen</th>
                    <th className="px-4 py-3 font-semibold text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#4E2F23]">
                  {security.activeSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#1C0E09]/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#F6EFE4]">{s.full_name}</div>
                        <div className="text-[11px] text-[#D8C7B4]">{s.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={s.scope === 'PLATFORM' ? 'ACTIVE' : 'TRIAL'} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-[#F6EFE4]">{s.ip_address || 'unknown'}</div>
                        <div className="text-[11px] text-[#D8C7B4] truncate max-w-xs">{s.device_label || 'Browser'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#D8C7B4]">{s.last_seen_at}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => revokeSession(s.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#EF4444]/15 text-[#EF4444] hover:bg-[#EF4444] hover:text-white font-bold cursor-pointer"
                        >
                          Revoke Session
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Security Events */}
          <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] overflow-hidden">
            <div className="p-5 border-b border-[#4E2F23]">
              <h2 className="text-sm font-bold text-[#F6EFE4]">Recent Security Events</h2>
            </div>
            <div className="divide-y divide-[#4E2F23] max-h-80 overflow-y-auto">
              {security.securityEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <StatusBadge value={ev.severity} />
                    <div>
                      <span className="font-mono font-bold text-[#F6EFE4]">{ev.event_type}</span>
                      <span className="text-[#D8C7B4] ml-2">
                        {ev.full_name || ev.email || ev.user_id || 'Anonymous'} · {ev.ip_address || '—'}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#D8C7B4]">{ev.created_at}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
