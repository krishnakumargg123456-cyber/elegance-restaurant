/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { CartProvider } from './components/CartContext';
import { AuthSessionProvider, needsCustomerAuthOrProfile } from './lib/authContext';
import { EleganceCartDrawer } from './components/elegance/EleganceCartDrawer';
import { apiRequest } from './lib/api';
import { AdminRestaurantDashboard } from './pages/AdminRestaurantDashboard';
import { AuthPortalPage } from './pages/AuthPortalPage';
import { CartCheckoutPage } from './pages/CartCheckoutPage';
import { CustomerMenuPage } from './pages/CustomerMenuPage';
import { DishDetailPage } from './pages/DishDetailPage';
import {
  AboutStoryPage,
  ChefsPage,
  ContactPage,
  GalleryPage,
  OffersPage,
  ReviewsPage,
} from './pages/GalleryStoryChefsContactPages';
import { ExperiencePage, FaqPage } from './pages/ExperienceFaqPages';
import { KitchenDisplayPage } from './pages/KitchenDisplayPage';
import { LandingPage } from './pages/LandingPage';
import { LegalPages } from './pages/LegalPages';
import { ManagerDashboard } from './pages/ManagerDashboard';
import { MenuCatalogPage } from './pages/MenuCatalogPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderOnlinePage } from './pages/OrderOnlinePage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { OnlineSupportPage } from './pages/OnlineSupportPage';
import { OwnerDashboard } from './pages/OwnerDashboard';
import { PosBillingPage } from './pages/PosBillingPage';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { TableReservationPage } from './pages/TableReservationPage';
import { WaiterDashboard } from './pages/WaiterDashboard';
import { EleganceAuthPages, type EleganceAuthView } from './pages/EleganceAuthPages';
import { EleganceOwnerDashboard } from './pages/dashboards/EleganceOwnerDashboard';
import { EleganceAdminDashboard } from './pages/dashboards/EleganceAdminDashboard';
import { EleganceManagerDashboard } from './pages/dashboards/EleganceManagerDashboard';
import { EleganceCustomerDashboard } from './pages/dashboards/EleganceCustomerDashboard';
import type { UserProfile } from './types/sanju';

