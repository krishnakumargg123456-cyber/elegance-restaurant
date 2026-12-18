import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BellRing,
  Building2,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';
import {
  OwnerAnnouncementsModule,
  OwnerNotificationsModule,
  OwnerSecurityModule,
  OwnerSettingsModule,
  OwnerSubscriptionModule,
  OwnerSupportModule,
} from '../components/owner/OwnerCommsAccountTabs';
import {
  OwnerAnalyticsModule,
  OwnerCouponsModule,
  OwnerCustomersModule,
  OwnerLoyaltyModule,
  OwnerReviewsModule,
} from '../components/owner/OwnerCustomerAnalyticsTabs';
import {
  OwnerAttendanceModule,
  OwnerKitchenModule,
  OwnerOrdersModule,
  OwnerStaffModule,
  OwnerWaitersModule,
} from '../components/owner/OwnerDailyOpsTabs';
import {
  OwnerExpensesModule,
  OwnerInventoryModule,
  OwnerPosModule,
  OwnerSuppliersModule,
  OwnerTransactionsModule,
} from '../components/owner/OwnerFinanceInventoryTabs';
import { OwnerAccessControlModule } from '../components/owner/OwnerAccessControlModule';
import { OwnerOverviewTab } from '../components/owner/OwnerOverviewTab';
import {
  OwnerBranchesModule,
  OwnerMenuModule,
  OwnerProfileModule,
  OwnerQrModule,
  OwnerTablesModule,
} from '../components/owner/OwnerRestaurantOpsTabs';
import {
  OwnerStatusBadge,
  type OwnerCommandCenterPayload,
  type OwnerDateRange,
  type OwnerModuleId,
} from '../components/owner/ownerTypes';
import { apiRequest } from '../lib/api';
import { useSanjuSocket } from '../lib/socket';
import { formatPaise, type MenuCategory, type MenuItem, type OrderRecord, type UserProfile } from '../types/sanju';

