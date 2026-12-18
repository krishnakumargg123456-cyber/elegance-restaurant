import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Building2,
  CalendarDays,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  Flame,
  HelpCircle,
  Images,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
  Utensils,
  Wine,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { FoodImage } from '../components/FoodImage';
import type { UserProfile } from '../types/sanju';

interface KitchenTradition {
  num: string;
  key: string;
  title: string;
  origin: string;
  subtitle: string;
  technique: string;
  signaturePairing: string;
  image: string;
}

const CUISINES: KitchenTradition[] = [
  {
    num: '01',
    key: 'Indian',
    title: 'Indian Heritage',
    origin: 'Awadh · Old Delhi · Malabar',
    subtitle: 'Slow charcoal tandoors, hand-ground spices & saffron biryanis',
    technique:
      'Aged basmati sealed in dough-lidded copper handis alongside meats and paneer rested 18 hours in whole Kashmiri chili and hung curd.',
    signaturePairing: 'Smoky Tandoori Paneer Tikka & Handi Dum Biryani',
    image: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
  },
  {
    num: '02',
    key: 'Italian',
    title: 'Italian Hearth',
    origin: 'Naples · Emilia-Romagna',
    subtitle: '72-hour fermented sourdoughs & wood-fired artisan pastas',
    technique:
      'Stone-milled tipo-00 dough blistered at 430°C inside our wood deck oven and hand-rolled ribbons finished tableside with 24-month Parmigiano.',
    signaturePairing: 'Neapolitan Margherita & Parmesan Fettuccine Alfredo',
    image: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
  },
  {
    num: '03',
    key: 'Chinese',
    title: 'Asian Wok',
    origin: 'Sichuan · Canton',
    subtitle: 'High-flame Sichuan wok aromatics & handmade dim sum',
    technique:
      'Seasoned carbon-steel woks fired over roaring jet burners for crisp wok-hei sear paired with hand-pleated bamboo-steamed dumplings.',
    signaturePairing: 'Crispy Chili Hakka Noodles & Hand-Pleated Dim Sum',
    image: '/src/assets/images/dish_hakka_noodles_manchurian_1797187275446.jpg',
  },
  {
    num: '04',
    key: 'Continental',
    title: 'Continental',
    origin: 'Modern European Grill',
    subtitle: 'Herb-crusted pan-seared fillets, truffle risottos & jus',
    technique:
      'Cast-iron basted fillets and Arborio rice folded slowly with wild chanterelles, browned butter, and warm saffron beurre blanc.',
    signaturePairing: 'Herb-Crusted Salmon & Wild Mushroom Risotto',
    image: '/src/assets/images/experience_continental_grill_1797605095682.jpg',
  },
  {
    num: '05',
    key: 'Mexican',
    title: 'Mexican',
    origin: 'Oaxaca · Puebla',
    subtitle: 'Charred heirloom corn tacos & slow-braised salsas',
    technique:
      'Stone-nixtamalized masa tortillas pressed daily and topped with smoky chipotle reductions, roasted tomatillo salsa verde, and lime crema.',
    signaturePairing: 'Charred Corn Tacos & Avocado Lime Crema',
    image: '/src/assets/images/dish_artisan_tacos_mexican_1797187276363.jpg',
  },
  {
    num: '06',
    key: 'Desserts',
    title: 'Desserts',
    origin: 'Patisserie & Mithai Atelier',
    subtitle: 'Warm Belgian chocolate fondant & pistachio saffron rasmalai',
    technique:
      '70% single-origin dark couverture baked to order next to cardamom-steeped milk reductions garnished with roasted Iranian pistachios.',
    signaturePairing: 'Molten Belgian Chocolate Lava & Saffron Rasmalai',
    image: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
  },
  {
    num: '07',
    key: 'Beverages',
    title: 'Botanical Bar',
    origin: 'Zero-Proof Apothecary',
    subtitle: 'Cold-brew yuzu tonics & house-infused saffron spritzers',
    technique:
      'Vacuum-distilled floral hydrosols, crushed Kashmiri saffron syrups, and smoked cinnamon mist crafted without artificial essences.',
    signaturePairing: 'Saffron Rose Spritz & Smoked Yuzu Botanical',
    image: '/src/assets/images/dish_saffron_mocktail_beverage_1797187276743.jpg',
  },
];

interface DiningSalon {
  id: string;
  name: string;
  capacity: string;
  setting: string;
  headline: string;
  description: string;
  highlights: string[];
  image: string;
  alt: string;
}

