import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest, clearAuthToken } from '../../lib/api';
import type { EleganceRole, UserProfile } from '../../types/sanju';

export interface DashboardNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
}

export interface EleganceNotification {
  id: string;
  title: string;
  message: string;
  category?: string;
  is_read: number;
  created_at: string;
}

export function LuxuryStatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 transition-colors hover:border-[#C6A15B]/50">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#74785A]">
          {label}
        </span>
        {icon && (
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F8F5EF] text-[#C6A15B]">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 font-luxury text-2xl sm:text-3xl text-[#111111] tabular-nums">
        {value}
      </div>
      {hint && <p className="mt-1.5 text-xs text-[#74785A]">{hint}</p>}
    </div>
  );
}

export function LuxuryEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#242424]/18 bg-white/80 px-6 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F8F5EF] text-[#C6A15B]">
        {icon}
      </div>
      <h3 className="mt-4 font-luxury text-xl text-[#111111]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#74785A]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LuxuryLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl border border-[#242424]/8 bg-white p-5">
            <div className="h-3 w-24 rounded bg-[#242424]/10" />
            <div className="mt-4 h-7 w-32 rounded bg-[#242424]/12" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-[#242424]/8 bg-white p-5 space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-11 rounded-xl bg-[#F8F5EF]" />
        ))}
      </div>
    </div>
  );
}