interface SidebarGroup {
  title: string;
  items: Array<{ id: OwnerModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    title: 'Restaurant Overview',
    items: [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    title: 'Restaurant Management',
    items: [
      { id: 'profile', label: 'Restaurant Profile', icon: Store },
      { id: 'branches', label: 'Branch Management', icon: Building2 },
      { id: 'tables', label: 'Floor & Table Designer', icon: LayoutGrid },
      { id: 'menu', label: 'Menu Management', icon: UtensilsCrossed },
      { id: 'qr', label: 'QR Code Management', icon: QrCode },
    ],
  },
  {
    title: 'Daily Operations',
    items: [
      { id: 'orders', label: 'Live Orders', icon: ShoppingBag },
      { id: 'kitchen', label: 'Kitchen Management', icon: ChefHat },
      { id: 'waiters', label: 'Waiter & Service', icon: BellRing },
      { id: 'staff', label: 'Staff & Team', icon: Users },
      { id: 'access-control', label: 'Manager & Staff Access Control', icon: ShieldCheck },
      { id: 'attendance', label: 'Shifts & Attendance', icon: Clock },
    ],
  },
  {
    title: 'Business & Finance',
    items: [
      { id: 'pos', label: 'POS & Billing', icon: CreditCard },
      { id: 'transactions', label: 'Payments & Ledger', icon: Receipt },
      { id: 'expenses', label: 'Expenses & Purchases', icon: Wallet },
      { id: 'inventory', label: 'Inventory & Stock', icon: Package },
      { id: 'suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    title: 'Customer Experience',
    items: [
      { id: 'customers', label: 'Customers CRM', icon: Users },
      { id: 'reviews', label: 'Reviews & Feedback', icon: Star },
      { id: 'coupons', label: 'Coupons & Promos', icon: Tag },
      { id: 'loyalty', label: 'Loyalty & Rewards', icon: Award },
    ],
  },
  {
    title: 'Business Intelligence',
    items: [{ id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 }],
  },
  {
    title: 'Communication',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'announcements', label: 'Announcements', icon: Megaphone },
    ],
  },
  {
    title: 'Account & Support',
    items: [
      { id: 'subscription', label: 'Subscription & Billing', icon: Sparkles },
      { id: 'support', label: 'Help & Support', icon: LifeBuoy },
      { id: 'settings', label: 'Restaurant Settings', icon: Settings },
      { id: 'security', label: 'My Profile & Security', icon: Lock },
    ],
  },
];

interface SearchResults {
  orders: Array<{ id: string; order_number: string; status: string; total_paise: number; table_code: string }>;
  customers: Array<{ id: string; name: string; phone: string | null }>;
  menuItems: Array<{ id: string; name: string; price_paise: number; is_available: number }>;
  tables: Array<{ id: string; code: string; status: string; capacity: number }>;
  staff: Array<{ membership_id: string; full_name: string; role: string }>;
  transactions: Array<{ id: string; invoice_number: string; amount_paise: number; method: string }>;
  invoices: Array<{ id: string; invoice_number: string; total_paise: number; status: string }>;
}

export function OwnerDashboard({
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
  const [activeMod, setActiveMod] = useState<OwnerModuleId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dateRange, setDateRange] = useState<OwnerDateRange>('today');
  const [customStart, setCustomStart] = useState(() => new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10));
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedBranchId, setSelectedBranchId] = useState('ALL');

  const [cmdData, setCmdData] = useState<OwnerCommandCenterPayload | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [menu, setMenu] = useState<{ categories: MenuCategory[]; items: MenuItem[] }>({ categories: [], items: [] });
  const [staffMembers, setStaffMembers] = useState<
    Array<{ membership_id: string; user_id: string; full_name: string; role: string; email: string | null; username: string | null; status: string }>
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const hasOwnerMembership = Boolean(
    user &&
      restaurantId &&
      user.memberships.some((m) => m.restaurantId === restaurantId && m.role === 'OWNER')
  );
  const managerMembership = user?.memberships.find((m) => m.role === 'MANAGER') || null;
  const hasMembership = hasOwnerMembership;

  const loadCommandCenter = useCallback(async () => {
    if (!user || !restaurantId || !hasMembership) {
      setLoading(false);
      return;
    }
    try {
      const qs = new URLSearchParams({ range: dateRange });
      if (selectedBranchId !== 'ALL') qs.set('branchId', selectedBranchId);
      if (dateRange === 'custom') {
        qs.set('start', customStart);
        qs.set('end', customEnd);
      }

      const [ccRes, ordRes, menuRes] = await Promise.all([
        apiRequest<OwnerCommandCenterPayload>(`/api/owner/${restaurantId}/command-center?${qs.toString()}`),
        apiRequest<{ orders: OrderRecord[] }>(`/api/ops/${restaurantId}/orders`),
        apiRequest<{ categories: MenuCategory[]; items: MenuItem[] }>(`/api/restaurants/${restaurantId}/menu`),
      ]);
      setCmdData(ccRes);
      setOrders(ordRes.orders);
      setMenu(menuRes);
      setError('');

      if (user.mfaEnabled) {
        const stRes = await apiRequest<{ members: typeof staffMembers }>(`/api/restaurants/${restaurantId}/staff`);
        setStaffMembers(stRes.members);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurant workspace');
    } finally {
      setLoading(false);
    }
  }, [user, restaurantId, hasMembership, dateRange, selectedBranchId, customStart, customEnd]);

  useEffect(() => {
    loadCommandCenter();
  }, [loadCommandCenter]);

  useSanjuSocket({
    enabled: Boolean(user && hasMembership),
    restaurantId,
    onEvent: () => {
      loadCommandCenter();
    },
  });

  // Global keyboard shortcuts (Ctrl+K & Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('sanju-owner-global-search')?.focus();
      } else if (e.key === 'Escape') {
        setSearchResults(null);
        setQuickMenuOpen(false);
        setProfileMenuOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced live tenant-isolated global search
  useEffect(() => {
    if (!user || !hasMembership || searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<SearchResults>(`/api/owner/${restaurantId}/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => setSearchResults(res))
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
      await loadCommandCenter();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // continue signout redirect
    }
    onUserChange(null);
    onNavigate('/auth');
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex items-center justify-center p-6">
        <div className="max-w-md w-full soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/12 p-8 text-center space-y-5">
          <div className="flex justify-center">
            <SanjuLogo size={38} variant="cream" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-editorial text-2xl text-[#2B1710]">Restaurant Owner Sign-In Required</h1>
            <p className="text-xs text-[#6B4E42]">
              Sign in with your SANJU-provisioned restaurant owner credentials to access your private restaurant command center.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="w-full py-3.5 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] font-bold text-xs cursor-pointer transition-colors"
          >
            Sign In to Restaurant Workspace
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
          <h1 className="font-editorial text-xl text-[#2B1710]">Restaurant Owner Authority Required</h1>
          <p className="text-xs text-[#6B4E42]">
            {managerMembership
              ? 'This command center is reserved for the Restaurant Owner. Use the SANJU Manager Dashboard for your Owner-delegated operations.'
              : 'This account does not have Restaurant Owner access for the requested organization. Access attempts are audited for tenant isolation.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {managerMembership && (
              <button
                type="button"
                onClick={() => onNavigate(`/manager?restaurantId=${managerMembership.restaurantId}`)}
                className="w-full py-2.5 rounded-full bg-[#2B1710] hover:bg-[#44261B] text-[#F6EFE4] text-xs font-bold cursor-pointer"
              >
                Open Manager Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/auth')}
              className="flex-1 py-2.5 rounded-full bg-[#B4532A] text-[#F6EFE4] text-xs font-bold cursor-pointer"
            >
              Switch Account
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

  const currentGroup = SIDEBAR_GROUPS.find((g) => g.items.some((i) => i.id === activeMod));
  const currentItem = currentGroup?.items.find((i) => i.id === activeMod);

  const hasSearchHits =
    searchResults &&
    (searchResults.orders.length > 0 ||
      searchResults.customers.length > 0 ||
      searchResults.menuItems.length > 0 ||
      searchResults.tables.length > 0 ||
      searchResults.staff.length > 0 ||
      searchResults.transactions.length > 0 ||
      searchResults.invoices.length > 0);

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`px-4 py-4 border-b border-[#F6EFE4]/10 flex items-center ${sidebarCollapsed && !isDrawer ? 'justify-center' : 'justify-between'}`}>
        <button type="button" onClick={() => setActiveMod('overview')} className="flex items-center gap-2.5 cursor-pointer text-left">
          <SanjuLogo size={28} showWordmark={!sidebarCollapsed || isDrawer} variant="cream" />
        </button>
        {isDrawer && (
          <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1.5 rounded-lg text-[#D8C7B4] hover:text-[#F6EFE4] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {(!sidebarCollapsed || isDrawer) && cmdData && (
        <div className="px-4 py-3 border-b border-[#F6EFE4]/10 bg-[#1C0E09]">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#E6B15C]">Restaurant Owner Portal</div>
          <div className="text-xs font-bold text-[#F6EFE4] truncate mt-0.5">{String(cmdData.restaurant.name || '')}</div>
          <div className="flex items-center justify-between text-[11px] text-[#D8C7B4] mt-1">
            <span className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${cmdData.liveStatus.isOpen ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`} />
              {cmdData.liveStatus.isOpen ? 'Open' : 'Closed'}
            </span>
            <span className="font-mono text-[#E6B15C]">{cmdData.subscription?.plan_name || 'Trial'}</span>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            {(!sidebarCollapsed || isDrawer) && (
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#D8C7B4]/60">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeMod === item.id;
                const badgeCount =
                  item.id === 'orders'
                    ? cmdData?.kpis.activeOrders || 0
                    : item.id === 'notifications'
                    ? cmdData?.unreadNotifications || 0
                    : item.id === 'waiters'
                    ? cmdData?.openServiceRequests || 0
                    : 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed && !isDrawer ? item.label : undefined}
                    onClick={() => {
                      setActiveMod(item.id);
                      if (isDrawer) setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                        : 'text-[#D8C7B4] hover:bg-[#3A2118] hover:text-[#F6EFE4]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!sidebarCollapsed || isDrawer) && <span className="truncate">{item.label}</span>}
                    </span>
                    {(!sidebarCollapsed || isDrawer) && badgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#E6B15C] text-[#2B1710] text-[10px] font-mono font-extrabold">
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
        <div className="p-3 border-t border-[#F6EFE4]/10">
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

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex">
      {/* Desktop Deep Espresso Branded Sidebar */}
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

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Warm Cream Top Bar */}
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
                SANJU &rsaquo; {currentGroup?.title || 'Workspace'} &rsaquo; {currentItem?.label || 'Overview'}
              </div>
              <h1 className="font-editorial text-sm sm:text-base text-[#2B1710] truncate">
                {currentItem?.label || 'Overview'}
              </h1>
            </div>
          </div>

          {/* Search + Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div ref={searchBoxRef} className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 text-[#6B4E42] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="sanju-owner-global-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search orders, menu, tables, staff (Ctrl+K)"
                className="w-64 xl:w-80 pl-9 pr-3 py-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-xs text-[#2B1710] placeholder:text-[#6B4E42]/70 focus:border-[#B4532A] focus:bg-[#FAF5ED] focus:outline-none"
              />

              {searchQuery.trim().length >= 2 && searchResults && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/15 shadow-xl p-3 space-y-2.5 max-h-96 overflow-y-auto z-50">
                  {!hasSearchHits ? (
                    <div className="text-xs text-[#6B4E42] py-4 text-center">No matching records in your restaurant.</div>
                  ) : (
                    <>
                      {searchResults.orders.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-[#6B4E42] px-2 mb-1">Orders</div>
                          {searchResults.orders.map((o) => (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => {
                                setActiveMod('orders');
                                setSearchQuery('');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] text-xs flex justify-between cursor-pointer"
                            >
                              <span className="font-mono font-bold text-[#2B1710]">{o.order_number} · {o.table_code}</span>
                              <span className="font-mono text-[#B4532A] font-bold">{formatPaise(o.total_paise)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.menuItems.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-[#6B4E42] px-2 mb-1">Menu Dishes</div>
                          {searchResults.menuItems.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setActiveMod('menu');
                                setSearchQuery('');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] text-xs flex justify-between cursor-pointer"
                            >
                              <span className="font-semibold text-[#2B1710]">{m.name}</span>
                              <span className="font-mono text-[#15803D]">{formatPaise(m.price_paise)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customers.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-[#6B4E42] px-2 mb-1">Customers</div>
                          {searchResults.customers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setActiveMod('customers');
                                setSearchQuery('');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] text-xs flex justify-between cursor-pointer"
                            >
                              <span className="font-semibold">{c.name}</span>
                              <span className="font-mono text-[#6B4E42]">{c.phone || ''}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.tables.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-[#6B4E42] px-2 mb-1">Tables</div>
                          {searchResults.tables.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setActiveMod('tables');
                                setSearchQuery('');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#EFE5D5] text-xs flex justify-between cursor-pointer"
                            >
                              <span className="font-mono font-bold">{t.code}</span>
                              <OwnerStatusBadge status={t.status} />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {cmdData && cmdData.branches.length > 1 && (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="hidden sm:block px-3 py-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-xs font-semibold text-[#2B1710]"
              >
                <option value="ALL">All Branches</option>
                {cmdData.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => loadCommandCenter()}
              className="p-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              title="Refresh live data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveMod('notifications')}
              className="relative p-2 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {(cmdData?.unreadNotifications || 0) > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[#B4532A] text-[#F6EFE4] text-[9px] font-mono font-bold">
                  {cmdData?.unreadNotifications}
                </span>
              )}
            </button>

            {/* Quick Action Create Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickMenuOpen((q) => !q);
                  setProfileMenuOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-[#B4532A] hover:bg-[#933F1D] text-[#F6EFE4] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Quick Action <ChevronDown className="w-3 h-3" />
              </button>
              {quickMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/15 shadow-xl p-1.5 z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMod('menu');
                      setQuickMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] cursor-pointer"
                  >
                    + Add Menu Dish
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(`/pos?restaurantId=${restaurantId}`);
                      setQuickMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] cursor-pointer"
                  >
                    Open POS Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMod('staff');
                      setQuickMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] cursor-pointer"
                  >
                    + Provision Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMod('qr');
                      setQuickMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] cursor-pointer"
                  >
                    Manage Table QRs
                  </button>
                </div>
              )}
            </div>

            {/* Owner Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((p) => !p);
                  setQuickMenuOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-[#2B1710]/12 bg-[#F6EFE4] hover:bg-[#EFE5D5] cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-[#2B1710] text-[#E6B15C] text-xs font-extrabold flex items-center justify-center">
                  {user.full_name.slice(0, 2).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-xs font-bold text-[#2B1710] max-w-28 truncate">
                  {user.full_name}
                </span>
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/15 shadow-xl p-2 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-[#2B1710]/10">
                    <div className="font-bold text-[#2B1710] truncate">{user.full_name}</div>
                    <div className="text-[11px] font-mono text-[#6B4E42] truncate">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMod('security');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFE5D5] font-semibold text-[#2B1710] mt-1 cursor-pointer"
                  >
                    My Profile & Security
                  </button>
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
          {!user.mfaEnabled && (
            <div className="rounded-2xl bg-[#FAF5ED] border border-[#E6B15C] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#2B1710]">
              <span className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-[#B4532A] shrink-0" />
                Enable TOTP MFA on your Owner account to unlock Staff Provisioning, POS Billing, Expenses, and Payment Gateway Settings.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/auth')}
                className="px-4 py-1.5 rounded-full bg-[#B4532A] text-[#F6EFE4] font-bold cursor-pointer"
              >
                Activate TOTP MFA
              </button>
            </div>
          )}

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

          {loading || !cmdData ? (
            <div className="space-y-5">
              <div className="h-36 rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-28 rounded-2xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
                ))}
              </div>
              <div className="h-72 rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 animate-pulse" />
            </div>
          ) : (
            <motion.div
              key={activeMod}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeMod === 'overview' && (
                <OwnerOverviewTab
                  data={cmdData}
                  ownerName={user.full_name}
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                  customStart={customStart}
                  customEnd={customEnd}
                  onCustomDatesChange={(s, e) => {
                    setCustomStart(s);
                    setCustomEnd(e);
                  }}
                  selectedBranchId={selectedBranchId}
                  onBranchChange={setSelectedBranchId}
                  onNavigateModule={setActiveMod}
                  onNavigateRoute={onNavigate}
                  onUpdateLiveStatus={(patch) =>
                    runAction(
                      () =>
                        apiRequest(`/api/owner/${restaurantId}/status`, {
                          method: 'PATCH',
                          body: patch,
                        }),
                      'Live operating status updated.'
                    )
                  }
                  onAdvanceOrderStatus={(orderId, nextStatus) =>
                    runAction(
                      () =>
                        apiRequest(`/api/ops/${restaurantId}/orders/${orderId}/status`, {
                          method: 'PATCH',
                          body: { status: nextStatus },
                        }),
                      `Order moved to ${nextStatus}.`
                    )
                  }
                />
              )}

              {activeMod === 'profile' && (
                <OwnerProfileModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'branches' && (
                <OwnerBranchesModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  staffMembers={staffMembers}
                  onRunAction={runAction}
                  onOpenUpgrade={() => setActiveMod('subscription')}
                />
              )}

              {activeMod === 'tables' && (
                <OwnerTablesModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  onRunAction={runAction}
                  onNavigateModule={setActiveMod}
                />
              )}

              {activeMod === 'menu' && (
                <OwnerMenuModule
                  restaurantId={restaurantId}
                  restaurantSlug={String(cmdData.restaurant.slug || '')}
                  menu={menu}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'qr' && (
                <OwnerQrModule
                  restaurantId={restaurantId}
                  restaurantName={String(cmdData.restaurant.name || '')}
                  tables={cmdData.tables}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'orders' && (
                <OwnerOrdersModule restaurantId={restaurantId} orders={orders} onRunAction={runAction} />
              )}

              {activeMod === 'kitchen' && (
                <OwnerKitchenModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  orders={orders}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'waiters' && (
                <OwnerWaitersModule
                  restaurantId={restaurantId}
                  staffMembers={staffMembers}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'staff' && (
                <OwnerStaffModule
                  restaurantId={restaurantId}
                  branches={cmdData.branches}
                  staffMembers={staffMembers}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'access-control' && (
                <OwnerAccessControlModule
                  restaurantId={restaurantId}
                  branches={cmdData.branches}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'attendance' && (
                <OwnerAttendanceModule
                  restaurantId={restaurantId}
                  branches={cmdData.branches}
                  staffMembers={staffMembers}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'pos' && (
                <OwnerPosModule
                  restaurantId={restaurantId}
                  tables={cmdData.tables}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}

              {activeMod === 'transactions' && (
                <OwnerTransactionsModule restaurantId={restaurantId} mfaEnabled={user.mfaEnabled} />
              )}

              {activeMod === 'expenses' && (
                <OwnerExpensesModule
                  restaurantId={restaurantId}
                  branches={cmdData.branches}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'inventory' && (
                <OwnerInventoryModule
                  restaurantId={restaurantId}
                  menuItems={menu.items}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'suppliers' && (
                <OwnerSuppliersModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'customers' && <OwnerCustomersModule restaurantId={restaurantId} />}

              {activeMod === 'reviews' && (
                <OwnerReviewsModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'coupons' && (
                <OwnerCouponsModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'loyalty' && (
                <OwnerLoyaltyModule
                  restaurantId={restaurantId}
                  settingsRow={cmdData.restaurant}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'analytics' && (
                <OwnerAnalyticsModule
                  restaurantId={restaurantId}
                  branches={cmdData.branches}
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                />
              )}

              {activeMod === 'notifications' && (
                <OwnerNotificationsModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'announcements' && (
                <OwnerAnnouncementsModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'subscription' && (
                <OwnerSubscriptionModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'support' && (
                <OwnerSupportModule restaurantId={restaurantId} onRunAction={runAction} />
              )}

              {activeMod === 'settings' && (
                <OwnerSettingsModule
                  restaurantId={restaurantId}
                  data={cmdData}
                  mfaEnabled={user.mfaEnabled}
                  onRunAction={runAction}
                />
              )}

              {activeMod === 'security' && (
                <OwnerSecurityModule
                  restaurantId={restaurantId}
                  user={user}
                  onUserChange={onUserChange}
                  onRunAction={runAction}
                  onNavigateRoute={onNavigate}
                />
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
