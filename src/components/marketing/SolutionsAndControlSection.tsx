import { useEffect, useState } from 'react';
import { ArrowUpRight, Flame, Lock, ShieldCheck, Utensils, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FoodImage } from '../FoodImage';

const GALLERY_ITEMS = [
  {
    id: 'gallery-1',
    title: 'Charred Paneer Tikka',
    caption: 'Tandoor-charred cottage cheese skewer with smoked peppers & mint chutney',
    src: '/src/assets/images/dish_paneer_tikka_1795843356754.jpg',
  },
  {
    id: 'gallery-2',
    title: 'Velvet Butter Chicken Handi',
    caption: 'Signature tomato makhani finished with cultured cream & roasted kasuri methi',
    src: '/src/assets/images/dish_butter_chicken_plate_1796827591142.jpg',
  },
  {
    id: 'gallery-3',
    title: '18-Hour Dal Makhani',
    caption: 'Slow-simmered whole black lentils topped with golden butter & ginger juliennes',
    src: '/src/assets/images/dish_dal_makhani_plate_1796827589944.jpg',
  },
  {
    id: 'gallery-4',
    title: 'Saffron Dum Biryani',
    caption: 'Aged basmati sealed in clay handi with caramelized onions & fresh mint',
    src: '/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg',
  },
  {
    id: 'gallery-5',
    title: 'Saffron Pistachio Rasmalai',
    caption: 'Chilled saffron cardamom milk poached mithai topped with rose petals',
    src: '/src/assets/images/dish_saffron_rasmalai_plate_1796827592949.jpg',
  },
  {
    id: 'gallery-6',
    title: 'The Dining Room Spread',
    caption: 'Crafted table hospitality synchronized end-to-end by SANJU',
    src: '/src/assets/images/signature_indian_feast_1796827590765.jpg',
  },
];

export function SolutionsAndControlSection({
  onSelectWorkspace,
}: {
  onSelectWorkspace: (workspaceId: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [lightboxItem, setLightboxItem] = useState<(typeof GALLERY_ITEMS)[number] | null>(null);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxItem]);

  return (
    <>
      {/* 1. Our Story & Multi-Restaurant Architecture (#about — Exact Masala Theory reveal) */}
      <section
        id="about"
        aria-labelledby="about-heading"
        className="relative z-20 bg-[#FAF5ED]/80 px-4 py-16 text-[#2B1710] sm:px-6 sm:py-20 md:px-8 md:py-28"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-8 sm:gap-12 lg:grid-cols-12">
          {/* Circular Plate Showcase with Scroll Rotation Reveal */}
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.9, rotate: -10 }}
            whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="flex justify-center lg:col-span-5"
          >
            <div className="plate-frame h-56 w-56 overflow-hidden rounded-full p-2.5 transition-transform duration-500 hover:scale-[1.03] sm:h-72 sm:w-72 lg:h-[360px] lg:w-[360px]">
              <FoodImage
                src="/src/assets/images/dish_dum_biryani_plate_1796827592028.jpg"
                alt="Fragrant saffron Dum Biryani served in an earthen vessel"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
          </motion.div>

          {/* Editorial Quote Card + Platform Governance Pills */}
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              Our Story &amp; Architecture
            </p>
            <h2
              id="about-heading"
              className="mt-3 font-editorial text-3xl text-[#2B1710] sm:text-4xl md:text-5xl"
            >
              About SANJU
            </h2>

            <div className="soft-card mt-6 rounded-3xl border border-[#2B1710]/10 bg-[#F6EFE4] p-6 sm:mt-8 sm:p-8 md:p-10">
              <p className="font-editorial text-xl leading-snug text-[#B4532A] sm:text-2xl">
                &ldquo;Whole spices, ground fresh every morning and cooked slowly — delivered through
                restaurant software built for real dining rooms.&rdquo;
              </p>

              <p className="mt-5 text-base leading-relaxed text-[#2B1710]/85 sm:text-lg">
                From roaring clay tandoor embers to overnight-simmered handis, every kitchen runs on
                timing and precision. SANJU brings QR menus, kitchen display queues, floor waiters, and
                owner governance into one cohesive house.
              </p>

              <p className="mt-4 text-sm leading-relaxed text-[#2B1710]/75 sm:text-base">
                Every partner restaurant operates inside a strictly isolated tenant workspace — while
                owners retain complete authority over branch managers, approvals, refunds, and live sales.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-2.5 border-t border-[#2B1710]/10 pt-6">
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('kitchen')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/12 bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
                >
                  <Flame className="h-3.5 w-3.5 text-[#B4532A]" />
                  <span>Live Tandoor &amp; KDS</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('owner')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/12 bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#B4532A]" />
                  <span>Owner Authority &amp; RBAC</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('super-admin')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#2B1710]/12 bg-[#FAF5ED] px-3.5 py-1.5 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5 text-[#B4532A]" />
                  <span>Tenant Data Isolation</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. From the Kitchen Gallery (#gallery — Stagger Reveal + Spring Lightbox) */}
      <section
        id="gallery"
        aria-labelledby="gallery-heading"
        className="relative z-20 bg-[#F6EFE4] px-4 py-16 text-[#2B1710] sm:px-6 sm:py-20 md:px-8 md:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5 }}
            className="mx-auto max-w-2xl text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B4532A]">
              From the Kitchen
            </p>
            <h2
              id="gallery-heading"
              className="mt-3 font-editorial text-3xl text-[#2B1710] sm:text-4xl md:text-5xl"
            >
              A glimpse at our table
            </h2>
          </motion.div>

          <div className="mt-10 grid grid-cols-2 gap-3.5 sm:mt-12 sm:gap-5 lg:grid-cols-3">
            {GALLERY_ITEMS.map((item, idx) => (
              <motion.button
                key={item.id}
                type="button"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 36 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setLightboxItem(item)}
                aria-label={`Open ${item.title} in lightbox`}
                className="group relative overflow-hidden rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] text-left shadow-sm transition-transform duration-300 hover:-translate-y-1.5 focus-visible:ring-2 focus-visible:ring-[#B4532A] cursor-pointer sm:rounded-3xl"
              >
                <div className="aspect-square w-full overflow-hidden">
                  <FoodImage
                    src={item.src}
                    alt={item.caption}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-3 sm:px-5 sm:py-4">
                  <span className="truncate text-xs font-semibold text-[#2B1710] sm:text-base">
                    {item.title}
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#B4532A] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery Lightbox Modal with Spring Scale Reveal */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={lightboxItem.title}
            onClick={() => setLightboxItem(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B1710]/85 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#F6EFE4]/15 bg-[#FAF5ED] text-[#2B1710] shadow-2xl"
            >
              <div className="relative aspect-square max-h-[65vh] w-full bg-[#EFE5D5]">
                <FoodImage
                  src={lightboxItem.src}
                  alt={lightboxItem.caption}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close lightbox"
                  className="absolute top-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2B1710]/85 text-[#F6EFE4] hover:bg-[#B4532A] transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5 sm:p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#B4532A]">
                  <Utensils className="h-3.5 w-3.5" />
                  <span>SANJU Culinary Showcase</span>
                </div>
                <h3 className="mt-1 font-editorial text-2xl text-[#2B1710]">
                  {lightboxItem.title}
                </h3>
                <p className="mt-1.5 text-sm text-[#2B1710]/75">{lightboxItem.caption}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
