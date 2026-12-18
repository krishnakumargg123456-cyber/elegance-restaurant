import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Heart,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useCart } from '../components/CartContext';
import { FoodImage } from '../components/FoodImage';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { apiRequest, setAuthToken } from '../lib/api';
import {
  formatInr,
  type EleganceDish,
  type EleganceOffer,
  type OnlineOrderRecord,
  type ReservationRecord,
} from '../types/elegance';
import type { UserProfile } from '../types/sanju';

interface SavedAddress {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  address_line: string;
  landmark?: string | null;
  city: string;
  postal_code?: string | null;
}

interface DashboardData {
  orders: OnlineOrderRecord[];
  reservations: ReservationRecord[];
  wishlist: EleganceDish[];
  addresses: SavedAddress[];
  offers: EleganceOffer[];
}

type TabKey = 'profile' | 'orders' | 'reservations' | 'wishlist' | 'addresses' | 'offers';

export function CustomerAccountPage({
  user,
  onUserChange,
  onNavigate,
}: {
  user: UserProfile | null;
  onUserChange: (user: UserProfile | null) => void;
  onNavigate: (path: string) => void;
}) {
  const { addDish, addRawEntry, setCartOpen } = useCart();
  const [activeTab, setActiveTab] = useState<TabKey>('orders');
  const [data, setData] = useState<DashboardData>({
    orders: [],
    reservations: [],
    wishlist: [],
    addresses: [],
    offers: [],
  });
  const [loading, setLoading] = useState(false);

  // Profile Form
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // New Address Form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine, setAddrLine] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrCity, setAddrCity] = useState('Mumbai');
  const [addrPin, setAddrPin] = useState('');
  const [addingAddress, setAddingAddress] = useState(false);

  async function loadDashboard() {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<DashboardData>('/api/customer/dashboard');
      setData(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setPhone(user.phone || '');
      loadDashboard();
    }
  }, [user?.id]);

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setProfileSavedMsg('');
    try {
      await apiRequest('/api/customer/profile', {
        method: 'PATCH',
        body: { fullName: fullName.trim(), phone: phone.trim() },
      });
      if (user) {
        onUserChange({ ...user, full_name: fullName.trim(), phone: phone.trim() || user.phone });
      }
      setProfileSavedMsg('Profile details updated.');
    } catch {
      setProfileSavedMsg('Unable to update profile.');
    }
  }

  async function handleToggleWishlist(menuItemId: string) {
    await apiRequest('/api/customer/wishlist/toggle', {
      method: 'POST',
      body: { menuItemId },
    });
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((d) => d.id !== menuItemId),
    }));
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!addrLine.trim()) return;
    setAddingAddress(true);
    try {
      const res = await apiRequest<{ address: SavedAddress }>('/api/customer/addresses', {
        method: 'POST',
        body: {
          label: addrLabel.trim() || 'Home',
          recipientName: fullName.trim() || user?.full_name || 'Guest',
          phone: phone.trim() || user?.phone || '9820011223',
          addressLine: addrLine.trim(),
          landmark: addrLandmark.trim() || undefined,
          city: addrCity.trim() || 'Mumbai',
          postalCode: addrPin.trim() || undefined,
        },
      });
      setData((prev) => ({ ...prev, addresses: [res.address, ...prev.addresses] }));
      setAddrLine('');
      setAddrLandmark('');
      setAddrPin('');
    } finally {
      setAddingAddress(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    await apiRequest(`/api/customer/addresses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setData((prev) => ({
      ...prev,
      addresses: prev.addresses.filter((a) => a.id !== id),
    }));
  }

  function handleReorder(order: OnlineOrderRecord) {
    try {
      const lines = JSON.parse(order.items_json) as Array<{
        menuItemId: string;
        name: string;
        imageUrl?: string | null;
        quantity: number;
        unitPricePaise: number;
        addonsPricePaise?: number;
        variant?: string | null;
        spiceLevel?: string | null;
        addons?: string[];
        instructions?: string | null;
      }>;
      for (const l of lines) {
        addRawEntry({
          key: `${l.menuItemId}::${l.variant || ''}::${l.spiceLevel || ''}`,
          menuItemId: l.menuItemId,
          name: l.name,
          imageUrl: l.imageUrl || null,
          isVeg: true,
          unitPricePaise: l.unitPricePaise,
          addonsPricePaise: l.addonsPricePaise || 0,
          quantity: l.quantity,
          variant: l.variant || null,
          spiceLevel: l.spiceLevel || null,
          addons: l.addons || [],
          instructions: l.instructions || null,
        });
      }
      setCartOpen(true);
    } catch {
      // ignore
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    onUserChange(null);
    onNavigate('/');
  }

  const isManagementMember =
    Boolean(user?.platformRoles?.includes('SUPER_ADMIN')) ||
    Boolean(
      user?.memberships?.some((m) => ['OWNER', 'MANAGER', 'KITCHEN'].includes(m.role))
    );

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <EleganceHeader currentPath="/account" user={user} onNavigate={onNavigate} />

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        {!user ? (
          <div className="soft-card mx-auto max-w-xl rounded-3xl p-10 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EFE5D5] text-[#B4532A]">
              <UserIcon className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                ÉLÉGANCE Guest Concierge
              </p>
              <h1 className="mt-2 font-editorial text-3xl text-[#2B1710]">
                Sign In to Your Account
              </h1>
              <p className="mt-2 text-sm text-[#2B1710]/75">
                Access your saved dishes wishlist, track past orders, reorder favorites in one click, and manage table reservations.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/auth')}
                className="rounded-full bg-[#B4532A] px-7 py-3 text-sm font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/track-order')}
                className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-6 py-3 text-sm font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
              >
                Track Guest Order
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Account Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B1710]/10 pb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                  Welcome Back
                </p>
                <h1 className="mt-1 font-editorial text-3xl sm:text-4xl text-[#2B1710]">
                  {user.full_name}
                </h1>
                <p className="text-xs text-[#2B1710]/65 mt-0.5">
                  {[user.email, user.phone].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {isManagementMember && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin-panel')}
                    className="rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#E6B15C] hover:bg-[#B4532A] hover:text-[#F6EFE4] cursor-pointer"
                  >
                    Open Management Panel →
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] hover:border-red-700 hover:text-red-700 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'orders' as const, label: `My Orders (${data.orders.length})`, icon: ShoppingBag },
                { id: 'reservations' as const, label: `Reservations (${data.reservations.length})`, icon: CalendarDays },
                { id: 'wishlist' as const, label: `Wishlist (${data.wishlist.length})`, icon: Heart },
                { id: 'addresses' as const, label: `Saved Addresses (${data.addresses.length})`, icon: MapPin },
                { id: 'offers' as const, label: `Offers (${data.offers.length})`, icon: Tag },
                { id: 'profile' as const, label: 'Profile Settings', icon: UserIcon },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                        : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="soft-card rounded-3xl p-8 text-sm text-[#2B1710]/65">
                Loading your ÉLÉGANCE account history...
              </div>
            ) : (
              <>
                {activeTab === 'orders' && (
                  <div className="space-y-4">
                    {data.orders.length === 0 ? (
                      <div className="soft-card rounded-3xl p-8 text-center space-y-3">
                        <p className="text-sm text-[#2B1710]/70">No online orders placed yet.</p>
                        <button
                          type="button"
                          onClick={() => onNavigate('/menu')}
                          className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                        >
                          Browse Menu
                        </button>
                      </div>
                    ) : (
                      data.orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="soft-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-bold text-[#2B1710]">
                                {ord.order_number}
                              </span>
                              <span className="rounded-full bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#B4532A]">
                                {ord.status.replace(/_/g, ' ')}
                              </span>
                              <span className="text-xs text-[#2B1710]/60">
                                {new Date(ord.created_at).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-xs text-[#2B1710]/70">
                              {ord.order_type} · {ord.payment_method} ({ord.payment_status})
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="font-mono text-base font-bold text-[#B4532A]">
                              {formatInr(ord.total_paise)}
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/track-order/${encodeURIComponent(ord.order_number)}`)}
                              className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-3.5 py-2 text-xs font-semibold hover:border-[#B4532A] cursor-pointer"
                            >
                              Track
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReorder(ord)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#B4532A] px-3.5 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reorder</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'reservations' && (
                  <div className="space-y-4">
                    {data.reservations.length === 0 ? (
                      <div className="soft-card rounded-3xl p-8 text-center space-y-3">
                        <p className="text-sm text-[#2B1710]/70">No table reservations recorded yet.</p>
                        <button
                          type="button"
                          onClick={() => onNavigate('/reservations')}
                          className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                        >
                          Reserve a Table
                        </button>
                      </div>
                    ) : (
                      data.reservations.map((r) => (
                        <div
                          key={r.id}
                          className="soft-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-base text-[#2B1710]">{r.reserved_for}</span>
                              <span className="rounded-full bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#B4532A]">
                                {r.status}
                              </span>
                            </div>
                            <p className="text-xs text-[#2B1710]/70 mt-1">
                              {r.party_size} Guests · {r.seating_zone || 'Main Dining Hall'} ·{' '}
                              {r.occasion || 'Evening Dining'}
                              {r.table_code ? ` · Table ${r.table_code}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigate('/reservations')}
                            className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold cursor-pointer"
                          >
                            Book Another
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'wishlist' && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {data.wishlist.length === 0 ? (
                      <div className="soft-card sm:col-span-2 lg:col-span-3 rounded-3xl p-8 text-center space-y-3">
                        <p className="text-sm text-[#2B1710]/70">
                          Save favorite dishes from the menu using the heart button.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate('/menu')}
                          className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                        >
                          Explore Dishes
                        </button>
                      </div>
                    ) : (
                      data.wishlist.map((dish) => (
                        <div key={dish.id} className="soft-card rounded-3xl p-4 space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="plate-frame h-16 w-16 shrink-0 rounded-full p-0.5 overflow-hidden">
                              <FoodImage
                                src={dish.imageUrl}
                                alt={dish.name}
                                className="h-full w-full rounded-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-sm truncate">{dish.name}</div>
                              <div className="text-xs text-[#2B1710]/65">{dish.cuisine}</div>
                              <div className="font-mono text-xs font-bold text-[#B4532A] mt-0.5">
                                {formatInr(dish.pricePaise)}
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                addDish(dish);
                                setCartOpen(true);
                              }}
                              className="flex-1 rounded-full bg-[#B4532A] py-2 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                            >
                              Add to Cart
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleWishlist(dish.id)}
                              aria-label="Remove from wishlist"
                              className="rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] px-3 py-2 text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'addresses' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-7 space-y-3">
                      {data.addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className="soft-card rounded-2xl p-4 flex items-start justify-between gap-4"
                        >
                          <div>
                            <span className="rounded-full bg-[#EFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#B4532A]">
                              {addr.label}
                            </span>
                            <div className="font-semibold text-sm mt-1">
                              {addr.recipient_name} · {addr.phone}
                            </div>
                            <p className="text-xs text-[#2B1710]/75 mt-0.5">
                              {addr.address_line}, {addr.city} {addr.postal_code || ''}
                            </p>
                            {addr.landmark && (
                              <p className="text-[11px] text-[#2B1710]/55 mt-0.5">
                                Landmark: {addr.landmark}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            aria-label="Delete address"
                            className="text-[#2B1710]/45 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAddAddress} className="lg:col-span-5 soft-card rounded-3xl p-5 space-y-3">
                      <h3 className="font-editorial text-xl text-[#2B1710]">Add Delivery Address</h3>
                      <input
                        type="text"
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Label (Home / Office)"
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                      />
                      <textarea
                        required
                        rows={2}
                        value={addrLine}
                        onChange={(e) => setAddrLine(e.target.value)}
                        placeholder="Apartment, Street & Area"
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={addrLandmark}
                        onChange={(e) => setAddrLandmark(e.target.value)}
                        placeholder="Landmark (Optional)"
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={addrCity}
                          onChange={(e) => setAddrCity(e.target.value)}
                          placeholder="City"
                          className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={addrPin}
                          onChange={(e) => setAddrPin(e.target.value)}
                          placeholder="PIN Code"
                          className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={addingAddress}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B4532A] py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{addingAddress ? 'Saving...' : 'Save Address'}</span>
                      </button>
                    </form>
                  </div>
                )}

                {activeTab === 'offers' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {data.offers.map((off) => (
                      <div key={off.id} className="soft-card rounded-3xl p-5 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-mono text-lg font-bold text-[#B4532A]">{off.code}</div>
                          <div className="text-sm font-semibold text-[#2B1710]">
                            {off.discount_type === 'PERCENT'
                              ? `${off.discount_value}% Off`
                              : `${formatInr(off.discount_value)} Flat Off`}
                          </div>
                          <div className="text-xs text-[#2B1710]/65">
                            Min order {formatInr(off.min_order_paise)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('/menu')}
                          className="rounded-full bg-[#2B1710] px-4 py-2 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                        >
                          Order Now
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'profile' && (
                  <form onSubmit={handleProfileSave} className="soft-card max-w-lg rounded-3xl p-6 space-y-4">
                    <h2 className="font-editorial text-2xl text-[#2B1710]">Profile Details</h2>
                    <div>
                      <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2.5 text-sm"
                      />
                    </div>
                    {profileSavedMsg && (
                      <p className="text-xs font-semibold text-emerald-700">{profileSavedMsg}</p>
                    )}
                    <button
                      type="submit"
                      className="rounded-full bg-[#B4532A] px-6 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                    >
                      Save Profile
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
