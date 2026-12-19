import { useCallback, useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { AdminAnalyticsView, AdminReportsView } from '../../components/admin-portal/AdminAnalyticsView';
import {
  AdminInventoryView,
  AdminStaffView,
  AdminStockAlertsView,
  AdminSuppliersView,
} from '../../components/admin-portal/AdminBusinessViews';
import {
  AdminCustomersView,
  AdminFeedbackView,
  AdminReviewsView,
} from '../../components/admin-portal/AdminCustomersViews';
import {
  AdminCategoriesView,
  AdminMenuCatalogueView,
  AdminOffersView,
} from '../../components/admin-portal/AdminMenuViews';
import {
  AdminDeliveryView,
  AdminKitchenView,
  AdminReservationsView,
  AdminTablesView,
} from '../../components/admin-portal/AdminOperationsViews';
import { AdminOrdersView } from '../../components/admin-portal/AdminOrdersView';
import { AdminOverviewView } from '../../components/admin-portal/AdminOverviewView';
import {
  AdminPortalLayout,
  type AdminNotificationRow,
} from '../../components/admin-portal/AdminPortalLayout';
import {
  AdminNotificationsView,
  AdminProfileView,
  AdminSettingsView,
  AdminWebsiteView,
} from '../../components/admin-portal/AdminSystemViews';
import {
  ADMIN_TAB_ROUTES,
  resolveAdminTabFromPath,
  type AdminDateRange,
  type AdminOverviewData,
  type AdminReportsData,
  type AdminTabId,
} from '../../components/admin-portal/adminTypes';
import { apiRequest, getAuthToken } from '../../lib/api';
import { useSanjuSocket } from '../../lib/socket';
import type { UserProfile } from '../../types/sanju';

function RestrictedByOwnerNotice({ permission }: { permission: string }) {
  return (
    <div className="rounded-2xl border border-[#C6A15B]/30 bg-white p-8 text-center space-y-2">
      <Lock className="h-7 w-7 text-[#C6A15B] mx-auto" />
      <h3 className="font-luxury text-xl text-[#111111]">Permission Not Granted</h3>
      <p className="text-xs text-[#74785A]">
        Access to <span className="font-mono">{permission}</span> has been restricted by the
        Restaurant Owner.
      </p>
    </div>
  );
}

export function EleganceAdminDashboard({
  subPath,
  user,
  onUserChange,
  onNavigate,
}: {
  subPath?: string;
  user: UserProfile | null;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const [tab, setTab] = useState<AdminTabId>(() => resolveAdminTabFromPath(subPath));
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<AdminDateRange>('7d');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [refreshKey, setRefreshKey] = useState(0);
  const [openAddTrigger, setOpenAddTrigger] = useState(0);

  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingReports, setLoadingReports] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [reportsData, setReportsData] = useState<AdminReportsData | null>(null);
  const [notifications, setNotifications] = useState<AdminNotificationRow[]>([]);
  const [settingsReadOnly, setSettingsReadOnly] = useState<Record<string, unknown> | null>(null);
  const [sessionData, setSessionData] = useState<{
    sessions: Array<Record<string, unknown>>;
    recentActivity: Array<Record<string, unknown>>;
  } | null>(null);

  useEffect(() => {
    setTab(resolveAdminTabFromPath(subPath));
  }, [subPath]);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleTabChange = useCallback(
    (nextTab: AdminTabId) => {
      setTab(nextTab);
      const targetRoute = ADMIN_TAB_ROUTES[nextTab] || '/admin';
      if (subPath !== targetRoute) {
        onNavigate(targetRoute);
      }
    },
    [onNavigate, subPath]
  );

  const loadOverview = useCallback(() => {
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return;
    setLoadingOverview(true);
    apiRequest<AdminOverviewData>(
      `/api/elegance/admin/overview?range=${encodeURIComponent(dateRange)}&channel=${encodeURIComponent(
        channelFilter
      )}`
    )
      .then(setOverview)
      .catch(() => {})
      .finally(() => setLoadingOverview(false));
  }, [user, dateRange, channelFilter]);

  const loadReports = useCallback(() => {
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return;
    setLoadingReports(true);
    apiRequest<AdminReportsData>(
      `/api/elegance/admin/reports?range=${encodeURIComponent(dateRange)}`
    )
      .then(setReportsData)
      .catch(() => {})
      .finally(() => setLoadingReports(false));
  }, [user, dateRange]);

  const loadNotifications = useCallback(() => {
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return;
    apiRequest<{ notifications: AdminNotificationRow[] }>('/api/elegance/notifications')
      .then((res) => setNotifications(res.notifications || []))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return;
    loadOverview();
    loadNotifications();

    apiRequest<{ settings: Record<string, unknown> }>('/api/admin/restaurant/settings')
      .then((res) => setSettingsReadOnly(res.settings || null))
      .catch(() => {});
  }, [user, loadOverview, loadNotifications]);

  useEffect(() => {
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return;
    if (tab === 'analytics' || tab === 'reports') {
      loadReports();
    }
    if (tab === 'profile' || tab === 'settings') {
      apiRequest<{
        sessions: Array<Record<string, unknown>>;
        recentActivity: Array<Record<string, unknown>>;
      }>('/api/elegance/admin/sessions')
        .then(setSessionData)
        .catch(() => {});
    }
  }, [tab, user, loadReports]);

  const handleSocketEvent = useCallback(
    (eventName: string) => {
      if (
        eventName.startsWith('order.') ||
        eventName.startsWith('online_order.') ||
        eventName === 'delivery.updated' ||
        eventName.startsWith('reservation.') ||
        eventName === 'table.status.changed' ||
        eventName === 'inventory.updated' ||
        eventName === 'menu.updated' ||
        eventName === 'offers.updated' ||
        eventName === 'gallery.updated' ||
        eventName === 'website.updated' ||
        eventName === 'newsletter.updated' ||
        eventName === 'review.updated' ||
        eventName === 'customer_request.updated' ||
        eventName === 'notification.created' ||
        eventName === 'payment.completed' ||
        eventName === 'staff.updated' ||
        eventName === 'kitchen.updated'
      ) {
        setRefreshKey((k) => k + 1);
        loadOverview();
        loadNotifications();
        if (tab === 'analytics' || tab === 'reports') {
          loadReports();
        }
      }

      if (eventName === 'order.created' || eventName === 'online_order.created') {
        notify('info', 'New incoming restaurant order received live.');
      } else if (eventName === 'reservation.created') {
        notify('info', 'New table reservation request arrived.');
      }
    },
    [loadNotifications, loadOverview, loadReports, notify, tab]
  );

  const { status: socketStatus } = useSanjuSocket({
    enabled: Boolean(user && ['OWNER', 'ADMIN'].includes(user.role)),
    restaurantId: 'rest_royal_bites',
    onEvent: handleSocketEvent,
  });

  if (!user) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/35 bg-[#191919] p-8 text-center space-y-4">
          <ShieldCheck className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#C6A15B]">
            ÉLÉGANCE ADMIN PORTAL
          </p>
          <h1 className="font-luxury text-2xl">Admin Credentials Required</h1>
          <p className="text-xs text-[#F8F5EF]/70 leading-relaxed">
            Sign in through the private ÉLÉGANCE Admin Portal with an Owner-invited account.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/admin/login')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Sign In to Admin Portal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full text-xs text-[#F8F5EF]/60 hover:text-[#F8F5EF] cursor-pointer"
          >
            Customer &amp; Staff Portal
          </button>
        </div>
      </div>
    );
  }

  if (!['OWNER', 'ADMIN'].includes(user.role)) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <Lock className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Admin Access Restricted</h1>
          <p className="text-xs text-[#F8F5EF]/70">
            This control center is strictly reserved for authorized ÉLÉGANCE Administrators.
          </p>
          <button
            type="button"
            onClick={() => onNavigate(user.redirectTo || '/dashboard')}
            className="w-full rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
          >
            Return to My Workspace
          </button>
        </div>
      </div>
    );
  }

  const hasPerm = (perm: string) =>
    user.role === 'OWNER' || user.permissions.includes('*') || user.permissions.includes(perm);

  const revenueAuthorized =
    user.role === 'OWNER' ||
    hasPerm('view_revenue') ||
    Boolean(overview?.revenueAuthorized);

  async function downloadCsv() {
    const token = getAuthToken();
    const res = await fetch('/api/admin/restaurant/reports/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      notify('error', 'Unable to export operations CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'elegance-operations-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function markNotificationRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    await apiRequest(`/api/elegance/notifications/${id}/read`, { method: 'PATCH' }).catch(
      () => {}
    );
  }

  async function revokeOtherSessions() {
    try {
      await apiRequest('/api/elegance/admin/sessions/revoke-others', { method: 'POST' });
      notify('success', 'All other active Admin sessions have been signed out.');
      const refreshed = await apiRequest<{
        sessions: Array<Record<string, unknown>>;
        recentActivity: Array<Record<string, unknown>>;
      }>('/api/elegance/admin/sessions');
      setSessionData(refreshed);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to revoke sessions.');
    }
  }

  function handleQuickAddDish() {
    handleTabChange('menu');
    setOpenAddTrigger((c) => c + 1);
  }

  function refreshAllAfterMutation() {
    loadOverview();
    loadNotifications();
    if (tab === 'analytics' || tab === 'reports') {
      loadReports();
    }
  }

  return (
    <AdminPortalLayout
      user={user}
      activeTab={tab}
      onTabChange={handleTabChange}
      onNavigate={onNavigate}
      onUserChange={onUserChange}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      dateRange={dateRange}
      onDateRangeChange={setDateRange}
      onQuickAddDish={handleQuickAddDish}
      canAddDish={hasPerm('manage_menu')}
      overview={overview}
      notifications={notifications}
      onRefreshNotifications={loadNotifications}
      onMarkNotificationRead={markNotificationRead}
      socketStatus={socketStatus}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {tab === 'overview' && (
        <AdminOverviewView
          user={user}
          overview={overview}
          loading={loadingOverview}
          channelFilter={channelFilter}
          onChannelFilterChange={setChannelFilter}
          onNavigateTab={handleTabChange}
          canManageMenu={hasPerm('manage_menu')}
          canManageOrders={hasPerm('manage_orders')}
          canManageReservations={hasPerm('manage_reservations')}
        />
      )}

      {tab === 'orders' &&
        (hasPerm('manage_orders') ? (
          <AdminOrdersView
            searchQuery={searchQuery}
            revenueAuthorized={revenueAuthorized}
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_orders" />
        ))}

      {tab === 'reservations' &&
        (hasPerm('manage_reservations') ? (
          <AdminReservationsView
            searchQuery={searchQuery}
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_reservations" />
        ))}

      {tab === 'tables' &&
        (hasPerm('manage_reservations') || hasPerm('manage_orders') ? (
          <AdminTablesView
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_reservations" />
        ))}

      {tab === 'kitchen' &&
        (hasPerm('manage_orders') ? (
          <AdminKitchenView
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_orders" />
        ))}

      {tab === 'delivery' &&
        (hasPerm('manage_orders') ? (
          <AdminDeliveryView
            revenueAuthorized={revenueAuthorized}
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_orders" />
        ))}

      {tab === 'menu' &&
        (hasPerm('manage_menu') ? (
          <AdminMenuCatalogueView
            searchQuery={searchQuery}
            canDelete={hasPerm('delete_food')}
            openAddTrigger={openAddTrigger}
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_menu" />
        ))}

      {tab === 'categories' &&
        (hasPerm('manage_categories') ? (
          <AdminCategoriesView onNotify={notify} />
        ) : (
          <RestrictedByOwnerNotice permission="manage_categories" />
        ))}

      {tab === 'offers' &&
        (hasPerm('manage_coupons') ? (
          <AdminOffersView onNotify={notify} />
        ) : (
          <RestrictedByOwnerNotice permission="manage_coupons" />
        ))}

      {tab === 'customers' &&
        (hasPerm('manage_customers') ? (
          <AdminCustomersView
            searchQuery={searchQuery}
            revenueAuthorized={revenueAuthorized}
            refreshKey={refreshKey}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_customers" />
        ))}

      {tab === 'reviews' &&
        (hasPerm('manage_reviews') ? (
          <AdminReviewsView onNotify={notify} />
        ) : (
          <RestrictedByOwnerNotice permission="manage_reviews" />
        ))}

      {tab === 'feedback' &&
        (hasPerm('manage_customers') || hasPerm('manage_orders') ? (
          <AdminFeedbackView
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_customers" />
        ))}

      {tab === 'staff' && <AdminStaffView refreshKey={refreshKey} />}

      {tab === 'inventory' &&
        (hasPerm('manage_menu') ? (
          <AdminInventoryView
            searchQuery={searchQuery}
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_menu" />
        ))}

      {tab === 'suppliers' &&
        (hasPerm('manage_menu') ? (
          <AdminSuppliersView
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_menu" />
        ))}

      {tab === 'stock-alerts' &&
        (hasPerm('manage_menu') ? (
          <AdminStockAlertsView
            refreshKey={refreshKey}
            onNotify={notify}
            onAfterMutation={refreshAllAfterMutation}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_menu" />
        ))}

      {tab === 'analytics' &&
        (hasPerm('view_reports') ? (
          <AdminAnalyticsView
            reports={reportsData}
            loading={loadingReports}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            onDownloadCsv={downloadCsv}
          />
        ) : (
          <RestrictedByOwnerNotice permission="view_reports" />
        ))}

      {tab === 'reports' &&
        (hasPerm('view_reports') ? (
          <AdminReportsView
            reports={reportsData}
            loading={loadingReports}
            onDownloadCsv={downloadCsv}
          />
        ) : (
          <RestrictedByOwnerNotice permission="view_reports" />
        ))}

      {tab === 'notifications' && (
        <AdminNotificationsView
          notifications={notifications}
          onRefresh={loadNotifications}
          onMarkRead={markNotificationRead}
          onNotify={notify}
        />
      )}

      {tab === 'website' &&
        (hasPerm('manage_website') || hasPerm('manage_gallery') ? (
          <AdminWebsiteView
            canEditWebsite={hasPerm('manage_website')}
            canEditGallery={hasPerm('manage_gallery')}
            onNotify={notify}
          />
        ) : (
          <RestrictedByOwnerNotice permission="manage_website" />
        ))}

      {tab === 'settings' && (
        <AdminSettingsView
          settingsReadOnly={settingsReadOnly}
          canEditWebsite={hasPerm('manage_website')}
          onOpenWebsite={() => handleTabChange('website')}
          onRevokeOthers={revokeOtherSessions}
          onNavigate={onNavigate}
        />
      )}

      {tab === 'profile' && (
        <AdminProfileView
          user={user}
          sessionData={sessionData}
          onNavigate={onNavigate}
          onRevokeOthers={revokeOtherSessions}
        />
      )}
    </AdminPortalLayout>
  );
}
