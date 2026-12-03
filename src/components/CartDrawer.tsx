import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useCart, DELIVERY_FLAT_FEE } from '../context/CartContext';
import { LiquidGlassButton } from './glass';
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Store,
  AlertTriangle
} from 'lucide-react';

export const CartDrawer: React.FC = () => {
  const {
    items,
    isOpen,
    closeCart,
    openCheckout,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    totalItems,
    farmNameInCart,
    pendingFarmSwitch,
    confirmFarmSwitch,
    cancelFarmSwitch
  } = useCart();

  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id="shopping-cart-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex justify-end"
          onClick={closeCart}
        >
          <motion.aside
            id="shopping-cart-drawer"
            role="dialog"
            aria-label="Shopping Cart"
            initial={prefersReducedMotion ? { opacity: 0 } : { x: 420 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: 420 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="fb-glass-elevated w-full max-w-md h-full rounded-l-3xl border-r-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-slate-900/8 dark:border-white/10 flex items-center justify-between bg-gradient-to-b from-white/55 to-white/15 dark:from-white/6 dark:to-transparent">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#D4F394] to-[#B7E36D] text-[#101114] border border-white/60 flex items-center justify-center shadow-[0_6px_14px_-6px_rgba(132,184,52,0.5),inset_0_1px_0_rgba(255,255,255,0.8)] shrink-0">
                  <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base leading-tight truncate tabular-nums">
                    Shopping Cart ({totalItems})
                  </h2>
                  {farmNameInCart && (
                    <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] flex items-center gap-1 mt-0.5 truncate">
                      <Store className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                      <span className="truncate">{farmNameInCart}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                id="close-cart-drawer-btn"
                type="button"
                onClick={closeCart}
                className="fb-icon-glass p-2 rounded-full text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close cart"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Farm Switch Confirmation Banner */}
            {pendingFarmSwitch && (
              <div className="m-4 p-4 rounded-2xl bg-amber-500/12 border border-amber-500/30 backdrop-blur-md space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-[#16181D] dark:text-[#F5F5F7] leading-relaxed">
                    <p className="font-bold">Start a new cart from {pendingFarmSwitch.product.farmName}?</p>
                    <p className="mt-0.5 text-[#525B66] dark:text-[#A1A1AA]">
                      Your cart currently holds items from{' '}
                      <span className="font-semibold text-[#16181D] dark:text-white">{pendingFarmSwitch.currentFarmName}</span>. Orders are
                      placed one farm at a time.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <LiquidGlassButton
                    variant="lime"
                    size="xs"
                    onClick={confirmFarmSwitch}
                    className="flex-1"
                  >
                    Replace Cart & Add Item
                  </LiquidGlassButton>
                  <LiquidGlassButton variant="light" size="xs" onClick={cancelFarmSwitch}>
                    Keep Current
                  </LiquidGlassButton>
                </div>
              </div>
            )}

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl bg-slate-100 dark:bg-white/8 border border-slate-900/8 dark:border-white/12 flex items-center justify-center mb-3 sm:mb-4">
                    <ShoppingBag className="w-7 h-7 sm:w-8 sm:h-8 text-[#38765A] dark:text-[#B7E36D]" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#16181D] dark:text-[#F5F5F7]">Your cart is empty</h3>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-1.5 max-w-xs leading-relaxed">
                    Explore fresh farm produce and fodder from local growers. Your selected items stay saved as you browse.
                  </p>
                  <LiquidGlassButton variant="lime" size="sm" onClick={closeCart} className="mt-4 sm:mt-5">
                    Browse Marketplace
                  </LiquidGlassButton>
                </div>
              ) : (
                items.map((item) => {
                  const lineTotal = item.product.price * item.quantity;
                  const thumb = item.product.images?.[0];
                  return (
                    <div
                      key={item.product.id}
                      className="p-2.5 sm:p-3.5 rounded-2xl fb-glass-subtle flex gap-2.5 sm:gap-3.5 items-start transition-colors"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover bg-slate-200 dark:bg-[#24272C] border border-slate-900/10 dark:border-white/12 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-200 dark:bg-[#24272C] border border-slate-900/10 dark:border-white/12 flex items-center justify-center shrink-0">
                          <ShoppingBag className="w-6 h-6 text-[#68717C] dark:text-[#8B929C]" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs leading-snug line-clamp-2">
                            {item.product.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product.id)}
                            className="p-1.5 rounded-lg text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                            aria-label={`Remove ${item.product.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
                          ${item.product.price.toFixed(2)} / {item.product.unit}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center fb-glass-subtle rounded-xl">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                              className="w-8 h-8 flex items-center justify-center text-[#16181D] dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-l-xl transition-colors cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-bold text-[#16181D] dark:text-white tabular-nums min-w-[2rem] text-center">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                              disabled={item.quantity >= (item.product.quantityAvailable || 999)}
                              className="w-8 h-8 flex items-center justify-center text-[#16181D] dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 rounded-r-xl transition-colors cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="font-extrabold text-sm text-[#38765A] dark:text-[#B7E36D] tabular-nums">
                            ${lineTotal.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Totals & Checkout CTA */}
            {items.length > 0 && (
              <div className="p-3.5 sm:p-5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-5 border-t border-slate-900/8 dark:border-white/10 bg-gradient-to-b from-white/40 to-white/70 dark:from-white/4 dark:to-black/25 space-y-2.5 sm:space-y-3">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[#525B66] dark:text-[#A1A1AA]">
                    <span>Products Subtotal ({totalItems} items)</span>
                    <span className="font-bold text-[#16181D] dark:text-white tabular-nums">${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#68717C] dark:text-[#8B929C]">
                    <span>Fulfillment</span>
                    <span className="tabular-nums">Delivery (${DELIVERY_FLAT_FEE.toFixed(2)}) or Free Pickup</span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between">
                  <span className="text-sm font-bold text-[#16181D] dark:text-white">Cart Total</span>
                  <span className="text-xl font-extrabold text-[#38765A] dark:text-[#B7E36D] tabular-nums">
                    ${subtotal.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="px-4 py-3 rounded-2xl fb-btn-glass hover:text-rose-600 dark:hover:text-rose-400 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                  <LiquidGlassButton
                    id="cart-proceed-checkout-btn"
                    variant="lime"
                    size="md"
                    onClick={openCheckout}
                    className="flex-1 shadow-md"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </LiquidGlassButton>
                </div>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
