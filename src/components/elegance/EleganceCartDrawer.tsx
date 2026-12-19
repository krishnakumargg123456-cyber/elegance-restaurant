import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatInr } from '../../types/elegance';
import { useWebsiteSettings } from '../../lib/useWebsiteSettings';
import { useCart } from '../CartContext';
import { FoodImage } from '../FoodImage';

export function EleganceCartDrawer({ onNavigate }: { onNavigate: (path: string) => void }) {
  const settings = useWebsiteSettings();
  const {
    items,
    cartOpen,
    totalCount,
    subtotalPaise,
    couponCode,
    setCouponCode,
    setCartOpen,
    updateQty,
    removeItem,
  } = useCart();

  const estimatedGst = Math.round((subtotalPaise * (settings.gstRateBps || 500)) / 10000);
  const freeDeliveryTarget = settings.freeDeliveryAbovePaise || 79900;
  const remainingForFreeDelivery = Math.max(0, freeDeliveryTarget - subtotalPaise);

  return (
    <AnimatePresence>
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#2B1710]/60 backdrop-blur-xs">
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Shopping Cart Drawer"
            className="flex h-full w-full max-w-md flex-col justify-between bg-[#F6EFE4] p-6 text-[#2B1710] shadow-2xl overflow-y-auto"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#2B1710]/10 pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B4532A]">
                    ÉLÉGANCE Order Bag
                  </p>
                  <h3 className="font-editorial text-2xl text-[#2B1710]">
                    Your Selection ({totalCount})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label="Close shopping cart"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2B1710]/15 bg-[#FAF5ED] text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {subtotalPaise > 0 && (
                <div className="rounded-2xl border border-[#E6B15C]/45 bg-[#FAF5ED] px-4 py-3 text-xs text-[#2B1710]">
                  {remainingForFreeDelivery === 0 ? (
                    <span className="font-semibold text-emerald-800">
                      Unlocked complimentary doorstep delivery from ÉLÉGANCE.
                    </span>
                  ) : (
                    <span>
                      Add <strong className="text-[#B4532A]">{formatInr(remainingForFreeDelivery)}</strong> more for complimentary delivery.
                    </span>
                  )}
                </div>
              )}

              {items.length === 0 ? (
                <div className="rounded-3xl border border-[#2B1710]/10 bg-[#FAF5ED] p-8 text-center space-y-3">
                  <UtensilsCrossed className="mx-auto h-8 w-8 text-[#B4532A]" />
                  <div className="font-editorial text-lg text-[#2B1710]">Your plate bag is empty</div>
                  <p className="text-xs text-[#2B1710]/70">
                    Explore Indian, Italian, Chinese, Continental &amp; Mexican dishes prepared fresh to order.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      onNavigate('/menu');
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B4532A] px-5 py-2.5 text-xs font-semibold text-[#F6EFE4] cursor-pointer"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Explore Menu</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center gap-3 rounded-2xl border border-[#2B1710]/10 bg-[#FAF5ED] p-3"
                    >
                      <div className="plate-frame h-14 w-14 shrink-0 overflow-hidden rounded-full p-0.5">
                        <FoodImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-full w-full rounded-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-[#2B1710] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#2B1710]/65 truncate">
                          {[item.variant, item.spiceLevel, ...item.addons].filter(Boolean).join(' · ') ||
                            'Chef Standard'}
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-bold text-[#B4532A] tabular-nums">
                          {formatInr((item.unitPricePaise + item.addonsPricePaise) * item.quantity)}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex items-center gap-1 rounded-full border border-[#2B1710]/15 bg-[#F6EFE4] px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQty(item.key, -1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="p-0.5 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.key, 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="p-0.5 text-[#2B1710] hover:text-[#B4532A] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[11px] text-[#2B1710]/50 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="mt-6 space-y-3 border-t border-[#2B1710]/12 pt-4">
                {couponCode ? (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Tag className="h-3.5 w-3.5 text-emerald-700" />
                      <span>
                        Coupon <span className="font-mono">{couponCode}</span> ready for checkout
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCouponCode('')}
                      aria-label="Remove active coupon"
                      className="text-[11px] font-medium text-emerald-800 hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      onNavigate('/offers');
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-[#E6B15C]/45 bg-[#FAF5ED] px-3.5 py-2 text-xs font-medium text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-[#B4532A]" />
                      <span>Apply seasonal offer or combo code</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#B4532A]" />
                  </button>
                )}

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#2B1710]/75">
                    <span>Subtotal ({totalCount} items)</span>
                    <span className="font-mono tabular-nums">{formatInr(subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-[#2B1710]/75">
                    <span>Estimated GST (5%)</span>
                    <span className="font-mono tabular-nums">{formatInr(estimatedGst)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#2B1710]/10 pt-2 text-base font-bold text-[#2B1710]">
                    <span>Subtotal + Tax</span>
                    <span className="font-mono tabular-nums text-[#B4532A]">
                      {formatInr(subtotalPaise + estimatedGst)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      onNavigate('/cart');
                    }}
                    className="rounded-full border border-[#2B1710]/20 bg-[#FAF5ED] py-3 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] cursor-pointer"
                  >
                    View Full Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      onNavigate('/checkout');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#B4532A] py-3 text-xs font-semibold text-[#F6EFE4] hover:bg-[#933F1D] transition-colors cursor-pointer"
                  >
                    <span>Checkout</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