function getCurrentLocation(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

function isPublicFreeRoute(pathname: string): boolean {
  if (pathname === '/' || pathname === '/seoul-street' || pathname === '/seoul-street.html') {
    return true;
  }
  if (pathname.startsWith('/legal/') || pathname.startsWith('/q/')) {
    return true;
  }
  if (
    [
      '/login',
      '/register',
      '/signup',
      '/forgot-password',
      '/verify-email',
      '/profile-setup',
      '/auth',
      '/onboarding',
      '/admin/login',
      '/admin-login',
      '/owner',
      '/manager',
      '/admin-panel',
      '/sanju-owner',
      '/sanju-manager',
      '/kitchen',
      '/staff',
      '/pos',
      '/super-admin',
    ].includes(pathname) ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  ) {
    return true;
  }
  return false;
}

function AppRouter() {
  const [locationUrl, setLocationUrl] = useState<string>(() => getCurrentLocation());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const rawNavigate = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    if (
      normalized === '/seoul-street' ||
      normalized === '/seoul-street.html'
    ) {
      if (typeof window !== 'undefined') {
        window.location.assign(normalized);
      }
      return;
    }
    const [pathPart, hashPart] = normalized.split('#');
    if (typeof window !== 'undefined') {
      if (`${window.location.pathname}${window.location.search}` !== pathPart) {
        window.history.pushState({}, '', normalized);
      }
      if (hashPart) {
        window.setTimeout(() => {
          const el = document.getElementById(hashPart);
          if (el) {
            const top = el.getBoundingClientRect().top + window.scrollY - 88;
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
          }
        }, 80);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
    setLocationUrl(pathPart || '/');
  }, []);

  const navigate = useCallback(
    (to: string) => {
      const normalized = to.startsWith('/') ? to : `/${to}`;
      const targetUrl = new URL(normalized, 'https://sanju.local');
      const targetPathname = targetUrl.pathname.replace(/\/+$/, '') || '/';

      if (isPublicFreeRoute(targetPathname)) {
        rawNavigate(normalized);
        return;
      }

      if (needsCustomerAuthOrProfile(user)) {
        const authTarget = !user ? '/login' : '/profile-setup';
        rawNavigate(`${authTarget}?next=${encodeURIComponent(normalized)}`);
        return;
      }

      rawNavigate(normalized);
    },
    [rawNavigate, user]
  );

  useEffect(() => {
    const onPopState = () => setLocationUrl(getCurrentLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    apiRequest<{ user: UserProfile | null }>('/api/auth/me')
      .then((res) => {
        if (res.user) setUser(res.user);
      })
      .catch(() => {})
      .finally(() => setAuthLoaded(true));
  }, []);

  const parsed = new URL(locationUrl, 'https://sanju.local');
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  const queryRestaurantId = parsed.searchParams.get('restaurantId');
  const activeRestaurantId =
    queryRestaurantId || user?.memberships?.[0]?.restaurantId || 'rest_royal_bites';

  const needsCustomerGateOnCurrentRoute =
    !isPublicFreeRoute(pathname) && authLoaded && needsCustomerAuthOrProfile(user);

  useEffect(() => {
    if (!needsCustomerGateOnCurrentRoute) return;
    const authTarget = !user ? '/login' : '/profile-setup';
    const nextUrl = `${authTarget}?next=${encodeURIComponent(locationUrl)}`;
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', nextUrl);
    }
    setLocationUrl(nextUrl);
  }, [needsCustomerGateOnCurrentRoute, user, locationUrl]);

  let pageView: React.ReactNode;

  if (!isPublicFreeRoute(pathname) && !authLoaded) {
    pageView = <div className="min-h-screen bg-[#F6EFE4]" />;
  } else if (needsCustomerGateOnCurrentRoute) {
    pageView = (
      <EleganceAuthPages
        view={!user ? 'login' : 'profile-setup'}
        user={user}
        onUserChange={setUser}
        onNavigate={rawNavigate}
      />
    );
  } else if (pathname === '/') {
    pageView = <LandingPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/about') {
    pageView = <AboutStoryPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/experience') {
    pageView = <ExperiencePage user={user} onNavigate={navigate} />;
  } else if (pathname === '/faqs') {
    pageView = <FaqPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/menu' || pathname === '/online-menu') {
    const initialCuisine = parsed.searchParams.get('cuisine') || undefined;
    const initialCategory = parsed.searchParams.get('category') || undefined;
    const initialSpecial = parsed.searchParams.get('special') === 'true';
    const initialSearch = parsed.searchParams.get('q') || undefined;
    pageView = (
      <MenuCatalogPage
        user={user}
        initialCuisine={initialCuisine}
        initialCategory={initialCategory}
        initialSpecial={initialSpecial}
        initialSearch={initialSearch}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/order-online') {
    pageView = <OrderOnlinePage user={user} onNavigate={navigate} />;
  } else if (pathname.startsWith('/menu/item/')) {
    const dishId = decodeURIComponent(pathname.slice('/menu/item/'.length));
    pageView = <DishDetailPage dishId={dishId} user={user} onNavigate={navigate} />;
  } else if (pathname.startsWith('/food/')) {
    const dishId = decodeURIComponent(pathname.slice('/food/'.length));
    pageView = <DishDetailPage dishId={dishId} user={user} onNavigate={navigate} />;
  } else if (pathname.startsWith('/menu/')) {
    const slug = decodeURIComponent(pathname.slice('/menu/'.length));
    pageView = (
      <CustomerMenuPage
        slug={slug}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/gallery') {
    pageView = <GalleryPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/chefs') {
    pageView = <ChefsPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/offers') {
    pageView = <OffersPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/reviews') {
    pageView = <ReviewsPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/contact') {
    pageView = <ContactPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/support' || pathname === '/online-support') {
    pageView = <OnlineSupportPage user={user} onNavigate={navigate} />;
  } else if (pathname === '/cart') {
    pageView = <CartCheckoutPage mode="cart" user={user} onNavigate={navigate} />;
  } else if (pathname === '/checkout') {
    const modeQ = (parsed.searchParams.get('mode') || '').toUpperCase();
    const initialOrderType =
      modeQ === 'DELIVERY' || modeQ === 'TAKEAWAY' || modeQ === 'DINE_IN'
        ? (modeQ as 'DELIVERY' | 'TAKEAWAY' | 'DINE_IN')
        : undefined;
    pageView = (
      <CartCheckoutPage
        mode="checkout"
        initialOrderType={initialOrderType}
        user={user}
        onNavigate={navigate}
      />
    );
  } else if (pathname.startsWith('/order-confirmation/')) {
    const orderNumber = decodeURIComponent(pathname.slice('/order-confirmation/'.length));
    pageView = (
      <OrderConfirmationPage orderNumber={orderNumber} user={user} onNavigate={navigate} />
    );
  } else if (pathname === '/track-order') {
    pageView = <OrderTrackingPage user={user} onNavigate={navigate} />;
  } else if (pathname.startsWith('/track-order/')) {
    const orderNumber = decodeURIComponent(pathname.slice('/track-order/'.length));
    pageView = (
      <OrderTrackingPage
        initialOrderNumber={orderNumber}
        user={user}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/reservations') {
    pageView = <TableReservationPage user={user} onNavigate={navigate} />;
  } else if (
    pathname === '/dashboard' ||
    pathname === '/account' ||
    pathname === '/my-orders' ||
    pathname === '/my-reservations' ||
    pathname === '/saved-addresses' ||
    pathname === '/addresses' ||
    pathname === '/wishlist'
  ) {
    const tabMap: Record<string, string> = {
      '/my-orders': 'orders',
      '/my-reservations': 'reservations',
      '/saved-addresses': 'addresses',
      '/addresses': 'addresses',
      '/wishlist': 'wishlist',
    };
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#111111]" />
    ) : (
      <EleganceCustomerDashboard
        initialTab={tabMap[pathname] || 'overview'}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/admin/login' || pathname === '/admin-login') {
    const tokenParam =
      parsed.searchParams.get('token') || parsed.searchParams.get('activationToken') || '';
    pageView = (
      <EleganceAuthPages
        view="admin-login"
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
        initialToken={tokenParam}
      />
    );
  } else if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#111111]" />
    ) : (
      <EleganceAdminDashboard
        subPath={pathname}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/admin-panel') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <AdminRestaurantDashboard user={user} onUserChange={setUser} onNavigate={navigate} />
    );
  } else if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/verify-email' ||
    pathname === '/profile-setup' ||
    pathname === '/auth'
  ) {
    const modeParam = parsed.searchParams.get('mode') || '';
    const tokenParam =
      parsed.searchParams.get('token') || parsed.searchParams.get('activationToken') || '';

    if (
      pathname === '/auth' &&
      ['device', 'activate', 'claim-pilot', 'claim-admin'].includes(modeParam)
    ) {
      pageView = (
        <AuthPortalPage
          user={user}
          onUserChange={setUser}
          onNavigate={navigate}
          initialMode={modeParam as 'device' | 'activate' | 'claim-pilot' | 'claim-admin'}
          initialActivationToken={tokenParam}
        />
      );
    } else {
      let authView: EleganceAuthView = 'login';
      if (pathname === '/register' || pathname === '/signup' || modeParam === 'register') {
        authView = 'register';
      } else if (pathname === '/forgot-password') {
        authView = 'forgot-password';
      } else if (pathname === '/verify-email') {
        authView = 'verify-email';
      } else if (pathname === '/profile-setup') {
        authView = 'profile-setup';
      } else if (modeParam === 'admin') {
        authView = 'admin-login';
      } else if (modeParam === 'invite') {
        authView = 'invite';
      } else if (modeParam === 'owner-setup') {
        authView = 'owner-setup';
      }
      pageView = (
        <EleganceAuthPages
          view={authView}
          user={user}
          onUserChange={setUser}
          onNavigate={rawNavigate}
          initialToken={tokenParam}
        />
      );
    }
  } else if (pathname === '/onboarding') {
    pageView = <OnboardingPage user={user} onUserChange={setUser} onNavigate={navigate} />;
  } else if (pathname.startsWith('/q/')) {
    const qrToken = decodeURIComponent(pathname.slice('/q/'.length));
    pageView = (
      <CustomerMenuPage
        qrToken={qrToken}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/owner') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#111111]" />
    ) : (
      <EleganceOwnerDashboard user={user} onUserChange={setUser} onNavigate={navigate} />
    );
  } else if (pathname === '/manager') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#111111]" />
    ) : (
      <EleganceManagerDashboard user={user} onUserChange={setUser} onNavigate={navigate} />
    );
  } else if (pathname === '/sanju-owner') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <OwnerDashboard
        restaurantId={activeRestaurantId}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/sanju-manager') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <ManagerDashboard
        restaurantId={activeRestaurantId}
        user={user}
        onUserChange={setUser}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/kitchen') {
    pageView = (
      <KitchenDisplayPage
        restaurantId={activeRestaurantId}
        user={user}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/staff') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <WaiterDashboard
        restaurantId={activeRestaurantId}
        user={user}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/pos') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <PosBillingPage
        restaurantId={activeRestaurantId}
        user={user}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/super-admin') {
    pageView = !authLoaded ? (
      <div className="min-h-screen bg-[#F6EFE4]" />
    ) : (
      <SuperAdminDashboard user={user} onUserChange={setUser} onNavigate={navigate} />
    );
  } else if (pathname === '/legal/privacy') {
    pageView = <LegalPages docType="privacy" onNavigate={navigate} />;
  } else if (pathname === '/legal/terms') {
    pageView = <LegalPages docType="terms" onNavigate={navigate} />;
  } else if (pathname === '/legal/customer-terms') {
    pageView = <LegalPages docType="customer-terms" onNavigate={navigate} />;
  } else {
    pageView = <LandingPage user={user} onNavigate={navigate} />;
  }

  return (
    <AuthSessionProvider user={user}>
      {pageView}
      <EleganceCartDrawer onNavigate={navigate} />
    </AuthSessionProvider>
  );
}

export default function App() {
  return (
    <CartProvider>
      <AppRouter />
    </CartProvider>
  );
}
