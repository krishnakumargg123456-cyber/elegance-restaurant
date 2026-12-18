import { useEffect, useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SanjuLogo } from '../SanjuLogo';

const NAV_LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'drop-menu', label: 'Drop Menu' },
  { id: 'menu', label: 'Menu' },
  { id: 'platform', label: 'Platform' },
  { id: 'about', label: 'Story' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'contact', label: 'Contact' },
] as const;

export function MarketingHeader({
  activeSection,
  cartCount,
  onScrollToSection,
  onOpenCart,
  onOwnerLogin,
  onOpenContact,
}: {
  activeSection: string;
  cartCount: number;
  onScrollToSection: (id: string) => void;
  onOpenCart: () => void;
  onOwnerLogin: () => void;
  onOpenContact: (planName?: string) => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function handleNavClick(id: string) {
    setMobileOpen(false);
    onScrollToSection(id);
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ease-out ${
        scrolled || mobileOpen
          ? 'bg-[#F6EFE4]/92 backdrop-blur-md border-b border-[#2B1710]/10 shadow-[0_8px_28px_rgba(43,23,16,0.06)]'
          : 'bg-[#F6EFE4]/75 backdrop-blur-sm border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: New SANJU Restaurant Gold Crest Logo */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-[#B4532A]"
          aria-label="SANJU Home"
        >
          <SanjuLogo size={38} showWordmark={true} variant="cream" />
        </button>

        {/* Centre Navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center md:flex md:gap-4 lg:gap-6">
          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(link.id);
                }}
                className={`relative whitespace-nowrap text-xs font-medium transition-colors lg:text-sm ${
                  isActive ? 'text-[#B4532A] font-semibold' : 'text-[#2B1710]/85 hover:text-[#B4532A]'
                }`}
              >
                {link.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-[#B4532A]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Right Actions: Cart + Owner Login + Book a Demo */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open tasting order tray (${cartCount} items)`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B4532A] text-[#F6EFE4] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOwnerLogin}
            className="whitespace-nowrap rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] px-4 py-2 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer lg:px-4 lg:py-2.5"
          >
            Owner Login
          </button>

          <button
            type="button"
            onClick={() => onOpenContact()}
            className="whitespace-nowrap rounded-full bg-[#B4532A] px-4 py-2 text-xs font-semibold text-[#F6EFE4] shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#933F1D] cursor-pointer lg:px-5 lg:py-2.5 lg:text-sm"
          >
            Book a Demo
          </button>
        </div>

        {/* Mobile Actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open order cart (${cartCount} items)`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B4532A] text-[#F6EFE4] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-drawer"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="md:hidden border-t border-[#2B1710]/10 bg-[#FAF5ED] px-5 py-6 space-y-5 shadow-lg"
          >
            <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2.5">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(link.id);
                  }}
                  className={`px-3.5 py-2.5 rounded-2xl text-sm font-semibold ${
                    activeSection === link.id
                      ? 'bg-[#B4532A] text-[#F6EFE4]'
                      : 'text-[#2B1710]/85 hover:bg-[#EFE5D5]'
                  }`}
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="pt-4 border-t border-[#2B1710]/10 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOwnerLogin();
                }}
                className="w-full py-3 rounded-full border border-[#2B1710]/20 bg-[#F6EFE4] text-[#2B1710] text-sm font-semibold cursor-pointer"
              >
                Owner Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenContact();
                }}
                className="w-full py-3 rounded-full bg-[#B4532A] text-[#F6EFE4] text-sm font-semibold cursor-pointer"
              >
                Book a Demo
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
