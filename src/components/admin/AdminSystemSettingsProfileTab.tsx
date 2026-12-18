import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { StatusBadge } from './adminTypes';

interface ServiceHealth {
  name: string;
  status: string;
  latencyMs: number | null;
  detail: string;
}

interface IncidentRow {
  id: string;
  service_name: string;
  status: string;
  summary: string;
  started_at: string;
  resolved_at: string | null;
}

interface GlobalConfig {
  platformName: string;
  supportEmail: string;
  defaultTimezone: string;
  defaultCurrency: string;
  dateFormat: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  systemAnnouncement: string;
  defaultTrialDays: number;
  gracePeriodDays: number;
  requireMfaForOwners: boolean;
  requireMfaForSuperAdmin: boolean;
  sessionDurationHours: number;
  maxLoginAttempts: number;
  lockoutMinutes: number;
  minPasswordLength: number;
  smsRouteMode: string;
  emailProviderMode: string;
  paymentGatewayProvider: string;
}

interface AdminProfilePayload {
  profile: {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    mfaEnabled: boolean;
    platformRole: string | null;
  };
  sessions: Array<{
    id: string;
    ip_address: string | null;
    device_label: string | null;
    is_revoked: number;
    last_seen_at: string;
    expires_at: string;
  }>;
  loginHistory: Array<{
    id: string;
    event_type: string;
    severity: string;
    ip_address: string | null;
    created_at: string;
  }>;
}

