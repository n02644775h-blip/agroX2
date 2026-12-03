import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Product } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  MapPin,
  Heart,
  Star,
  MessageSquare,
  Sprout,
  ShoppingBag,
  CheckCircle2
} from 'lucide-react';

interface ProductCardProps {
  product: Product;
  onSelectProduct: (product: Product) => void;
  onContactFarmer?: (product: Product) => void;
  surface?: 'light' | 'dark' | 'auto';
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelectProduct,
  onContactFarmer
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { user, favorites, toggleFavorite } = useAuth();
  const { addToCart } = useCart();
  const [imgFailed, setImgFailed] = useState(false);

  const isFavorite = favorites.includes(product.id);
  const isOutOfStock = product.availability === 'out_of_stock' || product.quantityAvailable <= 0;
  const isLowStock =
    !isOutOfStock &&
    (product.availability === 'low_stock' ||
      (product.quantityAvailable > 0 && product.quantityAvailable <= 10));

  const canBuy = !user || user.role === 'buyer';
  const isOwner = user?.id === product.farmerId;

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFavorite(product.id);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    addToCart(product, product.minOrderQuantity || 1);
  };

  const handleChatClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onContactFarmer) {
      onContactFarmer(product);
    } else {
      onSelectProduct(product);
    }
  };

  const primaryImage = product.images?.[0];

  return (
    <motion.article
      id={`product-card-${product.id}`}
      onClick={() => onSelectProduct(product)}
      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="fb-glass rounded-2xl sm:rounded-3xl flex flex-col group overflow-hidden cursor-pointer hover:border-[#B7E36D]/60 transition-all duration-200"
    >
      {/* Crisp Product Photo Container (No heavy green overlay) */}
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-200/70 dark:bg-[#181A1E] border-b border-slate-900/6 dark:border-white/8">
        {primaryImage && !imgFailed ? (
          <img
            src={primaryImage}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#525B66] dark:text-[#8B929C] gap-1.5">
            <Sprout className="w-7 h-7 sm:w-8 sm:h-8 text-[#38765A] dark:text-[#B7E36D] opacity-85" />
            <span className="text-[10px] sm:text-[11px] font-medium px-2 text-center truncate max-w-full">
              {product.categoryName || 'Farm Produce'}
            </span>
          </div>
        )}

        {/* Subtle bottom edge transition into translucent card body */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/18 to-transparent"
        />

        {/* Top Left Status Pill */}
        {(isOutOfStock || product.isOrganic || isLowStock) && (
          <span
            className={`absolute top-2 left-2 sm:top-2.5 sm:left-2.5 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold tracking-tight backdrop-blur-md ${
              isOutOfStock
                ? 'bg-[#14161A]/82 text-white border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : isLowStock
                ? 'bg-gradient-to-b from-amber-300 to-amber-400 text-[#16181D] border border-white/55 shadow-[0_4px_10px_-3px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.65)]'
                : 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/65 shadow-[0_4px_10px_-3px_rgba(132,184,52,0.42),inset_0_1px_0_rgba(255,255,255,0.75)]'
            }`}
          >
            {isOutOfStock
              ? 'Sold Out'
              : isLowStock
              ? `Low · ${product.quantityAvailable}`
              : 'Organic'}
          </span>
        )}

        {/* Favorite Heart Button */}
        {user?.role === 'buyer' && (
          <button
            id={`favorite-btn-${product.id}`}
            type="button"
            onClick={handleFavoriteClick}
            className={`absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all active:scale-90 backdrop-blur-md cursor-pointer ${
              isFavorite
                ? 'bg-rose-500/95 text-white border border-rose-300/60 shadow-[0_6px_14px_-4px_rgba(244,63,94,0.55),inset_0_1px_0_rgba(255,255,255,0.5)]'
                : 'bg-black/38 hover:bg-black/60 text-white border border-white/32 shadow-[inset_0_1px_0_rgba(255,255,255,0.38)]'
            }`}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
          >
            <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Card Content */}
      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
            <span className="font-semibold text-[#38765A] dark:text-[#B7E36D] uppercase tracking-wider truncate">
              {product.categoryName}
            </span>
            {product.reviewsCount > 0 && (
              <span className="inline-flex items-center gap-0.5 font-semibold shrink-0 tabular-nums text-[#16181D] dark:text-[#F5F5F7]">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {product.rating.toFixed(1)}
                <span className="hidden sm:inline text-[#68717C] dark:text-[#8B929C] font-normal">
                  ({product.reviewsCount})
                </span>
              </span>
            )}
          </div>

          <h3 className="font-bold text-[13px] sm:text-[15px] leading-snug line-clamp-1 text-[#16181D] dark:text-[#F5F5F7] group-hover:text-[#38765A] dark:group-hover:text-[#B7E36D] transition-colors">
            {product.name}
          </h3>

          <div className="space-y-0.5">
            <p className="text-[11px] sm:text-xs flex items-center gap-1 truncate text-[#525B66] dark:text-[#A1A1AA]">
              <span className="font-medium text-[#16181D] dark:text-[#F5F5F7] truncate">
                {product.farmName}
              </span>
              <CheckCircle2 className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
            </p>
            <p className="text-[10px] sm:text-[11px] flex items-center gap-1 truncate text-[#68717C] dark:text-[#8B929C]">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{product.location.city}, {product.location.province}</span>
            </p>
          </div>
        </div>

        {/* Price + Action Row */}
        <div className="pt-2 border-t border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="tabular-nums min-w-0 truncate">
            <span className="text-sm sm:text-base font-bold text-[#16181D] dark:text-[#B7E36D]">
              ${product.price.toFixed(2)}
            </span>
            <span className="text-[10px] sm:text-xs font-medium text-[#68717C] dark:text-[#8B929C]">
              /{product.unit}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOwner && (
              <button
                type="button"
                onClick={handleChatClick}
                className="fb-icon-glass p-1.5 sm:p-2 rounded-xl text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer min-w-[32px] min-h-[32px] flex items-center justify-center"
                title={product.sellerRole === 'fodder_supplier' ? 'Contact Supplier' : 'Contact Farmer'}
                aria-label={product.sellerRole === 'fodder_supplier' ? 'Contact Supplier' : 'Contact Farmer'}
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            )}

            {canBuy ? (
              <button
                id={`quick-add-${product.id}`}
                type="button"
                onClick={handleQuickAdd}
                disabled={isOutOfStock}
                aria-label={isOutOfStock ? 'Out of stock' : `Add ${product.name} to cart`}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer min-h-[32px] ${
                  isOutOfStock
                    ? 'bg-slate-200/80 dark:bg-white/6 text-[#68717C] dark:text-white/35 cursor-not-allowed'
                    : 'fb-btn-accent'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{isOutOfStock ? 'Out' : 'Add'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectProduct(product)}
                className="fb-btn-glass px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer min-h-[32px]"
              >
                Details
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
};