const DINING_SALONS: DiningSalon[] = [
  {
    id: 'rosewood',
    name: 'Rosewood Private Alcove',
    capacity: '8 – 24 Guests',
    setting: 'Sound-Insulated Private Salon',
    headline: 'Velvet drapery, custom brass tableware & dedicated floor stewards',
    description:
      'Designed for milestone family celebrations, engagement dinners, and executive board evenings requiring complete conversational privacy with bespoke printed menus.',
    highlights: [
      'Custom printed heirloom menus',
      'Dedicated sommelier mocktail pairing',
      'Private acoustic curtain enclosure',
    ],
    image: '/src/assets/images/auth_private_salon_1797519719742.jpg',
    alt: 'Rosewood Private Alcove candlelit dining room',
  },
  {
    id: 'hearth',
    name: 'Candlelit Hearth Table',
    capacity: '2 – 12 Guests',
    setting: 'Chef Counter & Open Ember View',
    headline: 'Front-row seating beside the glowing copper tandoor & finishing pass',
    description:
      'Experience the sensory theatre of whole spices blooming in browned ghee, handi biryanis unsealed tableside, and direct dialogue with Executive Chef Arjun’s brigade.',
    highlights: [
      'Direct sightline to copper tandoors',
      'Course-by-course chef introductions',
      'Available for 5-course weekend tastings',
    ],
    image: '/src/assets/images/auth_tandoor_craft_1797519723500.jpg',
    alt: 'Glowing open copper hearth and chef craft station',
  },
  {
    id: 'main-salon',
    name: 'Main Brass Salon',
    capacity: '2 – 8 Guests',
    setting: 'Carved Rosewood Colonnades',
    headline: 'Hand-carved arches, crisp ivory linens & amber sconce glow',
    description:
      'Our flagship evening dining room balances generous table spacing with muted evening acoustics—equally suited for intimate two-person dinners and warm family tables.',
    highlights: [
      'Generous table spacing for conversation',
      'Full 7-kitchen à la carte access',
      'Tableside garnish & saffron pours',
    ],
    image: '/src/assets/images/elegance_private_dining_interior_1797187275642.jpg',
    alt: 'Main candlelit dining salon at ÉLÉGANCE',
  },
  {
    id: 'terrace',
    name: 'Rooftop Jasmine Terrace',
    capacity: '2 – 6 Guests',
    setting: 'Open-Air Lantern Courtyard',
    headline: 'Fragrant jasmine planters beneath warm brass hanging lanterns',
    description:
      'Dine under open Mumbai twilight surrounded by terracotta planters, flickering glass hurricanes, and botanical spritzers mixed fresh at the terrace cart.',
    highlights: [
      'Twilight breeze & brass lantern ambiance',
      'Signature zero-proof botanical bar cart',
      'Ideal for anniversaries & proposals',
    ],
    image: '/src/assets/images/reservation_rooftop_terrace_1797520043977.jpg',
    alt: 'Rooftop Jasmine Terrace under evening lanterns',
  },
];

interface TastingCourse {
  course: string;
  classicTitle: string;
  classicDesc: string;
  vegTitle: string;
  vegDesc: string;
  pairing: string;
}

const TASTING_COURSES: TastingCourse[] = [
  {
    course: 'Course 01',
    classicTitle: 'Charred Corn & Avocado Crisp',
    classicDesc: 'Heirloom masa tostada, smoked paprika oil & lime micro-greens',
    vegTitle: 'Charred Corn & Avocado Crisp (Jain-Adaptable)',
    vegDesc: 'Heirloom masa tostada, roasted bell pepper crema & lime micro-greens',
    pairing: 'Botanical Yuzu Highball',
  },
  {
    course: 'Course 02',
    classicTitle: '24-Hour Tandoori Galouti & Mint Emulsion',
    classicDesc: 'Coal-smoked medallion seared in clarified butter on mini saffron paratha',
    vegTitle: 'Smoky Tandoori Paneer Tikka & Pistachio Chaat',
    vegDesc: 'Hung-curd marinated cottage cheese over warm charcoal & charred shallots',
    pairing: 'Smoked Cardamom Ginger Fizz',
  },
  {
    course: 'Course 03',
    classicTitle: 'Hand-Pleated Sichuan Wok Dumpling',
    classicDesc: 'Steamed broth-rich parcel tossed in toasted sesame & crispy chili oil',
    vegTitle: 'Truffled Edamame & Water Chestnut Dim Sum',
    vegDesc: 'Translucent crystal wrapper steamed in bamboo over ginger soy reduction',
    pairing: 'Jasmine White Tea Cold Infusion',
  },
  {
    course: 'Course 04',
    classicTitle: 'Awadhi Copper-Handi Dum Biryani or Herb Salmon',
    classicDesc: 'Sealed saffron basmati baked tableside alongside bone-broth or beurre blanc',
    vegTitle: 'Slow-Simmered Dal ÉLÉGANCE & Subz Dum Biryani',
    vegDesc: '24-hour black urad lentils finished with smoked ghee & fragrant saffron rice',
    pairing: 'Kashmiri Saffron Rose Spritz',
  },
  {
    course: 'Course 05',
    classicTitle: 'Warm Belgian Dark Fondant & Saffron Rasmalai',
    classicDesc: '70% single-origin ganache beside chilled cardamom cream poached dumplings',
    vegTitle: 'Warm Belgian Dark Fondant & Saffron Rasmalai',
    vegDesc: 'Eggless 70% single-origin ganache paired with chilled pistachio saffron milk',
    pairing: 'Single-Estate Nilgiri Espresso Tonic',
  },
];