export function LuxuryConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'gold';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/65 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-2xl border border-[#C6A15B]/30 bg-[#F8F5EF] p-6 text-[#242424] shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              tone === 'danger' ? 'bg-[#9E2A2B]/12 text-[#9E2A2B]' : 'bg-[#C6A15B]/15 text-[#9C7632]'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-luxury text-xl text-[#111111]">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#74785A]">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#242424]/15 bg-white px-4 py-2 text-xs font-medium text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer ${
              tone === 'danger' ? 'bg-[#9E2A2B] hover:bg-[#7D1D1E]' : 'bg-[#111111] hover:bg-[#242424]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function EleganceDashboardShell({
  roleTitle,
  roleSubtitle,
  user,
  navItems,
  activeTab,
  onTabChange,
  onNavigate,
  onUserChange,
  searchQuery = '',
  onSearchChange,
  toast,
  onDismissToast,
  headerActions,
  children,
}: {
  roleTitle: string;
  roleSubtitle: string;
  expectedRole?: EleganceRole[];
  user: UserProfile | null;
  navItems: DashboardNavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onNavigate: (path: string) => void;
  onUserChange: (u: UserProfile | null) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  toast?: { type: 'success' | 'error' | 'info'; text: string } | null;
  onDismissToast?: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<EleganceNotification[]>([]);

  const loadNotifications = useCallback(() => {
    if (!user) return;
    apiRequest<{ notifications: EleganceNotification[] }>('/api/elegance/notifications')
      .then((res) => setNotifications(res.notifications || []))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    await apiRequest(`/api/elegance/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {});
  }

  async function handleSignOut() {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    onUserChange(null);
    onNavigate('/login');
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const initials = (user?.full_name || 'Guest')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F8F5EF] text-[#242424] font-elegance-body flex">
      {/* Desktop Fixed Charcoal Sidebar */}
      <aside className="hidden lg:flex lg:w-68 xl:w-72 flex-col bg-[#111111] text-[#F8F5EF] border-r border-[#C6A15B]/18 shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-[#C6A15B]/15">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <img
              src="/assets/aistudio/image_a56571b2.png"
              alt="ÉLÉGANCE"
              className="h-9 w-[54px] rounded-lg object-cover border border-[#C6A15B]/55 bg-[#110D0A] shrink-0"
            />
            <div>
              <span className="block font-luxury text-lg tracking-[0.14em] text-[#F8F5EF] group-hover:text-[#C6A15B] transition-colors">
                ÉLÉGANCE
              </span>
              <span className="block text-[9px] uppercase tracking-[0.24em] text-[#C6A15B]">
                {roleTitle}
              </span>
            </div>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C6A15B] text-[#111111] font-semibold'
                    : 'text-[#F8F5EF]/78 hover:bg-white/6 hover:text-[#F8F5EF]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span className={active ? 'text-[#111111]' : 'text-[#C6A15B]'}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && Number(item.badge) > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      active ? 'bg-[#111111] text-[#F8F5EF]' : 'bg-white/10 text-[#C6A15B]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#C6A15B]/15 p-4 space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex w-full items-center justify-between rounded-xl border border-[#C6A15B]/25 px-3.5 py-2 text-xs text-[#F8F5EF]/80 hover:border-[#C6A15B] hover:text-[#F8F5EF] cursor-pointer"
          >
            <span>Public Restaurant Site</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#C6A15B]" />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-xl px-3.5 py-2 text-xs text-[#F8F5EF]/65 hover:bg-white/6 hover:text-[#F8F5EF] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5 text-[#C6A15B]" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-[#111111]/65"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 flex w-72 flex-col bg-[#111111] text-[#F8F5EF] h-full"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#C6A15B]/15">
                <span className="font-luxury text-lg tracking-wider text-[#F8F5EF]">
                  ÉLÉGANCE
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 text-[#F8F5EF]/75"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onTabChange(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium ${
                        active ? 'bg-[#C6A15B] text-[#111111] font-semibold' : 'text-[#F8F5EF]/80'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#C6A15B]/15 space-y-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="w-full rounded-xl border border-[#C6A15B]/25 py-2 text-xs text-[#F8F5EF]"
                >
                  Back to Restaurant Site
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full rounded-xl py-2 text-xs text-[#F8F5EF]/70"
                >
                  Sign Out
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#F8F5EF]/95 backdrop-blur-md border-b border-[#242424]/10 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-xl border border-[#242424]/15 bg-white p-2 text-[#111111]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-luxury text-lg sm:text-xl text-[#111111] truncate">
                  {roleTitle}
                </h1>
                <p className="text-[11px] text-[#74785A] truncate">{roleSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {onSearchChange && (
                <div className="relative hidden md:block w-56 lg:w-64">
                  <Search className="h-3.5 w-3.5 text-[#74785A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Filter workspace..."
                    className="w-full rounded-xl border border-[#242424]/12 bg-white pl-8 pr-3 py-2 text-xs text-[#111111] placeholder:text-[#74785A]/65 focus:border-[#C6A15B] focus:outline-none"
                  />
                </div>
              )}

              {headerActions}

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileMenuOpen(false);
                    if (!notifOpen) loadNotifications();
                  }}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#242424]/12 bg-white text-[#111111] hover:border-[#C6A15B] cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C6A15B] px-1 text-[9px] font-bold text-[#111111]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#242424]/12 bg-white p-4 shadow-xl z-40">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#242424]/10">
                      <span className="text-xs font-semibold text-[#111111]">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-[#74785A] hover:text-[#111111] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-[#242424]/8">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#74785A]">No recent alerts.</p>
                      ) : (
                        notifications.slice(0, 10).map((n) => (
                          <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-medium text-[#111111]">{n.title}</p>
                              <p className="text-[11px] text-[#74785A] mt-0.5">{n.message}</p>
                            </div>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => markRead(n.id)}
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

              {/* Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#242424]/12 bg-white pl-1.5 pr-2.5 py-1 text-left hover:border-[#C6A15B] cursor-pointer"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.full_name}
                      className="h-7 w-7 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111111] text-[11px] font-semibold text-[#C6A15B]">
                      {initials}
                    </span>
                  )}
                  <div className="hidden sm:block leading-tight">
                    <span className="block text-xs font-semibold text-[#111111] max-w-[110px] truncate">
                      {user?.full_name || 'Guest'}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider text-[#74785A]">
                      {user?.role || 'CUSTOMER'}
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#74785A]" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#242424]/12 bg-white p-2 shadow-xl z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('/profile-setup');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <User className="h-3.5 w-3.5 text-[#C6A15B]" />
                      <span>Profile Preferences</span>
                    </button>
                    {!user?.emailVerified && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onNavigate('/verify-email');
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#9C7632] hover:bg-[#F8F5EF] cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        <span>Verify Email Address</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('/');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[#242424] hover:bg-[#F8F5EF] cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#74785A]" />
                      <span>Restaurant Website</span>
                    </button>
                    <div className="my-1 border-t border-[#242424]/10" />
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

        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mx-4 sm:mx-6 lg:mx-8 mt-4"
            >
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                  toast.type === 'error'
                    ? 'border-[#9E2A2B]/30 bg-[#9E2A2B]/10 text-[#7D1D1E]'
                    : 'border-[#74785A]/35 bg-white text-[#111111]'
                }`}
              >
                <span>{toast.text}</span>
                {onDismissToast && (
                  <button type="button" onClick={onDismissToast} className="cursor-pointer opacity-70 hover:opacity-100">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
