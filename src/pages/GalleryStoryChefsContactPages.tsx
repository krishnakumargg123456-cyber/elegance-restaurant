import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  Mail,
  MapPin,
  Maximize2,
  MessageSquare,
  Phone,
  Send,
  Sparkles,
  Star,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { useCart } from '../components/CartContext';
import { FoodImage } from '../components/FoodImage';
import { apiRequest } from '../lib/api';
import {
  type EleganceChef,
  type EleganceGalleryItem,
  type EleganceOffer,
  type EleganceReview,
  formatInr,
} from '../types/elegance';
import type { UserProfile } from '../types/sanju';

const GALLERY_CATEGORIES = [
  'All',
  'Restaurant Interior',
  'Food',
  'Kitchen',
  'Events',
  'Special Moments',
] as const;

const GALLERY_FALLBACK_ITEMS: EleganceGalleryItem[] = [
  {
    id: 'gal_1',
    category: 'Restaurant Interior',
    title: 'Candlelight Evening Dining Hall',
    caption: 'Warm brass candlelight, sculpted stone arches, and an open hearth kitchen pass.',
    imageUrl: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
  },
  {
    id: 'gal_2',
    category: 'Food',
    title: 'Royal Saffron Dum Biryani',
    caption: 'Sealed pastry earthen pot opened tableside with mint & roasted garlic raita.',
    imageUrl: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
  },
  {
    id: 'gal_11',
    category: 'Kitchen',
    title: 'Charcoal Clay Tandoor Craft',
    caption: 'Live white-hot sheesham embers searing hand-stretched naan and spiced skewers.',
    imageUrl: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
  },
  {
    id: 'gal_9',
    category: 'Restaurant Interior',
    title: 'Rosewood Private Dining Salon',
    caption: 'Sound-insulated carved rosewood suite hosting up to 24 guests by reservation.',
    imageUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
  },
  {
    id: 'gal_14',
    category: 'Events',
    title: 'Evening Salon Candlelight Gala',
    caption: 'Bespoke five-course tasting evenings paired with calligraphed keepsake menus.',
    imageUrl: '/src/assets/images/experience_evening_salon_hero_1797605095878.jpg',
  },
  {
    id: 'gal_15',
    category: 'Special Moments',
    title: 'Botanical Elixir & Sommelier Pour',
    caption: 'Tableside zero-proof infusion rituals crafted by our apothecary bar stewards.',
    imageUrl: '/src/assets/images/auth_sommelier_pour_1797519722856.jpg',
  },
];

const HERO_REEL_HIGHLIGHTS = [
  {
    label: 'Evening Dining Hall',
    location: 'Main Colonnade · 48 Covers',
    imageUrl: '/src/assets/images/experience_evening_salon_hero_1797605095878.jpg',
    alt: 'Warm candlelit dining hall at ÉLÉGANCE BKC Mumbai',
  },
  {
    label: 'Rosewood Alcove',
    location: 'Private Salon · Up to 24 Guests',
    imageUrl: '/src/assets/images/auth_private_salon_1797519719742.jpg',
    alt: 'Intimate Rosewood private dining room',
  },
  {
    label: 'Charcoal Tandoor Pass',
    location: 'Open Hearth · Live Flame Craft',
    imageUrl: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
    alt: 'Charcoal clay tandoor firing flatbreads and skewers',
  },
];

