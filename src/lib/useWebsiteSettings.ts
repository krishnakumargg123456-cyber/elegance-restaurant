import { useEffect, useRef, useState } from 'react';
import { apiRequest } from './api';
import type { EleganceWebsiteSettings } from '../types/elegance';

export type StorefrontSyncTopic =
  | 'menu.updated'
  | 'offers.updated'
  | 'gallery.updated'
  | 'review.updated'
  | 'website.updated'
  | '*';

export const DEFAULT_WEBSITE_SETTINGS: EleganceWebsiteSettings = {
  restaurantName: 'ÉLÉGANCE RESTAURANT',
  tagline: 'Where Every Flavour Tells a Story.',
  address: '7km Stone, NH-19, Mathura-Delhi Road, P.O. Chaumuhan, Mathura, Uttar Pradesh 281406',
  phone: '+91 96935 33817',
  email: 'kumark04906@gmail.com',
  whatsapp: '+919693533817',
  openingHours: {
    monThu: '12:00 PM – 11:00 PM',
    friSun: '12:00 PM – 12:00 AM',
  },
  deliveryFeePaise: 4900,
  freeDeliveryAbovePaise: 79900,
  gstRateBps: 500,
  heroHeadline: 'Where Every Flavour Tells a Story.',
  heroSubtext:
    'Stone-ground whole spices, blazing clay tandoors, and live crafted bowls prepared fresh for your table or doorstep.',
  aboutStory: null,
  aboutMission: null,
  aboutVision: null,
  seoTitle: null,
  seoDescription: null,
  ogImageUrl: null,
};

let cachedSettings: EleganceWebsiteSettings | null = null;
let inflightPromise: Promise<EleganceWebsiteSettings | null> | null = null;
const settingsListeners = new Set<(s: EleganceWebsiteSettings) => void>();

type SyncCallback = (topic: string) => void;
const syncSubscribers = new Map<SyncCallback, Set<StorefrontSyncTopic>>();

let sharedEventSource: EventSource | null = null;
let sharedBroadcast: BroadcastChannel | null = null;
let focusSyncAttached = false;
let lastFocusSyncAt = 0;

function applyDocumentSeo(s: EleganceWebsiteSettings) {
  if (typeof document === 'undefined') return;
  if (s.seoTitle && s.seoTitle.trim()) {
    document.title = s.seoTitle.trim();
  }
  if (s.seoDescription && s.seoDescription.trim()) {
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute('content', s.seoDescription.trim());
    }
  }
}

function dispatchSyncTopic(topic: string) {
  if (topic === 'website.updated' || topic === '*') {
    cachedSettings = null;
    inflightPromise = null;
    fetchAndBroadcastSettings();
  }
  for (const [cb, topics] of syncSubscribers.entries()) {
    if (topics.has('*') || topics.has(topic as StorefrontSyncTopic) || topic === '*') {
      try {
        cb(topic);
      } catch {
        // ignore subscriber callback error
      }
    }
  }
}

function ensurePublicEventListeners() {
  if (typeof window === 'undefined') return;

  if (!sharedEventSource && typeof EventSource !== 'undefined') {
    try {
      const es = new EventSource('/api/public/events');
      es.addEventListener('storefront', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as { eventName?: string };
          if (parsed.eventName) {
            dispatchSyncTopic(parsed.eventName);
          }
        } catch {
          dispatchSyncTopic('*');
        }
      });
      sharedEventSource = es;
    } catch {
      // EventSource optional fallback
    }
  }

  if (!sharedBroadcast && typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('elegance_storefront_sync');
      bc.onmessage = (ev) => {
        const topic = typeof ev.data?.topic === 'string' ? ev.data.topic : '*';
        dispatchSyncTopic(topic);
      };
      sharedBroadcast = bc;
    } catch {
      // ignore
    }
  }

  if (!focusSyncAttached) {
    focusSyncAttached = true;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusSyncAt < 8000) return;
      lastFocusSyncAt = now;
      dispatchSyncTopic('*');
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
  }
}

export function notifyStorefrontMutation(topic: StorefrontSyncTopic = '*') {
  if (typeof window === 'undefined') return;
  try {
    if (!sharedBroadcast && typeof BroadcastChannel !== 'undefined') {
      sharedBroadcast = new BroadcastChannel('elegance_storefront_sync');
    }
    sharedBroadcast?.postMessage({ topic, at: Date.now() });
  } catch {
    // ignore
  }
  dispatchSyncTopic(topic);
}

function fetchAndBroadcastSettings(): Promise<EleganceWebsiteSettings | null> {
  if (inflightPromise) return inflightPromise;
  inflightPromise = apiRequest<{ settings: EleganceWebsiteSettings | null }>('/api/menu')
    .then((res) => {
      if (res.settings) {
        const merged: EleganceWebsiteSettings = {
          ...DEFAULT_WEBSITE_SETTINGS,
          ...res.settings,
          openingHours: {
            ...DEFAULT_WEBSITE_SETTINGS.openingHours,
            ...(res.settings.openingHours || {}),
          },
        };
        cachedSettings = merged;
        applyDocumentSeo(merged);
        for (const listener of settingsListeners) {
          listener(merged);
        }
        return merged;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

export function invalidateWebsiteSettingsCache() {
  notifyStorefrontMutation('website.updated');
}

export function usePublicStorefrontSync(
  topics: StorefrontSyncTopic[],
  onSync: (topic: string) => void
): void {
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;
  const topicsKey = topics.join(',');

  useEffect(() => {
    ensurePublicEventListeners();
    const set = new Set<StorefrontSyncTopic>(topicsKey.split(',').filter(Boolean) as StorefrontSyncTopic[]);
    const handler: SyncCallback = (topic) => {
      onSyncRef.current(topic);
    };
    syncSubscribers.set(handler, set);
    return () => {
      syncSubscribers.delete(handler);
    };
  }, [topicsKey]);
}

export function useWebsiteSettings(): EleganceWebsiteSettings {
  const [settings, setSettings] = useState<EleganceWebsiteSettings>(
    () => cachedSettings || DEFAULT_WEBSITE_SETTINGS
  );

  useEffect(() => {
    ensurePublicEventListeners();
    settingsListeners.add(setSettings);
    if (!cachedSettings) {
      fetchAndBroadcastSettings();
    } else {
      applyDocumentSeo(cachedSettings);
    }
    return () => {
      settingsListeners.delete(setSettings);
    };
  }, []);

  return settings;
}
