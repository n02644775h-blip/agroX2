import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import { subscribeToFirebaseOrders } from '../services/firebaseOrders';
import { subscribeToFirebaseAdRequests } from '../services/firebaseAdRequests';
import { listSeedKnowledgeDocuments, getSeedKnowledgeDocumentById } from '../services/tariroEngineShared';
import { isAdActiveNow } from '../utils/adLifecycle';
import { getOrderStages, normalizeOrderStatus } from '../utils/orderUtils';
import { AdRequest, KnowledgeDocument, Order, Product, isSellerRole } from '../types';
import { LiquidGlassModal } from './glass';
import communityTomatoImg from '../assets/images/community_tomato_greenhouse_1794677459197.jpg';
import communityLucerneImg from '../assets/images/community_lucerne_bales_1794677460295.jpg';
import communityAvocadoImg from '../assets/images/community_avocado_orchard_1794677460941.jpg';
import heroSunsetImg from '../assets/images/hero_farmland_sunrise_1794742072298.jpg';
import {
  ShoppingBag,
  ArrowRight,
  X,
  Truck,
  Newspaper,
  Flame,
  Check,
  Sprout,
  BookOpen
} from 'lucide-react';

interface DesktopRightRailProps {
  onNavigate: (view: string, data?: any) => void;
  onOpenCart: () => void;
  onOpenCheckout: () => void;
  onSelectProduct: (product: Product) => void;
  onScrollToSection: (sectionId: string) => void;
}

const NEWS_THUMBS = [communityTomatoImg, communityLucerneImg, communityAvocadoImg];

