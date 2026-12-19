import { useCallback, useEffect, useState } from 'react';
import { HeroSection } from '../components/marketing/HeroSection';
import { FloatingSpicesOverlay } from '../components/marketing/FloatingSpicesOverlay';
import { EleganceHeader } from '../components/elegance/EleganceHeader';
import { EleganceFooter } from '../components/elegance/EleganceFooter';
import { EleganceHomeSections } from '../components/elegance/EleganceHomeSections';
import { apiRequest } from '../lib/api';
import { usePublicStorefrontSync } from '../lib/useWebsiteSettings';
import type { EleganceDish } from '../types/elegance';
import type { UserProfile } from '../types/sanju';

interface MenuApiPayload {
  items: EleganceDish[];
}

export function LandingPage({
  user,
  onNavigate,
}: {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}) {
  const [dishes, setDishes] = useState<EleganceDish[]>([]);

  const loadMenu = useCallback(() => {
    apiRequest<MenuApiPayload>('/api/menu')
      .then((res) => setDishes(res.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  usePublicStorefrontSync(['menu.updated'], loadMenu);

  return (
    <div className="relative min-h-screen bg-[#F6EFE4] text-[#2B1710] antialiased selection:bg-[#E6B15C] selection:text-[#2B1710]">
      <EleganceHeader currentPath="/" user={user} onNavigate={onNavigate} />

      {/* Parallax & gently swaying whole spices across the warm cream canvas */}
      <FloatingSpicesOverlay />

      <main className="relative z-10">
        {/* Section 1: Espresso & Spice Animated Hero with Interactive Rotating Platter */}
        <HeroSection
          dishes={dishes}
          onExploreMenu={() => onNavigate('/menu')}
          onReserveTable={() => onNavigate('/reservations')}
          onInspectDish={(dishId) => onNavigate(`/menu/item/${encodeURIComponent(dishId)}`)}
        />

        {/* Sections 2–5: Philosophy, Animated Signature Dishes, Dining Experience, Reservation CTA */}
        <EleganceHomeSections dishes={dishes} onNavigate={onNavigate} />
      </main>

      {/* Section 6: Final Footer */}
      <EleganceFooter onNavigate={onNavigate} />
    </div>
  );
}
