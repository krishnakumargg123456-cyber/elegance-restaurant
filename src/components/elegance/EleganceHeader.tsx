import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Building2,
  CalendarDays,
  ChefHat,
  ChevronDown,
  Compass,
  Flame,
  HelpCircle,
  Images,
  MapPin,
  Menu,
  MessageCircle,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  User,
  Utensils,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { UserProfile } from '../../types/sanju';
import { useCart } from '../CartContext';
import { needsCustomerAuthOrProfile } from '../../lib/authContext';

type DropdownKey = 'about' | 'menu' | 'explore' | null;

interface DropdownItem {
  label: string;
  desc: string;
  path: string;
  icon: ReactNode;
}

const ABOUT_ITEMS: DropdownItem[] = [
  {
    label: 'Our Story',
    desc: 'Heritage craft & culinary roots since 2016',
    path: '/about',
    icon: <BookOpen className="h-4 w-4" />,
  },
  {
    label: 'Our Restaurant',
    desc: 'Candlelit salons, ambiance & table service',
    path: '/experience',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: 'Our Chefs',
    desc: 'Master culinary directors across 7 cuisines',
    path: '/chefs',
    icon: <ChefHat className="h-4 w-4" />,
  },
  {
    label: 'Gallery',
    desc: 'Plates, hearth embers & evening interiors',
    path: '/gallery',
    icon: <Images className="h-4 w-4" />,
  },
];

const MENU_ITEMS: DropdownItem[] = [
  {
    label: 'All Menu',
    desc: 'Complete multi-cuisine curated catalogue',
    path: '/menu',
    icon: <Utensils className="h-4 w-4" />,
  },
  {
    label: 'Starters',
    desc: 'Charcoal tandoor & artisan small plates',
    path: '/menu?category=starters',
    icon: <Flame className="h-4 w-4" />,
  },
  {
    label: 'Main Course',
    desc: 'Slow-simmered curries, pastas & wok dishes',
    path: '/menu?category=mains',
    icon: <UtensilsCrossed className="h-4 w-4" />,
  },
  {
    label: 'Desserts',
    desc: 'Patisserie chocolate fondants & rasmalai',
    path: '/menu?cuisine=Desserts',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    label: 'Beverages',
    desc: 'Botanical saffron spritzers & craft brews',
    path: '/menu?cuisine=Beverages',
    icon: <Wine className="h-4 w-4" />,
  },
  {
    label: 'Special Menu',
    desc: 'Seasonal chef tastings & signature creations',
    path: '/menu?special=true',
    icon: <Star className="h-4 w-4" />,
  },
];

const EXPERIENCE_ITEMS: DropdownItem[] = [
  {
    label: 'Dining Experience',
    desc: 'Tasting rituals & evening hospitality',
    path: '/experience',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    label: 'Private Dining',
    desc: 'Bespoke alcove salons & chef service',
    path: '/experience#private-dining',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: 'Events',
    desc: 'Celebrations, tastings & corporate evenings',
    path: '/experience#events',
    icon: <CalendarDays className="h-4 w-4" />,
  },
  {
    label: 'Gallery',
    desc: 'Dining spaces & culinary photography',
    path: '/gallery',
    icon: <Images className="h-4 w-4" />,
  },
];

const MORE_ITEMS: DropdownItem[] = [
  {
    label: 'Contact Us',
    desc: 'Concierge desk & direct reservations',
    path: '/contact',
    icon: <MessageCircle className="h-4 w-4" />,
  },
  {
    label: 'Location',
    desc: 'NH-19, Chaumuhan, Mathura · 281406',
    path: '/contact#location',
    icon: <MapPin className="h-4 w-4" />,
  },
  {
    label: 'Offers',
    desc: 'Seasonal dining privileges & promo codes',
    path: '/offers',
    icon: <Tag className="h-4 w-4" />,
  },
  {
    label: 'Customer Reviews',
    desc: 'Verified reflections from recent tables',
    path: '/reviews',
    icon: <Star className="h-4 w-4" />,
  },
  {
    label: 'FAQs',
    desc: 'Dining etiquette, dietary care & delivery',
    path: '/faqs',
    icon: <HelpCircle className="h-4 w-4" />,
  },
];

