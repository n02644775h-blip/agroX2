import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Product } from '../types';
import { ProductCard } from './ProductCard';
import { LiquidGlassCard, LiquidGlassButton } from './glass';
import { Heart, ArrowLeft } from 'lucide-react';

interface FavoritesViewProps {
  onBack: () => void;
  onSelectProduct: (product: Product) => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({ onBack, onSelectProduct }) => {
  const { user, favorites } = useAuth();
  const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    api.getFavorites(user.id)
      .then(res => setFavoriteProducts(res))
      .catch(err => console.error('Failed to load favorites:', err))
      .finally(() => setLoading(false));
  }, [user, favorites]);

  return (
    <div className="space-y-5 sm:space-y-7 pb-8 sm:pb-14">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <LiquidGlassButton variant="glass" size="xs" onClick={onBack}>
          <ArrowLeft className="w-4 h-4" />
          Back
        </LiquidGlassButton>

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
            <Heart className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7]">
              Saved Items
            </h1>
            <span className="text-xs font-medium text-[#38765A] dark:text-[#B7E36D] tabular-nums">
              {favoriteProducts.length} saved items
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 sm:py-16 text-center text-xs text-[#68717C] dark:text-[#8B929C]">
          Loading saved items...
        </div>
      ) : favoriteProducts.length === 0 ? (
        <LiquidGlassCard className="p-6 sm:p-12 text-center space-y-3 sm:space-y-4">
          <Heart className="w-10 h-10 sm:w-12 sm:h-12 text-rose-500/45 mx-auto" />
          <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-base">No saved items yet</h3>
          <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-sm mx-auto">
            Tap the heart icon on any fresh farm listing in the marketplace to save it for quick weekly reordering.
          </p>
          <LiquidGlassButton variant="lime" size="sm" onClick={onBack}>
            Browse Marketplace
          </LiquidGlassButton>
        </LiquidGlassCard>
      ) : (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {favoriteProducts.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onSelectProduct={onSelectProduct}
            />
          ))}
        </div>
      )}
    </div>
  );
};
