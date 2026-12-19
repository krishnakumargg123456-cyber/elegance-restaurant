import { useCallback, useEffect, useRef, useState } from 'react';
import { ClerkProvider, HandleSSOCallback, useAuth, useClerk, useSignIn, useSignUp } from '@clerk/react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types/sanju';

function GoogleLogoSvg() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.22 1.15-3.24 0-5.98-2.19-6.96-5.13H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.04 14.01c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.29H1.03A11.98 11.98 0 0 0 0 11.72c0 1.93.46 3.76 1.03 5.43l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.29l4.01 3.14c.98-2.94 3.72-5.13 6.96-5.13Z"
      />
    </svg>
  );
}

const NEXT_STORAGE_KEY = 'elegance_clerk_next';
const OAUTH_PENDING_KEY = 'elegance_clerk_oauth_pending';

function getCurrentSafeNext(): string {
  if (typeof window === 'undefined') return '';
  const raw = (new URLSearchParams(window.location.search).get('next') || '').trim();
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const saved = window.sessionStorage.getItem(NEXT_STORAGE_KEY) || '';
    if (saved && saved.startsWith('/') && !saved.startsWith('//')) return saved;
  } catch {
    // ignore storage errors
  }
  return '';
}

function setOAuthPendingFlag(pending: boolean) {
  try {
    if (pending) window.sessionStorage.setItem(OAUTH_PENDING_KEY, '1');
    else window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
    // ignore storage errors
  }
}

