import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileBarChart2,
  Flame,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquareHeart,
  Package,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  User,
  UserCheck,
  Users,
  Utensils,
  Warehouse,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, clearAuthToken } from '../../lib/api';
import type { SocketConnectionStatus } from '../../lib/socket';
import type { UserProfile } from '../../types/sanju';
import type { AdminDateRange, AdminOverviewData, AdminTabId } from './adminTypes';

interface NavGroup {
  id: string;
  label: string;
  items: Array<{
    id: AdminTabId;
    label: string;
    icon: ReactNode;
    badge?: number;
  }>;
}

export interface AdminNotificationRow {
  id: string;
  title: string;
  message: string;
  category?: string;
  is_read: number;
  created_at: string;
}

export function AdminPortalLayout({
  user,
  activeTab,
  onTabChange,
  onNavigate,
  onUserChange,
  searchQuery,
  onSearchChange,
  dateRange,
  onDateRangeChange,
  onQuickAddDish,
  canAddDish,
  overview,
  notifications,
  onRefreshNotifications,
  onMarkNotificationRead,
  socketStatus,
  toast,
  onDismissToast,
  children,
}: {
  user: UserProfile;
  activeTab: AdminTabId;
  onTabChange: (tab: AdminTabId) => void;
  onNavigate: (path: string) => void;
  onUserChange: (u: UserProfile | null) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  dateRange: AdminDateRange;
  onDateRangeChange: (r: AdminDateRange) => void;
  onQuickAddDish: () => void;
  canAddDish: boolean;
  overview: AdminOverviewData | null;
  notifications: AdminNotificationRow[];
  onRefreshNotifications: () => void;
  onMarkNotificationRead: (id: string) => void;
  socketStatus: SocketConnectionStatus;
  toast: { type: 'success' | 'error' | 'info'; text: string } | null;
  onDismissToast: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    operations: true,
    menu: true,
    customers: true,
    business: true,
    analytics: true,
    system: true,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      id: 'overview',
      label: 'Command',
      items: [{ id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> }],
    },
    {
      id: 'operations',
      label: 'Operations',
      items: [
        {
          id: 'orders',
          label: 'Orders',
          icon: <ShoppingBag className="h-4 w-4" />,
          badge: overview?.stats.pendingOrders || undefined,
        },
        {
          id: 'reservations',
          label: 'Reservations',
          icon: <CalendarDays className="h-4 w-4" />,
          badge: overview?.stats.pendingReservations || undefined,
        },
        { id: 'tables', label: 'Tables & Floor', icon: <Utensils className="h-4 w-4" /> },
        {
          id: 'kitchen',
          label: 'Kitchen Queue',
          icon: <ChefHat className="h-4 w-4" />,
          badge: overview?.stats.preparingOrders || undefined,
        },
        {
          id: 'delivery',
          label: 'Delivery Desk',
          icon: <Truck className="h-4 w-4" />,
          badge: overview?.stats.pendingDeliveryCount || undefined,
        },
      ],
    },
    {
      id: 'menu',
      label: 'Culinary & Offers',
      items: [
        { id: 'menu', label: 'Menu Catalogue', icon: <BookOpen className="h-4 w-4" /> },
        { id: 'categories', label: 'Categories', icon: <Layers className="h-4 w-4" /> },
        { id: 'offers', label: 'Offers & Coupons', icon: <Tag className="h-4 w-4" /> },
      ],
    },
    {
      id: 'customers',
      label: 'Guests',
      items: [
        { id: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
        { id: 'reviews', label: 'Reviews', icon: <MessageSquare className="h-4 w-4" /> },
        {
          id: 'feedback',
          label: 'Support & Feedback',
          icon: <MessageSquareHeart className="h-4 w-4" />,
          badge: overview?.stats.openFeedbackCount || undefined,
        },
      ],
    },
    {
      id: 'business',
      label: 'Business & Supply',
      items: [
        { id: 'staff', label: 'Staff Roster', icon: <UserCheck className="h-4 w-4" /> },
        { id: 'inventory', label: 'Inventory', icon: <Package className="h-4 w-4" /> },
        { id: 'suppliers', label: 'Suppliers', icon: <Warehouse className="h-4 w-4" /> },
        {
          id: 'stock-alerts',
          label: 'Stock Alerts',
          icon: <AlertTriangle className="h-4 w-4" />,
          badge: overview?.stats.lowStockCount || undefined,
        },
      ],
    },
    {
      id: 'analytics',
      label: 'Insights',
      items: [
        { id: 'analytics', label: 'Sales Analytics', icon: <BarChart3 className="h-4 w-4" /> },
        { id: 'reports', label: 'Reports & Export', icon: <FileBarChart2 className="h-4 w-4" /> },
      ],
    },
    {
      id: 'system',
      label: 'System',
      items: [
        {
          id: 'notifications',
          label: 'Notifications',
          icon: <Bell className="h-4 w-4" />,
          badge: overview?.stats.unreadNotifications || undefined,
        },
        { id: 'website', label: 'Website & Gallery', icon: <Globe className="h-4 w-4" /> },
        { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
        { id: 'profile', label: 'Admin Profile', icon: <User className="h-4 w-4" /> },
      ],
    },
  ];

  const activeLabel =
    navGroups.flatMap((g) => g.items).find((it) => it.id === activeTab)?.label || 'Dashboard';

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const initials = (user.full_name || 'Admin')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  async function handleSignOut() {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    onUserChange(null);
    onNavigate('/admin/login');
  }

  function toggleGroup(id: string) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const sidebarNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Brand Crest */}
      <div
        className={`flex items-center ${
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-4'
        } py-4 border-b border-white/10`}
      >
        <button
          type="button"
          onClick={() => onTabChange('overview')}
          className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
          title="ÉLÉGANCE Admin Home"
        >
          <div
            className={`${
              collapsed && !isMobile ? 'h-9 w-9' : 'h-9 w-[54px]'
            } rounded-xl bg-gradient-to-br from-[#C6A15B] to-[#8F6C2E] p-0.5 shrink-0 shadow-sm`}
          >
            <img
              src="/assets/aistudio/image_a56571b2.png"
              alt="ÉLÉGANCE"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-[10px] object-cover bg-[#110D0A]"
            />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <span className="block font-luxury text-base tracking-[0.14em] text-[#F8F5EF] group-hover:text-[#C6A15B] transition-colors truncate">
                ÉLÉGANCE
              </span>
              <span className="block text-[10px] tracking-[0.18em] uppercase text-[#C6A15B]/90 truncate">
                Admin Suite
              </span>
            </div>
          )}
        </button>

        {!isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg text-[#F8F5EF]/60 hover:bg-white/10 hover:text-[#F8F5EF] cursor-pointer transition-colors"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 text-[#F8F5EF]/75 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3">
        {navGroups.map((group) => {
          const isOpen = openGroups[group.id] !== false;
          return (
            <div key={group.id} className="space-y-0.5">
              {(!collapsed || isMobile) && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="flex w-full items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A867D] hover:text-[#F8F5EF]/80 cursor-pointer"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-150 ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>
              )}

              {(isOpen || (collapsed && !isMobile)) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onTabChange(item.id);
                          if (isMobile) setMobileOpen(false);
                        }}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={`flex w-full items-center ${
                          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer ${
                          active
                            ? 'bg-[#C6A15B] text-[#111111] font-semibold shadow-xs'
                            : 'text-[#F8F5EF]/75 hover:bg-white/7 hover:text-[#F8F5EF]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className={active ? 'text-[#111111] shrink-0' : 'text-[#C6A15B] shrink-0'}>
                            {item.icon}
                          </span>
                          {(!collapsed || isMobile) && (
                            <span className="truncate whitespace-nowrap">{item.label}</span>
                          )}
                        </span>

                        {(!collapsed || isMobile) && item.badge !== undefined && Number(item.badge) > 0 && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums shrink-0 ${
                              active
                                ? 'bg-[#111111] text-[#F8F5EF]'
                                : 'bg-white/10 text-[#C6A15B]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Live Service Card (Reference Inspired) */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {(!collapsed || isMobile) && (
          <div className="rounded-xl bg-[#1B1B18] border border-[#C6A15B]/25 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F8F5EF]">
                <Flame className="h-3.5 w-3.5 text-[#C6A15B]" />
                <span>Live Kitchen Service</span>
              </div>
              <span
                className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8FC199]"
                title="Real-time WebSocket stream status"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    socketStatus === 'connected'
                      ? 'bg-[#56B870]'
                      : socketStatus === 'reconnecting'
                      ? 'bg-[#E5A93B]'
                      : 'bg-[#8A867D]'
                  }`}
                />
                {socketStatus === 'connected' ? 'Sync' : socketStatus === 'reconnecting' ? 'Wait' : 'Idle'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="block text-[#8A867D]">In Prep</span>
                <span className="font-mono font-semibold text-[#F8F5EF] tabular-nums">
                  {overview?.stats.preparingOrders ?? 0} orders
                </span>
              </div>
              <div>
                <span className="block text-[#8A867D]">Pending</span>
                <span className="font-mono font-semibold text-[#C6A15B] tabular-nums">
                  {overview?.stats.pendingOrders ?? 0} new
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onTabChange('kitchen');
                if (isMobile) setMobileOpen(false);
              }}
              className="w-full rounded-lg bg-[#C6A15B]/15 border border-[#C6A15B]/30 py-1.5 text-[11px] font-medium text-[#D9BD80] hover:bg-[#C6A15B] hover:text-[#111111] transition-colors cursor-pointer"
            >
              Open Kitchen Queue
            </button>
          </div>
        )}

        <div className={`flex ${collapsed && !isMobile ? 'flex-col gap-1.5' : 'items-center gap-1.5'}`}>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            title="Public Restaurant Website"
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/12 px-2.5 py-2 text-[11px] text-[#F8F5EF]/80 hover:border-[#C6A15B]/50 hover:text-[#F8F5EF] cursor-pointer transition-colors whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#C6A15B] shrink-0" />
            {(!collapsed || isMobile) && <span>Website</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] text-[#F8F5EF]/65 hover:bg-white/8 hover:text-[#F8F5EF] cursor-pointer transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 text-[#C6A15B] shrink-0" />
            {(!collapsed || isMobile) && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#242424] font-elegance-body flex">
      {/* Desktop Fixed Dark Charcoal Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#111111] text-[#F8F5EF] border-r border-[#C6A15B]/18 shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[258px]'
        }`}
      >
        {sidebarNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-[#111111]/65" />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 flex w-72 flex-col bg-[#111111] text-[#F8F5EF] h-full"
            >
              {sidebarNavContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Reference-Styled Top Utility Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E7E0D3] px-4 sm:px-6 lg:px-7 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-xl border border-[#E7E0D3] bg-[#F8F5EF] p-2 text-[#111111] cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#74785A]">
                  <span className="hidden sm:inline">Admin</span>
                  <span className="hidden sm:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="font-semibold text-[#111111] truncate">{activeLabel}</span>
                </div>
              </div>
            </div>

            {/* Search + Date Filter + Quick CTA + Notification + Profile */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="relative hidden md:block w-52 xl:w-64">
                <Search className="h-3.5 w-3.5 text-[#8A867D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search orders, dishes, guests..."
                  className="w-full rounded-xl border border-[#E7E0D3] bg-[#F8F5EF]/70 pl-8 pr-3 py-1.5 text-xs text-[#111111] placeholder:text-[#8A867D] focus:border-[#C6A15B] focus:bg-white focus:outline-none transition-colors"
                />
              </div>

              {/* Date Range Selector */}
              <div className="hidden xl:flex items-center gap-0.5 rounded-xl border border-[#E7E0D3] bg-[#F8F5EF] p-0.5">
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: 'Last 7d' },
                    { id: '30d', label: 'Last 30d' },
                    { id: 'all', label: 'All Time' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onDateRangeChange(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dateRange === opt.id
                        ? 'bg-[#111111] text-[#F8F5EF]'
                        : 'text-[#74785A] hover:text-[#111111]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {canAddDish && (
                <button
                  type="button"
                  onClick={onQuickAddDish}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-[#F8F5EF] hover:bg-[#242424] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
                  <span>Add Dish</span>
                </button>
              )}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                    if (!notifOpen) onRefreshNotifications();
                  }}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E0D3] bg-white text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C6A15B] px-1 font-mono text-[9px] font-bold text-[#111111]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E7E0D3] bg-white p-4 shadow-xl z-40">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E7E0D3]">
                      <span className="text-xs font-semibold text-[#111111]">Operational Alerts</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onTabChange('notifications');
                        }}
                        className="text-[11px] font-medium text-[#9C7632] hover:text-[#111111] cursor-pointer"
                      >
                        Open Center →
                      </button>
                    </div>
                    <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-[#E7E0D3]/60">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#74785A]">No active operational alerts.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#111111] truncate">{n.title}</p>
                              <p className="text-[11px] text-[#74785A] mt-0.5 line-clamp-2">{n.message}</p>
                            </div>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => onMarkNotificationRead(n.id)}
                                title="Mark read"
                                className="shrink-0 rounded-lg p-1 text-[#C6A15B] hover:bg-[#F8F5EF] cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Admin Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#E7E0D3] bg-white pl-1.5 pr-2.5 py-1 text-left hover:border-[#C6A15B] cursor-pointer"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.full_name}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111111] text-[11px] font-semibold text-[#C6A15B]">
                      {initials}
                    </span>
                  )}
                  <div className="hidden sm:block leading-tight">
                    <span className="block text-xs font-semibold text-[#111111] max-w-[110px] truncate">
                      {user.full_name}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider text-[#74785A]">
                      {user.role}
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#74785A]" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E7E0D3] bg-white p-2 shadow-xl z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onTabChange('profile');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <User className="h-3.5 w-3.5 text-[#C6A15B]" />
                      <span>Admin Profile &amp; Sessions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onTabChange('settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#74785A]" />
                      <span>Governance &amp; Security</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onNavigate('/');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#C6A15B]" />
                      <span>View Live Website</span>
                    </button>
                    <div className="my-1 border-t border-[#E7E0D3]" />
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#9E2A2B] hover:bg-[#9E2A2B]/8 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Live Toast Banner */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mx-4 sm:mx-6 lg:mx-7 mt-4"
            >
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
                  toast.type === 'error'
                    ? 'border-[#9E2A2B]/30 bg-[#9E2A2B]/10 text-[#7D1D1E]'
                    : toast.type === 'info'
                    ? 'border-[#C6A15B]/45 bg-[#FFFDF8] text-[#111111]'
                    : 'border-[#74785A]/35 bg-white text-[#111111]'
                }`}
              >
                <span>{toast.text}</span>
                <button
                  type="button"
                  onClick={onDismissToast}
                  className="cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