const HOSPITALITY_FACTS = [
  { metric: '18 hrs', label: 'Slow Charcoal Ember Prep' },
  { metric: '7', label: 'Dedicated World Kitchens' },
  { metric: '8 – 24', label: 'Private Salon Seating' },
  { metric: '12 PM – 12 AM', label: 'Daily Valet & Dining Hours' },
];

export function ExperiencePage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [activeKitchenIdx, setActiveKitchenIdx] = useState(0);
  const [activeSalonId, setActiveSalonId] = useState(DINING_SALONS[0].id);
  const [tastingMode, setTastingMode] = useState<'classic' | 'veg'>('classic');
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({
    name: user?.full_name || '',
    phone: '',
    guests: '12',
    occasion: 'Private Celebration',
    notes: '',
  });
  const [inquiryError, setInquiryError] = useState('');

  const activeKitchen = CUISINES[activeKitchenIdx] || CUISINES[0];
  const activeSalon = DINING_SALONS.find((s) => s.id === activeSalonId) || DINING_SALONS[0];

  function handleInquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!inquiryForm.name.trim() || inquiryForm.phone.trim().length < 7) {
      setInquiryError('Please provide your name and a valid contact phone number.');
      return;
    }
    setInquiryError('');
    setInquirySubmitted(true);
  }

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] font-elegance-body flex flex-col">
      <EleganceHeader currentPath="/experience" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. CINEMATIC CANDLELIT HERO */}
        <section className="relative overflow-hidden bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32 lg:pb-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
            <div className="grid items-stretch gap-10 lg:grid-cols-12">
              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
                className="lg:col-span-6 flex flex-col justify-center space-y-6"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#E6B15C]">
                  Dining Experience · Bandra Kurla Complex
                </p>
                <h1 className="font-luxury text-4xl leading-[1.08] text-[#F6EFE4] text-balance sm:text-5xl xl:text-[56px]">
                  Our Restaurant,{' '}
                  <span className="italic font-normal text-[#E6B15C]">Candlelit</span> Evenings &amp; Private Salons
                </h1>
                <p className="text-base leading-relaxed text-[#F6EFE4]/80 max-w-xl">
                  Every evening at ÉLÉGANCE unfolds at a measured pace—warm brass lighting, fresh
                  stone-ground spice aromatics drifting from our open copper hearth, and seven
                  culinary traditions orchestrated around unhurried conversation.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('/reservations')}
                    className="inline-flex items-center gap-2.5 rounded-full bg-[#B4532A] px-7 py-3.5 text-xs font-semibold text-[#F6EFE4] shadow-[0_14px_30px_rgba(180,83,42,0.38)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer whitespace-nowrap"
                  >
                    <CalendarDays className="h-4 w-4 text-[#E6B15C]" />
                    <span>Reserve a Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/chefs')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E6B15C]/40 bg-[#2B1710]/60 px-6 py-3.5 text-xs font-semibold text-[#F6EFE4] transition-colors hover:border-[#E6B15C] hover:text-[#E6B15C] cursor-pointer whitespace-nowrap"
                  >
                    <ChefHat className="h-4 w-4 text-[#E6B15C]" />
                    <span>Meet Our Chefs</span>
                  </button>
                </div>
              </motion.div>

              <motion.div
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.65 }}
                className="lg:col-span-6 overflow-hidden rounded-[28px] border border-[#E6B15C]/25 bg-[#1C1410] shadow-[0_28px_60px_rgba(0,0,0,0.45)]"
              >
                <div className="aspect-[16/10] lg:aspect-auto lg:h-full min-h-[300px] w-full relative">
                  <FoodImage
                    src="/src/assets/images/experience_evening_salon_hero_1797605095878.jpg"
                    alt="Candlelit dining salon and glowing open copper hearth at ÉLÉGANCE"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#110D0A]/85 via-transparent to-transparent"
                  />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F6EFE4]/90">
                    <span className="font-luxury text-base text-[#E6B15C]">
                      The Evening Brass Salon &amp; Open Hearth
                    </span>
                    <span className="text-[11px] tracking-wide text-[#F6EFE4]/75">
                      Level 2 · BKC Promenade
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Full-Width Hospitality Facts Strip Below Hero Split */}
            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-[#E6B15C]/20 pt-8 md:grid-cols-4">
              {HOSPITALITY_FACTS.map((fact) => (
                <div key={fact.label} className="space-y-1">
                  <div className="font-luxury text-2xl sm:text-3xl text-[#E6B15C] tabular-nums">
                    {fact.metric}
                  </div>
                  <div className="text-xs text-[#F6EFE4]/72">{fact.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. INTERACTIVE SEVEN WORLD KITCHENS STAGE + GRID */}
        <section className="px-5 py-20 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-6xl space-y-12">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                  Seven World Kitchens
                </p>
                <h2 className="font-luxury text-3xl text-[#2B1710] text-balance sm:text-4xl">
                  Explore Every Culinary Tradition
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/menu')}
                className="inline-flex items-center gap-2 self-start text-xs font-semibold text-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Open Full Multi-Cuisine Menu</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Interactive Kitchen Spotlight + Editorial Selector */}
            <div className="grid items-stretch gap-8 rounded-[28px] border border-[#2B1710]/12 bg-[#FAF5ED] p-5 sm:p-8 lg:grid-cols-12">
              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="divide-y divide-[#2B1710]/10">
                  {CUISINES.map((cat, idx) => {
                    const isActive = idx === activeKitchenIdx;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setActiveKitchenIdx(idx)}
                        className={`group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors cursor-pointer ${
                          isActive ? 'text-[#B4532A]' : 'text-[#2B1710] hover:text-[#B4532A]'
                        }`}
                      >
                        <div className="flex items-baseline gap-3 min-w-0">
                          <span className="font-mono text-[11px] tabular-nums text-[#8A6D5E]">
                            {cat.num}.
                          </span>
                          <span className="font-luxury text-lg sm:text-xl truncate">
                            {cat.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6B4E42] whitespace-nowrap shrink-0">
                          {cat.origin.split('·')[0].trim()}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/gallery')}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#2B1710]/12 bg-[#F6EFE4] px-4 py-3.5 text-left hover:border-[#B4532A] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B1710] text-[#E6B15C]">
                      <Images className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#2B1710]">
                        Spaces &amp; Dishes Gallery
                      </div>
                      <div className="text-[11px] text-[#6B4E42]">
                        Browse evening salons &amp; hearth photography
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#B4532A]" />
                </button>
              </div>

              <div className="lg:col-span-7 flex flex-col justify-between gap-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeKitchen.key}
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col h-full justify-between gap-5"
                  >
                    <div className="relative overflow-hidden rounded-2xl bg-[#17110E] aspect-[16/10] w-full">
                      <FoodImage
                        src={activeKitchen.image}
                        alt={activeKitchen.title}
                        className="h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E]/88 via-[#17110E]/20 to-transparent"
                      />
                      <div className="absolute bottom-5 left-5 right-5 text-[#F6EFE4]">
                        <div className="text-xs text-[#E6B15C]">{activeKitchen.origin}</div>
                        <h3 className="font-luxury text-2xl sm:text-3xl mt-0.5">
                          {activeKitchen.title}
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <p className="text-sm leading-relaxed text-[#44261B] sm:text-base">
                        {activeKitchen.technique}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#2B1710]/10 pt-4">
                        <div className="text-xs text-[#6B4E42]">
                          Signature Highlight:{' '}
                          <span className="font-semibold text-[#2B1710]">
                            {activeKitchen.signaturePairing}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(`/menu?cuisine=${encodeURIComponent(activeKitchen.key)}`)
                          }
                          className="inline-flex items-center gap-2 rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>Explore {activeKitchen.title}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C]" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Quick-Jump Kitchen Cards Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CUISINES.map((cat, idx) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => onNavigate(`/menu?cuisine=${encodeURIComponent(cat.key)}`)}
                  onMouseEnter={() => setActiveKitchenIdx(idx)}
                  className="group relative overflow-hidden rounded-2xl border border-[#2B1710]/12 bg-[#17110E] text-left cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <FoodImage
                      src={cat.image}
                      alt={cat.title}
                      className="h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E]/95 via-[#17110E]/35 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-[#F6EFE4]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-luxury text-lg">{cat.title}</h3>
                      <ArrowUpRight className="h-4 w-4 text-[#E6B15C]" />
                    </div>
                    <p className="mt-1 text-xs text-[#F6EFE4]/75 line-clamp-1">{cat.subtitle}</p>
                  </div>
                </button>
              ))}

              <button
                type="button"
                onClick={() => onNavigate('/gallery')}
                className="flex flex-col justify-between rounded-2xl border border-[#2B1710]/14 bg-[#FAF5ED] p-5 text-left hover:border-[#B4532A] transition-colors cursor-pointer"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B1710] text-[#E6B15C]">
                  <Images className="h-5 w-5" />
                </span>
                <div className="mt-8 space-y-1">
                  <div className="text-xs font-medium text-[#B4532A]">Visual Gallery</div>
                  <h3 className="font-luxury text-2xl text-[#2B1710]">Spaces &amp; Dishes</h3>
                  <p className="text-xs text-[#6B4E42]">
                    Browse evening salons, kitchen embers &amp; plates.
                  </p>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE PRIVATE DINING SALONS & SPACES */}
        <section
          id="private-dining"
          className="border-y border-[#2B1710]/10 bg-[#FAF5ED] px-5 py-20 sm:px-8 lg:px-10"
        >
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                  <Building2 className="h-4 w-4" />
                  <span>Private Dining Salons</span>
                </p>
                <h2 className="font-luxury text-3xl text-[#2B1710] text-balance sm:text-4xl">
                  Four Distinct Atmospheres for Every Evening
                </h2>
              </div>

              {/* Functional Salon Switcher Control */}
              <div
                role="tablist"
                aria-label="Dining salon atmospheres"
                className="flex flex-wrap gap-1.5 rounded-2xl border border-[#2B1710]/12 bg-[#F6EFE4] p-1.5"
              >
                {DINING_SALONS.map((salon) => {
                  const active = salon.id === activeSalon.id;
                  return (
                    <button
                      key={salon.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveSalonId(salon.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2B1710] text-[#E6B15C]'
                          : 'text-[#6B4E42] hover:text-[#2B1710]'
                      }`}
                    >
                      {salon.name.replace(' Private Alcove', '').replace(' Table', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeSalon.id}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="grid items-stretch gap-10 lg:grid-cols-12"
              >
                <div className="lg:col-span-6 overflow-hidden rounded-[28px] border border-[#2B1710]/12 bg-[#17110E]">
                  <div className="aspect-[16/10] lg:aspect-auto lg:h-full min-h-[300px] w-full">
                    <FoodImage
                      src={activeSalon.image}
                      alt={activeSalon.alt}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B4E42]">
                    <span className="font-semibold text-[#B4532A]">{activeSalon.setting}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="h-3.5 w-3.5 text-[#8A6D5E]" />
                      {activeSalon.capacity}
                    </span>
                  </div>

                  <h3 className="font-luxury text-3xl text-[#2B1710] leading-tight">
                    {activeSalon.name}
                  </h3>
                  <p className="text-sm font-medium text-[#44261B]">{activeSalon.headline}</p>
                  <p className="text-sm leading-relaxed text-[#6B4E42] sm:text-base">
                    {activeSalon.description}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 border-t border-[#2B1710]/10 pt-4 sm:grid-cols-3">
                    {activeSalon.highlights.map((item) => (
                      <div key={item} className="text-xs text-[#2B1710] leading-snug">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#B4532A]" />
                          <span>{item}</span>
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('/reservations')}
                      className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Reserve {activeSalon.name.split(' ')[0]} Space</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#E6B15C]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInquiryOpen(true)}
                      className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/20 bg-white px-5 py-3 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Inquire for Private Event</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* 4. WEEKEND 5-COURSE TASTING PROGRESSION & SOMMELIER POUR */}
        <section className="px-5 py-20 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-6xl grid items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#B4532A]">
                  <Wine className="h-4 w-4" />
                  <span>Friday – Sunday Tasting Ritual</span>
                </p>
                <h2 className="font-luxury text-3xl text-[#2B1710] text-balance sm:text-4xl">
                  The Five-Course Seasonal Progression
                </h2>
                <p className="text-sm leading-relaxed text-[#6B4E42] sm:text-base">
                  Served every weekend evening at 7:30 PM &amp; 9:15 PM seatings with dedicated
                  zero-proof botanical pairings poured tableside.
                </p>
              </div>

              {/* Dietary Tasting Preference Toggle */}
              <div className="inline-flex items-center gap-1 rounded-xl border border-[#2B1710]/12 bg-[#FAF5ED] p-1">
                <button
                  type="button"
                  onClick={() => setTastingMode('classic')}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tastingMode === 'classic'
                      ? 'bg-[#2B1710] text-[#E6B15C]'
                      : 'text-[#6B4E42] hover:text-[#2B1710]'
                  }`}
                >
                  Chef’s Classic Menu
                </button>
                <button
                  type="button"
                  onClick={() => setTastingMode('veg')}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tastingMode === 'veg'
                      ? 'bg-[#2B1710] text-[#E6B15C]'
                      : 'text-[#6B4E42] hover:text-[#2B1710]'
                  }`}
                >
                  Vegetarian &amp; Jain
                </button>
              </div>

              <div className="overflow-hidden rounded-[24px] border border-[#2B1710]/12 bg-[#17110E]">
                <div className="aspect-[4/3] w-full relative">
                  <FoodImage
                    src="/src/assets/images/auth_sommelier_pour_1797519722856.jpg"
                    alt="Sommelier pouring botanical saffron mocktail pairing"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17110E]/85 via-transparent to-transparent"
                  />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-[#F6EFE4]">
                    <span>Zero-Proof Botanical Pairing</span>
                    <span className="font-mono text-[#E6B15C] tabular-nums">₹2,450 / guest</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#2B1710]/12 border-y border-[#2B1710]/12">
              {TASTING_COURSES.map((item) => {
                const title = tastingMode === 'classic' ? item.classicTitle : item.vegTitle;
                const desc = tastingMode === 'classic' ? item.classicDesc : item.vegDesc;
                return (
                  <div
                    key={item.course}
                    className="py-6 first:pt-5 last:pb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                  >
                    <div className="space-y-1.5 max-w-xl">
                      <div className="flex items-center gap-2 text-xs text-[#B4532A] font-medium">
                        <span className="font-mono tabular-nums">{item.course}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#6B4E42]">Paired with {item.pairing}</span>
                      </div>
                      <h3 className="font-luxury text-xl text-[#2B1710] sm:text-2xl">{title}</h3>
                      <p className="text-xs leading-relaxed text-[#6B4E42] sm:text-sm">{desc}</p>
                    </div>
                    <span className="text-[11px] font-medium text-[#8A6D5E] whitespace-nowrap shrink-0 sm:pt-1">
                      Prepared Tableside
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. EVENTS, CELEBRATIONS & PRIVATE EVENT CONCIERGE */}
        <section id="events" className="px-5 pb-20 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-6xl rounded-[32px] bg-[#17110E] p-8 sm:p-12 text-[#F6EFE4]">
            <div className="grid gap-10 lg:grid-cols-12 items-start">
              <div className="lg:col-span-7 space-y-5">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
                  <Sparkles className="h-4 w-4" />
                  <span>Events &amp; Celebrations</span>
                </p>
                <h2 className="font-luxury text-3xl text-balance sm:text-4xl">
                  Anniversaries, Executive Dinners &amp; Seasonal Tastings
                </h2>
                <p className="text-sm leading-relaxed text-[#F6EFE4]/78 sm:text-base max-w-xl">
                  Whether hosting an intimate 8-guest milestone dinner or reserving our Rosewood
                  Alcove for 24 colleagues, our culinary and concierge desks tailor every course,
                  floral stem, and seating progression.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setInquiryOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#E6B15C] px-6 py-3 text-xs font-semibold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{inquiryOpen ? 'Hide Event Request' : 'Request Private Event Plan'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/offers')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#F6EFE4]/25 px-6 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>View Seasonal Privileges</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/contact')}
                    className="text-xs font-semibold text-[#E6B15C] underline-offset-4 hover:underline px-2 py-2 cursor-pointer whitespace-nowrap"
                  >
                    Direct Concierge Desk
                  </button>
                </div>

                {/* Inline Event Request Form */}
                <AnimatePresence>
                  {inquiryOpen && (
                    <motion.div
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
                      className="mt-6 rounded-2xl border border-[#E6B15C]/25 bg-[#221814] p-6"
                    >
                      {inquirySubmitted ? (
                        <div className="space-y-3">
                          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#E6B15C]">
                            <Check className="h-4 w-4" />
                            <span>Private Event Inquiry Logged</span>
                          </div>
                          <p className="text-xs text-[#F6EFE4]/80 leading-relaxed">
                            Thank you, {inquiryForm.name}. Our BKC hospitality concierge will call{' '}
                            <span className="font-mono text-[#F6EFE4]">{inquiryForm.phone}</span>{' '}
                            within 2 hours with bespoke menu layouts for {inquiryForm.guests} guests.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setInquirySubmitted(false);
                              setInquiryOpen(false);
                            }}
                            className="text-xs font-semibold text-[#E6B15C] hover:underline cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleInquirySubmit} className="space-y-4">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <input
                              type="text"
                              value={inquiryForm.name}
                              onChange={(e) =>
                                setInquiryForm((f) => ({ ...f, name: e.target.value }))
                              }
                              placeholder="Your Full Name"
                              className="rounded-xl border border-white/15 bg-[#17110E] px-3.5 py-2.5 text-xs text-[#F6EFE4] placeholder:text-[#F6EFE4]/45 focus:outline-none focus:border-[#E6B15C]"
                            />
                            <input
                              type="tel"
                              value={inquiryForm.phone}
                              onChange={(e) =>
                                setInquiryForm((f) => ({ ...f, phone: e.target.value }))
                              }
                              placeholder="Phone Number (+91 ...)"
                              className="rounded-xl border border-white/15 bg-[#17110E] px-3.5 py-2.5 text-xs text-[#F6EFE4] placeholder:text-[#F6EFE4]/45 focus:outline-none focus:border-[#E6B15C]"
                            />
                            <select
                              value={inquiryForm.guests}
                              onChange={(e) =>
                                setInquiryForm((f) => ({ ...f, guests: e.target.value }))
                              }
                              aria-label="Estimated guest count"
                              className="rounded-xl border border-white/15 bg-[#17110E] px-3.5 py-2.5 text-xs text-[#F6EFE4] focus:outline-none focus:border-[#E6B15C]"
                            >
                              <option value="8">6 – 8 Guests (Hearth Table)</option>
                              <option value="12">8 – 14 Guests (Private Alcove)</option>
                              <option value="24">15 – 24 Guests (Full Rosewood Salon)</option>
                            </select>
                            <select
                              value={inquiryForm.occasion}
                              onChange={(e) =>
                                setInquiryForm((f) => ({ ...f, occasion: e.target.value }))
                              }
                              aria-label="Event occasion"
                              className="rounded-xl border border-white/15 bg-[#17110E] px-3.5 py-2.5 text-xs text-[#F6EFE4] focus:outline-none focus:border-[#E6B15C]"
                            >
                              <option>Private Celebration</option>
                              <option>Milestone Anniversary</option>
                              <option>Executive Host Dinner</option>
                              <option>Family Tasting Evening</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={inquiryForm.notes}
                            onChange={(e) =>
                              setInquiryForm((f) => ({ ...f, notes: e.target.value }))
                            }
                            placeholder="Dietary notes, preferred date, or floral requests (optional)"
                            className="w-full rounded-xl border border-white/15 bg-[#17110E] px-3.5 py-2.5 text-xs text-[#F6EFE4] placeholder:text-[#F6EFE4]/45 focus:outline-none focus:border-[#E6B15C]"
                          />
                          {inquiryError && (
                            <p className="text-xs text-amber-300">{inquiryError}</p>
                          )}
                          <button
                            type="submit"
                            className="rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer"
                          >
                            Submit Concierge Request
                          </button>
                        </form>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="lg:col-span-5 divide-y divide-white/10 border-y border-white/10">
                {[
                  {
                    icon: Flame,
                    title: 'Live Hearth & Tasting Service',
                    note: 'Courses served straight from charcoal tandoors & wood-fired ovens',
                  },
                  {
                    icon: Award,
                    title: 'Custom Dietary Care',
                    note: 'Dedicated Jain, vegan, gluten-free & nut-free kitchen preparation',
                  },
                  {
                    icon: Utensils,
                    title: 'Bespoke Table Styling',
                    note: 'Personalized calligraphed menus, brass taper candles & floral accents',
                  },
                  {
                    icon: MapPin,
                    title: 'Complimentary Evening Valet',
                    note: 'Level 2 Courtyard promenade entrance opposite Jio World Plaza',
                  },
                  {
                    icon: Clock,
                    title: 'Unhurried Two-Hour Seatings',
                    note: 'Synchronized course pacing so your conversation never feels rushed',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3.5 py-4">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E6B15C]/12 text-[#E6B15C]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-[#F6EFE4]">{item.title}</div>
                        <div className="text-xs text-[#F6EFE4]/70 mt-0.5 leading-relaxed">
                          {item.note}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}

interface FaqEntry {
  category: 'Reservations' | 'Dietary & Kitchen' | 'Delivery' | 'Visit & Valet';
  q: string;
  a: string;
  actionLabel?: string;
  actionPath?: string;
}

const FAQ_ITEMS: FaqEntry[] = [
  {
    category: 'Reservations',
    q: 'How far in advance should I reserve a table at ÉLÉGANCE?',
    a: 'For Friday–Sunday dinner service or private alcove seating, we recommend booking 24–48 hours ahead through our Reservations page. Walk-in guests are warmly welcomed based on live floor availability.',
    actionLabel: 'Book a Table',
    actionPath: '/reservations',
  },
  {
    category: 'Dietary & Kitchen',
    q: 'Do you accommodate Vegan, Jain, Gluten-Free, or nut-free dietary preferences?',
    a: 'Yes. Every kitchen station—Indian Heritage, Italian Hearth, Asian Wok, Continental, and Mexican—can prepare customized dishes upon request. Mention your dietary preferences while reserving or in dish special instructions.',
    actionLabel: 'Browse Full Menu',
    actionPath: '/menu',
  },
  {
    category: 'Delivery',
    q: 'Can I order directly online for doorstep delivery or restaurant takeaway?',
    a: 'Yes. Visit Order Online or add dishes from the Menu to your bag. Orders over ₹799 qualify for complimentary temperature-controlled delivery across Bandra Kurla Complex and neighboring Mumbai districts.',
    actionLabel: 'Order Online',
    actionPath: '/order-online',
  },
  {
    category: 'Visit & Valet',
    q: 'Is valet parking available at the restaurant?',
    a: 'Complimentary evening valet parking is available every day from 12:00 PM until midnight right at the Level 2 Courtyard entrance opposite Jio World Plaza promenade.',
  },
  {
    category: 'Reservations',
    q: 'How do I book private dining for a milestone dinner or corporate event?',
    a: 'Our Rosewood Private Alcove accommodates 8 to 24 guests and the Candlelit Hearth Table seats up to 12. Submit your preferred date via Reservations or message our concierge desk directly for custom 5-course printed tasting menus.',
    actionLabel: 'Explore Private Salons',
    actionPath: '/experience#private-dining',
  },
  {
    category: 'Visit & Valet',
    q: 'What is the dress code for evening dining?',
    a: 'We kindly encourage smart casual or evening attire to preserve our candlelit dining room atmosphere.',
  },
  {
    category: 'Delivery',
    q: 'How can I track an active delivery or modify a table reservation?',
    a: 'Use our real-time Order Tracker with your EL-order number, or visit Customer Support if you need immediate adjustments to delivery landmarks, takeaway timing, or guest count.',
    actionLabel: 'Track Active Order',
    actionPath: '/track-order',
  },
  {
    category: 'Dietary & Kitchen',
    q: 'Are celebratory cakes or zero-proof sommelier pairings available?',
    a: 'Yes. Chef Meera’s patisserie prepares custom dark couverture celebration cakes with 24 hours’ notice, and our Botanical Bar offers multi-course saffron, yuzu, and floral mocktail pairings.',
    actionLabel: 'Contact Concierge',
    actionPath: '/contact',
  },
];

const FAQ_CATEGORIES = [
  'All',
  'Reservations',
  'Dietary & Kitchen',
  'Delivery',
  'Visit & Valet',
] as const;

export function FaqPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [category, setCategory] = useState<(typeof FAQ_CATEGORIES)[number]>('All');
  const [query, setQuery] = useState('');

  const filteredFaqs = FAQ_ITEMS.filter((item) => {
    if (category !== 'All' && item.category !== category) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710] font-elegance-body flex flex-col">
      <EleganceHeader currentPath="/faqs" user={user} onNavigate={onNavigate} />

      <main className="flex-1">
        {/* 1. HOSPITALITY GUIDE HERO */}
        <section className="bg-[#110D0A] pt-28 pb-16 text-[#F6EFE4] sm:pt-32">
          <div className="mx-auto max-w-4xl px-5 sm:px-8 text-center space-y-5">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#E6B15C]">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Hospitality Guide · Bandra Kurla Complex</span>
            </p>
            <h1 className="font-luxury text-4xl text-[#F6EFE4] text-balance sm:text-5xl">
              Frequently Asked Questions
            </h1>
            <p className="text-sm text-[#F6EFE4]/78 sm:text-base max-w-2xl mx-auto">
              Clear answers regarding table reservations, dietary accommodations, private salons,
              valet hours, and temperature-controlled citywide delivery.
            </p>

            <div className="mx-auto max-w-lg pt-2">
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpenIdx(0);
                }}
                placeholder="Search questions (e.g. Jain, valet, private salon, delivery)..."
                aria-label="Search frequently asked questions"
                className="w-full rounded-full border border-[#E6B15C]/30 bg-[#1B1410] px-5 py-3 text-sm text-[#F6EFE4] placeholder:text-[#F6EFE4]/45 focus:border-[#E6B15C] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 2. FILTERABLE ACCORDION & QUICK FACTS */}
        <section className="mx-auto max-w-4xl px-5 py-14 sm:px-8 space-y-8">
          <div
            role="tablist"
            aria-label="FAQ topic categories"
            className="flex flex-wrap justify-center gap-1.5 rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-1.5"
          >
            {FAQ_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategory(cat);
                    setOpenIdx(0);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#2B1710] text-[#E6B15C]'
                      : 'text-[#6B4E42] hover:text-[#2B1710]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {filteredFaqs.length === 0 ? (
              <div className="rounded-2xl border border-[#2B1710]/12 bg-[#FAF5ED] p-8 text-center space-y-2">
                <p className="font-luxury text-xl text-[#2B1710]">No matching questions found</p>
                <p className="text-xs text-[#6B4E42]">
                  Reach our live floor concierge directly below and we’ll assist right away.
                </p>
              </div>
            ) : (
              filteredFaqs.map((item, idx) => {
                const isOpen = openIdx === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl border bg-[#FAF5ED] overflow-hidden transition-colors ${
                      isOpen ? 'border-[#B4532A]/45' : 'border-[#2B1710]/12'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIdx(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-[11px] font-medium text-[#B4532A] mb-0.5">
                          {item.category}
                        </div>
                        <span className="font-luxury text-lg text-[#2B1710] sm:text-xl">
                          {item.q}
                        </span>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#B4532A] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-[#2B1710]/10 px-6 py-4 space-y-3 text-sm leading-relaxed text-[#44261B]">
                        <p>{item.a}</p>
                        {item.actionLabel && item.actionPath && (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.actionPath!)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4532A] hover:text-[#2B1710] transition-colors cursor-pointer"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Concierge Direct CTA Banner */}
          <div className="rounded-[28px] bg-[#17110E] p-8 text-[#F6EFE4] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E6B15C]">
                Direct Concierge Desk
              </p>
              <h2 className="font-luxury text-2xl sm:text-3xl">
                Still have a question for our floor manager?
              </h2>
              <p className="text-xs text-[#F6EFE4]/75 sm:text-sm">
                Reach guest care daily 12:00 PM – 12:00 AM for delivery updates or custom seating plans.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/support')}
                className="inline-flex items-center gap-2 rounded-full bg-[#E6B15C] px-5 py-3 text-xs font-semibold text-[#17110E] hover:bg-[#F6EFE4] transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Online Support</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="rounded-full border border-white/25 px-5 py-3 text-xs font-semibold text-[#F6EFE4] hover:border-[#E6B15C] transition-colors cursor-pointer whitespace-nowrap"
              >
                Contact Us
              </button>
            </div>
          </div>
        </section>
      </main>

      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