function hasOAuthPendingFlag(): boolean {
  try {
    return window.sessionStorage.getItem(OAUTH_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function ClerkOAuthInner({
  label,
  variant = 'cream',
  redirectPath = '/login',
  onSignedIn,
  onError,
}: {
  label: string;
  variant?: 'cream' | 'luxury';
  redirectPath?: string;
  onSignedIn: (user: UserProfile, msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { signIn, fetchStatus } = useSignIn();
  const { signUp } = useSignUp();
  const { isLoaded: authLoaded, isSignedIn, getToken } = useAuth();
  const clerk = useClerk();
  const [busy, setBusy] = useState(false);
  const [exchanging, setExchanging] = useState(false);

  const onSignedInRef = useRef(onSignedIn);
  const onErrorRef = useRef(onError);
  const exchangedRef = useRef(false);

  useEffect(() => {
    onSignedInRef.current = onSignedIn;
    onErrorRef.current = onError;
  }, [onSignedIn, onError]);

  const isCallback =
    typeof window !== 'undefined' &&
    (window.location.search.includes('clerk_callback=1') ||
      window.location.search.includes('__clerk_'));

  const safeNext = getCurrentSafeNext();
  const basePath = redirectPath.split('?')[0] || '/login';
  const completePath = safeNext ? `${basePath}?next=${encodeURIComponent(safeNext)}` : basePath;
  const callbackPath = safeNext
    ? `${basePath}?clerk_callback=1&next=${encodeURIComponent(safeNext)}`
    : `${basePath}?clerk_callback=1`;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const completeUrl = origin ? `${origin}${completePath}` : completePath;
  const callbackUrl = origin ? `${origin}${callbackPath}` : callbackPath;

  const performExchange = useCallback(
    async (explicitSessionId?: string | null) => {
      if (exchangedRef.current) return;
      exchangedRef.current = true;
      setExchanging(true);
      try {
        let clerkToken: string | null = null;
        if (explicitSessionId && clerk.session?.id !== explicitSessionId) {
          await clerk.setActive?.({ session: explicitSessionId }).catch(() => {});
        }
        // Retry briefly in case Clerk's session JWT becomes ready right after finalize()
        for (let attempt = 0; attempt < 5; attempt++) {
          clerkToken = (await clerk.session?.getToken().catch(() => null)) || (await getToken().catch(() => null));
          if (clerkToken) break;
          await new Promise((r) => window.setTimeout(r, 250));
        }

        if (!clerkToken) {
          exchangedRef.current = false;
          setExchanging(false);
          onErrorRef.current('Google sign-in completed, but session token was not ready. Please tap Continue with Google once more.');
          return;
        }

        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/clerk/exchange', {
          method: 'POST',
          body: { clerkToken },
        });
        setAuthToken(res.token);
        setOAuthPendingFlag(false);
        try {
          window.sessionStorage.removeItem(NEXT_STORAGE_KEY);
        } catch {
          // ignore
        }
        setExchanging(false);
        onSignedInRef.current(res.user, 'Signed in via Google.');
      } catch (err) {
        exchangedRef.current = false;
        setExchanging(false);
        setOAuthPendingFlag(false);
        onErrorRef.current(
          err instanceof Error ? err.message : 'Unable to complete Google account creation.'
        );
      }
    },
    [clerk, getToken]
  );

  // Auto-exchange whenever Clerk finishes Google OAuth and marks user signed in
  useEffect(() => {
    if (!authLoaded || !isSignedIn || exchangedRef.current) return;
    if (!isCallback && !hasOAuthPendingFlag()) return;
    void performExchange();
  }, [authLoaded, isSignedIn, isCallback, performExchange]);

  async function triggerGoogleOAuth() {
    if (!authLoaded || !signIn) return;
    onErrorRef.current('');
    setBusy(true);
    try {
      const nextVal = getCurrentSafeNext();
      try {
        if (nextVal) window.sessionStorage.setItem(NEXT_STORAGE_KEY, nextVal);
        else window.sessionStorage.removeItem(NEXT_STORAGE_KEY);
      } catch {
        // ignore
      }

      // If user already has a valid Clerk session in this browser, exchange it right away
      if (isSignedIn) {
        setOAuthPendingFlag(true);
        await performExchange();
        setBusy(false);
        return;
      }

      setOAuthPendingFlag(true);
      const { error } = await signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: completeUrl,
        redirectCallbackUrl: callbackUrl,
      });
      if (error) {
        setOAuthPendingFlag(false);
        setBusy(false);
        onErrorRef.current(
          error.longMessage || error.message || 'Google OAuth redirect failed.'
        );
      }
    } catch (err) {
      setOAuthPendingFlag(false);
      setBusy(false);
      onErrorRef.current(err instanceof Error ? err.message : 'Google OAuth redirect failed.');
    }
  }

  const buttonClass =
    variant === 'luxury'
      ? 'inline-flex w-full h-12 items-center justify-center gap-3 rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/70 px-5 text-sm font-semibold text-[#2B1710] transition-all duration-150 hover:border-[#B4532A] hover:bg-white disabled:opacity-60 cursor-pointer whitespace-nowrap'
      : 'inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-[#2B1710]/18 bg-white px-5 py-3 text-sm font-semibold text-[#2B1710] shadow-xs transition-colors hover:border-[#B4532A]/45 hover:bg-[#FDF8EF] disabled:opacity-60 cursor-pointer';

  return (
    <>
      <div id="clerk-captcha" />
      {(isCallback || exchanging) && (
        <div className="mb-3 rounded-xl border border-[#C6A15B]/45 bg-[#F8F5EF] px-3.5 py-2.5 text-xs font-medium text-[#2B1710]">
          Completing Google sign-in &amp; setting up your ÉLÉGANCE account...
          {isCallback && (
            <HandleSSOCallback
              navigateToApp={async ({ session }) => {
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', completePath);
                }
                await performExchange(session?.id || null);
              }}
              navigateToSignIn={() => {
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', completePath);
                }
                setOAuthPendingFlag(false);
                if (signIn?.existingSession?.sessionId) {
                  void performExchange(signIn.existingSession.sessionId);
                  return;
                }
                onErrorRef.current('Google verification needs one more step — please click Continue with Google again.');
              }}
              navigateToSignUp={async () => {
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', completePath);
                }
                // Try automatic completion if only legal acceptance or minor transfer field is missing
                try {
                  if (signUp?.missingFields?.includes('legal_accepted') && typeof signUp.update === 'function') {
                    await signUp.update({ legalAccepted: true });
                    if (signUp.status === 'complete' && signUp.createdSessionId) {
                      await performExchange(signUp.createdSessionId);
                      return;
                    }
                  }
                } catch {
                  // fall through to clear message
                }
                setOAuthPendingFlag(false);
                if (signUp?.createdSessionId) {
                  await performExchange(signUp.createdSessionId);
                  return;
                }
                const missing = signUp?.missingFields?.length
                  ? ` (${signUp.missingFields.join(', ')})`
                  : '';
                onErrorRef.current(
                  `Google account setup needs additional details in Clerk${missing}. Please use Create Account below or check Clerk Sign-up settings.`
                );
              }}
            />
          )}
        </div>
      )}
      <button
        type="button"
        disabled={!authLoaded || busy || exchanging || fetchStatus === 'fetching'}
        onClick={triggerGoogleOAuth}
        className={buttonClass}
      >
        <GoogleLogoSvg />
        <span>{exchanging ? 'Creating Your Account...' : busy ? 'Connecting to Google...' : label}</span>
      </button>
    </>
  );
}

