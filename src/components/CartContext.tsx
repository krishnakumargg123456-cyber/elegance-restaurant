import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { EleganceCartEntry, EleganceDish } from '../types/elegance';

interface CartContextValue {
  items: EleganceCartEntry[];
  cartOpen: boolean;
  totalCount: number;
  subtotalPaise: number;
  couponCode: string;
  setCartOpen: (open: boolean) => void;
  setCouponCode: (code: string) => void;
  addDish: (
    dish: Pick<EleganceDish, 'id' | 'name' | 'imageUrl' | 'isVeg' | 'pricePaise' | 'addons'>,
    opts?: {
      quantity?: number;
      variant?: string | null;
      spiceLevel?: string | null;
      addons?: string[];
      instructions?: string | null;
    }
  ) => void;
  addRawEntry: (entry: EleganceCartEntry) => void;
  updateQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = 'elegance_cart_v1';
const CartContext = createContext<CartContextValue | null>(null);

function makeLineKey(
  menuItemId: string,
  variant?: string | null,
  spiceLevel?: string | null,
  addons?: string[]
): string {
  return [menuItemId, variant || '', spiceLevel || '', ...(addons || []).slice().sort()].join('::');
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<EleganceCartEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EleganceCartEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  const addDish = useCallback<CartContextValue['addDish']>((dish, opts = {}) => {
    const qty = Math.max(1, opts.quantity || 1);
    const chosenAddons = opts.addons || [];
    let addonsPricePaise = 0;
    for (const aName of chosenAddons) {
      const found = dish.addons?.find((a) => a.name === aName);
      if (found) addonsPricePaise += found.pricePaise;
    }
    const key = makeLineKey(dish.id, opts.variant, opts.spiceLevel, chosenAddons);

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        return prev.map((entry, k) =>
          k === idx
            ? {
                ...entry,
                quantity: Math.min(30, entry.quantity + qty),
                instructions: opts.instructions ?? entry.instructions,
              }
            : entry
        );
      }
      return [
        ...prev,
        {
          key,
          menuItemId: dish.id,
          name: dish.name,
          imageUrl: dish.imageUrl || null,
          isVeg: dish.isVeg,
          unitPricePaise: dish.pricePaise,
          addonsPricePaise,
          quantity: qty,
          variant: opts.variant || null,
          spiceLevel: opts.spiceLevel || null,
          addons: chosenAddons,
          instructions: opts.instructions || null,
        },
      ];
    });
  }, []);

  const addRawEntry = useCallback((entry: EleganceCartEntry) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === entry.key);
      if (idx >= 0) {
        return prev.map((it, k) =>
          k === idx ? { ...it, quantity: Math.min(30, it.quantity + entry.quantity) } : it
        );
      }
      return [...prev, entry];
    });
  }, []);

  const updateQty = useCallback((key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0)
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setCouponCode('');
  }, []);

  const totalCount = items.reduce((s, it) => s + it.quantity, 0);
  const subtotalPaise = items.reduce(
    (s, it) => s + (it.unitPricePaise + it.addonsPricePaise) * it.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        cartOpen,
        totalCount,
        subtotalPaise,
        couponCode,
        setCartOpen,
        setCouponCode,
        addDish,
        addRawEntry,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
