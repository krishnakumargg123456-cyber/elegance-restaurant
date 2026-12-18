import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import { AdminAnalyticsAndUsersTab } from '../components/admin/AdminAnalyticsAndUsersTab';
import { AdminAuditAndSecurityTab } from '../components/admin/AdminAuditAndSecurityTab';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminOwnersTab } from '../components/admin/AdminOwnersTab';
import { AdminRestaurantsTab } from '../components/admin/AdminRestaurantsTab';
import { AdminSubscriptionsAndRevenueTab } from '../components/admin/AdminSubscriptionsAndRevenueTab';
import { AdminSupportAndNotificationsTab } from '../components/admin/AdminSupportAndNotificationsTab';
import { AdminSystemSettingsProfileTab } from '../components/admin/AdminSystemSettingsProfileTab';
import type {
  AdminModuleId,
  AdminOverviewPayload,
  SecuritySnapshotPayload,
  SystemHealthPayload,
} from '../components/admin/adminTypes';
import { apiRequest, setAuthToken } from '../lib/api';
import { useSanjuSocket } from '../lib/socket';
import type { UserProfile } from '../types/sanju';

const NAV_SECTIONS: Array<{
  heading: string;
  items: Array<{ id: AdminModuleId; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    heading: 'Command Center',
    items: [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    heading: 'Business Management',
    items: [
      { id: 'restaurants', label: 'Restaurants', icon: Building2 },
      { id: 'owners', label: 'Owner Accounts', icon: UserCheck },
      { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
      { id: 'revenue', label: 'Revenue & Billing', icon: IndianRupee },
      { id: 'analytics', label: 'Global Analytics', icon: BarChart3 },
    ],
  },
  {
    heading: 'Platform Operations',
    items: [
      { id: 'platform-users', label: 'Platform Users', icon: Users },
      { id: 'support', label: 'Support Center', icon: LifeBuoy },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    heading: 'Governance & Security',
    items: [
      { id: 'audit-logs', label: 'Audit Logs', icon: FileText },
      { id: 'security', label: 'Security Center', icon: Shield },
      { id: 'system-health', label: 'System Health', icon: Server },
    ],
  },
  {
    heading: 'Configuration',
    items: [
      { id: 'settings', label: 'Platform Settings', icon: Settings },
      { id: 'profile', label: 'My Profile', icon: User },
    ],
  },
];

const LABEL_BY_ID: Record<AdminModuleId, string> = {
  overview: 'Overview',
  restaurants: 'Restaurants',
  owners: 'Owner Accounts',
  subscriptions: 'Subscriptions',
  revenue: 'Revenue & Billing',
  analytics: 'Global Analytics',
  'platform-users': 'Platform Users',
  support: 'Support Center',
  notifications: 'Notifications',
  'audit-logs': 'Audit Logs',
  security: 'Security Center',
  'system-health': 'System Health',
  settings: 'Platform Settings',
  profile: 'My Profile',
};

export function SuperAdminDashboard({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange?: (user: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminModuleId>('overview');
  const [range, setRange] = useState('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 30 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealthPayload | null>(null);
  const [securitySnapshot, setSecuritySnapshot] = useState<SecuritySnapshotPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Cross-module triggers
  const [wizardOpen, setWizardOpen] = useState(false);
  const [addOwnerOpen, setAddOwnerOpen] = useState(false);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    restaurants: Array<{ id: string; name: string; slug: string; status: string; city: string | null }>;
    owners: Array<{ id: string; full_name: string; email: string; restaurant_name: string; restaurant_id: string }>;
    tickets: Array<{ id: string; subject: string; status: string; restaurant_name: string }>;
  } | null>(null);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 4200);
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const qs =
        range === 'custom' && customStart && customEnd
          ? `range=custom&start=${encodeURIComponent(customStart)}&end=${encodeURIComponent(customEnd)}`
          : `range=${encodeURIComponent(range)}`;

      const [ovRes, healthRes, secRes] = await Promise.all([
        apiRequest<AdminOverviewPayload>(`/api/admin/overview?${qs}`),
        apiRequest<SystemHealthPayload>('/api/admin/system-health').catch(() => null),
        apiRequest<SecuritySnapshotPayload>('/api/admin/security').catch(() => null),
      ]);
      setOverview(ovRes);
      if (healthRes) setSystemHealth(healthRes);
      if (secRes) setSecuritySnapshot(secRes);
      setLastRefreshedAt(new Date().toISOString());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Super Admin access requires verified MFA');
    } finally {
      setLoading(false);
    }
  }, [user, range, customStart, customEnd]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Dismiss open menus/search on Escape
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setQuickActionsOpen(false);
        setProfileMenuOpen(false);
        setSearchResults(null);
        setMobileNavOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Global Search debounce
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{
          restaurants: Array<{ id: string; name: string; slug: string; status: string; city: string | null }>;
          owners: Array<{ id: string; full_name: string; email: string; restaurant_name: string; restaurant_id: string }>;
          tickets: Array<{ id: string; subject: string; status: string; restaurant_name: string }>;
        }>(`/api/admin/search?q=${encodeURIComponent(trimmed)}`);
        setSearchResults(res);
      } catch {
        // ignore transient search errors
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Real-time Socket.IO events for platform admins
  useSanjuSocket({
    enabled: Boolean(user && !error),
    onEvent: (eventName) => {
      if (eventName === 'auth:revoked') {
        setAuthToken(null);
        onUserChange?.(null);
        onNavigate('/auth');
        return;
      }
      if (eventName.startsWith('admin.')) {
        loadOverview();
      }
    },
  });

  const aggregateHealth = useMemo(() => {
    if (!systemHealth) {
      return { label: 'Checking...', cls: 'text-[#D8C7B4] border-[#4E2F23]' };
    }
    const hasDegraded = systemHealth.services.some((s) => s.status === 'DEGRADED' || s.status === 'CRITICAL');
    if (hasDegraded) {
      return { label: 'Degraded', cls: 'text-[#EF4444] border-[#EF4444]/40' };
    }
    const hasSandbox = systemHealth.services.some((s) => s.status === 'SANDBOX_MODE' || s.status === 'NOT_CONFIGURED');
    if (hasSandbox) {
      return { label: 'Operational (Sandbox)', cls: 'text-[#F59E0B] border-[#F59E0B]/40' };
    }
    return { label: 'All Systems Operational', cls: 'text-[#22C55E] border-[#22C55E]/40' };
  }, [systemHealth]);

  async function refreshUserProfile() {
    try {
      const res = await apiRequest<{ user: UserProfile | null }>('/api/auth/me');
      if (res.user) onUserChange?.(res.user);
    } catch {
      // ignore
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    onUserChange?.(null);
    onNavigate('/auth');
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#1C0E09] text-[#F6EFE4] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#2B1710] border border-[#F6EFE4]/15 p-8 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#B4532A]/20 border border-[#E6B15C]/40 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-[#E6B15C]" />
          </div>
          <h1 className="font-editorial text-xl">Super Admin Authentication Required</h1>
          <p className="text-xs text-[#D8C7B4]">
            Access to the SANJU Platform Command Center is restricted to verified platform administrators with active TOTP MFA.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="w-full px-6 py-3 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer"
          >
            Sign In or Claim Super Admin
          </button>
        </div>
      </div>
    );
  }

  function selectModule(tab: AdminModuleId) {
    setActiveTab(tab);
    setMobileNavOpen(false);
    if (tab !== 'restaurants') {
      setSelectedRestaurantId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#1C0E09] text-[#F6EFE4] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#2B1710] border-r border-[#F6EFE4]/12 flex flex-col justify-between transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        } ${mobileNavOpen ? 'w-64 translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Area */}
          <div className="h-16 px-4 border-b border-[#F6EFE4]/12 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => selectModule('overview')}
              className="flex items-center gap-3 min-w-0 cursor-pointer"
            >
              <SanjuLogo size={30} showWordmark={false} variant="cream" />
              {!sidebarCollapsed && (
                <div className="text-left min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-extrabold tracking-tight text-[#F6EFE4]">SANJU</span>
                    <span className="text-[10px] font-bold tracking-wider text-[#E6B15C]">SUPER ADMIN</span>
                  </div>
                  <div className="text-[11px] text-[#D8C7B4] truncate">Platform Command Center</div>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1.5 rounded-lg text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sectioned Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {NAV_SECTIONS.map((section) => (
              <div key={section.heading} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#D8C7B4]/60">
                    {section.heading}
                  </div>
                )}
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const unread = item.id === 'notifications' ? overview?.unreadNotifications || 0 : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={sidebarCollapsed ? item.label : undefined}
                      onClick={() => selectModule(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#B4532A] text-[#F6EFE4] font-semibold shadow-sm'
                          : 'text-[#D8C7B4] hover:bg-[#3A2118] hover:text-[#F6EFE4]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#E6B15C]' : 'text-[#D8C7B4]'}`} />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && unread > 0 && (
                        <span className="text-[11px] font-mono tabular-nums font-bold text-[#E6B15C]">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Collapse Control */}
        <div className="p-3 border-t border-[#F6EFE4]/12 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:flex w-full items-center justify-center gap-2 py-2 rounded-full bg-[#1C0E09] border border-[#F6EFE4]/12 text-xs text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" /> Collapse
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#2B1710]/95 backdrop-blur border-b border-[#F6EFE4]/12 px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Toggle + Breadcrumb */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setMobileNavOpen(true);
                } else {
                  setSidebarCollapsed((c) => !c);
                }
              }}
              aria-label="Toggle sidebar"
              className="p-2 rounded-full bg-[#3A2118] border border-[#F6EFE4]/12 text-[#F6EFE4] hover:border-[#E6B15C] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => selectModule('overview')}
                className="text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
              >
                Command Center
              </button>
              <span className="text-[#D8C7B4]/40">/</span>
              <span className="font-semibold text-[#E6B15C]">{LABEL_BY_ID[activeTab]}</span>
            </div>
          </div>

          {/* Center: Global Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#D8C7B4] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search restaurants, owners, tickets..."
              className="w-full pl-9 pr-3 py-2 rounded-full bg-[#1C0E09] border border-[#F6EFE4]/12 text-xs text-[#F6EFE4] placeholder:text-[#D8C7B4]/60 focus:border-[#E6B15C] focus:outline-none"
            />
            {searchResults && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/15 shadow-2xl p-3 space-y-3 z-50 max-h-96 overflow-y-auto">
                {searchResults.restaurants.length === 0 &&
                searchResults.owners.length === 0 &&
                searchResults.tickets.length === 0 ? (
                  <div className="text-xs text-[#D8C7B4] p-2 text-center">No matching records found.</div>
                ) : (
                  <>
                    {searchResults.restaurants.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#E6B15C] px-2 mb-1">Restaurants</div>
                        {searchResults.restaurants.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setSelectedRestaurantId(r.id);
                              setActiveTab('restaurants');
                              setSearchQuery('');
                              setSearchResults(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#3A2118] text-xs flex justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-[#F6EFE4]">{r.name}</span>
                            <span className="text-[#D8C7B4]">{r.city || r.status}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.owners.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#E6B15C] px-2 mb-1">Owners</div>
                        {searchResults.owners.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => {
                              setActiveTab('owners');
                              setSearchQuery('');
                              setSearchResults(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#3A2118] text-xs flex justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-[#F6EFE4]">{o.full_name}</span>
                            <span className="text-[#D8C7B4]">{o.restaurant_name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.tickets.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#E6B15C] px-2 mb-1">Support Tickets</div>
                        {searchResults.tickets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setActiveTab('support');
                              setSearchQuery('');
                              setSearchResults(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#3A2118] text-xs flex justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-[#F6EFE4] truncate">{t.subject}</span>
                            <span className="text-[#E6B15C] ml-2">{t.status}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Real System Status + Notifications + Quick Actions + Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => selectModule('system-health')}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3A2118] border text-[11px] font-semibold cursor-pointer ${aggregateHealth.cls}`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{aggregateHealth.label}</span>
            </button>

            <button
              type="button"
              onClick={() => selectModule('notifications')}
              aria-label="Open notifications"
              className="relative p-2 rounded-full bg-[#3A2118] border border-[#F6EFE4]/12 text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {(overview?.unreadNotifications || 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#E6B15C] text-[#2B1710] text-[10px] font-extrabold flex items-center justify-center">
                  {overview?.unreadNotifications}
                </span>
              )}
            </button>

            {/* Quick Action Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickActionsOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Action</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {quickActionsOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/15 shadow-2xl p-2 space-y-1 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setActiveTab('restaurants');
                      setSelectedRestaurantId(null);
                      setWizardOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    + Add New Restaurant
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      setActiveTab('owners');
                      setAddOwnerOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    + Create Owner Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      selectModule('subscriptions');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs font-semibold text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
                  >
                    Manage Subscriptions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickActionsOpen(false);
                      selectModule('audit-logs');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs font-semibold text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer"
                  >
                    View Audit Logs
                  </button>
                </div>
              )}
            </div>

            {/* Super Admin Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setQuickActionsOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-full bg-[#3A2118] border border-[#F6EFE4]/12 hover:border-[#E6B15C] text-xs cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold flex items-center justify-center text-[11px]">
                  {user.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden lg:block text-left leading-tight">
                  <div className="font-semibold text-[#F6EFE4] max-w-[130px] truncate">{user.full_name}</div>
                  <div className="text-[10px] font-semibold text-[#E6B15C]">SUPER ADMIN</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#D8C7B4]" />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/15 shadow-2xl p-2 space-y-1 z-50">
                  <div className="px-3 py-2 border-b border-[#F6EFE4]/12">
                    <div className="text-xs font-bold text-[#F6EFE4] truncate">{user.full_name}</div>
                    <div className="text-[11px] text-[#D8C7B4] truncate">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      selectModule('profile');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs text-[#F6EFE4] cursor-pointer"
                  >
                    My Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      selectModule('security');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs text-[#F6EFE4] cursor-pointer"
                  >
                    Security Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      selectModule('security');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#3A2118] text-xs text-[#F6EFE4] cursor-pointer"
                  >
                    Active Sessions
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EF4444]/15 text-xs font-bold text-[#FCA5A5] flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
          {toast && (
            <div
              className={`fixed bottom-5 right-5 z-50 px-5 py-3 rounded-full border text-xs font-semibold shadow-2xl ${
                toast.isError
                  ? 'bg-[#2B1710] border-[#EF4444]/50 text-[#FCA5A5]'
                  : 'bg-[#2B1710] border-[#E6B15C]/50 text-[#E6B15C]'
              }`}
            >
              {toast.msg}
            </div>
          )}

          {error && (
            <div className="p-5 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/40 flex flex-wrap items-center justify-between gap-4 text-xs text-[#FCA5A5]">
              <span className="flex items-center gap-2.5">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>
                  <strong className="text-[#F6EFE4] block">Platform Authorization / Telemetry Error</strong>
                  {error}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadOverview}
                  className="px-3.5 py-2 rounded-full bg-[#3A2118] border border-[#F6EFE4]/15 text-[#F6EFE4] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/auth')}
                  className="px-4 py-2 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold cursor-pointer"
                >
                  Verify TOTP MFA
                </button>
              </div>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && !overview && !error && (
            <div className="space-y-6 animate-pulse">
              <div className="h-16 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/12" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-32 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/12" />
                ))}
              </div>
              <div className="h-72 rounded-2xl bg-[#2B1710] border border-[#F6EFE4]/12" />
            </div>
          )}

          {overview && !error && (
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'overview' && (
                <AdminOverviewTab
                  overview={overview}
                  systemHealth={systemHealth}
                  securitySnapshot={securitySnapshot}
                  range={range}
                  customStart={customStart}
                  customEnd={customEnd}
                  onCustomDatesChange={(start, end) => {
                    setCustomStart(start);
                    setCustomEnd(end);
                  }}
                  onRangeChange={setRange}
                  onRefresh={loadOverview}
                  refreshing={loading}
                  lastRefreshedAt={lastRefreshedAt}
                  onSelectTab={selectModule}
                  onInspectRestaurant={(id) => {
                    setSelectedRestaurantId(id);
                    setActiveTab('restaurants');
                  }}
                  onOpenWizard={() => {
                    setActiveTab('restaurants');
                    setSelectedRestaurantId(null);
                    setWizardOpen(true);
                  }}
                  onOpenAddOwner={() => {
                    setActiveTab('owners');
                    setAddOwnerOpen(true);
                  }}
                />
              )}

              {activeTab === 'restaurants' && (
                <AdminRestaurantsTab
                  overview={overview}
                  wizardOpen={wizardOpen}
                  onSetWizardOpen={setWizardOpen}
                  selectedRestaurantId={selectedRestaurantId}
                  onSelectRestaurantId={setSelectedRestaurantId}
                  onReload={loadOverview}
                  onToast={showToast}
                />
              )}

              {activeTab === 'owners' && (
                <AdminOwnersTab
                  overview={overview}
                  addOwnerOpen={addOwnerOpen}
                  onSetAddOwnerOpen={setAddOwnerOpen}
                  onToast={showToast}
                  onReloadOverview={loadOverview}
                />
              )}

              {(activeTab === 'subscriptions' || activeTab === 'revenue') && (
                <AdminSubscriptionsAndRevenueTab
                  mode={activeTab}
                  overview={overview}
                  onToast={showToast}
                  onReloadOverview={loadOverview}
                />
              )}

              {(activeTab === 'analytics' || activeTab === 'platform-users') && (
                <AdminAnalyticsAndUsersTab mode={activeTab} onToast={showToast} />
              )}

              {(activeTab === 'support' || activeTab === 'notifications') && (
                <AdminSupportAndNotificationsTab
                  mode={activeTab}
                  onToast={showToast}
                  onReloadOverview={loadOverview}
                />
              )}

              {(activeTab === 'audit-logs' || activeTab === 'security') && (
                <AdminAuditAndSecurityTab mode={activeTab} overview={overview} onToast={showToast} />
              )}

              {(activeTab === 'system-health' || activeTab === 'settings' || activeTab === 'profile') && (
                <AdminSystemSettingsProfileTab
                  mode={activeTab}
                  onToast={showToast}
                  onNavigate={onNavigate}
                  onProfileUpdated={refreshUserProfile}
                />
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
