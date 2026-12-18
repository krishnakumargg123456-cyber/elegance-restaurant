import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import { apiRequest } from '../../lib/api';
import { FoodImage } from '../FoodImage';

export type MenuCategoryKey = 'starters' | 'mains' | 'desserts';

export interface PlateDish {
  id: string;
  category: MenuCategoryKey;
  name: string;
  tag: string;
  isVeg: boolean;
  shortDesc: string;
  halfPrice: number;
  fullPrice: number;
  image: string;
  ingredients: string[];
  pairing: string;
  spiceNote: string;
}

export interface CartItem {
  dishId: string;
  name: string;
  portion: 'Half' | 'Full';
  unitPrice: number;
  quantity: number;
  image: string;
}

export const CULINARY_DISHES: PlateDish[] = [
  {
    id: 'paneer-tikka',
    category: 'starters',
    name: 'Charred Paneer Tikka',
    tag: 'Tandoor Signature',
    isVeg: true,
    shortDesc: 'Cottage cheese marinated in hung curd, Kashmiri chilli, and ajwain — charred over live coal embers.',
    halfPrice: 219,
    fullPrice: 289,
    image: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg',
    ingredients: ['Malai Paneer', 'Hung Yogurt', 'Kashmiri Chilli', 'Carom Seeds', 'Charred Bell Peppers', 'Mint Chutney'],
    pairing: 'Pair with Garlic Naan or Smoked Kokum Cooler',
    spiceNote: 'Medium smoky warmth · Tandoor roast 6 mins',
  },
  {
    id: 'wood-fired-pizza',
    category: 'starters',
    name: 'Herb Margherita Flatbread',
    tag: 'Artisan Bake',
    isVeg: true,
    shortDesc: '48-hour cold-fermented sourdough crust blistered with San Marzano tomatoes, fior di latte, and basil.',
    halfPrice: 249,
    fullPrice: 349,
    image: '/src/assets/images/dish_margherita_pizza_1795843356979.jpg',
    ingredients: ['Slow-Fermented Flour', 'San Marzano Tomato', 'Fresh Mozzarella', 'Sweet Basil', 'Extra Virgin Olive Oil'],
    pairing: 'Popular across all-day cafe & multi-cuisine lounges',
    spiceNote: 'Mild & herbaceous · Deck oven 4 mins',
  },
  {
    id: 'butter-chicken',
    category: 'mains',
    name: 'Butter Chicken',
    tag: 'House Classic',
    isVeg: false,
    shortDesc: 'Tandoor-roasted chicken simmered overnight in velvety tomato makhani gravy with roasted kasuri methi.',
    halfPrice: 299,
    fullPrice: 429,
    image: '/src/assets/images/dish_butter_chicken_plate_1796827591142.jpg',
    ingredients: ['Charred Chicken Tikka', 'Vine Tomatoes', 'White Butter', 'Kasuri Methi', 'Green Cardamom', 'Fresh Cream'],
    pairing: 'Serve with Butter Garlic Naan or Jeera Pulao',
    spiceNote: 'Silky mild spice · Slow handi simmer',
  },
  {
    id: 'dal-makhani',
    category: 'mains',
    name: 'Dal Makhani',
    tag: '18-Hour Simmer',
    isVeg: true,
    shortDesc: 'Whole black urad lentils slow-cooked overnight on dying embers, finished with white butter and ginger juliennes.',
    halfPrice: 229,
    fullPrice: 319,
    image: '/src/assets/images/dish_dal_makhani_plate_1796827589944.jpg',
    ingredients: ['Whole Black Urad', 'Red Kidney Beans', 'Cultured Butter', 'Tomato Puree', 'Roasted Cumin', 'Ginger Juliennes'],
    pairing: 'Best enjoyed with Laccha Paratha',
    spiceNote: 'Rich, earthy & buttery · 18-hour slow cook',
  },
  {
    id: 'dum-biryani',
    category: 'mains',
    name: 'Dum Biryani',
    tag: 'Royal Earthen Handi',
    isVeg: false,
    shortDesc: 'Aged basmati steamed under a sealed dough crust with saffron milk, crispy birista, mint, and whole garam masala.',
    halfPrice: 269,
    fullPrice: 379,
    image: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
    ingredients: ['Aged Basmati Rice', 'Kashmiri Saffron', 'Whole Star Anise', 'Crispy Fried Onions', 'Fresh Mint', 'Burhani Raita'],
    pairing: 'Served sealed in clay handi with roasted garlic raita',
    spiceNote: 'Aromatic medium heat · Dum sealed',
  },
  {
    id: 'saffron-rasmalai',
    category: 'desserts',
    name: 'Saffron Rasmalai',
    tag: 'Artisanal Mithai',
    isVeg: true,
    shortDesc: 'Feather-light chenna medallions poached in chilled kesar cardamom rabri, topped with green pistachios and rose.',
    halfPrice: 129,
    fullPrice: 179,
    image: '/src/assets/images/dish_saffron_rasmalai_plate_1796827592949.jpg',
    ingredients: ['Fresh Chenna', 'Pampore Saffron', 'Green Cardamom', 'Roasted Pistachio', 'Damask Rose Petals'],
    pairing: 'Chilled finish after spice-forward mains',
    spiceNote: 'Delicate floral saffron sweetness',
  },
  {
    id: 'molten-chocolate',
    category: 'desserts',
    name: 'Warm Chocolate Fondant',
    tag: 'Chef Finale',
    isVeg: true,
    shortDesc: 'Baked-to-order 70% dark chocolate ganache core served warm with sea-salt caramel and vanilla bean creme.',
    halfPrice: 169,
    fullPrice: 229,
    image: '/src/assets/images/dish_chocolate_lava_1795843358347.jpg',
    ingredients: ['70% Dark Couverture', 'Cultured Butter', 'Madagascar Vanilla', 'Flaky Sea Salt'],
    pairing: 'Pairs seamlessly with masala espresso or dessert wine',
    spiceNote: 'Rich cocoa warmth · Baked 8 mins to order',
  },
];

