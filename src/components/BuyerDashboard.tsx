import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { subscribeToFirebaseOrders } from '../services/firebaseOrders';
import { subscribeToFirebaseReviews, getRatingLabel } from '../services/firebaseReviews';
import {
  normalizeOrderStatus,
  getOrderStages,
  getOrderStatusMeta,
  getPaymentMethodLabel,
  getPaymentStatusMeta
} from '../utils/orderUtils';
import { Product, Order, BuyerRequest, Review } from '../types';
import { ProductCard } from './ProductCard';
import { BuyerRequestsPanel } from './BuyerRequestsPanel';
import { LiquidGlassCard, LiquidGlassButton, LiquidGlassModal } from './glass';
import heroFarmlandImg from '../assets/images/hero_farmland_sunrise_1794742072298.jpg';
import {
  Heart,
  MessageSquare,
  Clock,
  ChevronRight,
  MapPin,
  Truck,
  CreditCard,
  FileCheck,
  Receipt,
  Star,
  Settings,
  ShoppingBag,
  Users,
  Package
} from 'lucide-react';

interface BuyerDashboardProps {
  onNavigate: (view: string, data?: any) => void;
  onSelectProduct: (product: Product) => void;
  onOpenMessagesForRequest?: (request: BuyerRequest) => void;
  onOpenReviewModal?: (order: Order) => void;
  onOpenSettings?: () => void;
}