export function ClerkGoogleButton({
  clerkPublishableKey,
  label = 'Continue with Google',
  variant = 'cream',
  redirectPath = '/login',
  onSignedIn,
  onError,
}: {
  clerkPublishableKey?: string;
  label?: string;
  isSignUp?: boolean;
  variant?: 'cream' | 'luxury';
  redirectPath?: string;
  onSignedIn: (user: UserProfile, msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [runtimeKey, setRuntimeKey] = useState<string>('');
  const [keyChecked, setKeyChecked] = useState<boolean>(false);

  const staticKey =
    clerkPublishableKey ||
    (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
    '';

  useEffect(() => {
    if (staticKey) {
      setKeyChecked(true);
      return;
    }
    let active = true;
    apiRequest<{ clerkPublishableKey?: string }>('/api/elegance/auth/owner-status')
      .then((res) => {
        if (active && res.clerkPublishableKey) {
          setRuntimeKey(res.clerkPublishableKey);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setKeyChecked(true);
      });
    return () => {
      active = false;
    };
  }, [staticKey]);

  const resolvedKey = staticKey || runtimeKey;

  if (resolvedKey && (resolvedKey.startsWith('pk_test_') || resolvedKey.startsWith('pk_live_'))) {
    return (
      <ClerkProvider publishableKey={resolvedKey}>
        <ClerkOAuthInner
          label={label}
          variant={variant}
          redirectPath={redirectPath}
          onSignedIn={onSignedIn}
          onError={onError}
        />
      </ClerkProvider>
    );
  }

  const buttonClass =
    variant === 'luxury'
      ? 'inline-flex w-full h-12 items-center justify-center gap-3 rounded-xl border border-[#2B1710]/15 bg-[#F6EFE4]/70 px-5 text-sm font-semibold text-[#2B1710] transition-all duration-150 hover:border-[#B4532A] hover:bg-white disabled:opacity-60 cursor-pointer whitespace-nowrap'
      : 'inline-flex w-full items-center justify-center gap-2.5 rounded-full border border-[#2B1710]/18 bg-white px-5 py-3 text-sm font-semibold text-[#2B1710] shadow-xs transition-colors hover:border-[#B4532A]/45 hover:bg-[#FDF8EF] disabled:opacity-60 cursor-pointer';

  return (
    <button
      type="button"
      disabled={!keyChecked}
      onClick={() => {
        onError(
          'Google Sign-In requires Clerk keys on this deployment. Add VITE_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in Vercel → Settings → Environment Variables and redeploy.'
        );
      }}
      className={buttonClass}
    >
      <GoogleLogoSvg />
      <span>{!keyChecked ? 'Checking Google Sign-In...' : label}</span>
    </button>
  );
}