const SIGNATURE_CARDS = [
  {
    dishId: 'paneer-tikka',
    category: 'starters' as MenuCategoryKey,
    title: 'Paneer Tikka',
    price: 289,
    isVeg: true,
    note: 'Smoky tandoor char & fresh mint chutney',
    posClass: 'lg:top-4 lg:left-0 lg:max-w-[260px]',
  },
  {
    dishId: 'butter-chicken',
    category: 'mains' as MenuCategoryKey,
    title: 'Butter Chicken',
    price: 429,
    isVeg: false,
    note: 'Velvet tomato makhani & kasuri methi',
    posClass: 'lg:top-4 lg:right-0 lg:max-w-[260px]',
  },
  {
    dishId: 'dal-makhani',
    category: 'mains' as MenuCategoryKey,
    title: 'Dal Makhani',
    price: 319,
    isVeg: true,
    note: '18-hour ember-cooked black lentils',
    posClass: 'lg:bottom-4 lg:left-0 lg:max-w-[260px]',
  },
  {
    dishId: 'dum-biryani',
    category: 'mains' as MenuCategoryKey,
    title: 'Dum Biryani',
    price: 379,
    isVeg: false,
    note: 'Saffron basmati sealed in earthen clay handi',
    posClass: 'lg:bottom-4 lg:right-0 lg:max-w-[260px]',
  },
];

