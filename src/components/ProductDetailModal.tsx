import React, { useState, useEffect } from 'react';
import { Product, Review } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import { LiquidGlassModal, LiquidGlassButton, LiquidGlassOverlay } from './glass';
import {
  X,
  MapPin,
  Star,
  Leaf,
  ShieldCheck,
  Calendar,
  Clock,
  MessageSquare,
  ShoppingBag,
  Heart,
  Flag,
  ChevronRight,
  ChevronLeft,
  Truck,
  Share2,
  Info,
  Check,
  ZoomIn
} from 'lucide-react';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onSelectFarmer: (farmerId: string) => void;
  onContactFarmer: (product: Product) => void;
  onReportProduct: (product: Product) => void;
  onSelectRelatedProduct: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onSelectFarmer,
  onContactFarmer,
  onReportProduct,
  onSelectRelatedProduct
}) => {
  const { user, favorites, toggleFavorite } = useAuth();
  const { addToCart } = useCart();
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setLightboxOpen(false);
    if (product) {
      setSelectedImage(product.images[0] || '');
      setQuantity(product.minOrderQuantity || 1);

      setLoadingReviews(true);
      api
        .getReviews(product.farmerId, product.id)
        .then((res) => setReviews(res))
        .catch((err) => console.error('Failed to load reviews:', err))
        .finally(() => setLoadingReviews(false));

      api
        .getProducts({ category: product.category })
        .then((res) => setRelatedProducts(res.filter((p) => p.id !== product.id).slice(0, 3)))
        .catch(() => {});
    }
  }, [product]);

  if (!product) return null;

  const isFavorite = favorites.includes(product.id);
  const isOutOfStock = product.availability === 'out_of_stock' || product.quantityAvailable <= 0;
  const isLowStock =
    product.availability === 'low_stock' ||
    (product.quantityAvailable > 0 && product.quantityAvailable <= 10);
  const maxAvailable = product.quantityAvailable;
  const subtotal = product.price * quantity;

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <LiquidGlassModal
      id="product-detail-dialog"
      isOpen={!!product}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      hideHeader
    >
      {/* Top Glass Header Bar */}
      <div className="sticky top-0 bg-[#F5F6F8]/92 dark:bg-[#1F2227]/94 backdrop-blur-2xl px-3.5 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between z-20 gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
          <span className="text-[10px] sm:text-[11px] font-bold text-[#101114] bg-[#B7E36D] px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full uppercase tracking-wider truncate">
            {product.categoryName}
          </span>
          {product.isOrganic && (
            <span className="text-[10px] sm:text-[11px] font-bold text-[#38765A] dark:text-[#B7E36D] bg-[#B7E36D]/15 border border-[#B7E36D]/35 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full flex items-center gap-1">
              <Leaf className="w-3 h-3" />
              <span className="hidden sm:inline">Organic Certified</span>
              <span className="sm:hidden">Organic</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleShare}
            className="p-2 rounded-full bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/20 text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white transition-colors cursor-pointer"
            title={copied ? 'Copied link' : 'Share listing'}
            aria-label="Share listing"
          >
            {copied ? <Check className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" /> : <Share2 className="w-4 h-4" />}
          </button>

          {user?.role === 'buyer' && (
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                isFavorite
                  ? 'text-rose-500 bg-rose-500/15'
                  : 'bg-slate-900/5 dark:bg-white/10 text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/10 dark:hover:bg-white/20'
              }`}
              title="Save product"
              aria-label="Save product"
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={() => onReportProduct(product)}
            className="p-2 rounded-full bg-slate-900/5 dark:bg-white/10 text-[#525B66] dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
            title="Report inappropriate listing"
            aria-label="Report listing"
          >
            <Flag className="w-4 h-4" />
          </button>

          <button
            id="close-product-detail-btn"
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/12 dark:hover:bg-white/22 text-[#16181D] dark:text-white transition-colors ml-1 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-3.5 sm:p-7 space-y-5 sm:space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-7">
          {/* Gallery Column */}
          <div className="space-y-2.5 sm:space-y-3">
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Enlarge ${product.name} image`}
              className="group relative block w-full aspect-[16/11] sm:aspect-4/3 rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-200 dark:bg-[#24272C] border border-slate-900/8 dark:border-white/12 shadow-md cursor-zoom-in text-left"
            >
              <img
                src={selectedImage || product.images[0]}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="absolute bottom-3 right-3 fb-icon-glass px-2.5 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 opacity-90 group-hover:opacity-100">
                <ZoomIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Preview</span>
              </span>
            </button>

            {product.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {product.images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImage(img)}
                    className={`w-16 h-16 rounded-2xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                      selectedImage === img
                        ? 'border-[#38765A] dark:border-[#B7E36D] ring-2 ring-[#B7E36D]/50'
                        : 'border-slate-900/10 dark:border-white/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="fb-glass-subtle rounded-2xl p-4 space-y-2 text-xs text-[#525B66] dark:text-[#A1A1AA]">
              <div className="flex items-center gap-2 font-bold text-[#16181D] dark:text-[#F5F5F7]">
                <Truck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                <span>Available for Farm Pickup or Local AgriDelivery</span>
              </div>
              {product.harvestDate && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] shrink-0" />
                  <span>
                    Harvest Date:{' '}
                    <strong className="text-[#16181D] dark:text-[#F5F5F7]">
                      {new Date(product.harvestDate).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                    </strong>
                  </span>
                </div>
              )}
              {product.expiryDate && (
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] shrink-0" />
                  <span>
                    Best Before:{' '}
                    <strong className="text-[#16181D] dark:text-[#F5F5F7]">
                      {new Date(product.expiryDate).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Product Meta Column */}
          <div className="flex flex-col justify-between space-y-4 sm:space-y-6">
            <div>
              <h1 className="text-xl sm:text-3xl font-extrabold text-[#16181D] dark:text-[#F5F5F7] tracking-tight leading-tight">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-2 mt-1.5 sm:mt-2 text-xs">
                <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] tabular-nums">{product.rating.toFixed(1)}</span>
                </div>
                <span className="text-[#68717C] dark:text-[#8B929C]">•</span>
                <span className="text-[#525B66] dark:text-[#A1A1AA] tabular-nums">{product.reviewsCount} reviews</span>
                <span className="text-[#68717C] dark:text-[#8B929C]">•</span>
                <span className="text-[#38765A] dark:text-[#B7E36D] font-bold">
                  {product.location.city}, {product.location.province}
                </span>
              </div>

              {/* Price Glass Strip */}
              <div className="mt-3 sm:mt-4 p-3.5 sm:p-4 rounded-2xl bg-[#16181D] dark:bg-[#24272C] text-white border border-slate-900/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shadow-md">
                <div>
                  <div className="text-xl sm:text-3xl font-extrabold tabular-nums">
                    ${product.price.toFixed(2)}
                    <span className="text-xs sm:text-sm font-medium text-white/65 ml-1">/ {product.unit}</span>
                  </div>
                  <div className="text-[11px] text-white/75 font-medium mt-0.5">
                    Direct from{' '}
                    {product.sellerRole === 'fodder_supplier' || product.category === 'cat-fodder'
                      ? 'fodder supplier'
                      : 'farmer'}{' '}
                    • No middleman surcharge
                  </div>
                </div>

                <div>
                  {isOutOfStock ? (
                    <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-white/12 text-white/80">
                      Out of Stock
                    </span>
                  ) : isLowStock ? (
                    <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-amber-400 text-[#101114] tabular-nums">
                      Only {product.quantityAvailable} {product.unit} left!
                    </span>
                  ) : (
                    <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[#B7E36D] text-[#101114] tabular-nums">
                      In Stock ({product.quantityAvailable} {product.unit})
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4">
                <h3 className="text-[11px] font-extrabold uppercase text-[#38765A] dark:text-[#B7E36D] tracking-widest mb-1.5">
                  Description
                </h3>
                <p className="text-sm text-[#525B66] dark:text-[#A1A1AA] leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>

              {product.additionalNotes && (
                <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-xs text-[#16181D] dark:text-[#F5F5F7] flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Farmer Notes:</strong> {product.additionalNotes}
                  </span>
                </div>
              )}
            </div>

            {/* Purchase / Quantity Controls */}
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div>
                  <label className="text-xs font-bold text-[#525B66] dark:text-[#A1A1AA] block mb-1">
                    Quantity ({product.unit}):
                  </label>
                  <div className="flex items-center border border-slate-900/15 dark:border-white/15 rounded-xl bg-white dark:bg-[#24272C] overflow-hidden w-36">
                    <button
                      type="button"
                      onClick={() => setQuantity((prev) => Math.max(product.minOrderQuantity || 1, prev - 1))}
                      disabled={quantity <= (product.minOrderQuantity || 1) || isOutOfStock}
                      className="px-3 py-2 text-[#16181D] dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={product.minOrderQuantity || 1}
                      max={maxAvailable}
                      value={quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          setQuantity(Math.min(maxAvailable, Math.max(product.minOrderQuantity || 1, val)));
                        }
                      }}
                      disabled={isOutOfStock}
                      className="w-full text-center font-extrabold text-base sm:text-sm text-[#16181D] dark:text-white bg-transparent focus:outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity((prev) => Math.min(maxAvailable, prev + 1))}
                      disabled={quantity >= maxAvailable || isOutOfStock}
                      className="px-3 py-2 text-[#16181D] dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-[#525B66] dark:text-[#A1A1AA]">Order Subtotal</div>
                  <div className="text-2xl font-extrabold text-[#38765A] dark:text-[#B7E36D] tabular-nums">
                    ${subtotal.toFixed(2)}
                  </div>
                </div>
              </div>

              {product.minOrderQuantity > 1 && (
                <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] tabular-nums">
                  Minimum order requirement: {product.minOrderQuantity} {product.unit}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user?.id === product.farmerId ? (
                  <LiquidGlassButton
                    id="product-contact-farmer-btn"
                    variant="light"
                    size="md"
                    onClick={() => onSelectFarmer(product.farmerId)}
                    className="w-full"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                    <span>Your Listing • View Store</span>
                  </LiquidGlassButton>
                ) : (
                  <LiquidGlassButton
                    id="product-contact-farmer-btn"
                    variant="light"
                    size="md"
                    onClick={() => onContactFarmer(product)}
                    className="w-full"
                  >
                    <MessageSquare className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                    <span>
                      {product.sellerRole === 'fodder_supplier' || product.category === 'cat-fodder'
                        ? 'Contact Fodder Supplier'
                        : 'Contact Farmer'}
                    </span>
                  </LiquidGlassButton>
                )}

                <LiquidGlassButton
                  id="product-add-to-cart-btn"
                  variant="lime"
                  size="md"
                  onClick={() => {
                    addToCart(product, quantity);
                    onClose();
                  }}
                  disabled={isOutOfStock}
                  className="w-full shadow-md"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{isOutOfStock ? 'Currently Unavailable' : `Add ${quantity} ${product.unit} to Cart`}</span>
                </LiquidGlassButton>
              </div>
            </div>
          </div>
        </div>

        {/* Farmer Profile Card */}
        <div className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl fb-glass-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <img
              src={product.farmerAvatar}
              alt={product.farmerName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl object-cover border-2 border-[#B7E36D]/60 shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5 font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">
                <span>{product.farmName}</span>
                <span
                  title={
                    product.sellerRole === 'fodder_supplier' ? 'Verified Fodder Supplier' : 'Verified Producer'
                  }
                >
                  <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                </span>
              </div>
              <div className="text-xs text-[#525B66] dark:text-[#A1A1AA]">
                {product.sellerRole === 'fodder_supplier' || product.category === 'cat-fodder'
                  ? 'Supplied by'
                  : 'Produced by'}{' '}
                {product.farmerName}
              </div>
              <div className="text-xs text-[#68717C] dark:text-[#8B929C] flex items-center gap-1 mt-1">
                <MapPin className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
                {product.location.community ? `${product.location.community}, ` : ''}
                {product.location.city}, {product.location.province}
              </div>
            </div>
          </div>

          <LiquidGlassButton
            id="view-farmer-profile-btn"
            variant="lime"
            size="sm"
            onClick={() => onSelectFarmer(product.farmerId)}
          >
            <span>View Full Farm Store</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </LiquidGlassButton>
        </div>

        {/* Customer Reviews Section */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between border-b border-slate-900/10 dark:border-white/10 pb-3">
            <div>
              <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-lg">Verified Customer Reviews</h3>
              <p className="text-xs text-[#525B66] dark:text-[#A1A1AA]">From buyers who ordered directly from this farmer</p>
            </div>
            <div className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 rounded-xl text-[#16181D] dark:text-[#F5F5F7] font-extrabold text-sm tabular-nums">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {product.rating.toFixed(1)} / 5.0
            </div>
          </div>

          {loadingReviews ? (
            <div className="py-6 text-center text-xs text-[#525B66] dark:text-[#A1A1AA]">Loading reviews...</div>
          ) : reviews.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#525B66] dark:text-[#A1A1AA] fb-glass-subtle rounded-2xl">
              No reviews yet for this listing. Be the first to order and review!
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl fb-glass-subtle space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img src={rev.buyerAvatar} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover" />
                      <div>
                        <span className="font-bold text-xs text-[#16181D] dark:text-[#F5F5F7] block">{rev.buyerName}</span>
                        <span className="text-[10px] text-[#68717C] dark:text-[#8B929C]">
                          {new Date(rev.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] leading-relaxed">{rev.comment}</p>
                  {rev.farmerResponse && (
                    <div className="mt-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3 text-xs text-[#525B66] dark:text-[#A1A1AA]">
                      <span className="font-bold text-[#16181D] dark:text-[#F5F5F7] block text-[11px] mb-0.5">Farmer Response:</span>
                      {rev.farmerResponse}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 space-y-3">
            <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">More from {product.categoryName}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRelatedProduct(rel)}
                  className="p-3 rounded-2xl fb-glass-subtle hover:border-[#38765A]/45 dark:hover:border-[#B7E36D]/45 hover:shadow-md transition-all cursor-pointer flex gap-3 items-center text-left"
                >
                  <img
                    src={rel.images[0]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover bg-slate-200 dark:bg-[#24272C] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#16181D] dark:text-[#F5F5F7] truncate">{rel.name}</div>
                    <div className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-extrabold mt-0.5 tabular-nums">
                      ${rel.price.toFixed(2)} / {rel.unit}
                    </div>
                    <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA] truncate">{rel.farmName}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox Overlay */}
      <LiquidGlassOverlay
        id="product-image-lightbox"
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        variant="center"
        ariaLabel={`${product.name} enlarged photo`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-3xl fb-glass-elevated rounded-3xl overflow-hidden p-3 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs sm:text-sm font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">
              {product.name}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image preview"
              className="fb-icon-glass p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative rounded-2xl overflow-hidden bg-black/85 flex items-center justify-center max-h-[68dvh]">
            <img
              src={selectedImage || product.images[0]}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-full max-h-[68dvh] object-contain"
            />
            {product.images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => {
                    const idx = product.images.indexOf(selectedImage || product.images[0]);
                    const prevIdx = (idx - 1 + product.images.length) % product.images.length;
                    setSelectedImage(product.images[prevIdx]);
                  }}
                  className="fb-icon-glass absolute left-2.5 top-1/2 -translate-y-1/2 p-2.5 rounded-full cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => {
                    const idx = product.images.indexOf(selectedImage || product.images[0]);
                    const nextIdx = (idx + 1) % product.images.length;
                    setSelectedImage(product.images[nextIdx]);
                  }}
                  className="fb-icon-glass absolute right-2.5 top-1/2 -translate-y-1/2 p-2.5 rounded-full cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 justify-center">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImage(img)}
                  className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    (selectedImage || product.images[0]) === img
                      ? 'border-[#38765A] dark:border-[#B7E36D] ring-2 ring-[#B7E36D]/50'
                      : 'border-white/20 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </LiquidGlassOverlay>
    </LiquidGlassModal>
  );
};