export function GalleryPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [items, setItems] = useState<EleganceGalleryItem[]>(GALLERY_FALLBACK_ITEMS);
  const [filter, setFilter] = useState<string>('All');
  const [heroSlide, setHeroSlide] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<{ gallery: EleganceGalleryItem[] }>('/api/menu')
      .then((res) => {
        if (Array.isArray(res.gallery) && res.gallery.length > 0) {
          setItems(res.gallery);
        }
      })
      .catch(() => {
        // Keep curated fallback gallery items
      });
  }, []);

  const visible = filter === 'All' ? items : items.filter((item) => item.category === filter);
  const activeLightbox = lightboxIndex !== null ? visible[lightboxIndex] ?? null : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null || visible.length === 0 ? null : (prev + 1) % visible.length));
      } else if (event.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null || visible.length === 0 ? null : (prev - 1 + visible.length) % visible.length
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, visible.length]);

  const activeHeroFrame = HERO_REEL_HIGHLIGHTS[heroSlide] || HERO_REEL_HIGHLIGHTS[0];

  const handleSelectFilter = (cat: string) => {
    setFilter(cat);
    setLightboxIndex(null);
  };

  const getCategoryCount = (cat: string) =>
    cat === 'All' ? items.length : items.filter((item) => item.category === cat).length;

  const getLightboxAction = (category: string) => {
    if (category === 'Restaurant Interior' || category === 'Events') {
      return { label: 'Reserve This Space', path: '/reservations' };
    }
    if (category === 'Food' || category === 'Kitchen') {
      return { label: 'Explore Full Menu', path: '/menu' };
    }
    return { label: 'Explore Experience', path: '/experience' };
  };

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/gallery" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. VISUAL JOURNEY HERO */}
        <section className="relative overflow-hidden bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32 lg:pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-stretch gap-10 lg:grid-cols-12">
              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="lg:col-span-6 flex flex-col justify-center space-y-6"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  Visual Journey · ÉLÉGANCE Mumbai
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[56px]">
                  Gallery &amp;{' '}
                  <span className="italic font-normal text-[#E6B15C]">Dining Spaces</span>
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-[#F6EFE4]/80 sm:text-base">
                  Step inside our brass-lit main colonnade, sound-insulated Rosewood salons,
                  charcoal clay hearths, and tableside plates sculpted each evening in Bandra
                  Kurla Complex.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/reservations')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
                    <span>Reserve a Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/experience')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#E6B15C]/40 bg-[#2B1710]/65 px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 text-[#E6B15C]" />
                    <span>Dining Experience</span>
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6 }}
                className="lg:col-span-6 flex flex-col justify-between rounded-[2rem] border border-[#E6B15C]/25 bg-[#1D1510] p-4 shadow-2xl"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[1.5rem] bg-[#2B1710]">
                  <FoodImage
                    src={activeHeroFrame.imageUrl}
                    alt={activeHeroFrame.alt}
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#110D0A]/90 via-[#110D0A]/40 to-transparent px-5 pt-10 pb-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                      {activeHeroFrame.location}
                    </p>
                    <p className="mt-1 font-luxury text-xl text-[#F6EFE4]">{activeHeroFrame.label}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {HERO_REEL_HIGHLIGHTS.map((highlight, idx) => (
                    <button
                      key={highlight.label}
                      type="button"
                      onClick={() => setHeroSlide(idx)}
                      className={`min-h-[44px] rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                        heroSlide === idx
                          ? 'bg-[#B4532A] text-[#F6EFE4]'
                          : 'bg-[#110D0A]/70 text-[#F6EFE4]/70 hover:bg-[#2B1710] hover:text-[#F6EFE4]'
                      }`}
                    >
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#E6B15C]">
                        0{idx + 1}
                      </span>
                      <span className="block truncate text-xs font-medium">{highlight.label}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            </div>

            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-[#E6B15C]/15 pt-8 sm:grid-cols-4">
              <div>
                <p className="font-luxury text-2xl text-[#E6B15C] sm:text-3xl tabular-nums">
                  {items.length}
                </p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#F6EFE4]/65">
                  Curated Frames
                </p>
              </div>
              <div>
                <p className="font-luxury text-2xl text-[#E6B15C] sm:text-3xl tabular-nums">4</p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#F6EFE4]/65">
                  Distinct Dining Salons
                </p>
              </div>
              <div>
                <p className="font-luxury text-2xl text-[#E6B15C] sm:text-3xl tabular-nums">7</p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#F6EFE4]/65">
                  Live Hearth &amp; Wok Stations
                </p>
              </div>
              <div>
                <p className="font-luxury text-2xl text-[#E6B15C] sm:text-3xl tabular-nums">
                  2016
                </p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-[#F6EFE4]/65">
                  Heritage Est. Mumbai
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. FILTERABLE EDITORIAL GALLERY GRID */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="flex flex-col gap-6 border-b border-[#2B1710]/10 pb-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                Curated Collection
              </p>
              <h2 className="mt-1.5 font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                Spaces, Hearths &amp; Signature Plates
              </h2>
            </div>

            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter gallery by category">
              {GALLERY_CATEGORIES.map((cat) => {
                const count = getCategoryCount(cat);
                const isActive = filter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectFilter(cat)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#2B1710] text-[#E6B15C]'
                        : 'border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710]/80 hover:border-[#B4532A] hover:text-[#2B1710]'
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        isActive ? 'text-[#E6B15C]/80' : 'text-[#2B1710]/45'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((item, idx) => {
              const isLeadFeature = idx === 0 && visible.length >= 4;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className={`group flex flex-col overflow-hidden rounded-[1.75rem] border border-[#2B1710]/10 bg-[#FAF5ED] text-left shadow-sm transition-all hover:border-[#B4532A]/40 hover:shadow-xl cursor-pointer ${
                    isLeadFeature ? 'sm:col-span-2 lg:col-span-2' : ''
                  }`}
                >
                  <div
                    className={`relative w-full overflow-hidden bg-[#2B1710] ${
                      isLeadFeature ? 'aspect-[16/9]' : 'aspect-[4/3]'
                    }`}
                  >
                    <FoodImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#110D0A]/75 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                    <span className="pointer-events-none absolute right-4 bottom-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#110D0A]/80 text-[#E6B15C] opacity-0 backdrop-blur-sm transition-all duration-300 group-hover:opacity-100">
                      <Maximize2 className="h-4 w-4" />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B4532A] tabular-nums">
                        {item.category} · Frame {String(idx + 1).padStart(2, '0')}
                      </p>
                      <h3
                        className={`mt-1.5 font-luxury text-[#2B1710] group-hover:text-[#B4532A] transition-colors ${
                          isLeadFeature ? 'text-2xl sm:text-3xl' : 'text-xl'
                        }`}
                      >
                        {item.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#2B1710]/75 sm:text-sm">
                        {item.caption}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. CLOSING HOSPITALITY INVITATION */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 rounded-[2rem] bg-[#110D0A] p-8 text-[#F6EFE4] shadow-2xl sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E6B15C]">
                Visit Our BKC Flagship
              </p>
              <h2 className="mt-2 font-luxury text-2xl text-[#F6EFE4] sm:text-3xl">
                Step from our visual chronicle to your candlelit evening table.
              </h2>
              <p className="mt-2 text-sm text-[#F6EFE4]/75">
                Reserve the Rosewood Alcove, Rooftop Jasmine Terrace, or Main Dining Hall for dinner
                service, chef tastings, and private celebrations.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/reservations')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer"
              >
                <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
                <span>Book Your Table</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/chefs')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#E6B15C]/40 px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer"
              >
                <span>Meet Our Chefs</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />

      <AnimatePresence>
        {activeLightbox && lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#110D0A]/90 p-4 backdrop-blur-md"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={activeLightbox.title}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl overflow-hidden rounded-[2rem] border border-[#E6B15C]/25 bg-[#FAF5ED] text-[#2B1710] shadow-2xl"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#110D0A]">
                <FoodImage
                  src={activeLightbox.imageUrl}
                  alt={activeLightbox.title}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close lightbox"
                  className="absolute top-4 right-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#110D0A]/85 text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>

                {visible.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex - 1 + visible.length) % visible.length)
                      }
                      aria-label="Previous photograph"
                      className="absolute top-1/2 left-4 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#110D0A]/80 text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex((lightboxIndex + 1) % visible.length)}
                      aria-label="Next photograph"
                      className="absolute top-1/2 right-4 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#110D0A]/80 text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                <div className="max-w-lg">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A] tabular-nums">
                    {activeLightbox.category} · Frame {String(lightboxIndex + 1).padStart(2, '0')} of{' '}
                    {String(visible.length).padStart(2, '0')}
                  </p>
                  <h3 className="mt-1 font-luxury text-2xl text-[#2B1710] sm:text-3xl">
                    {activeLightbox.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#2B1710]/75">
                    {activeLightbox.caption}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const action = getLightboxAction(activeLightbox.category);
                    setLightboxIndex(null);
                    onNavigate(action.path);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#2B1710] px-5 py-3 text-xs font-semibold text-[#E6B15C] hover:bg-[#B4532A] hover:text-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{getLightboxAction(activeLightbox.category).label}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface StoryChapter {
  year: string;
  era: string;
  title: string;
  summary: string;
  kitchenNote: string;
  signatureBorn: string;
  image: string;
  alt: string;
}

const STORY_CHAPTERS: StoryChapter[] = [
  {
    year: '2016',
    era: 'Chapter I · The Founding Table',
    title: 'First Candlelit Dining Room',
    summary:
      'Opened in Bandra with 32 seats, a single charcoal clay tandoor, a hand-carved spice stone mill, and a stubborn promise never to rush a slow reduction.',
    kitchenNote: 'Every spice blend was toasted in cast iron each morning at 6:00 AM.',
    signatureBorn: '24-Hour Dal ÉLÉGANCE',
    image: '/src/assets/images/auth_candlelit_table_1797519718293.jpg',
    alt: 'Candlelit dining table from the founding era at ÉLÉGANCE',
  },
  {
    year: '2018',
    era: 'Chapter II · Spice & Clay Craft',
    title: 'The Stone Mill & Copper Handi Room',
    summary:
      'Expanded our open-fire kitchen with sealed dum-pukht copper vessels, sourced single-estate Kashmiri saffron directly from Pampore growers, and built our spice vault.',
    kitchenNote: 'Direct harvests of Tellicherry pepper, green cardamom & whole saffron threads.',
    signatureBorn: 'Awadhi Copper-Handi Dum Biryani',
    image: '/src/assets/images/hero_spice_stone_grind_1796827591276.jpg',
    alt: 'Whole Indian spices stone-ground in the ÉLÉGANCE spice kitchen',
  },
  {
    year: '2020',
    era: 'Chapter III · Global Brigades',
    title: 'Seven-Cuisine Culinary Expansion',
    summary:
      'Welcomed Neapolitan sourdough pizzaiolos, Sichuan high-flame wok chefs, Continental grill masters, and Parisian-trained patisserie artisans under one culinary roof.',
    kitchenNote: 'Seven independent hearth, tandoor, wok & pastry stations working in harmony.',
    signatureBorn: '72-Hour Sourdough Margherita & Hand-Pleated Dim Sum',
    image: '/src/assets/images/flatbread_stone_finish_1797182576621.jpg',
    alt: 'Artisan wood-fired sourdough craft baked tableside',
  },
  {
    year: '2023',
    era: 'Chapter IV · Architecture of Warmth',
    title: 'Rosewood Salons & Rooftop Terrace',
    summary:
      'Transformed our Bandra Kurla Complex flagship with acoustic Rosewood private alcoves, carved walnut colonnades, and an open-sky jasmine terrace.',
    kitchenNote: 'Intimate spaces hosting 2 to 24 guests with custom calligraphed tasting menus.',
    signatureBorn: 'Five-Course Weekend Tasting Progression',
    image: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
    alt: 'Rooftop Jasmine Terrace illuminated by warm brass lanterns',
  },
  {
    year: 'Today',
    era: 'Chapter V · Modern Hospitality',
    title: 'Seamless In-House & Citywide Dining',
    summary:
      'Now welcoming diners nightly across four bespoke dining spaces, weekend chef-counter tastings, and temperature-sealed gourmet deliveries across Mumbai.',
    kitchenNote: 'Same handmade care whether plated tableside or sealed hot for your home.',
    signatureBorn: 'Full Multi-Cuisine Heritage & Botanical Apothecary',
    image: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
    alt: 'Signature feast spread at ÉLÉGANCE RESTAURANT',
  },
];

const HERITAGE_METRICS = [
  { value: '2016', label: 'Founded in Mumbai' },
  { value: '18 hrs', label: 'Slow Charcoal Reductions' },
  { value: '42+', label: 'Whole Spices Ground Daily' },
  { value: '7', label: 'Distinct Culinary Stations' },
];

export function AboutStoryPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [chapterIdx, setChapterIdx] = useState(0);
  const activeChapter = STORY_CHAPTERS[chapterIdx] || STORY_CHAPTERS[0];

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/about" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. HERITAGE EDITORIAL HERO */}
        <section className="relative overflow-hidden bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32 lg:pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-stretch gap-10 lg:grid-cols-12">
              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="lg:col-span-6 flex flex-col justify-center space-y-6"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  Our Story · Est. 2016 · Mumbai
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[56px]">
                  Built around{' '}
                  <span className="italic font-normal text-[#E6B15C]">patience</span>, whole spices &amp; world craft.
                </h1>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/80 sm:text-base max-w-xl">
                  ÉLÉGANCE RESTAURANT began as an intimate 32-seat candlelit dining room dedicated to
                  two timeless ideas: never rush a reduction, and always treat every guest like
                  family. Today, our kitchen unites charcoal-roasted Indian heritage dishes,
                  wood-fired Neapolitan sourdoughs, blazing Asian woks, and contemporary global
                  plates.
                </p>
                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/chefs')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ChefHat className="h-4 w-4 text-[#E6B15C]" />
                    <span>Meet Our Chefs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/reservations')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E6B15C]/40 bg-[#2B1710]/65 px-6 py-3.5 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
                    <span>Reserve Your Table</span>
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6 }}
                className="lg:col-span-6 overflow-hidden rounded-[28px] border border-[#E6B15C]/25 bg-[#1C1410] shadow-[0_28px_60px_rgba(0,0,0,0.45)]"
              >
                <div className="relative aspect-[16/10] lg:aspect-auto lg:h-full min-h-[300px] w-full">
                  <FoodImage
                    src="/src/assets/images/elegance_private_dining_interior_1797187275642.jpg"
                    alt="Candlelit dining room at ÉLÉGANCE RESTAURANT"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#110D0A]/85 via-transparent to-transparent"
                  />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F6EFE4]/90">
                    <span className="font-luxury text-base text-[#E6B15C]">
                      32 Original Tables · 10 Years of Craft
                    </span>
                    <span className="text-[11px] text-[#F6EFE4]/75">Bandra Kurla Complex</span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* 4-Column Proof Strip */}
            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-[#E6B15C]/20 pt-8 md:grid-cols-4">
              {HERITAGE_METRICS.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="font-luxury text-2xl sm:text-3xl text-[#E6B15C] tabular-nums">
                    {item.value}
                  </div>
                  <div className="text-xs text-[#F6EFE4]/72">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE DECADE CHRONICLE */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                A Decade in the Making
              </p>
              <h2 className="font-luxury text-3xl text-[#2B1710] text-balance sm:text-4xl">
                Five Chapters of Our Kitchen
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Story timeline chapters"
              className="flex flex-wrap gap-1.5 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-1.5"
            >
              {STORY_CHAPTERS.map((chap, idx) => {
                const active = idx === chapterIdx;
                return (
                  <button
                    key={chap.year}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setChapterIdx(idx)}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#2B1710] text-[#E6B15C]'
                        : 'text-[#6B4E42] hover:text-[#2B1710]'
                    }`}
                  >
                    {chap.year}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeChapter.year}
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="mt-10 grid items-stretch gap-8 rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-5 sm:p-8 lg:grid-cols-12"
            >
              <div className="lg:col-span-6 overflow-hidden rounded-2xl bg-[#17110E]">
                <div className="aspect-[16/10] lg:aspect-auto lg:h-full min-h-[280px] w-full">
                  <FoodImage
                    src={activeChapter.image}
                    alt={activeChapter.alt}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-[#B4532A] font-semibold">
                    <span>{activeChapter.era}</span>
                  </div>
                  <h3 className="font-luxury text-3xl text-[#2B1710] leading-tight">
                    {activeChapter.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#44261B] sm:text-base">
                    {activeChapter.summary}
                  </p>
                </div>

                <div className="space-y-4 border-t border-[#2B1710]/10 pt-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="text-[11px] font-medium text-[#8A6D5E]">
                        Culinary Discipline
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#2B1710]">
                        {activeChapter.kitchenNote}
                      </p>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#8A6D5E]">
                        Signature Dish Born
                      </div>
                      <p className="mt-1 font-luxury text-base text-[#B4532A]">
                        {activeChapter.signatureBorn}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* 3. THREE CULINARY PILLARS & CRAFT PHOTOGRAPHY */}
        <section className="border-y border-[#2B1710]/10 bg-[#EFE5D5] px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                Our Philosophy
              </p>
              <h2 className="font-luxury text-3xl text-[#2B1710] text-balance sm:text-4xl">
                Three Promises Kept Every Single Service
              </h2>
              <p className="text-sm leading-relaxed text-[#44261B]">
                True hospitality is felt in details guests rarely see—whole spices milled at dawn,
                hardwood embers tended through the afternoon, and unhurried pacing at your table.
              </p>

              <div className="grid grid-cols-2 gap-4 pt-3">
                <div className="overflow-hidden rounded-2xl border border-[#2B1710]/12 bg-[#17110E] aspect-[4/3]">
                  <FoodImage
                    src="/src/assets/images/hero_spice_stone_grind_1796827591276.jpg"
                    alt="Stone grinding whole spices daily"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="overflow-hidden rounded-2xl border border-[#2B1710]/12 bg-[#17110E] aspect-[4/3]">
                  <FoodImage
                    src="/src/assets/images/auth_tandoor_craft_1797519723500.jpg"
                    alt="Charcoal tandoor basting over live fire"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#2B1710]/12 border-y border-[#2B1710]/12">
              {[
                {
                  num: '01',
                  icon: Sparkles,
                  title: 'Whole Spices Milled Fresh Every Morning',
                  desc: 'We never purchase pre-ground commercial masalas. Kashmiri red chilies, Pampore saffron, Malabar peppercorns, and roasted cumin are sun-dried and stone-milled in small daily batches.',
                },
                {
                  num: '02',
                  icon: Flame,
                  title: 'Living Charcoal, Copper Handis & Wood Fire',
                  desc: 'From 18-hour slow-simmered Dal ÉLÉGANCE over glowing charcoal to 430°C wood-blistered sourdough crusts, heat and patience shape every texture on the plate.',
                },
                {
                  num: '03',
                  icon: Utensils,
                  title: 'Warmth Without Pretense',
                  desc: 'Whether celebrating an anniversary in the Rosewood Alcove, customizing Jain dietary courses, or unsealing a hot delivery box at home, every meal carries the same steward care.',
                },
              ].map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div key={pillar.num} className="py-7 flex items-start gap-5">
                    <span className="font-mono text-xs font-semibold text-[#B4532A] tabular-nums pt-1">
                      {pillar.num}.
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="font-luxury text-2xl text-[#2B1710] flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-[#B4532A] shrink-0" />
                        <span>{pillar.title}</span>
                      </h3>
                      <p className="text-sm leading-relaxed text-[#44261B]">{pillar.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. CULINARY LEADERSHIP VOICE & INVITATION */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="grid items-stretch gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 grid gap-6 sm:grid-cols-2">
              {[
                {
                  name: 'Chef Arjun Kapoor',
                  role: 'Executive Chef · Culinary Hearth',
                  quote:
                    '“You cannot fake a gentle charcoal smoke or a 24-hour lentil simmer—time is our most sacred spice.”',
                  image: '/src/assets/images/chef_arjun_kapoor_portrait_1797187276535.jpg',
                },
                {
                  name: 'Chef Meera Desai',
                  role: 'Head of Global Craft & Patisserie',
                  quote:
                    '“Whether folding French dark couverture or saffron rasmalai milk, balance lets the ingredients sing.”',
                  image: '/src/assets/images/chef_meera_desai_portrait_1797187277150.jpg',
                },
              ].map((leader) => (
                <article
                  key={leader.name}
                  className="overflow-hidden rounded-[24px] border border-[#2B1710]/12 bg-[#FAF5ED] flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#17110E]">
                    <FoodImage
                      src={leader.image}
                      alt={leader.name}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <p className="font-luxury text-base italic leading-relaxed text-[#2B1710]">
                      {leader.quote}
                    </p>
                    <div className="border-t border-[#2B1710]/10 pt-3">
                      <div className="text-sm font-semibold text-[#2B1710]">{leader.name}</div>
                      <div className="text-xs text-[#B4532A]">{leader.role}</div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="lg:col-span-5 rounded-[28px] bg-[#17110E] p-8 sm:p-10 text-[#F6EFE4] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  Join Us This Evening
                </p>
                <h2 className="font-luxury text-3xl text-balance leading-tight">
                  Experience the Hearth in Person
                </h2>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/78">
                  Book your table in our Main Brass Salon, Candlelit Hearth Counter, or Rooftop
                  Jasmine Terrace—or explore tonight’s seasonal dishes online.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/reservations')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#E6B15C] px-6 py-3.5 text-xs font-semibold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer"
                >
                  <CalendarDays className="h-4 w-4" />
                  <span>Reserve a Table</span>
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/experience')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/20 px-4 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer"
                  >
                    <span>Dining Experience</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/menu')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/20 px-4 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer"
                  >
                    <span>Full Menu</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}

const CHEF_FALLBACKS: EleganceChef[] = [
  {
    id: 'chef_arjun',
    name: 'Chef Arjun Kapoor',
    role: 'Executive Culinary Director',
    experience: '19 Years · Delhi, Mumbai & Milan',
    specialty: 'Coal-Fired Tandoor, Awadhi Dum Pukht & Modern Indian Craft',
    bio: 'Trained under heritage khansamas and European hearth masters, Chef Arjun oversees spice roasting, overnight dal reductions, and ÉLÉGANCE’s seasonal tasting plates.',
    signatureDish: 'Royal Saffron Dum Biryani & 18-Hour Dal Makhani',
    imageUrl: '/src/assets/images/chef_arjun_kapoor_portrait_1797187276535.jpg',
  },
  {
    id: 'chef_meera',
    name: 'Chef Meera Desai',
    role: 'Head of Pastry & Artisanal Mithai',
    experience: '14 Years · Paris & Bengaluru',
    specialty: 'Contemporary Indian Desserts, Single-Origin Chocolate & Botanical Infusions',
    bio: 'Chef Meera pairs Kashmiri saffron, wild cardamom, and Madagascar vanilla with French patisserie precision to craft balanced, warm-to-chilled finishes.',
    signatureDish: 'Molten Belgian Chocolate Fondant & Pistachio Saffron Rasmalai',
    imageUrl: '/src/assets/images/chef_meera_desai_portrait_1797187277150.jpg',
  },
  {
    id: 'chef_vikram',
    name: 'Chef Vikramaditya Nair',
    role: 'World Grill & Wok Chef',
    experience: '16 Years · Singapore, Naples & Mumbai',
    specialty: 'Neapolitan Wood-Fired Sourdough, High-Flame Wok & Charred Tacos',
    bio: 'Bridging blazing cast-iron woks, 72-hour sourdough fermentation, and heirloom masa, Chef Vikram shapes the vibrant global flavours of ÉLÉGANCE.',
    signatureDish: 'Neapolitan Margherita Pizza & Wok-Tossed Hakka Noodles',
    imageUrl: '/src/assets/images/chef_vikram_nair_portrait_1797605412418.jpg',
  },
];

const CHEF_QUOTES: Record<string, { quote: string; menuQuery: string; station: string }> = {
  chef_arjun: {
    quote:
      '“Slow heat remembers everything. Whether sealing a copper biryani handi or tempering overnight black lentils, restraint creates depth.”',
    menuQuery: 'Indian',
    station: 'Charcoal Tandoor & Copper Handi Pass',
  },
  chef_meera: {
    quote:
      '“A memorable finale balances temperature and fragrance—warm molten single-origin ganache set beside chilled saffron-steeped milk.”',
    menuQuery: 'Desserts',
    station: 'Patisserie & Mithai Atelier',
  },
  chef_vikram: {
    quote:
      '“Wood-blistered dough, screaming-hot carbon steel woks, and stone-pressed corn share one secret: live fire and exact timing.”',
    menuQuery: 'Italian',
    station: '430°C Wood Deck Oven & High-Flame Wok',
  },
};

export function ChefsPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [chefs, setChefs] = useState<EleganceChef[]>(CHEF_FALLBACKS);
  const [selectedChefId, setSelectedChefId] = useState<string>('chef_arjun');

  useEffect(() => {
    apiRequest<{ chefs: EleganceChef[] }>('/api/menu')
      .then((res) => {
        if (res.chefs && res.chefs.length > 0) {
          setChefs(res.chefs);
        }
      })
      .catch(() => {});
  }, []);

  const activeChef = chefs.find((c) => c.id === selectedChefId) || chefs[0];
  const activeMeta = CHEF_QUOTES[activeChef?.id || 'chef_arjun'] || {
    quote: '“Every spice, reduction, and plating gesture begins before sunrise.”',
    menuQuery: 'Indian',
    station: activeChef?.specialty || 'Open Hearth Kitchen',
  };

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/chefs" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. CULINARY LEADERSHIP HERO */}
        <section className="relative overflow-hidden bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32 lg:pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-end gap-10 lg:grid-cols-12">
              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="lg:col-span-7 space-y-5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  Culinary Leadership · ÉLÉGANCE Mumbai
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[56px]">
                  Meet Our{' '}
                  <span className="italic font-normal text-[#E6B15C]">Master Chefs</span>
                </h1>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/80 sm:text-base max-w-2xl">
                  Decades of discipline across regional Indian charcoal hearths, Parisian patisserie
                  ateliers, Neapolitan sourdough ovens, and blazing Southeast Asian woks.
                </p>
              </motion.div>

              <div className="lg:col-span-5 flex flex-wrap gap-3 lg:justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('/reservations')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
                  <span>Book Hearth Counter Seat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/menu')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E6B15C]/40 bg-[#2B1710]/65 px-6 py-3.5 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] hover:text-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Explore Menu</span>
                </button>
              </div>
            </div>

            {/* 4-Column Brigade Stats Strip */}
            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-[#E6B15C]/20 pt-8 md:grid-cols-4">
              {[
                { metric: '49+ yrs', label: 'Combined Culinary Mastery' },
                { metric: '7', label: 'Specialized Kitchen Stations' },
                { metric: '6:00 AM', label: 'Daily Spice & Stock Start' },
                { metric: '12 Seats', label: 'Chef’s Hearth Counter' },
              ].map((stat) => (
                <div key={stat.label} className="space-y-1">
                  <div className="font-luxury text-2xl sm:text-3xl text-[#E6B15C] tabular-nums">
                    {stat.metric}
                  </div>
                  <div className="text-xs text-[#F6EFE4]/72">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE MASTER CHEF DOSSIER SPOTLIGHT */}
        {activeChef && (
          <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                  Culinary Director Spotlight
                </p>
                <h2 className="font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                  Inside Each Chef’s Station
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Select master chef spotlight"
                className="flex flex-wrap gap-1.5 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-1.5"
              >
                {chefs.map((chef) => {
                  const active = chef.id === activeChef.id;
                  return (
                    <button
                      key={chef.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedChefId(chef.id)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2B1710] text-[#E6B15C]'
                          : 'text-[#6B4E42] hover:text-[#2B1710]'
                      }`}
                    >
                      {chef.name.replace('Chef ', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeChef.id}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="mt-8 grid items-stretch gap-8 rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-5 sm:p-8 lg:grid-cols-12"
              >
                <div className="lg:col-span-5 overflow-hidden rounded-2xl bg-[#17110E]">
                  <div className="aspect-[3/4] max-h-[460px] w-full">
                    <FoodImage
                      src={activeChef.imageUrl}
                      alt={activeChef.name}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>

                <div className="lg:col-span-7 flex flex-col justify-between space-y-6 py-2">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B4E42]">
                      <span className="font-semibold text-[#B4532A]">{activeChef.role}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeChef.experience}</span>
                    </div>

                    <h3 className="font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                      {activeChef.name}
                    </h3>

                    <p className="font-luxury text-lg italic leading-relaxed text-[#44261B] sm:text-xl">
                      {activeMeta.quote}
                    </p>

                    <p className="text-sm leading-relaxed text-[#6B4E42] sm:text-base">
                      {activeChef.bio}
                    </p>
                  </div>

                  <div className="space-y-5 border-t border-[#2B1710]/10 pt-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] font-medium text-[#8A6D5E]">
                          Primary Kitchen Domain
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[#2B1710]">
                          {activeMeta.station}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-[#8A6D5E]">
                          Signature Creations
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[#B4532A]">
                          {activeChef.signatureDish}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(`/menu?cuisine=${encodeURIComponent(activeMeta.menuQuery)}`)
                        }
                        className="inline-flex items-center gap-2 rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Explore Chef’s Dishes</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/reservations')}
                        className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Reserve Near Hearth</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </section>
        )}

        {/* 3. COMPLETE CULINARY LEADERSHIP ROSTER */}
        <section className="border-y border-[#2B1710]/10 bg-[#EFE5D5] px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                The Brigade Directors
              </p>
              <h2 className="font-luxury text-3xl text-[#2B1710] sm:text-4xl">
                Three Kitchens Under Shared Mastery
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {chefs.map((chef) => {
                const isSelected = chef.id === activeChef?.id;
                const meta = CHEF_QUOTES[chef.id];
                return (
                  <article
                    key={chef.id}
                    className={`overflow-hidden rounded-[24px] border bg-[#FAF5ED] flex flex-col justify-between transition-colors ${
                      isSelected ? 'border-[#B4532A]' : 'border-[#2B1710]/12'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedChefId(chef.id)}
                        className="group relative block aspect-[3/4] w-full overflow-hidden bg-[#17110E] text-left cursor-pointer"
                      >
                        <FoodImage
                          src={chef.imageUrl}
                          alt={chef.name}
                          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E]/85 via-transparent to-transparent"
                        />
                        <div className="absolute bottom-4 left-5 right-5 text-[#F6EFE4]">
                          <div className="text-[11px] font-medium text-[#E6B15C]">
                            {chef.role}
                          </div>
                          <h3 className="font-luxury text-2xl mt-0.5">{chef.name}</h3>
                        </div>
                      </button>

                      <div className="p-6 space-y-3">
                        <div className="flex items-center gap-2 text-xs text-[#6B4E42]">
                          <Award className="h-3.5 w-3.5 shrink-0 text-[#B4532A]" />
                          <span>{chef.experience}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#44261B] sm:text-sm">
                          {chef.bio}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-[#2B1710]/10 bg-[#F6EFE4] px-6 py-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[#8A6D5E]">Signature Dish</div>
                        <div className="text-xs font-semibold text-[#B4532A] mt-0.5 truncate">
                          {chef.signatureDish}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(
                            `/menu?cuisine=${encodeURIComponent(meta?.menuQuery || 'Indian')}`
                          )
                        }
                        aria-label={`View ${chef.name}'s dishes in menu`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2B1710]/15 bg-white text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. DAILY KITCHEN CADENCE & INVITATION */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-[28px] bg-[#17110E] p-8 sm:p-10 text-[#F6EFE4] grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                Daily Kitchen Rhythm
              </p>
              <h2 className="font-luxury text-3xl text-balance leading-tight">
                Dine at the Hearth Counter
              </h2>
              <p className="text-sm leading-relaxed text-[#F6EFE4]/78">
                Reserve seats beside our open copper pass to watch Executive Chef Arjun and the
                brigade plate multi-course tastings directly from charcoal fire.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/reservations')}
                className="inline-flex items-center gap-2 rounded-full bg-[#E6B15C] px-6 py-3 text-xs font-semibold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ChefHat className="h-4 w-4" />
                <span>Reserve Hearth Counter</span>
              </button>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/10 border-y border-white/10">
              {[
                {
                  time: '06:00 AM',
                  title: 'Stone Spice Milling & 72-Hour Dough Proofing',
                  desc: 'Dry whole spices roasted in heavy cast iron alongside fermented Neapolitan dough prep.',
                },
                {
                  time: '11:30 AM',
                  title: 'Hardwood Charcoal Ignition & Handi Sealing',
                  desc: 'Tandoor clay walls tempered with babul wood while copper biryani handis begin slow dum cooking.',
                },
                {
                  time: '07:30 PM',
                  title: 'Evening Candlelit Tasting & Tableside Finishing',
                  desc: 'Live tableside saffron pours, blazing wok sears, and warm molten ganache plated to order.',
                },
              ].map((cadence) => (
                <div
                  key={cadence.time}
                  className="py-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6"
                >
                  <span className="font-mono text-xs font-semibold text-[#E6B15C] tabular-nums shrink-0 w-24">
                    {cadence.time}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#F6EFE4]">{cadence.title}</h3>
                    <p className="text-xs text-[#F6EFE4]/70 mt-0.5">{cadence.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}

export function OffersPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const { setCouponCode, setCartOpen } = useCart();
  const [offers, setOffers] = useState<EleganceOffer[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ offers: EleganceOffer[] }>('/api/menu')
      .then((res) => setOffers(res.offers || []))
      .catch(() => setOffers([]));
  }, []);

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/offers" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Privileges &amp; Dining Combos
            </p>
            <h1 className="mt-2 font-editorial text-4xl text-[#2B1710] sm:text-5xl">
              Exclusive Restaurant Offers
            </h1>
            <p className="mt-3 text-sm text-[#2B1710]/75 sm:text-base">
              Apply seasonal coupon codes directly to your cart or enjoy curated family tasting combinations.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {offers.map((off) => (
              <div
                key={off.id}
                className="soft-card rounded-3xl border border-[#2B1710]/12 bg-[#FAF5ED] p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A]/12 px-3 py-1 text-xs font-semibold text-[#B4532A]">
                    <Tag className="h-3.5 w-3.5" /> Active Coupon
                  </span>
                  <h2 className="mt-4 font-editorial text-2xl text-[#2B1710]">
                    {off.discount_type === 'PERCENT'
                      ? `${off.discount_value}% Off Your Order`
                      : `${formatInr(off.discount_value)} Flat Savings`}
                  </h2>
                  <p className="mt-2 text-xs text-[#2B1710]/70">
                    Minimum order {formatInr(off.min_order_paise)}
                    {off.max_discount_paise ? ` · Up to ${formatInr(off.max_discount_paise)} off` : ''}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#2B1710]/10 pt-4">
                  <span className="font-mono text-sm font-bold text-[#E6B15C] bg-[#2B1710] px-3.5 py-1.5 rounded-xl">
                    {off.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCouponCode(off.code);
                      setCopied(off.code);
                      setCartOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copied === off.code ? 'Applied' : 'Use Code'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 rounded-3xl bg-[#2B1710] p-8 text-[#F6EFE4] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E6B15C]">
                <Sparkles className="h-4 w-4" /> Chef&apos;s Family Tasting Menu
              </div>
              <h3 className="mt-2 font-editorial text-2xl sm:text-3xl">
                Ready to Order Your Feast?
              </h3>
              <p className="mt-1 text-xs text-[#F6EFE4]/75 sm:text-sm">
                Complimentary doorstep delivery on all orders above ₹799.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/menu')}
              className="inline-flex items-center gap-2 rounded-full bg-[#E6B15C] px-6 py-3 text-xs font-bold text-[#2B1710] cursor-pointer"
            >
              <span>Order From Menu</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}

const REVIEW_DISH_SUGGESTIONS = [
  'Royal Saffron Dum Biryani',
  '18-Hour Ember Dal Makhani',
  'Neapolitan Margherita Pizza',
  'Smoky Tandoori Paneer Tikka',
  'Molten Belgian Chocolate Lava',
];

const RATING_LABELS: Record<number, string> = {
  5: '5 / 5 · Extraordinary Evening',
  4: '4 / 5 · Memorable Experience',
  3: '3 / 5 · Pleasant Dining',
  2: '2 / 5 · Room for Refinement',
  1: '1 / 5 · Needs Attention',
};

export function ReviewsPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [reviews, setReviews] = useState<EleganceReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState<'all' | '5' | '4plus'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [name, setName] = useState(user?.full_name || '');
  const [dishName, setDishName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    apiRequest<{ reviews: EleganceReview[] }>('/api/menu')
      .then((res) => setReviews(res.reviews || []))
      .catch(() => setReviews([]))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiRequest<{ review: EleganceReview }>('/api/reviews', {
        method: 'POST',
        body: { reviewerName: name, dishName, rating, comment },
      });
      setReviews((prev) => [res.review, ...prev]);
      setDishName('');
      setComment('');
      setStatusMsg('Thank you! Your guest reflection has been published.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to post review.');
    } finally {
      setSubmitting(false);
    }
  }

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
      : '4.9';
  const fiveStarCount = reviews.filter((r) => Number(r.rating) === 5).length;

  const filteredReviews = reviews.filter((rev) => {
    if (ratingFilter === '5' && Number(rev.rating) !== 5) return false;
    if (ratingFilter === '4plus' && Number(rev.rating) < 4) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        (rev.reviewer_name || '').toLowerCase().includes(q) ||
        (rev.dish_name || '').toLowerCase().includes(q) ||
        (rev.comment || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/reviews" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. ESPRESSO REVIEWS HERO */}
        <section className="relative overflow-hidden bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-end gap-8 lg:grid-cols-12">
              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="lg:col-span-7 space-y-4"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  Dining Feedback · Bandra Kurla Complex
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[54px]">
                  Reflections From Our{' '}
                  <span className="italic font-normal text-[#E6B15C]">Candlelit</span> Tables
                </h1>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/78 sm:text-base max-w-xl">
                  Unfiltered notes from anniversary dinners, chef-counter tastings, and evenings
                  shared across our seven culinary traditions.
                </p>
              </motion.div>

              <div className="lg:col-span-5 grid grid-cols-3 gap-4 border-t border-[#E6B15C]/20 pt-6 lg:border-t-0 lg:pt-0">
                <div className="rounded-2xl border border-[#E6B15C]/25 bg-[#1B1410] p-4">
                  <div className="font-luxury text-3xl text-[#E6B15C] tabular-nums">
                    {averageRating}
                  </div>
                  <div className="text-[11px] text-[#F6EFE4]/70 mt-1">Average Rating</div>
                </div>
                <div className="rounded-2xl border border-[#E6B15C]/25 bg-[#1B1410] p-4">
                  <div className="font-luxury text-3xl text-[#F6EFE4] tabular-nums">
                    {reviews.length}
                  </div>
                  <div className="text-[11px] text-[#F6EFE4]/70 mt-1">Guest Reflections</div>
                </div>
                <div className="rounded-2xl border border-[#E6B15C]/25 bg-[#1B1410] p-4">
                  <div className="font-luxury text-3xl text-[#E6B15C] tabular-nums">
                    {fiveStarCount}
                  </div>
                  <div className="text-[11px] text-[#F6EFE4]/70 mt-1">5-Star Evenings</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. FILTERED GUEST REFLECTIONS & SUBMISSION DESK */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 space-y-6">
              {/* Filter & Search Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                  role="tablist"
                  aria-label="Filter reviews by rating"
                  className="inline-flex flex-wrap gap-1 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-1"
                >
                  {[
                    { id: 'all', label: 'All Reviews' },
                    { id: '5', label: '5 Stars Only' },
                    { id: '4plus', label: '4+ Stars' },
                  ].map((tab) => {
                    const active = ratingFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRatingFilter(tab.id as 'all' | '5' | '4plus')}
                        className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#2B1710] text-[#E6B15C]'
                            : 'text-[#6B4E42] hover:text-[#2B1710]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by dish or guest..."
                  aria-label="Search guest reviews"
                  className="rounded-2xl border border-[#2B1710]/15 bg-[#FAF5ED] px-4 py-2 text-xs text-[#2B1710] placeholder:text-[#8A6D5E] focus:border-[#B4532A] focus:outline-none sm:w-56"
                />
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-36 animate-pulse rounded-[24px] border border-[#2B1710]/10 bg-[#FAF5ED]"
                    />
                  ))}
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="rounded-[24px] border border-[#2B1710]/12 bg-[#FAF5ED] p-8 text-center space-y-2">
                  <p className="font-luxury text-xl text-[#2B1710]">No matching reflections yet</p>
                  <p className="text-xs text-[#6B4E42]">
                    Try clearing your filter or be the first guest to review this dish.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredReviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-[24px] border border-[#2B1710]/12 bg-[#FAF5ED] p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-luxury text-xl text-[#2B1710]">
                            {rev.reviewer_name || 'Guest Diner'}
                          </h2>
                          <div className="flex items-center gap-2 text-xs text-[#6B4E42] mt-0.5">
                            <span className="font-semibold text-[#B4532A]">
                              {rev.dish_name || 'Evening Dining'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Verified Table Reflection</span>
                          </div>
                        </div>
                        <div
                          className="flex items-center gap-0.5 text-[#C6A15B]"
                          aria-label={`${rev.rating} out of 5 stars`}
                        >
                          {Array.from({ length: rev.rating }).map((_, idx) => (
                            <Star key={idx} className="h-4 w-4 fill-[#E6B15C] text-[#E6B15C]" />
                          ))}
                        </div>
                      </div>

                      <p className="font-luxury text-base leading-relaxed text-[#2B1710]/88 sm:text-lg">
                        “{rev.comment}”
                      </p>

                      {rev.dish_name && (
                        <div className="flex items-center justify-between border-t border-[#2B1710]/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(`/menu?q=${encodeURIComponent(rev.dish_name || '')}`)
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer"
                          >
                            <span>View {rev.dish_name} on Menu</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      {rev.reply_text && (
                        <div className="rounded-2xl border border-[#B4532A]/20 bg-[#F6EFE4] p-4 text-xs leading-relaxed text-[#44261B]">
                          <strong className="text-[#B4532A]">ÉLÉGANCE Hospitality Team: </strong>
                          {rev.reply_text}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Sticky Feedback Submission Card */}
            <div className="lg:col-span-5">
              <form
                onSubmit={handleSubmit}
                className="sticky top-28 rounded-[28px] border border-[#2B1710]/14 bg-[#FAF5ED] p-6 sm:p-8 space-y-5 shadow-[0_18px_42px_rgba(43,23,16,0.06)]"
              >
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                    Guestbook Entry
                  </p>
                  <h2 className="font-luxury text-2xl sm:text-3xl text-[#2B1710]">
                    Share Your Experience
                  </h2>
                  <p className="text-xs text-[#6B4E42]">
                    Your note helps our kitchen and future guests discover standout plates.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your Full Name"
                      className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                      Favourite Dish Ordered
                    </label>
                    <input
                      type="text"
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="e.g., Royal Saffron Dum Biryani"
                      className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {REVIEW_DISH_SUGGESTIONS.slice(0, 3).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDishName(d)}
                          className="rounded-lg border border-[#2B1710]/12 bg-[#F6EFE4] px-2.5 py-1 text-[11px] font-medium text-[#6B4E42] hover:border-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer"
                        >
                          + {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[#2B1710]/80">Your Rating</span>
                    <span className="text-[11px] font-medium text-[#B4532A] tabular-nums">
                      {RATING_LABELS[rating]}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} stars`}
                        onClick={() => setRating(star)}
                        className="cursor-pointer rounded-xl border border-[#2B1710]/10 bg-[#F6EFE4] p-2 hover:border-[#E6B15C] transition-colors"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= rating
                              ? 'fill-[#E6B15C] text-[#E6B15C]'
                              : 'text-[#2B1710]/25'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2B1710]/80 mb-1">
                    Your Evening Note *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Tell us about the flavours, candlelit ambiance, and service..."
                    className="w-full rounded-2xl border border-[#2B1710]/16 bg-[#F6EFE4] px-4 py-3 text-sm text-[#2B1710] focus:border-[#B4532A] focus:outline-none"
                  />
                </div>

                {statusMsg && (
                  <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                    {statusMsg}
                  </p>
                )}
                {errorMsg && (
                  <p className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-[#B4532A] py-3.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish Guest Review'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}

export function ContactPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [name, setName] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setSuccess('');
    setError('');
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: {
          name,
          email,
          restaurantName: 'ÉLÉGANCE Guest Inquiry',
          branchCount: '1',
          planInterest: phone ? `Phone: ${phone}` : undefined,
          message,
        },
      });
      setSuccess(res.message);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] flex flex-col">
      <EleganceHeader currentPath="/contact" user={user} onNavigate={onNavigate} />

      <main className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
                Visit or Reach Out
              </p>
              <h1 className="mt-2 font-editorial text-4xl text-[#2B1710] sm:text-5xl">
                Contact ÉLÉGANCE
              </h1>
              <p className="mt-3 text-sm text-[#2B1710]/75 sm:text-base">
                For private events, chef&apos;s tasting tables, dietary planning, or hospitality inquiries.
              </p>
            </div>

            <div className="soft-card rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-6 space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-[#B4532A] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Address</div>
                  <div className="text-xs text-[#2B1710]/75">
                    Level 2, Bandra Kurla Complex, Mumbai 400051
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-[#B4532A] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Opening Hours</div>
                  <div className="text-xs text-[#2B1710]/75">
                    Mon–Thu: 12:00 PM – 11:00 PM · Fri–Sun: 12:00 PM – 12:00 AM
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="h-5 w-5 text-[#B4532A] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Concierge Desk &amp; WhatsApp</div>
                  <div className="text-xs text-[#2B1710]/75">+91 22 4000 1122 · +91 98200 11223</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-[#B4532A] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sm">Email</div>
                  <div className="text-xs text-[#2B1710]/75">concierge@elegancerestaurant.in</div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-2.5">
                <a
                  href="https://wa.me/919820011223"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>WhatsApp Concierge</span>
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/reservations')}
                  className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer"
                >
                  Book a Table
                </button>
              </div>
            </div>

            {/* Map Location Card */}
            <div
              id="location"
              className="overflow-hidden rounded-3xl border border-[#2B1710]/12 bg-[#2B1710] text-[#F6EFE4] p-6"
            >
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                BKC Dining District
              </div>
              <div className="mt-1 font-editorial text-xl">
                Valet Parking &amp; Ground Courtyard Entrance
              </div>
              <p className="mt-1 text-xs text-[#F6EFE4]/75">
                Located opposite Jio World Plaza promenade, Bandra East. Complimentary valet every evening.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <form
              onSubmit={handleContactSubmit}
              className="soft-card rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-6 sm:p-9 space-y-4"
            >
              <h2 className="font-editorial text-2xl text-[#2B1710]">Send Us a Message</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  className="rounded-2xl border border-[#2B1710]/18 bg-[#F6EFE4] px-4 py-3 text-sm focus:border-[#B4532A] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="rounded-2xl border border-[#2B1710]/18 bg-[#F6EFE4] px-4 py-3 text-sm focus:border-[#B4532A] focus:outline-none"
                />
              </div>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile Number (Optional)"
                className="w-full rounded-2xl border border-[#2B1710]/18 bg-[#F6EFE4] px-4 py-3 text-sm focus:border-[#B4532A] focus:outline-none"
              />
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your inquiry, event dates, or dietary preferences..."
                className="w-full rounded-2xl border border-[#2B1710]/18 bg-[#F6EFE4] px-4 py-3 text-sm focus:border-[#B4532A] focus:outline-none"
              />
              {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
              {success && <p className="text-xs font-semibold text-emerald-800">{success}</p>}
              <button
                type="submit"
                disabled={sending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#B4532A] py-3.5 text-sm font-semibold text-[#F6EFE4] hover:bg-[#933F1D] cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{sending ? 'Sending...' : 'Send Inquiry'}</span>
              </button>
            </form>
          </div>
        </div>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