function DietarySquare({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-2 ${
        isVeg ? 'border-emerald-700' : 'border-red-700'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${isVeg ? 'bg-emerald-700' : 'bg-red-700'}`} />
    </span>
  );
}

export function InteractivePlateMenuSection({
  cart,
  cartOpen,
  onAddToCart,
  onUpdateCartQty,
  onClearCart,
  onOpenCart,
  onCloseCart,
  onNavigate,
}: {
  cart: CartItem[];
  cartOpen: boolean;
  onAddToCart: (dish: PlateDish, portion: 'Half' | 'Full') => void;
  onUpdateCartQty: (dishId: string, portion: 'Half' | 'Full', delta: number) => void;
  onClearCart: () => void;
  onOpenCart: () => void;
  onCloseCart: () => void;
  onNavigate: (path: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [category, setCategory] = useState<MenuCategoryKey>('mains');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [portion, setPortion] = useState<'Half' | 'Full'>('Full');
  const [direction, setDirection] = useState<1 | -1>(1);
  const [ingredientsOpen, setIngredientsOpen] = useState<boolean>(false);
  const [justAdded, setJustAdded] = useState<boolean>(false);

  // Live drag-to-spin physics on the plate
  const dragX = useMotionValue(0);
  const dragRotate = useTransform(dragX, [-160, 0, 160], [-28, 0, 28]);

  // Interactive Drawer Order Simulation synced to /api/public/contact
  const [orderType, setOrderType] = useState<'Delivery' | 'Takeaway' | 'Dine-in'>('Dine-in');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [sendingOrder, setSendingOrder] = useState(false);
  const [orderConfirmedMsg, setOrderConfirmedMsg] = useState('');
  const [orderError, setOrderError] = useState('');

  const categoryDishes = CULINARY_DISHES.filter((d) => d.category === category);
  const activeDish = categoryDishes[selectedIndex] || categoryDishes[0];
  const displayPrice = portion === 'Half' ? activeDish.halfPrice : activeDish.fullPrice;

  function handleCategorySwitch(nextCat: MenuCategoryKey, targetDishId?: string) {
    setDirection(1);
    setCategory(nextCat);
    const list = CULINARY_DISHES.filter((d) => d.category === nextCat);
    const targetIdx = targetDishId ? Math.max(0, list.findIndex((d) => d.id === targetDishId)) : 0;
    setSelectedIndex(targetIdx);
    setIngredientsOpen(false);
  }

  function stepDish(dir: 1 | -1) {
    setDirection(dir);
    const nextIdx = (selectedIndex + dir + categoryDishes.length) % categoryDishes.length;
    setSelectedIndex(nextIdx);
    setIngredientsOpen(false);
  }

  function handleAddActiveDish() {
    onAddToCart(activeDish, portion);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  }

  function jumpToDishFromSignature(dishId: string, cat: MenuCategoryKey) {
    handleCategorySwitch(cat, dishId);
    const el = document.getElementById('menu');
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }

  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const cartGst = Math.round(cartSubtotal * 0.05);
  const cartTotal = cartSubtotal + cartGst;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  async function submitCartInquiry(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setSendingOrder(true);
    setOrderError('');
    setOrderConfirmedMsg('');
    try {
      const itemSummary = cart
        .map((c) => `${c.name} (${c.portion}) x${c.quantity} = ₹${c.unitPrice * c.quantity}`)
        .join('; ');
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: {
          name: guestName,
          email: 'tasting@sanju-demo.local',
          restaurantName: `SANJU ${orderType} Tasting`,
          branchCount: '1',
          planInterest: `Sample Order (${orderType})`,
          message: `Phone: ${guestPhone}. Order Items: ${itemSummary}. Total incl GST: ₹${cartTotal}. Note: ${guestNote || 'None'}`,
        },
      });
      setOrderConfirmedMsg(
        `Ticket created for ${guestName}! Test the live table QR experience or explore the KDS queue next.`
      );
      onClearCart();
      setGuestName('');
      setGuestPhone('');
      setGuestNote('');
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Could not submit sample ticket.');
    } finally {
      setSendingOrder(false);
    }
  }

  return (
    <>
      {/* SECTION 1: Signature Table Radial Showcase with Masala Theory scroll reveal */}
      <section
        aria-labelledby="signature-heading"
        className="relative z-20 overflow-hidden bg-[#FAF5ED]/75 px-4 py-16 text-[#2B1710] sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.55 }}
            className="mx-auto max-w-2xl text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Signature Table
            </p>
            <h2
              id="signature-heading"
              className="mt-3 font-editorial text-3xl leading-tight text-[#2B1710] sm:text-4xl md:text-5xl"
            >
              Crafted around the tandoor &amp; slow-simmered handi
            </h2>
          </motion.div>

          <div className="relative mt-14 flex flex-col items-center gap-8 lg:min-h-[540px] lg:justify-center">
            {/* Center Radial Feast Plate (data-sig-center GSAP-style spring scale/rotation reveal) */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { scale: 0.86, rotate: -10, opacity: 0 }}
              whileInView={{ scale: 1, rotate: 0, opacity: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex flex-col items-center text-center"
            >
              <div className="plate-frame h-56 w-56 overflow-hidden rounded-full p-2.5 transition-transform duration-500 hover:scale-[1.04] hover:rotate-3 sm:h-72 sm:w-72 md:h-80 md:w-80 lg:h-96 lg:w-96">
                <FoodImage
                  src="/src/assets/images/signature_indian_feast_1796827590765.jpg"
                  alt="Overhead spread of signature tandoor and curry dishes"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <div className="mt-5 max-w-xs">
                <h3 className="font-editorial text-xl text-[#2B1710] sm:text-2xl">
                  The SANJU Tasting Spread
                </h3>
                <p className="mt-1.5 text-sm text-[#2B1710]/75">
                  Tandoor-charred paneer tikka, velvet butter chicken, saffron dum biryani, and slow-simmered dal
                </p>
              </div>
            </motion.div>

            {/* 4 Stagger-Revealing Floating Radial Cards */}
            <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:contents">
              {SIGNATURE_CARDS.map((card, idx) => (
                <motion.button
                  key={card.dishId}
                  type="button"
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.6, delay: idx * 0.11, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => jumpToDishFromSignature(card.dishId, card.category)}
                  className={`soft-card z-20 h-full w-full rounded-3xl border border-[#2B1710]/10 bg-[#F6EFE4]/95 p-5 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-[#B4532A]/45 cursor-pointer lg:h-auto lg:absolute ${card.posClass}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <DietarySquare isVeg={card.isVeg} />
                      <h3 className="font-editorial text-base text-[#2B1710] sm:text-lg truncate">
                        {card.title}
                      </h3>
                    </div>
                    <span className="font-mono text-base font-bold text-[#B4532A] tabular-nums shrink-0">
                      ₹{card.price}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#2B1710]/75">{card.note}</p>
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Interactive Rotating & Draggable Plate Menu Showcase (#menu) */}
      <section
        id="menu"
        tabIndex={-1}
        aria-labelledby="menu-heading"
        className="relative z-20 overflow-hidden bg-[#F6EFE4] px-4 py-14 text-[#2B1710] focus:outline-none sm:px-6 md:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5 }}
            className="text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Interactive Kitchen &amp; QR Menu
            </p>
            <h2
              id="menu-heading"
              className="mt-2 font-editorial text-3xl text-[#2B1710] sm:text-5xl"
            >
              What&apos;s on our plate
            </h2>

            {/* Category Pill Tabs */}
            <div
              role="tablist"
              aria-label="Menu categories"
              className="mt-6 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#2B1710]/12 bg-[#FAF5ED] p-1.5 shadow-xs"
            >
              {(
                [
                  { id: 'starters', label: 'Starters' },
                  { id: 'mains', label: 'Mains' },
                  { id: 'desserts', label: 'Desserts' },
                ] as const
              ).map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => handleCategorySwitch(tab.id)}
                    className={`rounded-full px-5 py-2 text-sm font-semibold transition-all duration-200 cursor-pointer sm:px-6 sm:text-base ${
                      active
                        ? 'bg-[#B4532A] text-[#F6EFE4] shadow-sm'
                        : 'text-[#2B1710]/80 hover:bg-[#EFE5D5] hover:text-[#2B1710]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* Interactive 12-Col Rotating & Swipeable Plate Stage */}
          <div className="relative mt-8 grid items-center gap-8 rounded-[34px] border border-[#2B1710]/10 bg-[#FAF5ED]/90 p-5 shadow-[0_24px_64px_rgba(43,23,16,0.08)] sm:p-8 lg:grid-cols-12 lg:gap-12 lg:p-10">
            {/* Left Stage: Draggable / Swipeable Rotating Plate Carousel */}
            <div className="relative flex flex-col items-center justify-center lg:col-span-6">
              <div className="relative flex h-[290px] w-full items-center justify-center overflow-hidden sm:h-[360px] lg:h-[430px]">
                {/* Ambient warm dish glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-64 w-64 rounded-full bg-[#B4532A]/18 blur-3xl sm:h-80 sm:w-80"
                />

                <button
                  type="button"
                  onClick={() => stepDish(-1)}
                  aria-label="Previous dish"
                  className="absolute left-1 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#F6EFE4]/90 text-[#2B1710] shadow-sm backdrop-blur-sm transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer sm:left-2"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* True Drag-to-Swipe Plate Carousel */}
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={activeDish.id}
                    custom={direction}
                    initial={
                      prefersReduced
                        ? { opacity: 0 }
                        : {
                            x: direction * 90,
                            rotate: direction * 45,
                            scale: 0.85,
                            opacity: 0,
                          }
                    }
                    animate={{ x: 0, rotate: 0, scale: 1, opacity: 1 }}
                    exit={
                      prefersReduced
                        ? { opacity: 0 }
                        : {
                            x: -direction * 90,
                            rotate: -direction * 45,
                            scale: 0.85,
                            opacity: 0,
                          }
                    }
                    transition={{ type: 'spring', stiffness: 240, damping: 24 }}
                    className="relative z-20 select-none"
                  >
                    <motion.div
                      drag={prefersReduced ? false : 'x'}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.45}
                      style={{ x: dragX, rotate: dragRotate }}
                      whileDrag={{ scale: 1.03, cursor: 'grabbing' }}
                      onDragEnd={(_, info) => {
                        if (info.offset.x < -55) stepDish(1);
                        else if (info.offset.x > 55) stepDish(-1);
                      }}
                      className="cursor-grab touch-pan-y select-none active:cursor-grabbing"
                      title="Drag or swipe left/right to rotate through dishes"
                    >
                      <div className="plate-frame h-56 w-56 overflow-hidden rounded-full p-2.5 sm:h-72 sm:w-72 lg:h-80 lg:w-80">
                        <FoodImage
                          src={activeDish.image}
                          alt={activeDish.name}
                          className="pointer-events-none h-full w-full rounded-full object-cover"
                        />
                      </div>
                    </motion.div>
                  </motion.div>
                </AnimatePresence>

                <button
                  type="button"
                  onClick={() => stepDish(1)}
                  aria-label="Next dish"
                  className="absolute right-1 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#F6EFE4]/90 text-[#2B1710] shadow-sm backdrop-blur-sm transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer sm:right-2"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* Pagination Indicator Pills */}
              <div className="mt-2 flex items-center justify-center gap-2">
                {categoryDishes.map((d, idx) => {
                  const isCurrent = idx === selectedIndex;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-label={`Select ${d.name}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      onClick={() => {
                        setDirection(idx >= selectedIndex ? 1 : -1);
                        setSelectedIndex(idx);
                        setIngredientsOpen(false);
                      }}
                      className={`h-2.5 rounded-full transition-all cursor-pointer ${
                        isCurrent
                          ? 'w-7 bg-[#B4532A]'
                          : 'w-2.5 bg-[#2B1710]/20 hover:bg-[#2B1710]/40'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Right Stage: Editorial Dish Details + Spring Ingredients Drawer */}
            <div className="relative min-h-[360px] lg:col-span-6 lg:min-h-[430px] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`details-${activeDish.id}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col justify-center text-center lg:text-left"
                >
                  <div className="flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
                    <DietarySquare isVeg={activeDish.isVeg} />
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      {activeDish.category}
                    </span>
                    <span className="rounded-full bg-[#B4532A]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#B4532A]">
                      {activeDish.tag}
                    </span>
                  </div>

                  <h3 className="mt-3 font-editorial text-3xl text-[#2B1710] sm:text-4xl">
                    {activeDish.name}
                  </h3>

                  <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#2B1710]/75 lg:mx-0">
                    {activeDish.shortDesc}
                  </p>

                  {/* Portion Switcher (Half / Full) + Tabular Price */}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
                    <div
                      role="group"
                      aria-label="Choose portion size"
                      className="inline-grid grid-cols-2 gap-1.5 rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] p-1"
                    >
                      {(['Half', 'Full'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPortion(p)}
                          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                            portion === p
                              ? 'bg-[#B4532A] text-[#F6EFE4] shadow-xs'
                              : 'text-[#2B1710]/75 hover:text-[#2B1710]'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>

                    <div className="font-editorial text-2xl text-[#B4532A] tabular-nums sm:text-3xl">
                      ₹{displayPrice}
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                    <button
                      type="button"
                      onClick={handleAddActiveDish}
                      className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-6 py-3.5 text-sm font-semibold text-[#F6EFE4] shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer"
                    >
                      {justAdded ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Added to Tray</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4" />
                          <span>Add {portion} to Tray</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIngredientsOpen((prev) => !prev)}
                      aria-expanded={ingredientsOpen}
                      className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] px-5 py-3.5 text-sm font-semibold text-[#2B1710] transition-colors hover:border-[#B4532A] hover:text-[#B4532A] cursor-pointer"
                    >
                      <ChevronUp
                        className={`h-4 w-4 text-[#B4532A] transition-transform duration-200 ${
                          ingredientsOpen ? 'rotate-180' : ''
                        }`}
                      />
                      <span>{ingredientsOpen ? 'Hide ingredients' : 'Swipe up to see ingredients'}</span>
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
                    <p className="text-xs text-[#2B1710]/55">
                      Tip: Drag or swipe the plate left/right to switch dishes.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/q/rb-t12-royal')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4532A] hover:underline cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Open Live Table QR</span>
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Spring Pop-Up Ingredients Sheet (Exact Masala Theory spring reveal) */}
              <AnimatePresence>
                {ingredientsOpen && (
                  <motion.div
                    initial={prefersReduced ? { opacity: 0 } : { y: 48, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={prefersReduced ? { opacity: 0 } : { y: 48, opacity: 0 }}
                    transition={
                      prefersReduced
                        ? { duration: 0.2 }
                        : { type: 'spring', stiffness: 250, damping: 26 }
                    }
                    className="mt-5 rounded-3xl border border-[#2B1710]/12 bg-[#F6EFE4] p-5 shadow-xl sm:p-6"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2B1710]/10">
                      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                        {activeDish.spiceNote}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIngredientsOpen(false)}
                        aria-label="Close ingredients"
                        className="rounded-full p-1 text-[#2B1710]/60 hover:text-[#B4532A] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {activeDish.ingredients.map((ing) => (
                        <span
                          key={ing}
                          className="rounded-full border border-[#2B1710]/12 bg-[#FAF5ED] px-3 py-1 text-xs font-medium text-[#2B1710]"
                        >
                          {ing}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-[#2B1710]/70">{activeDish.pairing}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* Slide-Over Tasting Cart Drawer */}
      <AnimatePresence>
        {cartOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-[#2B1710]/60 backdrop-blur-xs">
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Interactive Tasting Order Drawer"
              className="flex h-full w-full max-w-md flex-col justify-between bg-[#F6EFE4] p-6 text-[#2B1710] shadow-2xl overflow-y-auto"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                      SANJU Interactive Tray
                    </p>
                    <h3 className="font-editorial text-2xl text-[#2B1710]">
                      Your Tasting Order
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseCart}
                    aria-label="Close tasting tray"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B1710]/70">
                    Service Mode
                  </legend>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['Dine-in', 'Takeaway', 'Delivery'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setOrderType(mode)}
                        className={`rounded-2xl border py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                          orderType === mode
                            ? 'border-[#B4532A] bg-[#B4532A] text-[#F6EFE4] shadow-xs'
                            : 'border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A]/50'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {cart.length === 0 ? (
                  <div className="rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-8 text-center space-y-3">
                    <UtensilsCrossed className="mx-auto h-8 w-8 text-[#B4532A]" />
                    <div className="font-editorial text-lg text-[#2B1710]">Your plate tray is empty</div>
                    <p className="text-xs text-[#2B1710]/70">
                      Drag or tap dishes in the rotating plate showcase or launch the live table QR menu.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseCart();
                        onNavigate('/q/rb-t12-royal');
                      }}
                      className="inline-flex items-center gap-2 rounded-full bg-[#2B1710] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5 text-[#E6B15C]" />
                      <span>Open Full QR Ordering Demo</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cart.map((item) => (
                      <div
                        key={`${item.dishId}-${item.portion}`}
                        className="flex items-center gap-3 rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-3"
                      >
                        <div className="plate-frame h-14 w-14 shrink-0 overflow-hidden rounded-full p-0.5">
                          <FoodImage
                            src={item.image}
                            alt={item.name}
                            className="h-full w-full rounded-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-sm text-[#2B1710] truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#2B1710]/65">
                            {item.portion} Portion · ₹{item.unitPrice}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] px-2 py-1">
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(item.dishId, item.portion, -1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="p-0.5 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(item.dishId, item.portion, 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="p-0.5 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {orderConfirmedMsg && (
                  <div className="rounded-2xl border border-emerald-700/25 bg-emerald-50 p-4 text-xs font-medium text-emerald-900">
                    {orderConfirmedMsg}
                  </div>
                )}
              </div>

              {cart.length > 0 && (
                <form
                  onSubmit={submitCartInquiry}
                  className="mt-6 space-y-3 border-t border-[#2B1710]/12 pt-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-[#2B1710]/75">
                      <span>Subtotal ({cartCount} items)</span>
                      <span className="font-mono tabular-nums">₹{cartSubtotal}</span>
                    </div>
                    <div className="flex justify-between text-[#2B1710]/75">
                      <span>GST (5%)</span>
                      <span className="font-mono tabular-nums">₹{cartGst}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#2B1710]/10 pt-2 text-base font-bold text-[#2B1710]">
                      <span>Estimated Total</span>
                      <span className="font-mono tabular-nums text-[#B4532A]">₹{cartTotal}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Your name"
                      className="rounded-2xl border border-[#2B1710]/20 bg-[#FAF5ED] px-3.5 py-2.5 text-xs text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                    />
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Phone number"
                      className="rounded-2xl border border-[#2B1710]/20 bg-[#FAF5ED] px-3.5 py-2.5 text-xs text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={guestNote}
                    onChange={(e) => setGuestNote(e.target.value)}
                    placeholder="Spice / table note (optional)"
                    className="w-full rounded-2xl border border-[#2B1710]/20 bg-[#FAF5ED] px-3.5 py-2.5 text-xs text-[#2B1710] placeholder:text-[#2B1710]/45 focus:border-[#B4532A] focus:outline-none"
                  />

                  {orderError && (
                    <p className="text-xs text-red-700 font-medium">{orderError}</p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={sendingOrder}
                      className="flex-1 rounded-full bg-[#B4532A] py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {sendingOrder ? 'Sending Ticket...' : `Send ${orderType} Request`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseCart();
                        onNavigate('/q/rb-t12-royal');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2B1710]/20 bg-[#2B1710] px-4 py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#44261B] cursor-pointer"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>Live QR</span>
                    </button>
                  </div>
                </form>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
