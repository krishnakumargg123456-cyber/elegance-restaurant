import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BellRing,
  Building2,
  CalendarClock,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Star,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import {
  ManagerInventoryModule,
  ManagerPosModule,
  ManagerReportsModule,
  ManagerSuppliersModule,
} from '../components/manager/ManagerBusinessTabs';
import {
  ManagerActivityModule,
  ManagerAnnouncementsModule,
  ManagerMessagesModule,
  ManagerNotificationsModule,
  ManagerProfileModule,
  ManagerSupportModule,
} from '../components/manager/ManagerCommsAccountTabs';
import {
  ManagerKitchenModule,
  ManagerOrdersModule,
  ManagerRequestsModule,
  ManagerReservationsModule,
  ManagerServicePerfModule,
  ManagerTablesModule,
  ManagerWaitersModule,
} from '../components/manager/ManagerOpsTabs';
import { ManagerOverviewTab } from '../components/manager/ManagerOverviewTab';
import {
  ManagerAttendanceModule,
  ManagerStaffModule,
  ManagerStaffPerfModule,
  ManagerTasksModule,
} from '../components/manager/ManagerTeamTabs';
import {
  ManagerRestrictedNotice,
  type ManagerModuleId,
  type ManagerOverviewPayload,
  type ManagerWorkspacePayload,
} from '../components/manager/managerTypes';
import { apiRequest } from '../lib/api';
import { useSanjuSocket } from '../lib/socket';
import type { UserProfile } from '../types/sanju';

interface SidebarGroup {
  title: string;
  items: Array<{ id: ManagerModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const MANAGER_SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    title: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'orders', label: 'Live Orders', icon: ShoppingBag },
      { id: 'tables', label: 'Floor & Table Management', icon: LayoutGrid },
      { id: 'reservations', label: 'Reservations', icon: CalendarClock },
      { id: 'requests', label: 'Customer Requests', icon: BellRing },
      { id: 'waiters', label: 'Waiter Management', icon: UserCheck },
      { id: 'kitchen', label: 'Kitchen Monitoring', icon: ChefHat },
      { id: 'service-perf', label: 'Service Performance', icon: Star },
    ],
  },
  {
    title: 'Team Management',
    items: [
      { id: 'staff', label: 'Staff Directory', icon: Users },
      { id: 'attendance', label: 'Shifts & Attendance', icon: Clock },
      { id: 'staff-perf', label: 'Staff Performance', icon: Award },
      { id: 'tasks', label: 'Staff Task Management', icon: ClipboardList },
    ],
  },
  {
    title: 'Business Operations',
    items: [
      { id: 'pos', label: 'POS Supervision', icon: CreditCard },
      { id: 'inventory', label: 'Inventory Overview', icon: Package },
      { id: 'suppliers', label: 'Supplier & Purchase Overview', icon: Truck },
      { id: 'reports', label: 'Operational Reports', icon: BarChart3 },
    ],
  },
  {
    title: 'Communication',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
      { id: 'messages', label: 'Internal Team Messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Account',
    items: [
      { id: 'profile', label: 'My Profile', icon: UserCheck },
      { id: 'activity', label: 'My Activity', icon: Activity },
      { id: 'support', label: 'Help & Support', icon: LifeBuoy },
    ],
  },
];

interface ManagerSearchResult {
  orders: Array<{ id: string; order_number: string; status: string; table_code: string }>;
  tables: Array<{ id: string; code: string; status: string }>;
  reservations: Array<{ id: string; customer_name: string; reserved_for: string; status: string }>;
  staff: Array<{ membership_id: string; full_name: string; role: string }>;
  inventory: Array<{ id: string; name: string; stock_qty: number; unit: string }>;
  tasks: Array<{ id: string; title: string; status: string }>;
}