export const BuyerDashboard: React.FC<BuyerDashboardProps> = ({
  onNavigate,
  onSelectProduct,
  onOpenMessagesForRequest,
  onOpenReviewModal,
  onOpenSettings
}) => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviewsByOrderId, setReviewsByOrderId] = useState<Record<string, Review>>({});
  const [ordersTab, setOrdersTab] = useState<'active' | 'history' | 'all'>('active');
  const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
  const [recommended, setRecommended] = useState<Product[]>([]);
  const [viewingPopOrder, setViewingPopOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadBuyerData = async () => {
      setLoading(true);
      try {
        const [ordersData, favsData, recsData] = await Promise.all([
          api.getOrders({ userId: user.id, role: 'buyer' }).catch(() => []),
          api.getFavorites(user.id).catch(() => []),
          api.getProducts({ sortBy: 'popular' }).catch(() => [])
        ]);
        if (!active) return;
        setOrders((prev) => {
          const map = new Map<string, Order>();
          prev.forEach((o) => map.set(o.id, o));
          ordersData.forEach((o) => map.set(o.id, o));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
        setFavoriteProducts(favsData);
        setRecommended(recsData.slice(0, 6));
      } catch (err) {
        console.error('Failed to load buyer hub:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadBuyerData();

    const unsubOrders = subscribeToFirebaseOrders({ buyerId: user.id }, (fbOrders) => {
      setOrders((prev) => {
        const map = new Map<string, Order>();
        prev.forEach((o) => map.set(o.id, o));
        fbOrders.forEach((o) => map.set(o.id, o));
        return Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
    });

    const mergeReviews = (list: Review[]) => {
      setReviewsByOrderId((prev) => {
        const next = { ...prev };
        for (const rev of list) {
          if (rev.orderId) next[rev.orderId] = rev;
        }
        return next;
      });
    };

    api.getReviews(undefined, undefined, user.id).then(mergeReviews).catch(() => {});
    const unsubReviews = subscribeToFirebaseReviews({ buyerId: user.id }, mergeReviews);

    return () => {
      active = false;
      unsubOrders();
      unsubReviews();
    };
  }, [user]);

  const activeOrders = orders.filter((o) => {
    const c = normalizeOrderStatus(o.status, o.deliveryMethod);
    return c !== 'done' && c !== 'cancelled';
  });
  const historyOrders = orders.filter((o) => {
    const c = normalizeOrderStatus(o.status, o.deliveryMethod);
    return c === 'done' || c === 'cancelled';
  });

  const displayedOrders =
    ordersTab === 'active' ? activeOrders : ordersTab === 'history' ? historyOrders : orders;

  return (
    <div className="space-y-5 sm:space-y-7 pb-8 sm:pb-12">
      {/* Near-Transparent Frosted / Obsidian Liquid Glass Welcome Header */}
      <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden fb-glass">
        <img
          src={heroFarmlandImg}
          alt="Fresh Farm Harvest"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-white/62 via-white/38 to-white/12 dark:from-[#101114]/80 dark:via-[#101114]/56 dark:to-[#101114]/22 backdrop-blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/45 via-transparent to-transparent dark:from-white/10"
        />

        <div className="relative z-10 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0D1117] dark:text-[#F5F7FA] drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
                Welcome back, {user?.name?.split(' ')[0] || 'Buyer'} <span aria-hidden="true">👋</span>
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#1F2732] dark:text-[#B4BAC4] drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
                Explore fresh produce, track orders in real time, and message verified local farmers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenSettings && (
                <LiquidGlassButton variant="glass" size="sm" onClick={onOpenSettings}>
                  <Settings className="w-4 h-4 text-[#275E44] dark:text-[#B7E36D]" />
                  <span>Settings</span>
                </LiquidGlassButton>
              )}
              <LiquidGlassButton
                variant="glass"
                size="sm"
                onClick={() => onNavigate('messages')}
              >
                <MessageSquare className="w-4 h-4 text-[#275E44] dark:text-[#B7E36D]" />
                <span>Messages</span>
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="lime"
                size="sm"
                onClick={() => onNavigate('marketplace')}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Marketplace</span>
              </LiquidGlassButton>
            </div>
          </div>

          {/* 4 Clean Translucent Liquid Glass Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {activeOrders.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Active Orders
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {orders.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Total Orders
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {favoriteProducts.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Saved Items
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {recommended.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Featured Picks
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* My Orders Section */}
      <section id="buyer-my-orders-section" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7]">My Orders</h2>
            {activeOrders.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#B7E36D] text-[#16181D] text-xs font-bold tabular-nums">
                {activeOrders.length} active
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center fb-glass-subtle p-1 rounded-2xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setOrdersTab('active')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  ordersTab === 'active'
                    ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/60 shadow-xs'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                Active ({activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrdersTab('history')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  ordersTab === 'history'
                    ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/60 shadow-xs'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                History ({historyOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrdersTab('all')}
                className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                  ordersTab === 'all'
                    ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/60 shadow-xs'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                All ({orders.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Full Tracker</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {loading && orders.length === 0 ? (
          <LiquidGlassCard className="p-8 text-center text-xs text-[#68717C] dark:text-[#8B929C]">
            Loading your orders...
          </LiquidGlassCard>
        ) : displayedOrders.length === 0 ? (
          <LiquidGlassCard className="p-10 text-center space-y-2.5">
            <Clock className="w-8 h-8 text-[#38765A] dark:text-[#B7E36D] mx-auto opacity-60" />
            <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">
              {ordersTab === 'active' ? 'No active orders right now' : 'No orders in this list'}
            </div>
            <p className="text-xs text-[#525B66] dark:text-[#A1A1AA]">
              Browse the marketplace to place a fresh produce or fodder order.
            </p>
          </LiquidGlassCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {displayedOrders.map((order) => {
              const statusMeta = getOrderStatusMeta(order.status, order.deliveryMethod);
              const stages = getOrderStages(order.deliveryMethod);
              const currentIdx = stages.findIndex((s) => s.key === statusMeta.canonical);
              const payMeta = getPaymentStatusMeta(order.paymentStatus, order.paymentMethod);

              return (
                <LiquidGlassCard key={order.id} interactive className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">
                          {order.orderNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                        {order.farmName} ({order.farmerName}) •{' '}
                        {new Date(order.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric'
                        })}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-base font-bold text-[#16181D] dark:text-[#B7E36D]">
                        ${Number(order.totalAmount || 0).toFixed(2)}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${payMeta.badgeClass}`}
                      >
                        {payMeta.label}
                      </span>
                    </div>
                  </div>

                  {statusMeta.canonical !== 'cancelled' && (
                    <div className="bg-slate-900/4 dark:bg-white/5 p-3 rounded-2xl border border-slate-900/6 dark:border-white/8 space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {stages.map((st, idx) => {
                          const completed = currentIdx >= idx;
                          const isCurrent = currentIdx === idx;
                          return (
                            <div key={st.key} className="space-y-1">
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/12 overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    completed ? 'w-full bg-[#B7E36D]' : 'w-0'
                                  }`}
                                />
                              </div>
                              <div
                                className={`text-[11px] font-semibold leading-snug ${
                                  isCurrent
                                    ? 'text-[#38765A] dark:text-[#B7E36D]'
                                    : completed
                                    ? 'text-[#16181D] dark:text-[#F5F5F7]'
                                    : 'text-[#68717C] dark:text-[#8B929C]'
                                }`}
                              >
                                {st.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                      {(order.items || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 fb-glass-subtle pr-2 rounded-lg shrink-0"
                        >
                          <img
                            src={item.productImage}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-l-lg object-cover bg-slate-200 dark:bg-[#181A1E]"
                          />
                          <span className="text-[11px] font-medium text-[#16181D] dark:text-[#F5F5F7]">
                            {item.quantity}× {item.productName}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] space-y-1 pt-2 border-t border-slate-900/8 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 truncate">
                        {order.deliveryMethod === 'delivery' ? (
                          <>
                            <Truck className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                            <span className="truncate">
                              {order.deliveryLocation?.formattedAddress ||
                                order.deliveryAddress ||
                                'Home Delivery'}
                            </span>
                          </>
                        ) : (
                          <>
                            <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                            <span className="truncate">
                              Farm Pickup: {order.pickupLocation?.address || order.farmName}
                              {order.pickupTimeWindow ? ` (${order.pickupTimeWindow})` : ''}
                            </span>
                          </>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-[#68717C] dark:text-[#8B929C] shrink-0">
                        <CreditCard className="w-3 h-3" />
                        {getPaymentMethodLabel(order.paymentMethod)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 flex-wrap gap-2">
                      {order.proofOfPaymentUrl ? (
                        <button
                          type="button"
                          onClick={() => setViewingPopOrder(order)}
                          className="text-[#38765A] dark:text-[#B7E36D] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                          <span>View Uploaded POP</span>
                        </button>
                      ) : (
                        <span className="text-[#68717C] dark:text-[#8B929C]">
                          {order.paymentMethod === 'cash_on_delivery'
                            ? 'Pay on delivery / collection'
                            : 'No POP uploaded yet'}
                        </span>
                      )}

                      <div className="flex items-center gap-3">
                        {statusMeta.canonical === 'done' &&
                          (() => {
                            const matchedReview = reviewsByOrderId[order.id];
                            const ratingVal = matchedReview?.rating ?? order.rating;
                            const commentVal = matchedReview?.comment ?? order.reviewComment;
                            const hasRated = Boolean(
                              order.isReviewed || matchedReview || ratingVal
                            );

                            if (hasRated && ratingVal) {
                              return (
                                <span
                                  title={commentVal || getRatingLabel(ratingVal)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/40 text-[#16181D] dark:text-amber-300 font-semibold text-[10px]"
                                >
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                  Your Rating: {getRatingLabel(ratingVal)}
                                </span>
                              );
                            }

                            return onOpenReviewModal ? (
                              <button
                                type="button"
                                onClick={() => onOpenReviewModal(order)}
                                className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#16181D] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Star className="w-3 h-3 fill-[#16181D]" />
                                <span>Rate Order</span>
                              </button>
                            ) : null;
                          })()}

                        <button
                          type="button"
                          onClick={() => onNavigate('orders', { selectedOrder: order })}
                          className="text-[#38765A] dark:text-[#B7E36D] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>Track &amp; Manage</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </LiquidGlassCard>
              );
            })}
          </div>
        )}
      </section>

      {/* My Requests Section */}
      {user && <BuyerRequestsPanel user={user} onOpenMessages={onOpenMessagesForRequest} />}

      {/* Saved Favorites */}
      {favoriteProducts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-500 fill-current" />
              <span>Saved Favorites ({favoriteProducts.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('favorites')}
              className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            {favoriteProducts.slice(0, 3).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelectProduct={onSelectProduct}
              />
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      <div className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-[#16181D] dark:text-[#F5F5F7]">
            Featured Products
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('marketplace')}
            className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View Marketplace</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {recommended.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelectProduct={onSelectProduct}
            />
          ))}
        </div>
      </div>

      {/* Uploaded POP Viewer Modal */}
      <LiquidGlassModal
        isOpen={Boolean(viewingPopOrder)}
        onClose={() => setViewingPopOrder(null)}
        title={viewingPopOrder ? `Payment Record — ${viewingPopOrder.orderNumber}` : ''}
        icon={<Receipt className="w-5 h-5" />}
        maxWidthClass="max-w-lg"
      >
        {viewingPopOrder && (
          <div className="p-4 sm:p-6">
            <div className="max-h-96 overflow-auto rounded-2xl border border-slate-900/10 dark:border-white/12 bg-[#181A1E] flex items-center justify-center p-2">
              {viewingPopOrder.proofOfPaymentUrl?.startsWith('data:application/pdf') ? (
                <iframe
                  src={viewingPopOrder.proofOfPaymentUrl}
                  title="Proof of Payment PDF"
                  className="w-full h-80 rounded-xl bg-white"
                />
              ) : (
                <img
                  src={viewingPopOrder.proofOfPaymentUrl}
                  alt="Proof of Payment"
                  className="max-h-80 w-auto rounded-xl object-contain"
                />
              )}
            </div>
          </div>
        )}
      </LiquidGlassModal>
    </div>
  );
};