export function AdminSystemSettingsProfileTab({
  mode,
  onToast,
  onNavigate,
  onProfileUpdated,
}: {
  mode: 'system-health' | 'settings' | 'profile';
  onToast: (msg: string, isError?: boolean) => void;
  onNavigate: (path: string) => void;
  onProfileUpdated: () => Promise<void>;
}) {
  // System Health state
  const [health, setHealth] = useState<{ checkedAt: string; services: ServiceHealth[]; incidents: IncidentRow[] } | null>(null);

  // Settings state
  const [settingsTab, setSettingsTab] = useState<'General' | 'Authentication' | 'Notifications' | 'Payments' | 'Subscriptions' | 'Maintenance'>('General');
  const [config, setConfig] = useState<GlobalConfig>({
    platformName: 'SANJU',
    supportEmail: 'support@sanju.app',
    defaultTimezone: 'Asia/Kolkata',
    defaultCurrency: 'INR',
    dateFormat: 'DD/MM/YYYY',
    maintenanceMode: false,
    maintenanceMessage: '',
    systemAnnouncement: '',
    defaultTrialDays: 14,
    gracePeriodDays: 7,
    requireMfaForOwners: true,
    requireMfaForSuperAdmin: true,
    sessionDurationHours: 24,
    maxLoginAttempts: 5,
    lockoutMinutes: 15,
    minPasswordLength: 8,
    smsRouteMode: 'PLATFORM_CONFIGURED',
    emailProviderMode: 'ACTIVATION_TOKEN_LINK',
    paymentGatewayProvider: 'RAZORPAY',
  });
  const [savingConfig, setSavingConfig] = useState(false);

  // Profile state
  const [profileData, setProfileData] = useState<AdminProfilePayload | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const loadData = useCallback(async () => {
    try {
      if (mode === 'system-health') {
        const res = await apiRequest<{ checkedAt: string; services: ServiceHealth[]; incidents: IncidentRow[] }>(
          '/api/admin/system-health'
        );
        setHealth(res);
      } else if (mode === 'settings') {
        const res = await apiRequest<{ config: Partial<GlobalConfig> }>('/api/admin/config');
        setConfig((prev) => ({ ...prev, ...res.config }));
      } else {
        const res = await apiRequest<AdminProfilePayload>('/api/admin/profile');
        setProfileData(res);
        setProfileName(res.profile.full_name);
        setProfilePhone(res.profile.phone || '');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load data', true);
    }
  }, [mode, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function saveGlobalConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await apiRequest('/api/admin/config', { method: 'PUT', body: config });
      onToast('Platform configuration saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save settings', true);
    } finally {
      setSavingConfig(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/profile', {
        method: 'PUT',
        body: { fullName: profileName, phone: profilePhone || undefined },
      });
      await Promise.all([loadData(), onProfileUpdated()]);
      onToast('Super Admin profile updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Profile update failed', true);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      onToast('New passwords do not match.', true);
      return;
    }
    try {
      await apiRequest('/api/admin/profile/password', {
        method: 'POST',
        body: { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword },
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await loadData();
      onToast('Password changed securely.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Password change failed', true);
    }
  }

  async function revokeMySession(sessionId: string) {
    try {
      await apiRequest(`/api/admin/security/sessions/${sessionId}/revoke`, { method: 'POST' });
      await loadData();
      onToast('Session revoked.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not revoke session', true);
    }
  }

  if (mode === 'system-health') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#F6EFE4] flex items-center gap-2">
              <Server className="w-5 h-5 text-[#22C55E]" /> Live System Health & Infrastructure Checks
            </h1>
            <p className="text-xs text-[#D8C7B4] mt-0.5">
              Real-time runtime checks across Express API, SQLite WAL database latency, Socket.IO connections, Redis, and payment providers.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl bg-[#2B1710] border border-[#4E2F23] text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Run Live Check
          </button>
        </div>

        {health && (
          <>
            <div className="text-[11px] font-mono text-[#D8C7B4]">
              Last verified at: {new Date(health.checkedAt).toLocaleString()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {health.services.map((svc) => (
                <div key={svc.name} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#E6B15C]" />
                      <span className="text-sm font-bold text-[#F6EFE4]">{svc.name}</span>
                    </div>
                    <StatusBadge value={svc.status} />
                  </div>
                  <p className="text-xs text-[#D8C7B4]">{svc.detail}</p>
                  {svc.latencyMs !== null && (
                    <div className="text-[11px] font-mono text-[#22C55E]">
                      Response latency: {svc.latencyMs} ms
                    </div>
                  )}
                </div>
              ))}
            </div>

            <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#F6EFE4]">System Incidents Log</h2>
              {health.incidents.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#22C55E] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Zero active or historical incidents logged.
                </div>
              ) : (
                <div className="space-y-2">
                  {health.incidents.map((inc) => (
                    <div key={inc.id} className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex justify-between text-xs">
                      <div>
                        <span className="font-bold text-[#F6EFE4]">{inc.service_name}</span>
                        <span className="text-[#D8C7B4] ml-2">{inc.summary}</span>
                      </div>
                      <StatusBadge value={inc.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  if (mode === 'settings') {
    const subTabs = ['General', 'Authentication', 'Notifications', 'Payments', 'Subscriptions', 'Maintenance'] as const;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-extrabold text-[#F6EFE4]">Platform Settings & Governance</h1>
          <p className="text-xs text-[#D8C7B4] mt-0.5">
            Global defaults, MFA enforcement rules, lockout thresholds, trial lengths, and maintenance banner controls.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-[#4E2F23] pb-3">
          {subTabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSettingsTab(t)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                settingsTab === t
                  ? 'bg-[#B4532A] text-white'
                  : 'bg-[#2B1710] border border-[#4E2F23] text-[#D8C7B4] hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <form onSubmit={saveGlobalConfig} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-5 max-w-3xl">
          {settingsTab === 'General' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Platform Brand Name</label>
                <input
                  type="text"
                  value={config.platformName}
                  onChange={(e) => setConfig({ ...config, platformName: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Primary Support Email</label>
                <input
                  type="email"
                  value={config.supportEmail}
                  onChange={(e) => setConfig({ ...config, supportEmail: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Default Timezone</label>
                <input
                  type="text"
                  value={config.defaultTimezone}
                  onChange={(e) => setConfig({ ...config, defaultTimezone: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Default Currency & Date Format</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={config.defaultCurrency}
                    onChange={(e) => setConfig({ ...config, defaultCurrency: e.target.value })}
                    className="px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                  <input
                    type="text"
                    value={config.dateFormat}
                    onChange={(e) => setConfig({ ...config, dateFormat: e.target.value })}
                    className="px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'Authentication' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Session Timeout (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={72}
                    value={config.sessionDurationHours}
                    onChange={(e) => setConfig({ ...config, sessionDurationHours: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Min Password Length</label>
                  <input
                    type="number"
                    min={8}
                    max={32}
                    value={config.minPasswordLength}
                    onChange={(e) => setConfig({ ...config, minPasswordLength: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Failed Login Lockout Threshold</label>
                  <input
                    type="number"
                    min={3}
                    max={20}
                    value={config.maxLoginAttempts}
                    onChange={(e) => setConfig({ ...config, maxLoginAttempts: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#D8C7B4] mb-1">Lockout Duration (Minutes)</label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={config.lockoutMinutes}
                    onChange={(e) => setConfig({ ...config, lockoutMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                  />
                </div>
              </div>
              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2 text-xs text-[#F6EFE4]">
                  <input
                    type="checkbox"
                    checked={config.requireMfaForSuperAdmin}
                    onChange={(e) => setConfig({ ...config, requireMfaForSuperAdmin: e.target.checked })}
                  />
                  Require TOTP MFA for all Super Admin & Platform Support actions
                </label>
                <label className="flex items-center gap-2 text-xs text-[#F6EFE4]">
                  <input
                    type="checkbox"
                    checked={config.requireMfaForOwners}
                    onChange={(e) => setConfig({ ...config, requireMfaForOwners: e.target.checked })}
                  />
                  Require TOTP MFA for Restaurant Owners on billing & staff operations
                </label>
              </div>
            </div>
          )}

          {settingsTab === 'Notifications' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Email Delivery Mode</label>
                <select
                  value={config.emailProviderMode}
                  onChange={(e) => setConfig({ ...config, emailProviderMode: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="ACTIVATION_TOKEN_LINK">Activation Token Link (No Plaintext Passwords)</option>
                  <option value="SMTP_RELAY">Configured SMTP Relay (env SMTP_HOST)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">SMS Alert Routing</label>
                <select
                  value={config.smsRouteMode}
                  onChange={(e) => setConfig({ ...config, smsRouteMode: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="PLATFORM_CONFIGURED">Platform Gateway Only</option>
                  <option value="DISABLED">Disabled</option>
                </select>
              </div>
            </div>
          )}

          {settingsTab === 'Payments' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Primary SaaS Billing Gateway</label>
                <select
                  value={config.paymentGatewayProvider}
                  onChange={(e) => setConfig({ ...config, paymentGatewayProvider: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                >
                  <option value="RAZORPAY">Razorpay</option>
                  <option value="CASHFREE">Cashfree</option>
                </select>
              </div>
              <p className="text-xs text-[#D8C7B4] bg-[#1C0E09] p-3 rounded-xl border border-[#4E2F23]">
                Gateway API keys and webhook secrets are injected exclusively via server-side environment variables and never stored in browser settings.
              </p>
            </div>
          )}

          {settingsTab === 'Subscriptions' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Default Trial Duration (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={config.defaultTrialDays}
                  onChange={(e) => setConfig({ ...config, defaultTrialDays: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Past-Due Grace Period (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={config.gracePeriodDays}
                  onChange={(e) => setConfig({ ...config, gracePeriodDays: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs font-mono text-[#F6EFE4]"
                />
              </div>
            </div>
          )}

          {settingsTab === 'Maintenance' && (
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-xs text-[#EF4444] font-semibold">
                <input
                  type="checkbox"
                  checked={config.maintenanceMode}
                  onChange={(e) => setConfig({ ...config, maintenanceMode: e.target.checked })}
                />
                Enable Scheduled Maintenance Flag
              </label>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">Maintenance Notice</label>
                <input
                  type="text"
                  value={config.maintenanceMessage}
                  onChange={(e) => setConfig({ ...config, maintenanceMessage: e.target.value })}
                  placeholder="Planned infrastructure maintenance window..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#D8C7B4] mb-1">System Announcement Banner</label>
                <input
                  type="text"
                  value={config.systemAnnouncement}
                  onChange={(e) => setConfig({ ...config, systemAnnouncement: e.target.value })}
                  placeholder="Optional broadcast banner for tenant owners"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#4E2F23] flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="px-5 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {savingConfig ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // MODE: SUPER ADMIN PROFILE & CREDENTIALS
  // =========================================================================
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-[#F6EFE4]">My Super Admin Profile</h1>
        <p className="text-xs text-[#D8C7B4] mt-0.5">
          Manage your identity details, verified password change, TOTP MFA status, and active admin sessions.
        </p>
      </div>

      {profileData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveProfile} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
            <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
              <User className="w-4 h-4 text-[#E6B15C]" /> Profile Details
            </h2>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Admin Email</label>
              <input
                type="email"
                disabled
                value={profileData.profile.email}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09]/60 border border-[#4E2F23] text-xs text-[#D8C7B4]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Phone Number</label>
              <input
                type="text"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <div className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-[#F6EFE4]">
                <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
                TOTP Multi-Factor Authentication
              </span>
              <div className="flex items-center gap-2">
                <StatusBadge value={profileData.profile.mfaEnabled ? 'ACTIVE' : 'PENDING'} />
                <button
                  type="button"
                  onClick={() => onNavigate('/auth')}
                  className="text-[11px] text-[#E6B15C] hover:underline cursor-pointer"
                >
                  Configure
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#B4532A] text-white text-xs font-bold cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <form onSubmit={changePassword} className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-6 space-y-4">
            <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#E6B15C]" /> Update Super Admin Password
            </h2>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Current Password</label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#D8C7B4] mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#1C0E09] border border-[#4E2F23] text-xs text-[#F6EFE4]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#E6B15C] hover:bg-[#F4D08A] text-[#1C0E09] text-xs font-bold cursor-pointer"
            >
              Verify & Update Password
            </button>
          </form>

          <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#F6EFE4] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#E6B15C]" /> My Active & Recent Sessions
            </h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {profileData.sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-mono text-[#F6EFE4]">{s.ip_address || 'unknown'}</div>
                    <div className="text-[11px] text-[#D8C7B4] truncate max-w-xs">{s.device_label || 'Browser'}</div>
                  </div>
                  {s.is_revoked ? (
                    <StatusBadge value="CANCELLED" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => revokeMySession(s.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#EF4444]/15 text-[#EF4444] font-semibold cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-[#2B1710] border border-[#4E2F23] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#F6EFE4]">My Recent Security & Login Activity</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {profileData.loginHistory.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-[#1C0E09] border border-[#4E2F23] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-[#F4D08A]">{ev.event_type}</span>
                    <div className="text-[11px] text-[#D8C7B4]">{ev.ip_address || '—'}</div>
                  </div>
                  <span className="font-mono text-[11px] text-[#D8C7B4]">{ev.created_at}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