function getInitialModuleFromUrl(): ManagerModuleId {
  if (typeof window === 'undefined') return 'overview';
  const params = new URLSearchParams(window.location.search);
  const mod = params.get('module') as ManagerModuleId | null;
  const valid = MANAGER_SIDEBAR_GROUPS.flatMap((g) => g.items.map((i) => i.id));
  return mod && valid.includes(mod) ? mod : 'overview';
}

export function ManagerDashboard({
  restaurantId,
  user,
  onUserChange,
  onNavigate,
}: {
  restaurantId: string;
  user: UserProfile | null;
  onUserChange: (user: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [activeMod, setActiveMod] = useState<ManagerModuleId>(() => getInitialModuleFromUrl());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState('ALL');

  const [workspace, setWorkspace] = useState<ManagerWorkspacePayload | null>(null);
  const [overview, setOverview] = useState<ManagerOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [outsideHoursInfo, setOutsideHoursInfo] = useState<{
    message: string;
    schedule?: { workHoursStart?: string | null; workHoursEnd?: string | null; allowedDays?: string[]; timezone?: string };
  } | null>(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ManagerSearchResult | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const hasMembership = Boolean(
    user &&
      restaurantId &&
      user.memberships.some((m) => m.restaurantId === restaurantId && (m.role === 'MANAGER' || m.role === 'OWNER'))
  );

  const loadWorkspaceAndOverview = useCallback(async () => {
    if (!user || !restaurantId || !hasMembership) {
      setLoading(false);
      return;
    }
    try {
      const ws = await apiRequest<ManagerWorkspacePayload>(`/api/manager/${restaurantId}/workspace`);
      setWorkspace(ws);
      setOutsideHoursInfo(null);

      // Keep selectedBranchId strictly within assigned branches
      const effectiveBranch =
        ws.branches.length === 1
          ? ws.branches[0].id
          : selectedBranchId !== 'ALL' && ws.branches.some((b) => b.id === selectedBranchId)
          ? selectedBranchId
          : 'ALL';
      if (effectiveBranch !== selectedBranchId) {
        setSelectedBranchId(effectiveBranch);
      }

      if (ws.allowedModules.includes('overview')) {
        const qs = effectiveBranch !== 'ALL' ? `?branchId=${encodeURIComponent(effectiveBranch)}` : '';
        const ov = await apiRequest<ManagerOverviewPayload>(`/api/manager/${restaurantId}/overview${qs}`);
        setOverview(ov);
      } else {
        setOverview(null);
      }
      setError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load Manager Dashboard';
      if (msg.toLowerCase().includes('shift hours') || msg.toLowerCase().includes('schedule days') || msg.toLowerCase().includes('outside')) {
        setOutsideHoursInfo({ message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [user, restaurantId, hasMembership, selectedBranchId]);

  useEffect(() => {
    loadWorkspaceAndOverview();
  }, [loadWorkspaceAndOverview]);

  const { status: socketStatus } = useSanjuSocket({
    enabled: Boolean(user && hasMembership),
    restaurantId,
    onEvent: (eventName) => {
      if (eventName === 'auth:revoked') {
        onUserChange(null);
        onNavigate('/auth');
        return;
      }
      setRefreshSignal((s) => s + 1);
      loadWorkspaceAndOverview();
    },
  });

  // Auto-select first permitted module if activeMod becomes unpermitted
  useEffect(() => {
    if (!workspace) return;
    if (!workspace.allowedModules.includes(activeMod) && workspace.allowedModules.length > 0 && activeMod !== 'overview') {
      // keep activeMod if user explicitly navigated to show clear restricted notice; only switch on initial load if overview disabled
    } else if (activeMod === 'overview' && !workspace.allowedModules.includes('overview') && workspace.allowedModules.length > 0) {
      setActiveMod(workspace.allowedModules[0]);
    }
  }, [workspace, activeMod]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('sanju-manager-global-search')?.focus();
      } else if (e.key === 'Escape') {
        setSearchResults(null);
        setProfileMenuOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced permission-filtered global search
  useEffect(() => {
    if (!user || !hasMembership || searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<ManagerSearchResult>(`/api/manager/${restaurantId}/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then(setSearchResults)
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, restaurantId, user, hasMembership]);

  async function runAction(fn: () => Promise<void>, successMessage: string) {
    setError('');
    try {
      await fn();
      setNotice(successMessage);
      setTimeout(() => setNotice(''), 3500);
      setRefreshSignal((s) => s + 1);
      await loadWorkspaceAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    onUserChange(null);
    onNavigate('/auth');
  }

  function selectModule(mod: ManagerModuleId) {
    setActiveMod(mod);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('module', mod);
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-5">
          <div className="flex justify-center">
            <SanjuLogo size={38} variant="cream" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-editorial text-2xl text-[#2B1710]">Manager Sign-In Required</h1>
            <p className="text-xs text-[#6B4E42]">
              Sign in with your Owner-provisioned Manager credentials to open your branch operations workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer transition-colors"
          >
            Sign In to Manager Portal
          </button>
        </div>
      </div>
    );
  }

  if (!hasMembership) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#B4532A] mx-auto" />
          <h1 className="font-editorial text-xl text-[#2B1710]">Manager Access Required</h1>
          <p className="text-xs text-[#6B4E42]">
            This account does not hold an active Manager or Owner membership for the requested restaurant.
          </p>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => onNavigate('/auth')} className="flex-1 py-2.5 rounded-full bg-[#B4532A] text-[#F6EFE4] text-xs font-bold cursor-pointer">
              Switch Account
            </button>
            <button type="button" onClick={handleSignOut} className="flex-1 py-2.5 rounded-full border border-[#2B1710]/15 text-xs font-bold text-[#44261B] cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (outsideHoursInfo) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-[#2B1710] text-[#E6B15C] flex items-center justify-center mx-auto">
            <Clock className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-lg text-[#2B1710]">Outside Assigned Shift Schedule</h1>
          <p className="text-xs text-[#6B4E42] leading-relaxed">{outsideHoursInfo.message}</p>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => loadWorkspaceAndOverview()}
              className="flex-1 py-2.5 rounded-full bg-[#B4532A] text-[#F6EFE4] text-xs font-bold cursor-pointer"
            >
              Retry Check
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex-1 py-2.5 rounded-full border border-[#2B1710]/15 text-xs font-bold text-[#44261B] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const allowedSet = new Set<ManagerModuleId>(workspace?.allowedModules || []);
  const visibleGroups = MANAGER_SIDEBAR_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => allowedSet.has(it.id)),
  })).filter((g) => g.items.length > 0);

  const currentGroup = MANAGER_SIDEBAR_GROUPS.find((g) => g.items.some((i) => i.id === activeMod));
  const currentItem = currentGroup?.items.find((i) => i.id === activeMod);
  const selectedBranchName =
    selectedBranchId === 'ALL'
      ? `All Assigned Branches (${workspace?.branches.length || 0})`
      : workspace?.branches.find((b) => b.id === selectedBranchId)?.name || 'Assigned Branch';

  const hasSearchHits =
    searchResults &&
    (searchResults.orders.length > 0 ||
      searchResults.tables.length > 0 ||
      searchResults.reservations.length > 0 ||
      searchResults.staff.length > 0 ||
      searchResults.inventory.length > 0 ||
      searchResults.tasks.length > 0);

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`px-4 py-4 border-b border-[#F6EFE4]/10 flex items-center ${sidebarCollapsed && !isDrawer ? 'justify-center' : 'justify-between'}`}>
        <button type="button" onClick={() => selectModule('overview')} className="flex items-center gap-2.5 cursor-pointer text-left">
          <SanjuLogo size={28} showWordmark={!sidebarCollapsed || isDrawer} variant="cream" />
        </button>
        {isDrawer && (
          <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1.5 rounded-lg text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {(!sidebarCollapsed || isDrawer) && workspace && (
        <div className="px-4 py-3 border-b border-[#F6EFE4]/10 bg-[#1C0E09]">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#E6B15C]">Manager Operations Portal</div>
          <div className="text-xs font-bold text-[#F6EFE4] truncate mt-0.5">{workspace.restaurant.name}</div>
          <div className="flex items-center justify-between text-[11px] text-[#D8C7B4] mt-1">
            <span className="truncate">{selectedBranchName}</span>
            <span className="font-mono text-[#E6B15C] shrink-0">{workspace.policy.role}</span>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            {(!sidebarCollapsed || isDrawer) && (
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#D8C7B4]/60">{group.title}</div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeMod === item.id;
                const badgeCount =
                  item.id === 'orders'
                    ? workspace?.counts.activeOrders || 0
                    : item.id === 'requests'
                    ? workspace?.counts.openRequests || 0
                    : item.id === 'tasks'
                    ? workspace?.counts.pendingTasks || 0
                    : item.id === 'notifications'
                    ? workspace?.counts.unreadNotifications || 0
                    : 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed && !isDrawer ? item.label : undefined}
                    onClick={() => {
                      selectModule(item.id);
                      if (isDrawer) setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm' : 'text-[#D8C7B4] hover:bg-[#3A2118] hover:text-[#F6EFE4]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!sidebarCollapsed || isDrawer) && <span className="truncate">{item.label}</span>}
                    </span>
                    {(!sidebarCollapsed || isDrawer) && badgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#E6B15C] text-[#2B1710] text-[10px] font-mono font-extrabold tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {(!sidebarCollapsed || isDrawer) && (
        <div className="p-3 border-t border-[#F6EFE4]/10 space-y-2">
          {workspace?.policy.isOwner && (
            <button
              type="button"
              onClick={() => onNavigate(`/owner?restaurantId=${restaurantId}`)}
              className="w-full py-2.5 rounded-full bg-[#3A2118] hover:bg-[#44261B] text-xs font-bold text-[#E6B15C] cursor-pointer"
            >
              Back to Owner Center
            </button>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#1C0E09] hover:bg-[#3A2118] text-xs font-bold text-[#FECACA] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      )}
    </div>
  );

  const isModAllowed = !workspace || allowedSet.has(activeMod);

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex">
      {/* Deep Espresso Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#2B1710] border-r border-[#1C0E09] sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#2B1710]/70" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-72 bg-[#2B1710] text-[#F6EFE4] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Warm Cream Top Header */}
        <header className="sticky top-0 z-30 bg-[#FAF5ED]/95 backdrop-blur-md border-b border-[#2B1710]/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#2B1710]/12 bg-[#F6EFE4] text-[#2B1710] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-2 rounded-xl border border-[#2B1710]/12 bg-[#F6EFE4] text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              aria-label="Toggle sidebar"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>

            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B4532A] truncate">
                {workspace?.restaurant.name || 'SANJU'} &rsaquo; {currentGroup?.title || 'Workspace'} &rsaquo;{' '}
                {currentItem?.label || 'Overview'}
              </div>
              <h1 className="font-editorial text-sm sm:text-base text-[#2B1710] truncate">
                {currentItem?.label || 'Overview'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Permission-Filtered Global Search */}
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 text-[#6B4E42] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="sanju-manager-global-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search orders, tables, staff (Ctrl+K)"
                className="w-60 xl:w-72 pl-9 pr-3 py-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-xs text-[#2B1710] placeholder:text-[#6B4E42]/70 focus:border-[#B4532A] focus:bg-[#FAF5ED] focus:outline-none"
              />
              {searchQuery.trim().length >= 2 && searchResults && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/15 shadow-xl p-3 space-y-2 max-h-80 overflow-y-auto z-50 text-xs">
                  {!hasSearchHits ? (
                    <div className="text-[#6B4E42] text-center py-3">No permitted matches found.</div>
                  ) : (
                    <>
                      {searchResults.orders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            selectModule('orders');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] flex justify-between cursor-pointer"
                        >
                          <span className="font-mono font-bold">{o.order_number} · {o.table_code}</span>
                          <span className="text-[#B4532A] font-semibold">{o.status}</span>
                        </button>
                      ))}
                      {searchResults.tables.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            selectModule('tables');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] flex justify-between cursor-pointer"
                        >
                          <span className="font-mono font-bold">Table {t.code}</span>
                          <span className="text-[#6B4E42]">{t.status}</span>
                        </button>
                      ))}
                      {searchResults.tasks.map((tk) => (
                        <button
                          key={tk.id}
                          type="button"
                          onClick={() => {
                            selectModule('tasks');
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] flex justify-between cursor-pointer"
                        >
                          <span className="font-semibold truncate">{tk.title}</span>
                          <span className="text-[#B4532A]">{tk.status}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Branch Scope Selector */}
            {workspace && workspace.branches.length > 1 ? (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="hidden sm:block px-3 py-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-xs font-semibold text-[#2B1710]"
              >
                <option value="ALL">All Assigned ({workspace.branches.length})</option>
                {workspace.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : workspace?.branches[0] ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-xs font-semibold text-[#2B1710]">
                <Building2 className="w-3.5 h-3.5 text-[#B4532A]" />
                {workspace.branches[0].name}
              </span>
            ) : null}

            {/* Real-Time Socket Connection Indicator */}
            <div
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-[11px] font-semibold text-[#44261B]"
              title="Real-time operational feed status"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  socketStatus === 'connected'
                    ? 'bg-[#16A36A]'
                    : socketStatus === 'reconnecting'
                    ? 'bg-[#B4532A]'
                    : 'bg-[#6B4E42]'
                }`}
              />
              {socketStatus === 'connected' ? 'Live Connected' : socketStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
            </div>

            <button
              type="button"
              onClick={() => loadWorkspaceAndOverview()}
              className="p-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              title="Refresh workspace"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {allowedSet.has('notifications') && (
              <button
                type="button"
                onClick={() => selectModule('notifications')}
                className="relative p-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {(workspace?.counts.unreadNotifications || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#B4532A] text-[#F6EFE4] text-[9px] font-mono font-bold">
                    {workspace?.counts.unreadNotifications}
                  </span>
                )}
              </button>
            )}

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((p) => !p)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] hover:bg-[#EFE5D5] cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-[#2B1710] text-[#E6B15C] text-xs font-extrabold flex items-center justify-center">
                  {user.full_name.slice(0, 2).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-xs font-bold text-[#2B1710] max-w-28 truncate">{user.full_name}</span>
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/15 shadow-xl p-2 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-[#2B1710]/10">
                    <div className="font-bold text-[#2B1710] truncate">{user.full_name}</div>
                    <div className="text-[11px] font-mono text-[#6B4E42] truncate">{user.email || user.username}</div>
                  </div>
                  {allowedSet.has('profile') && (
                    <button
                      type="button"
                      onClick={() => {
                        selectModule('profile');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] mt-1 cursor-pointer"
                    >
                      My Profile & Limits
                    </button>
                  )}
                  {allowedSet.has('activity') && (
                    <button
                      type="button"
                      onClick={() => {
                        selectModule('activity');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] cursor-pointer"
                    >
                      My Activity Log
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#DC2626]/10 font-semibold text-[#DC2626] cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="p-4 sm:p-6 space-y-5 flex-1">
          {error && (
            <div className="rounded-2xl bg-[#DC2626]/10 border border-[#DC2626]/30 px-4 py-3 text-xs font-semibold text-[#991B1B] flex items-center justify-between">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
              </span>
              <button type="button" onClick={() => setError('')} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {notice && (
            <div className="rounded-2xl bg-[#15803D]/10 border border-[#15803D]/30 px-4 py-3 text-xs font-semibold text-[#15803D]">
              {notice}
            </div>
          )}

          {loading || !workspace ? (
            <div className="space-y-5">
              <div className="h-32 rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
                ))}
              </div>
              <div className="h-64 rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
            </div>
          ) : workspace.branches.length === 0 ? (
            <div className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-2.5">
              <Lock className="w-8 h-8 text-[#B4532A] mx-auto" />
              <h3 className="font-editorial text-base text-[#2B1710]">No Assigned Branches</h3>
              <p className="text-xs text-[#6B4E42] max-w-md mx-auto">
                Your Restaurant Owner has not assigned an active branch to your Manager account yet.
              </p>
            </div>
          ) : !isModAllowed ? (
            <ManagerRestrictedNotice message="Access Restricted by Restaurant Owner. You do not currently have permission to open this module." />
          ) : (
            <motion.div
              key={activeMod}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeMod === 'overview' && overview && (
                <ManagerOverviewTab
                  workspace={workspace}
                  overview={overview}
                  managerName={user.full_name}
                  selectedBranchName={selectedBranchName}
                  onNavigateModule={selectModule}
                  onAdvanceOrderStatus={(orderId, nextStatus) =>
                    runAction(
                      () =>
                        apiRequest(`/api/manager/${restaurantId}/orders/${orderId}`, {
                          method: 'PATCH',
                          body: { status: nextStatus },
                        }),
                      `Order moved to ${nextStatus}.`
                    )
                  }
                  onResolveRequest={(reqId) =>
                    runAction(
                      () =>
                        apiRequest(`/api/manager/${restaurantId}/requests/${reqId}`, {
                          method: 'PATCH',
                          body: { status: 'RESOLVED' },
                        }),
                      'Customer request resolved.'
                    )
                  }
                />
              )}

              {activeMod === 'orders' && (
                <ManagerOrdersModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'tables' && (
                <ManagerTablesModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'reservations' && (
                <ManagerReservationsModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'requests' && (
                <ManagerRequestsModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'waiters' && (
                <ManagerWaitersModule restaurantId={restaurantId} refreshSignal={refreshSignal} />
              )}

              {activeMod === 'kitchen' && (
                <ManagerKitchenModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'service-perf' && (
                <ManagerServicePerfModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'staff' && (
                <ManagerStaffModule
                  restaurantId={restaurantId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'attendance' && (
                <ManagerAttendanceModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'staff-perf' && (
                <ManagerStaffPerfModule restaurantId={restaurantId} refreshSignal={refreshSignal} />
              )}

              {activeMod === 'tasks' && (
                <ManagerTasksModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'pos' && (
                <ManagerPosModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'inventory' && (
                <ManagerInventoryModule
                  restaurantId={restaurantId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'suppliers' && (
                <ManagerSuppliersModule
                  restaurantId={restaurantId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'reports' && (
                <ManagerReportsModule
                  restaurantId={restaurantId}
                  branchScopeId={selectedBranchId}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'notifications' && (
                <ManagerNotificationsModule
                  restaurantId={restaurantId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'announcements' && (
                <ManagerAnnouncementsModule
                  restaurantId={restaurantId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'messages' && (
                <ManagerMessagesModule
                  restaurantId={restaurantId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}

              {activeMod === 'profile' && (
                <ManagerProfileModule
                  restaurantId={restaurantId}
                  branches={workspace.branches}
                  policy={workspace.policy}
                  onUserChange={(u) => onUserChange(u)}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'activity' && (
                <ManagerActivityModule restaurantId={restaurantId} refreshSignal={refreshSignal} />
              )}

              {activeMod === 'support' && (
                <ManagerSupportModule
                  restaurantId={restaurantId}
                  policy={workspace.policy}
                  onRunAction={runAction}
                  refreshSignal={refreshSignal}
                />
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
