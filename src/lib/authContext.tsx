import { createContext, useContext, type ReactNode } from 'react';
import type { UserProfile } from '../types/sanju';

const AuthSessionContext = createContext<UserProfile | null>(null);

export function AuthSessionProvider({
  user,
  children,
}: {
  user: UserProfile | null;
  children: ReactNode;
}) {
  return <AuthSessionContext.Provider value={user}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): UserProfile | null {
  return useContext(AuthSessionContext);
}

export function needsCustomerAuthOrProfile(user: UserProfile | null): boolean {
  return !user || (user.role === 'CUSTOMER' && user.profileCompleted === false);
}