export function EleganceHeader({
  currentPath,
  user,
  onNavigate,
}: {
  currentPath: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const { totalCount, setCartOpen } = useCart();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey>(null);
  const [mobileGroup, setMobileGroup] = useState<'about' | 'menu' | 'experience' | 'more' | null>(
    'menu'
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  const headerRef = useRef<HTMLElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setSearchOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setSearchOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const isHomeHeroTop = currentPath === '/' && !scrolled && !mobileOpen && !openDropdown && !searchOpen;
  const accountTarget = user ? user.redirectTo || '/dashboard' : '/login';

  function scheduleClose() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => setOpenDropdown(null), 160);
  }

  function keepOpen(key: DropdownKey) {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    setOpenDropdown(key);
  }

  function go(path: string) {
    setOpenDropdown(null);
    setMobileOpen(false);
    setSearchOpen(false);
    onNavigate(path);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchValue.trim();
    setSearchOpen(false);
    if (q) {
      onNavigate(`/menu?q=${encodeURIComponent(q)}`);
      setSearchValue('');
    } else {
      onNavigate('/menu');
    }
  }

  const linkColorClass = (active: boolean) =>
    active
      ? isHomeHeroTop
        ? 'text-[#E6B15C]'
        : 'text-[#B4532A]'
      : isHomeHeroTop
      ? 'text-[#F6EFE4]/90 hover:text-[#E6B15C]'
      : 'text-[#2B1710] hover:text-[#B4532A]';

  const iconBtnClass = isHomeHeroTop
    ? 'border-[#F6EFE4]/20 bg-[#2B1710]/55 text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C]'
    : 'border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A]';

  return (
    <header
      ref={headerRef}
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ease-out ${
        isHomeHeroTop
          ? 'bg-gradient-to-b from-[#2B1710]/88 via-[#2B1710]/50 to-transparent text-[#F6EFE4]'
          : 'bg-[#F6EFE4]/95 backdrop-blur-md border-b border-[#2B1710]/12 text-[#2B1710] shadow-[0_8px_28px_rgba(43,23,16,0.08)]'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
        {/* Zone 1: ÉLÉGANCE Brand Mark */}
        <button
          type="button"
          onClick={() => go('/')}
          className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-[#E6B15C]"
          aria-label="ÉLÉGANCE Home"
        >
          <img
            src="/assets/aistudio/image_a56571b2.png"
            alt="ÉLÉGANCE"
            className="h-9 w-[54px] rounded-md object-cover border border-[#E6B15C]/65 bg-[#110D0A] shadow-sm"
          />
          <span
            className={`font-editorial text-lg sm:text-xl tracking-[0.14em] whitespace-nowrap shrink-0 ${
              isHomeHeroTop ? 'text-[#F6EFE4]' : 'text-[#2B1710]'
            }`}
          >
            ÉLÉGANCE
          </span>
        </button>

        {/* Zone 2: Minimal Core Navigation + Hover/Click Expandable Menus */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-8"
        >
          <button
            type="button"
            onClick={() => go('/')}
            onMouseEnter={() => setOpenDropdown(null)}
            className={`relative py-1.5 text-xs lg:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${linkColorClass(
              currentPath === '/'
            )}`}
          >
            Home
            {currentPath === '/' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#C6A15B]"
              />
            )}
          </button>

          {/* ABOUT (Expandable Dropdown) */}
          <div
            className="relative"
            onMouseEnter={() => keepOpen('about')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-expanded={openDropdown === 'about'}
              aria-haspopup="menu"
              onClick={() => setOpenDropdown((cur) => (cur === 'about' ? null : 'about'))}
              className={`relative inline-flex items-center gap-1 py-1.5 text-xs lg:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${linkColorClass(
                ['/about', '/chefs', '/gallery'].some((p) => currentPath.startsWith(p))
              )}`}
            >
              <span>About</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openDropdown === 'about' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* MENU (Expandable Dropdown) */}
          <div
            className="relative"
            onMouseEnter={() => keepOpen('menu')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-expanded={openDropdown === 'menu'}
              aria-haspopup="menu"
              onClick={() => setOpenDropdown((cur) => (cur === 'menu' ? null : 'menu'))}
              className={`relative inline-flex items-center gap-1 py-1.5 text-xs lg:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${linkColorClass(
                currentPath.startsWith('/menu')
              )}`}
            >
              <span>Menu</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openDropdown === 'menu' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => go('/reservations')}
            onMouseEnter={() => setOpenDropdown(null)}
            className={`relative py-1.5 text-xs lg:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${linkColorClass(
              currentPath.startsWith('/reservations')
            )}`}
          >
            Reservations
            {currentPath.startsWith('/reservations') && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#C6A15B]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => go('/order-online')}
            onMouseEnter={() => setOpenDropdown(null)}
            className={`relative py-1.5 text-xs lg:text-sm font-medium tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-colors ${linkColorClass(
              currentPath.startsWith('/order-online')
            )}`}
          >
            Order Online
            {currentPath.startsWith('/order-online') && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#C6A15B]"
              />
            )}
          </button>
        </nav>

        {/* Zone 3: Icon Quick Access (Explore Mega-Menu, Search, Account, Cart) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Icon-based Experience & More Mega-Menu Trigger */}
          <div
            className="relative hidden md:block"
            onMouseEnter={() => keepOpen('explore')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-expanded={openDropdown === 'explore'}
              aria-haspopup="menu"
              aria-label="Explore Experience, Offers, Location and FAQs"
              title="Experience & More"
              onClick={() => setOpenDropdown((cur) => (cur === 'explore' ? null : 'explore'))}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${iconBtnClass}`}
            >
              <Compass
                className={`h-4 w-4 transition-transform duration-200 ${
                  openDropdown === 'explore' ? 'rotate-45 text-[#C6A15B]' : ''
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenDropdown(null);
              setSearchOpen((v) => !v);
            }}
            aria-label="Search menu"
            title="Search menu"
            className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${iconBtnClass}`}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => go(accountTarget)}
            aria-label={user ? `Account (${user.full_name})` : 'Sign In or Account'}
            title={user ? user.full_name : 'Account'}
            className={`hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full border overflow-hidden transition-all duration-200 cursor-pointer ${iconBtnClass}`}
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.full_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenDropdown(null);
              if (needsCustomerAuthOrProfile(user)) {
                go('/cart');
                return;
              }
              setCartOpen(true);
            }}
            aria-label={`Open shopping bag (${totalCount} items)`}
            title="Shopping Bag"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${iconBtnClass}`}
          >
            <ShoppingBag className="h-4 w-4" />
            {totalCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#C6A15B] text-[#111111] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {totalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenDropdown(null);
              setMobileOpen((prev) => !prev);
            }}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className={`md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer ${iconBtnClass}`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Desktop Expandable Icon-Based Mega Dropdowns */}
      <AnimatePresence>
        {openDropdown && (
          <motion.div
            key={openDropdown}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={() => keepOpen(openDropdown)}
            onMouseLeave={scheduleClose}
            className="hidden md:block border-t border-[#2B1710]/12 bg-[#F6EFE4]/98 backdrop-blur-lg text-[#2B1710] shadow-[0_24px_48px_rgba(43,23,16,0.14)]"
          >
            <div className="mx-auto max-w-7xl px-6 lg:px-8 py-6">
              {openDropdown === 'about' && (
                <div className="grid grid-cols-12 gap-8 items-center">
                  <div className="col-span-4 space-y-2 border-r border-[#2B1710]/12 pr-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                      About ÉLÉGANCE
                    </p>
                    <h3 className="font-editorial text-2xl text-[#2B1710]">
                      Crafted around candlelit warmth &amp; world flavours.
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6B4E42]">
                      Explore our founding heritage, open-hearth salons, master chefs, and visual gallery.
                    </p>
                  </div>
                  <div className="col-span-8 grid grid-cols-2 gap-3">
                    {ABOUT_ITEMS.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => go(item.path)}
                        className="group flex items-start gap-3.5 rounded-2xl border border-transparent p-3.5 text-left transition-all duration-150 hover:border-[#2B1710]/12 hover:bg-[#FAF5ED] cursor-pointer"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2B1710] text-[#E6B15C] transition-transform duration-150 group-hover:scale-105">
                          {item.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[#2B1710] group-hover:text-[#B4532A]">
                            {item.label}
                          </span>
                          <span className="block text-xs text-[#6B4E42] mt-0.5">{item.desc}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {openDropdown === 'menu' && (
                <div className="grid grid-cols-12 gap-8 items-center">
                  <div className="col-span-4 space-y-3 border-r border-[#2B1710]/12 pr-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                      Culinary Catalogue
                    </p>
                    <h3 className="font-editorial text-2xl text-[#2B1710]">
                      Seven cuisines under one roof.
                    </h3>
                    <button
                      type="button"
                      onClick={() => go('/order-online')}
                      className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-[#E6B15C]" />
                      <span>Order Delivery or Takeaway</span>
                    </button>
                  </div>
                  <div className="col-span-8 grid grid-cols-3 gap-3">
                    {MENU_ITEMS.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => go(item.path)}
                        className="group flex items-start gap-3 rounded-2xl border border-transparent p-3 text-left transition-all duration-150 hover:border-[#2B1710]/12 hover:bg-[#FAF5ED] cursor-pointer"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2B1710] text-[#E6B15C] transition-transform duration-150 group-hover:scale-105">
                          {item.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[#2B1710] group-hover:text-[#B4532A]">
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-[#6B4E42] mt-0.5 line-clamp-2">
                            {item.desc}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {openDropdown === 'explore' && (
                <div className="grid grid-cols-12 gap-8">
                  <div className="col-span-6 space-y-3 border-r border-[#2B1710]/12 pr-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                      Experience
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {EXPERIENCE_ITEMS.map((item) => (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => go(item.path)}
                          className="group flex items-start gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-[#FAF5ED] cursor-pointer"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2B1710] text-[#E6B15C]">
                            {item.icon}
                          </span>
                          <span>
                            <span className="block text-xs font-semibold text-[#2B1710] group-hover:text-[#B4532A]">
                              {item.label}
                            </span>
                            <span className="block text-[11px] text-[#6B4E42] mt-0.5">
                              {item.desc}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="col-span-6 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                      More From ÉLÉGANCE
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {MORE_ITEMS.map((item) => (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => go(item.path)}
                          className="group flex items-start gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-[#FAF5ED] cursor-pointer"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFE5D5] text-[#2B1710] group-hover:bg-[#2B1710] group-hover:text-[#E6B15C] transition-colors">
                            {item.icon}
                          </span>
                          <span>
                            <span className="block text-xs font-semibold text-[#2B1710] group-hover:text-[#B4532A]">
                              {item.label}
                            </span>
                            <span className="block text-[11px] text-[#6B4E42] mt-0.5">
                              {item.desc}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanding Dish & Menu Search Bar */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="border-t border-[#2B1710]/12 bg-[#F6EFE4] px-4 py-4 text-[#2B1710] shadow-lg"
          >
            <form
              onSubmit={handleSearchSubmit}
              className="mx-auto flex max-w-2xl items-center gap-3"
            >
              <Search className="h-4 w-4 text-[#B4532A] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search signature dishes, truffle pasta, dum biryani, cocktails..."
                className="flex-1 bg-transparent text-sm text-[#2B1710] placeholder:text-[#6B4E42]/70 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-[#B4532A] px-4 py-1.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
              >
                Search Menu
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1.5 text-[#6B4E42] hover:text-[#2B1710] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Touch-Friendly Accordion Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="md:hidden max-h-[82vh] overflow-y-auto border-t border-[#2B1710]/12 bg-[#F6EFE4] text-[#2B1710] px-5 py-6 space-y-5 shadow-2xl"
          >
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 rounded-xl border border-[#2B1710]/12 bg-[#FAF5ED] px-3 py-2">
              <Search className="h-4 w-4 text-[#6B4E42]" />
              <input
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search dishes & cuisines..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
            </form>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => go('/')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2B1710] hover:bg-[#FAF5ED] cursor-pointer"
              >
                <span>Home</span>
              </button>

              {(
                [
                  { id: 'about', label: 'About', items: ABOUT_ITEMS },
                  { id: 'menu', label: 'Menu', items: MENU_ITEMS },
                  { id: 'experience', label: 'Experience', items: EXPERIENCE_ITEMS },
                  { id: 'more', label: 'More', items: MORE_ITEMS },
                ] as const
              ).map((group) => {
                const expanded = mobileGroup === group.id;
                return (
                  <div key={group.id} className="rounded-xl border border-[#2B1710]/10 bg-[#FAF5ED]/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMobileGroup(expanded ? null : group.id)}
                      className="flex w-full items-center justify-between px-3.5 py-3 text-sm font-semibold text-[#2B1710] cursor-pointer"
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#B4532A] transition-transform ${
                          expanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {expanded && (
                      <div className="border-t border-[#2B1710]/10 px-2 py-2 grid grid-cols-1 gap-1">
                        {group.items.map((item) => (
                          <button
                            key={item.path}
                            type="button"
                            onClick={() => go(item.path)}
                            className="flex items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#44261B] hover:bg-[#F6EFE4] cursor-pointer"
                          >
                            <span className="text-[#B4532A]">{item.icon}</span>
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => go('/reservations')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2B1710] hover:bg-[#FAF5ED] cursor-pointer"
              >
                <span>Reservations</span>
              </button>
              <button
                type="button"
                onClick={() => go('/order-online')}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2B1710] hover:bg-[#FAF5ED] cursor-pointer"
              >
                <span>Order Online</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#2B1710]/12 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => go(accountTarget)}
                className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] py-3 text-xs font-semibold text-[#2B1710] cursor-pointer"
              >
                {user ? user.full_name.split(' ')[0] : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => go('/reservations')}
                className="rounded-full bg-[#B4532A] py-3 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
              >
                Book a Table
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