export const DesktopRightRail: React.FC<DesktopRightRailProps> = ({
  onNavigate,
  onOpenCart,
  onOpenCheckout,
  onSelectProduct,
  onScrollToSection
}) => {
  const { user } = useAuth();
  const { items, totalItems, totalAmount, removeFromCart } = useCart();
  const [latestOrder, setLatestOrder] = useState<Order | null>(null);
  const [hotDeal, setHotDeal] = useState<AdRequest | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<KnowledgeDocument | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const newsItems = React.useMemo(() => {
    const docs = listSeedKnowledgeDocuments();
    return docs.slice(0, 3);
  }, []);

  useEffect(() => {
    if (!user) {
      setLatestOrder(null);
      return;
    }
    let active = true;
    const roleKey = isSellerRole(user.role) ? 'farmer' : 'buyer';
    api
      .getOrders({ userId: user.id, role: roleKey })
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const activeList = list
          .filter((o) => {
            const st = normalizeOrderStatus(o.status, o.deliveryMethod);
            return st !== 'done' && st !== 'cancelled';
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setLatestOrder(activeList[0] || list[0] || null);
      })
      .catch(() => {});

    const filter = isSellerRole(user.role) ? { farmerId: user.id } : { buyerId: user.id };
    const unsub = subscribeToFirebaseOrders(filter, (list) => {
      if (!active || !list.length) return;
      const sorted = [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const current = sorted.find((o) => {
        const st = normalizeOrderStatus(o.status, o.deliveryMethod);
        return st !== 'done' && st !== 'cancelled';
      });
      setLatestOrder(current || sorted[0]);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [user?.id, user?.role]);

  useEffect(() => {
    let active = true;
    api
      .getHotDeals()
      .then((ads) => {
        if (!active) return;
        const live = ads.find((ad) => isAdActiveNow(ad, Date.now()));
        if (live) setHotDeal(live);
      })
      .catch(() => {});

    const unsub = subscribeToFirebaseAdRequests(
      undefined,
      (ads) => {
        if (!active) return;
        const live = ads.find((ad) => isAdActiveNow(ad, Date.now()));
        if (live) setHotDeal(live);
      },
      () => {}
    );

    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      active = false;
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const handleOpenNewsDoc = (docId: string) => {
    const full = getSeedKnowledgeDocumentById(docId);
    if (full) setSelectedArticle(full);
  };

  const renderOrderTracking = () => {
    if (!latestOrder) return null;
    const stages = getOrderStages(latestOrder.deliveryMethod);
    const canonical = normalizeOrderStatus(latestOrder.status, latestOrder.deliveryMethod);
    const currentIdx = Math.max(
      0,
      stages.findIndex((s) => s.key === canonical)
    );
    const firstItem = latestOrder.items?.[0];

    return (
      <div className="fb-glass rounded-3xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7]">Order Tracking</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders', { selectedOrder: latestOrder })}
            className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>View Orders</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="p-3 rounded-2xl fb-glass-subtle space-y-3">
          <div className="flex items-center gap-2.5">
            {firstItem?.productImage ? (
              <img
                src={firstItem.productImage}
                alt={firstItem.productName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/20"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">
                Order #{latestOrder.orderNumber}
              </p>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate">
                {firstItem ? `${firstItem.productName} (${firstItem.quantity}×)` : 'Order Summary'} · {latestOrder.farmName}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {stages.slice(0, 4).map((st, idx) => {
              const completed = idx <= currentIdx;
              const isCurrent = idx === currentIdx;
              return (
                <div key={st.key} className="flex flex-col items-center text-center gap-1.5">
                  <div className="relative flex items-center justify-center w-full">
                    {idx > 0 && (
                      <div
                        className={`absolute right-1/2 left-0 h-0.5 -z-0 ${
                          completed ? 'bg-[#B7E36D]' : 'bg-slate-300 dark:bg-white/15'
                        }`}
                      />
                    )}
                    {idx < 3 && (
                      <div
                        className={`absolute left-1/2 right-0 h-0.5 -z-0 ${
                          idx < currentIdx ? 'bg-[#B7E36D]' : 'bg-slate-300 dark:bg-white/15'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                        isCurrent
                          ? 'bg-[#B7E36D] text-[#16181D] ring-4 ring-[#B7E36D]/25'
                          : completed
                          ? 'bg-[#B7E36D] text-[#16181D]'
                          : 'bg-slate-200 dark:bg-[#2A2E35] text-[#68717C] dark:text-[#8B929C]'
                      }`}
                    >
                      {isCurrent ? (
                        <Truck className="w-3 h-3" />
                      ) : completed ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] leading-tight truncate max-w-full ${
                      isCurrent
                        ? 'font-bold text-[#38765A] dark:text-[#B7E36D]'
                        : completed
                        ? 'font-medium text-[#16181D] dark:text-[#F5F5F7]'
                        : 'text-[#68717C] dark:text-[#8B929C]'
                    }`}
                  >
                    {st.label.split(' ')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        aria-label="Cart, tracking and agricultural updates"
        className="hidden xl:flex flex-col w-[296px] shrink-0 space-y-4"
      >
        <div className="sticky top-[76px] space-y-4">
          {/* Card 1: Cart Summary (when cart has items) or Live Order Tracking */}
          {items.length > 0 ? (
            <div className="fb-glass rounded-3xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#16181D] dark:text-[#F5F5F7]" />
                  <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7] tabular-nums">
                    My Cart ({totalItems})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View Cart</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="space-y-2 max-h-[190px] overflow-y-auto pr-0.5">
                {items.slice(0, 4).map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-2xl fb-glass-subtle"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.product.images?.[0]}
                        alt={item.product.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-[#24272C]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#16181D] dark:text-[#F5F5F7] truncate">
                          {item.product.name}
                        </p>
                        <p className="text-[11px] text-[#68717C] dark:text-[#8B929C] tabular-nums">
                          {item.quantity} {item.product.unit}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7] tabular-nums">
                        ${(item.product.price * item.quantity).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        aria-label={`Remove ${item.product.name}`}
                        className="p-1 rounded-lg text-[#68717C] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2.5 border-t border-slate-900/8 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#525B66] dark:text-[#A1A1AA] font-medium">Subtotal</span>
                  <span className="font-bold text-[#16181D] dark:text-[#F5F5F7] tabular-nums">
                    ${totalAmount.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenCheckout}
                  className="w-full py-2.5 px-4 rounded-2xl fb-btn-accent text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            renderOrderTracking()
          )}

          {/* If Cart is shown AND user has an active order, still show compact Order Tracking */}
          {items.length > 0 && latestOrder && renderOrderTracking()}

          {/* Card 2: Agricultural News / Bulletins */}
          <div className="fb-glass rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Newspaper className="w-4 h-4 text-[#16181D] dark:text-[#F5F5F7]" />
                <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7]">
                  Agricultural News
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('messages', { channel: 'announcements' })}
                className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2">
              {newsItems.map((doc, idx) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => handleOpenNewsDoc(doc.id)}
                  className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-slate-900/4 dark:hover:bg-white/6 transition-colors text-left group cursor-pointer"
                >
                  <img
                    src={NEWS_THUMBS[idx % NEWS_THUMBS.length]}
                    alt={doc.title}
                    className="w-12 h-11 rounded-xl object-cover shrink-0 border border-slate-900/6 dark:border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#16181D] dark:text-[#F5F5F7] line-clamp-1 group-hover:text-[#38765A] dark:group-hover:text-[#B7E36D] transition-colors">
                      {doc.title}
                    </p>
                    <p className="text-[10px] text-[#68717C] dark:text-[#8B929C] mt-0.5 truncate">
                      {doc.category} · {doc.reviewedAt || '2026'}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#68717C] dark:text-[#8B929C] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              ))}
            </div>
          </div>

          {/* Card 3: Hot Deal Spotlight */}
          {hotDeal && isAdActiveNow(hotDeal, nowMs) ? (
            <button
              type="button"
              onClick={async () => {
                if (hotDeal.productId) {
                  try {
                    const p = await api.getProductById(hotDeal.productId);
                    if (p) {
                      onSelectProduct(p);
                      return;
                    }
                  } catch {
                    // fallback to scrolling deals section
                  }
                }
                onScrollToSection('featured-advertisements-section');
              }}
              className="relative w-full rounded-3xl overflow-hidden text-left border border-white/28 dark:border-white/15 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.38),inset_0_1px_0_rgba(255,255,255,0.22)] group cursor-pointer min-h-[136px] flex flex-col justify-end p-4 bg-[#181A1E]"
            >
              <img
                src={hotDeal.productImage || heroSunsetImg}
                alt={hotDeal.dealHeadline}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-65 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#101114]/92 via-[#101114]/72 to-[#101114]/25" />
              <div className="relative z-10 space-y-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#B7E36D] text-[#101114] text-[10px] font-bold">
                  <Flame className="w-3 h-3" />
                  <span>{hotDeal.discountText || 'Hot Deal'}</span>
                </span>
                <h4 className="text-base font-bold text-white line-clamp-1">
                  {hotDeal.dealHeadline}
                </h4>
                <p className="text-[11px] text-white/75 line-clamp-1">
                  {hotDeal.farmName || hotDeal.farmerName} · Limited Stock
                </p>
                <div className="flex items-baseline gap-2 pt-0.5 tabular-nums">
                  {hotDeal.productPrice && hotDeal.specialPrice && (
                    <span className="text-xs text-white/50 line-through">
                      ${hotDeal.productPrice.toFixed(2)}/{hotDeal.productUnit || 'unit'}
                    </span>
                  )}
                  <span className="text-base font-extrabold text-[#B7E36D]">
                    ${(hotDeal.specialPrice || hotDeal.productPrice || 0).toFixed(2)}/{hotDeal.productUnit || 'unit'}
                  </span>
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onScrollToSection('fresh-from-farmers')}
              className="relative w-full rounded-3xl overflow-hidden text-left border border-white/28 dark:border-white/15 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.38),inset_0_1px_0_rgba(255,255,255,0.22)] group cursor-pointer min-h-[126px] flex flex-col justify-end p-4 bg-[#181A1E]"
            >
              <img
                src={heroSunsetImg}
                alt="Direct Farm Gate Harvests"
                className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#101114]/92 via-[#101114]/75 to-transparent" />
              <div className="relative z-10 space-y-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#B7E36D] text-[#101114] text-[10px] font-bold">
                  <Sprout className="w-3 h-3" />
                  <span>Seasonal Harvest</span>
                </span>
                <h4 className="text-sm font-bold text-white">Direct Farm-Gate Pricing</h4>
                <p className="text-[11px] text-white/75">Explore verified Zimbabwean growers</p>
              </div>
            </button>
          )}
        </div>
      </aside>

      {/* Agricultural News Reader Modal */}
      <LiquidGlassModal
        isOpen={Boolean(selectedArticle)}
        onClose={() => setSelectedArticle(null)}
        title={selectedArticle?.title || ''}
        subtitle={selectedArticle ? `${selectedArticle.category} · ${selectedArticle.sourceOrganization || 'FarmBridge Agronomy'}` : ''}
        icon={<BookOpen className="w-5 h-5" />}
        maxWidthClass="max-w-xl"
      >
        {selectedArticle && (
          <div className="p-5 sm:p-6 space-y-3 text-xs sm:text-sm text-[#525B66] dark:text-[#A1A1AA] leading-relaxed whitespace-pre-line">
            {selectedArticle.content || selectedArticle.summary}
          </div>
        )}
      </LiquidGlassModal>
    </>
  );
};
