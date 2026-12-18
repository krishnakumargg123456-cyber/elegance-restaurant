import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Heart,
  MapPin,
  MessageSquare,
  Plus,
  RotateCcw,
  ShoppingBag,
  Star,
  Trash2,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { useCart } from '../../components/CartContext';
import {
  EleganceDashboardShell,
  LuxuryConfirmDialog,
  LuxuryEmptyState,
  LuxuryLoadingSkeleton,
  LuxuryStatCard,
  type DashboardNavItem,
} from '../../components/dashboards/EleganceDashboardShell';
import { apiRequest } from '../../lib/api';
import { formatPaise, type UserProfile } from '../../types/sanju';

interface CustomerOverviewResponse {
  orders: Array<Record<string, unknown>>;
  reservations: Array<Record<string, unknown>>;
  wishlist: Array<{
    id: string;
    name: string;
    cuisine: string;
    description: string;
    pricePaise: number;
    imageUrl: string | null;
    isVeg: boolean;
  }>;
  addresses: Array<Record<string, unknown>>;
  myReviews: Array<Record<string, unknown>>;
  offers: Array<Record<string, unknown>>;
  requests: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

export function EleganceCustomerDashboard({
  user,
  initialTab,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  initialTab?: string;
  onUserChange: (u: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const { addRawEntry, addDish, setCartOpen, setCouponCode } = useCart();
  const [tab, setTab] = useState(initialTab || 'overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CustomerOverviewResponse | null>(null);

  // Confirmations & Edit Modals
  const [cancelOrderTarget, setCancelOrderTarget] = useState<string | null>(null);
  const [cancelResTarget, setCancelResTarget] = useState<string | null>(null);
  const [editResForm, setEditResForm] = useState<{
    id: string;
    date: string;
    time: string;
    partySize: number;
    seatingZone: string;
    occasion: string;
    specialRequests: string;
  } | null>(null);
  const [savingResEdit, setSavingResEdit] = useState(false);
  const [deleteAddrTarget, setDeleteAddrTarget] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Forms
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipientName: user?.full_name || '',
    phone: user?.phone || '',
    addressLine: '',
    city: 'Mumbai',
  });
  const [reviewForm, setReviewForm] = useState({ dishName: '', rating: 5, comment: '' });
  const [reqForm, setReqForm] = useState({
    type: 'REQUEST' as 'REQUEST' | 'COMPLAINT',
    subject: '',
    message: '',
    orderNumber: '',
  });
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);

  const loadData = useCallback(() => {
    if (!user) return;
    setLoading(true);
    apiRequest<CustomerOverviewResponse>('/api/elegance/customer/overview')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (user) {
      setAddrForm((p) => ({
        ...p,
        recipientName: p.recipientName || user.full_name,
        phone: p.phone || user.phone || '',
      }));
    }
  }, [user]);

  if (!user) {
    return (
      <div className="min-h-screen bg-[#111111] text-[#F8F5EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#C6A15B]/30 bg-[#191919] p-8 text-center space-y-4">
          <UtensilsCrossed className="h-9 w-9 text-[#C6A15B] mx-auto" />
          <h1 className="font-luxury text-2xl">Sign In to Your Guest Suite</h1>
          <p className="text-xs text-[#F8F5EF]/70 leading-relaxed">
            Access your orders, table reservations, saved addresses, and exclusive dining privileges.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="flex-1 rounded-xl bg-[#C6A15B] py-3 text-xs font-semibold text-[#111111] cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="flex-1 rounded-xl border border-[#C6A15B]/40 py-3 text-xs font-semibold text-[#F8F5EF] cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const orders = data?.orders || [];
  const reservations = data?.reservations || [];
  const wishlist = data?.wishlist || [];
  const addresses = data?.addresses || [];
  const offers = data?.offers || [];
  const myReviews = data?.myReviews || [];
  const requests = data?.requests || [];
  const notifications = data?.notifications || [];

  const activeOrders = orders.filter((o) =>
    ['ORDER_PLACED', 'ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(String(o.status))
  );
  const upcomingReservations = reservations.filter((r) =>
    ['PENDING', 'CONFIRMED', 'WAITLIST', 'ARRIVED', 'SEATED'].includes(String(r.status))
  );

  const navItems: DashboardNavItem[] = [
    { id: 'overview', label: 'Guest Overview', icon: <Clock className="h-4 w-4" /> },
    { id: 'orders', label: 'My Orders & Tracking', icon: <ShoppingBag className="h-4 w-4" />, badge: activeOrders.length },
    { id: 'reservations', label: 'Table Reservations', icon: <CalendarDays className="h-4 w-4" />, badge: upcomingReservations.length },
    { id: 'wishlist', label: 'Wishlist', icon: <Heart className="h-4 w-4" />, badge: wishlist.length },
    { id: 'addresses', label: 'Saved Addresses', icon: <MapPin className="h-4 w-4" /> },
    { id: 'reviews', label: 'My Reviews', icon: <Star className="h-4 w-4" /> },
    { id: 'offers', label: 'Offers & Coupons', icon: <Award className="h-4 w-4" /> },
    { id: 'requests', label: 'Concierge Requests', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile Settings', icon: <User className="h-4 w-4" /> },
  ];

  async function confirmCancelOrder() {
    if (!cancelOrderTarget) return;
    try {
      await apiRequest(`/api/elegance/customer/orders/${cancelOrderTarget}/cancel`, { method: 'POST' });
      setCancelOrderTarget(null);
      setToast({ type: 'success', text: 'Order cancelled within policy window.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to cancel order.' });
      setCancelOrderTarget(null);
    }
  }

  async function confirmCancelReservation() {
    if (!cancelResTarget) return;
    try {
      await apiRequest(`/api/elegance/customer/reservations/${cancelResTarget}/cancel`, { method: 'POST' });
      setCancelResTarget(null);
      setToast({ type: 'success', text: 'Reservation cancelled.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to cancel reservation.' });
      setCancelResTarget(null);
    }
  }

  function openModifyReservation(r: Record<string, unknown>) {
    const raw = String(r.reserved_for || '');
    const [datePart, timePart] = raw.includes(' ') ? raw.split(' ') : [raw, '19:30'];
    setEditResForm({
      id: String(r.id),
      date: datePart || new Date().toISOString().slice(0, 10),
      time: timePart || '19:30',
      partySize: Number(r.party_size || 2),
      seatingZone: String(r.seating_zone || 'Candlelight Hall'),
      occasion: String(r.occasion || 'Evening Dining'),
      specialRequests: String(r.special_requests || ''),
    });
  }

  async function submitModifyReservation(e: React.FormEvent) {
    e.preventDefault();
    if (!editResForm) return;
    setSavingResEdit(true);
    try {
      await apiRequest(`/api/elegance/customer/reservations/${editResForm.id}`, {
        method: 'PATCH',
        body: {
          date: editResForm.date,
          time: editResForm.time,
          partySize: editResForm.partySize,
          seatingZone: editResForm.seatingZone,
          occasion: editResForm.occasion,
          specialRequests: editResForm.specialRequests,
        },
      });
      setEditResForm(null);
      setToast({ type: 'success', text: 'Reservation timing & party details updated.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update reservation.' });
    } finally {
      setSavingResEdit(false);
    }
  }

  function handleReorder(order: Record<string, unknown>) {
    try {
      const items = JSON.parse(String(order.items_json || '[]')) as Array<{
        menuItemId: string;
        name: string;
        imageUrl?: string | null;
        quantity: number;
        unitPricePaise: number;
        variant?: string | null;
        spiceLevel?: string | null;
        addons?: string[];
      }>;
      if (items.length === 0) return;
      for (const item of items) {
        addRawEntry({
          key: `${item.menuItemId}::${item.variant || ''}::${item.spiceLevel || ''}`,
          menuItemId: item.menuItemId,
          name: item.name,
          imageUrl: item.imageUrl || null,
          isVeg: true,
          unitPricePaise: item.unitPricePaise,
          addonsPricePaise: 0,
          quantity: item.quantity,
          variant: item.variant || null,
          spiceLevel: item.spiceLevel || null,
          addons: item.addons || [],
          instructions: null,
        });
      }
      setCartOpen(true);
      setToast({ type: 'success', text: 'Previous order items added back to your cart.' });
    } catch {
      setToast({ type: 'error', text: 'Unable to parse items from this order.' });
    }
  }

  async function toggleWishlist(menuItemId: string) {
    await apiRequest('/api/customer/wishlist/toggle', { method: 'POST', body: { menuItemId } });
    loadData();
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/customer/addresses', { method: 'POST', body: addrForm });
      setAddrForm((p) => ({ ...p, addressLine: '' }));
      setToast({ type: 'success', text: 'Delivery address saved.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save address.' });
    }
  }

  async function confirmDeleteAddress() {
    if (!deleteAddrTarget) return;
    await apiRequest(`/api/customer/addresses/${deleteAddrTarget}`, { method: 'DELETE' });
    setDeleteAddrTarget(null);
    setToast({ type: 'success', text: 'Address removed.' });
    loadData();
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/elegance/customer/reviews', { method: 'POST', body: reviewForm });
      setReviewForm({ dishName: '', rating: 5, comment: '' });
      setToast({ type: 'success', text: 'Thank you — your review is published.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to publish review.' });
    }
  }

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/elegance/customer/requests', { method: 'POST', body: reqForm });
      setReqForm({ type: 'REQUEST', subject: '', message: '', orderNumber: '' });
      setToast({ type: 'success', text: 'Request sent to our dining concierge team.' });
      loadData();
    } catch (err) {
      setToast({ type: 'error', text: err instanceof Error ? err.message : 'Unable to submit request.' });
    }
  }

  return (
    <EleganceDashboardShell
      roleTitle="Private Guest Suite"
      roleSubtitle={`Welcome back, ${user.full_name}`}
      user={user}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      onNavigate={onNavigate}
      onUserChange={onUserChange}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {loading && !data ? (
        <LuxuryLoadingSkeleton />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#111111] text-[#F8F5EF] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4 border border-[#C6A15B]/25">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.24em] text-[#C6A15B] font-semibold">
                    ÉLÉGANCE Hospitality
                  </p>
                  <h2 className="font-luxury text-2xl sm:text-3xl mt-1">
                    Welcome Back, {user.full_name}
                  </h2>
                  <p className="text-xs text-[#F8F5EF]/70 mt-1.5">
                    {user.preferredCuisine
                      ? `Curated around your preference for ${user.preferredCuisine} cuisine.`
                      : 'Explore seasonal dishes or book your next evening table.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/menu')}
                    className="rounded-xl bg-[#C6A15B] px-4 py-2.5 text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    Explore Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/reservations')}
                    className="rounded-xl border border-[#C6A15B]/45 px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                  >
                    Reserve a Table
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <LuxuryStatCard
                  label="Active Orders"
                  value={activeOrders.length}
                  hint={`${orders.length} total orders`}
                  icon={<ShoppingBag className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Upcoming Tables"
                  value={upcomingReservations.length}
                  hint={`${reservations.length} reservations`}
                  icon={<CalendarDays className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Saved Dishes"
                  value={wishlist.length}
                  hint="Ready to reorder anytime"
                  icon={<Heart className="h-4 w-4" />}
                />
                <LuxuryStatCard
                  label="Privileged Offers"
                  value={offers.length}
                  hint="Available at checkout"
                  icon={<Award className="h-4 w-4" />}
                />
              </div>

              {activeOrders.length > 0 && (
                <div className="rounded-2xl border border-[#C6A15B]/35 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-luxury text-lg text-[#111111]">Live Order Status</h3>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/track-order/${String(activeOrders[0].order_number)}`)}
                      className="text-xs font-semibold text-[#C6A15B] hover:text-[#111111] cursor-pointer"
                    >
                      Open Live Tracker →
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span>
                      <strong className="font-mono text-[#111111]">{String(activeOrders[0].order_number)}</strong> ·{' '}
                      {String(activeOrders[0].status).replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono font-semibold text-[#111111]">
                      {formatPaise(Number(activeOrders[0].total_paise || 0))}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <LuxuryEmptyState
                  icon={<ShoppingBag className="h-5 w-5" />}
                  title="No Orders Placed Yet"
                  description="Discover signature curries, wood-fired sourdough, and artisanal desserts on our menu."
                  action={
                    <button
                      type="button"
                      onClick={() => onNavigate('/menu')}
                      className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                    >
                      Browse Menu
                    </button>
                  }
                />
              ) : (
                orders
                  .filter(
                    (o) =>
                      !searchQuery ||
                      String(o.order_number || '').toLowerCase().includes(searchQuery.toLowerCase())
                  )
                  .map((o) => {
                    const canCancel = ['ORDER_PLACED', 'ORDER_CONFIRMED'].includes(String(o.status));
                    return (
                      <div key={String(o.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-sm font-bold text-[#111111]">{String(o.order_number)}</p>
                            <p className="text-[11px] text-[#74785A]">
                              {String(o.order_type)} · {String(o.order_source || 'WEBSITE').replace(/_/g, ' ')} · {String(o.created_at)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-sm font-semibold text-[#111111]">
                              {formatPaise(Number(o.total_paise || 0))}
                            </p>
                            <span className="text-[11px] font-semibold text-[#C6A15B]">
                              {String(o.status).replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-3 border-t border-[#242424]/8">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/track-order/${encodeURIComponent(String(o.order_number))}`)}
                            className="rounded-lg bg-[#111111] px-3 py-1.5 text-[11px] font-medium text-[#F8F5EF] cursor-pointer"
                          >
                            Track Order
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/order-confirmation/${encodeURIComponent(String(o.order_number))}`)}
                            className="rounded-lg border border-[#242424]/15 px-3 py-1.5 text-[11px] font-medium text-[#111111] cursor-pointer"
                          >
                            Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReorder(o)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C6A15B] px-3 py-1.5 text-[11px] font-semibold text-[#111111] cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reorder</span>
                          </button>
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelOrderTarget(String(o.id))}
                              className="rounded-lg border border-[#9E2A2B]/30 px-3 py-1.5 text-[11px] font-medium text-[#9E2A2B] cursor-pointer"
                            >
                              Cancel Order
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
              <LuxuryConfirmDialog
                open={Boolean(cancelOrderTarget)}
                title="Cancel This Order?"
                message="Orders can only be cancelled before kitchen preparation begins."
                confirmLabel="Cancel Order"
                onConfirm={confirmCancelOrder}
                onCancel={() => setCancelOrderTarget(null)}
              />
            </div>
          )}

          {tab === 'reservations' && (
            <div className="space-y-4">
              {reservations.length === 0 ? (
                <LuxuryEmptyState
                  icon={<CalendarDays className="h-5 w-5" />}
                  title="No Table Reservations"
                  description="Book an intimate table in our Candlelight Hall, Courtyard, or Chef's Counter."
                  action={
                    <button
                      type="button"
                      onClick={() => onNavigate('/reservations')}
                      className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                    >
                      Book a Table
                    </button>
                  }
                />
              ) : (
                reservations.map((r) => {
                  const canCancel = ['PENDING', 'CONFIRMED', 'WAITLIST'].includes(String(r.status));
                  return (
                    <div key={String(r.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-luxury text-lg text-[#111111]">
                          {String(r.reserved_for)} · {Number(r.party_size || 2)} Guests
                        </p>
                        <p className="text-xs text-[#74785A]">
                          {String(r.seating_zone || 'Main Dining')} · {String(r.occasion || 'Evening Dining')}
                          {r.table_code ? ` · Table ${String(r.table_code)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-lg bg-[#F8F5EF] px-3 py-1 text-xs font-semibold text-[#C6A15B]">
                          {String(r.status)}
                        </span>
                        {canCancel && (
                          <>
                            <button
                              type="button"
                              onClick={() => openModifyReservation(r)}
                              className="rounded-lg border border-[#C6A15B]/50 px-3 py-1.5 text-xs font-semibold text-[#111111] cursor-pointer"
                            >
                              Modify
                            </button>
                            <button
                              type="button"
                              onClick={() => setCancelResTarget(String(r.id))}
                              className="rounded-lg border border-[#9E2A2B]/30 px-3 py-1.5 text-xs font-medium text-[#9E2A2B] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {editResForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                  <form
                    onSubmit={submitModifyReservation}
                    className="w-full max-w-md rounded-2xl border border-[#C6A15B]/40 bg-white p-6 space-y-4 text-[#242424] shadow-2xl"
                  >
                    <h3 className="font-luxury text-xl text-[#111111]">Modify Reservation</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Date</label>
                        <input
                          type="date"
                          required
                          value={editResForm.date}
                          onChange={(e) => setEditResForm((p) => (p ? { ...p, date: e.target.value } : p))}
                          className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Time</label>
                        <select
                          value={editResForm.time}
                          onChange={(e) => setEditResForm((p) => (p ? { ...p, time: e.target.value } : p))}
                          className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                        >
                          {['12:30', '13:30', '18:30', '19:30', '20:30', '21:30', '22:15'].map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Party Size</label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={editResForm.partySize}
                          onChange={(e) => setEditResForm((p) => (p ? { ...p, partySize: Number(e.target.value) } : p))}
                          className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Seating Zone</label>
                        <select
                          value={editResForm.seatingZone}
                          onChange={(e) => setEditResForm((p) => (p ? { ...p, seatingZone: e.target.value } : p))}
                          className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                        >
                          {['Candlelight Hall', 'Garden Courtyard', 'Chef Counter', 'Private Alcove'].map((z) => (
                            <option key={z} value={z}>
                              {z}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Special Requests</label>
                      <input
                        type="text"
                        value={editResForm.specialRequests}
                        onChange={(e) => setEditResForm((p) => (p ? { ...p, specialRequests: e.target.value } : p))}
                        placeholder="High chair, window preference, allergy note..."
                        className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditResForm(null)}
                        className="rounded-xl border border-[#242424]/15 px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingResEdit}
                        className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-[#F8F5EF] cursor-pointer disabled:opacity-60"
                      >
                        {savingResEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <LuxuryConfirmDialog
                open={Boolean(cancelResTarget)}
                title="Cancel Table Reservation?"
                message="Your reserved dining slot will be released for other guests."
                confirmLabel="Cancel Reservation"
                onConfirm={confirmCancelReservation}
                onCancel={() => setCancelResTarget(null)}
              />
            </div>
          )}

          {tab === 'wishlist' && (
            <div>
              {wishlist.length === 0 ? (
                <LuxuryEmptyState
                  icon={<Heart className="h-5 w-5" />}
                  title="Your Wishlist Is Empty"
                  description="Save favorite dishes while browsing our menu for effortless reordering."
                  action={
                    <button
                      type="button"
                      onClick={() => onNavigate('/menu')}
                      className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                    >
                      Explore Dishes
                    </button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {wishlist.map((dish) => (
                    <div key={dish.id} className="rounded-2xl border border-[#242424]/10 bg-white p-4 space-y-3">
                      {dish.imageUrl && (
                        <img src={dish.imageUrl} alt={dish.name} className="h-36 w-full rounded-xl object-cover" />
                      )}
                      <div>
                        <div className="flex justify-between gap-2">
                          <h4 className="font-semibold text-sm text-[#111111]">{dish.name}</h4>
                          <span className="font-mono text-xs font-semibold">{formatPaise(dish.pricePaise)}</span>
                        </div>
                        <p className="text-[11px] text-[#74785A]">{dish.cuisine}</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            addDish(
                              {
                                id: dish.id,
                                name: dish.name,
                                imageUrl: dish.imageUrl,
                                isVeg: dish.isVeg,
                                pricePaise: dish.pricePaise,
                                addons: [],
                              },
                              { quantity: 1 }
                            );
                            setCartOpen(true);
                          }}
                          className="flex-1 rounded-xl bg-[#111111] py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                        >
                          Add to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(dish.id)}
                          className="rounded-xl border border-[#242424]/15 px-3 py-2 text-xs text-[#9E2A2B] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <form onSubmit={saveAddress} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                <h3 className="font-luxury text-lg text-[#111111]">Add Delivery Address</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={addrForm.label}
                    onChange={(e) => setAddrForm((a) => ({ ...a, label: e.target.value }))}
                    placeholder="Label (Home, Office)"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={addrForm.recipientName}
                    onChange={(e) => setAddrForm((a) => ({ ...a, recipientName: e.target.value }))}
                    placeholder="Recipient Name"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <input
                    type="tel"
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm((a) => ({ ...a, phone: e.target.value }))}
                    placeholder="Mobile Number"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm((a) => ({ ...a, city: e.target.value }))}
                    placeholder="City"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-3">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={addrForm.addressLine}
                    onChange={(e) => setAddrForm((a) => ({ ...a, addressLine: e.target.value }))}
                    placeholder="Complete street address, floor & landmark..."
                    className="flex-1 min-w-[240px] rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#C6A15B]" />
                    <span>Save Address</span>
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div key={String(addr.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#C6A15B] uppercase tracking-wider">
                        {String(addr.label)}
                      </p>
                      <p className="text-sm font-semibold text-[#111111] mt-1">{String(addr.recipient_name)}</p>
                      <p className="text-xs text-[#74785A] mt-0.5">
                        {String(addr.address_line)}, {String(addr.city)} · {String(addr.phone)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteAddrTarget(String(addr.id))}
                      className="rounded-lg p-1.5 text-[#9E2A2B] hover:bg-[#9E2A2B]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <LuxuryConfirmDialog
                open={Boolean(deleteAddrTarget)}
                title="Delete Saved Address?"
                message="This delivery address will be removed from your account."
                confirmLabel="Delete"
                onConfirm={confirmDeleteAddress}
                onCancel={() => setDeleteAddrTarget(null)}
              />
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-6">
              <form onSubmit={submitReview} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                <h3 className="font-luxury text-lg text-[#111111]">Share a Culinary Impression</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={reviewForm.dishName}
                    onChange={(e) => setReviewForm((r) => ({ ...r, dishName: e.target.value }))}
                    placeholder="Dish Name (e.g. Saffron Dum Biryani)"
                    className="sm:col-span-2 rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <select
                    value={reviewForm.rating}
                    onChange={(e) => setReviewForm((r) => ({ ...r, rating: Number(e.target.value) }))}
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Stars
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  minLength={6}
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm((r) => ({ ...r, comment: e.target.value }))}
                  placeholder="Write your thoughts on flavour, presentation, and hospitality..."
                  className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  Publish Review
                </button>
              </form>

              <div className="space-y-3">
                {myReviews.map((rv) => (
                  <div key={String(rv.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <strong className="text-[#111111]">{String(rv.dish_name)}</strong>
                      <span className="text-[#C6A15B] font-semibold">{Number(rv.rating)} / 5 Stars</span>
                    </div>
                    <p className="text-xs text-[#242424]">{String(rv.comment)}</p>
                    {Boolean(rv.reply_text) && (
                      <p className="rounded-xl bg-[#F8F5EF] p-2.5 text-xs text-[#74785A]">
                        <strong className="text-[#111111]">ÉLÉGANCE Reply:</strong> {String(rv.reply_text)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'offers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {offers.map((c) => {
                const code = String(c.code);
                return (
                  <div key={String(c.id)} className="rounded-2xl border border-[#C6A15B]/35 bg-white p-5 space-y-3">
                    <p className="font-mono text-lg font-bold text-[#111111]">{code}</p>
                    <p className="text-xs text-[#74785A]">
                      {c.discount_type === 'PERCENT'
                        ? `${Number(c.discount_value)}% off`
                        : `${formatPaise(Number(c.discount_value))} off`}{' '}
                      on minimum order of {formatPaise(Number(c.min_order_paise || 0))}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCouponCode(code);
                          setToast({ type: 'success', text: `Coupon ${code} applied for your checkout.` });
                        }}
                        className="flex-1 rounded-xl bg-[#111111] py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                      >
                        Apply to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(code);
                          setCopiedCoupon(code);
                          setTimeout(() => setCopiedCoupon(null), 1500);
                        }}
                        className="rounded-xl border border-[#242424]/15 px-3 py-2 text-xs cursor-pointer"
                      >
                        {copiedCoupon === code ? <Check className="h-3.5 w-3.5 text-[#74785A]" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'requests' && (
            <div className="space-y-6">
              <form onSubmit={submitRequest} className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
                <h3 className="font-luxury text-lg text-[#111111]">Concierge Request or Order Issue</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={reqForm.type}
                    onChange={(e) => setReqForm((r) => ({ ...r, type: e.target.value as 'REQUEST' | 'COMPLAINT' }))}
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  >
                    <option value="REQUEST">Dining / Seating Request</option>
                    <option value="COMPLAINT">Order Assistance / Complaint</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={reqForm.subject}
                    onChange={(e) => setReqForm((r) => ({ ...r, subject: e.target.value }))}
                    placeholder="Subject"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={reqForm.orderNumber}
                    onChange={(e) => setReqForm((r) => ({ ...r, orderNumber: e.target.value }))}
                    placeholder="Order Number (Optional)"
                    className="rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  minLength={6}
                  value={reqForm.message}
                  onChange={(e) => setReqForm((r) => ({ ...r, message: e.target.value }))}
                  placeholder="How can our floor manager assist you?"
                  className="w-full rounded-xl border border-[#242424]/15 bg-[#F8F5EF] px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#111111] px-4 py-2 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  Send to Manager Desk
                </button>
              </form>

              <div className="space-y-3">
                {requests.map((r) => (
                  <div key={String(r.id)} className="rounded-2xl border border-[#242424]/10 bg-white p-4 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <strong className="text-[#111111]">
                        [{String(r.type)}] {String(r.subject)}
                      </strong>
                      <span className="text-[#C6A15B] font-semibold">{String(r.status)}</span>
                    </div>
                    <p className="text-[#242424]">{String(r.message)}</p>
                    {Boolean(r.resolution_note) && (
                      <p className="text-[#74785A] bg-[#F8F5EF] rounded-lg p-2">
                        <strong>Manager Note:</strong> {String(r.resolution_note)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="rounded-2xl border border-[#242424]/10 bg-white p-5 space-y-3">
              <h3 className="font-luxury text-lg text-[#111111]">Guest Notifications</h3>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#74785A]">No personal updates yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={String(n.id)} className="py-2.5 border-b border-[#242424]/8 text-xs">
                    <p className="font-semibold text-[#111111]">{String(n.title)}</p>
                    <p className="text-[#74785A]">{String(n.message)}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="rounded-2xl border border-[#242424]/10 bg-white p-6 space-y-4 max-w-xl">
              <h3 className="font-luxury text-xl text-[#111111]">Account &amp; Dining Profile</h3>
              <div className="text-xs space-y-1.5 text-[#242424]">
                <p>
                  <strong>Name:</strong> {user.full_name}
                </p>
                <p>
                  <strong>Email:</strong> {user.email || '—'} ({user.emailVerified ? 'Verified' : 'Pending Verification'})
                </p>
                <p>
                  <strong>Phone:</strong> {user.phone || '—'}
                </p>
                <p>
                  <strong>Preferred Cuisine:</strong> {user.preferredCuisine || 'Indian'}
                </p>
                {user.defaultAddress && (
                  <p>
                    <strong>Default Address:</strong> {user.defaultAddress}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/profile-setup')}
                  className="rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-medium text-[#F8F5EF] cursor-pointer"
                >
                  Edit Profile &amp; Preferences
                </button>
                {!user.emailVerified && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/verify-email')}
                    className="rounded-xl border border-[#C6A15B] px-4 py-2.5 text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    Verify Email Address
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </EleganceDashboardShell>
  );
}
