import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Product,
  ProductCategory,
  FilterState,
  AdRequest,
  MediaPost,
  BuyerRequest,
  User,
  Review,
  isSellerRole
} from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { subscribeToFirebaseProducts } from '../services/firebaseProducts';
import { subscribeToFirebaseAdRequests, expireFirebaseAdRequest } from '../services/firebaseAdRequests';
import { subscribeToFirebaseBuyerRequests, markFirebaseRequestResponded } from '../services/firebaseRequests';
import { subscribeToFirebaseUsers } from '../services/firebaseUsers';
import { subscribeToFirebaseReviews, calculateFarmerRatingStats } from '../services/firebaseReviews';
import { createFirebaseNotification } from '../services/firebaseNotifications';
import { getAdLifecycle, isAdActiveNow } from '../utils/adLifecycle';
import { ProductCard } from './ProductCard';
import { CommunityShowcase } from './CommunityShowcase';
import { LiquidGlassCard, LiquidGlassButton } from './glass';
import heroPanoramaImg from '../assets/images/hero_farmland_sunrise_1794742072298.jpg';
import basketAccentImg from '../assets/images/signup_vegetable_basket_1794742072176.jpg';
import meadowLeafImg from '../assets/images/meadow_hills_backdrop_1794742070903.jpg';
import {
  Search,
  SlidersHorizontal,
  MapPin,
  Leaf,
  X,
  ArrowUpDown,
  Carrot,
  Apple,
  Wheat,
  Egg,
  Milk,
  Beef,
  Hexagon,
  Sprout,
  Flower2,
  Package,
  Layers,
  ChevronDown,
  Dna,
  ArrowRight,
  Clock,
  Star,
  ShieldCheck,
  MessageSquareReply,
  Calendar,
  Loader2,
  ClipboardList,
  Users,
  ShoppingBag,
  Flame
} from 'lucide-react';

interface MarketplaceProps {
  onSelectProduct: (product: Product) => void;
  onSelectFarmer: (farmerId: string) => void;
  onContactFarmer?: (product: Product) => void;
  onRequestQuote?: (post: MediaPost) => void;
  onRespondToBuyerRequest?: (request: BuyerRequest) => void;
  onOpenAuth?: (mode: 'login' | 'register') => void;
  onNavigate?: (view: string, data?: any) => void;
  externalSearchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
}

const CATEGORY_ICON_MAP: Record<string, React.ReactNode> = {
  'cat-breeding': <Dna className="w-4 h-4" />,
  'cat-veg': <Carrot className="w-4 h-4" />,
  'cat-fruits': <Apple className="w-4 h-4" />,
  'cat-grains': <Wheat className="w-4 h-4" />,
  'cat-fodder': <Wheat className="w-4 h-4" />,
  'cat-poultry': <Egg className="w-4 h-4" />,
  'cat-dairy': <Milk className="w-4 h-4" />,
  'cat-livestock': <Beef className="w-4 h-4" />,
  'cat-honey': <Hexagon className="w-4 h-4" />,
  'cat-herbs': <Sprout className="w-4 h-4" />,
  'cat-seeds': <Flower2 className="w-4 h-4" />,
  'cat-legumes': <Leaf className="w-4 h-4" />,
  'cat-other': <Package className="w-4 h-4" />
};

const PROVINCES = [
  'All Regions',
  'Harare',
  'Mashonaland East',
  'Mashonaland Central',
  'Mashonaland West',
  'Midlands',
  'Manicaland',
  'Bulawayo',
  'Matabeleland North',
  'Matabeleland South',
  'Masvingo'
];

export const Marketplace: React.FC<MarketplaceProps> = ({
  onSelectProduct,
  onSelectFarmer,
  onContactFarmer,
  onRequestQuote,
  onRespondToBuyerRequest,
  onOpenAuth,
  onNavigate,
  externalSearchQuery,
  onSearchQueryChange
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [allAds, setAllAds] = useState<AdRequest[]>([]);
  const [buyerRequests, setBuyerRequests] = useState<BuyerRequest[]>([]);
  const [farmers, setFarmers] = useState<User[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiredSyncedRef = useRef<Set<string>>(new Set());

  const [loading, setLoading] = useState<boolean>(true);
  const [requestsLoading, setRequestsLoading] = useState<boolean>(true);
  const [farmersLoading, setFarmersLoading] = useState<boolean>(true);
  const [showFiltersDrawer, setShowFiltersDrawer] = useState<boolean>(false);
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);
  const [showAllBuyerRequests, setShowAllBuyerRequests] = useState<boolean>(false);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  const [filters, setFilters] = useState<FilterState>({
    searchQuery: externalSearchQuery || '',
    category: 'all',
    province: 'All Regions',
    city: '',
    minPrice: undefined,
    maxPrice: undefined,
    availability: 'all',
    isOrganic: false,
    sortBy: 'newest'
  });

  useEffect(() => {
    if (externalSearchQuery !== undefined && externalSearchQuery !== filters.searchQuery) {
      setFilters(prev => ({ ...prev, searchQuery: externalSearchQuery }));
    }
  }, [externalSearchQuery]);

  const scrollToElement = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const applyClientFilters = (list: Product[], activeFilters: FilterState): Product[] => {
    const filtered = list.filter(p => {
      if (activeFilters.category !== 'all' && p.category !== activeFilters.category) return false;
      if (
        activeFilters.province &&
        activeFilters.province !== 'All Regions' &&
        p.location?.province !== activeFilters.province
      ) {
        return false;
      }
      if (activeFilters.city && activeFilters.city.trim()) {
        const cityMatch = (p.location?.city || '')
          .toLowerCase()
          .includes(activeFilters.city.trim().toLowerCase());
        if (!cityMatch) return false;
      }
      if (activeFilters.minPrice !== undefined && p.price < activeFilters.minPrice) return false;
      if (activeFilters.maxPrice !== undefined && p.price > activeFilters.maxPrice) return false;
      if (activeFilters.availability !== 'all' && p.availability !== activeFilters.availability) {
        return false;
      }
      if (activeFilters.isOrganic && !p.isOrganic) return false;
      if (activeFilters.searchQuery && activeFilters.searchQuery.trim()) {
        const q = activeFilters.searchQuery.trim().toLowerCase();
        const hay = `${p.name} ${p.description} ${p.categoryName} ${p.farmName} ${p.farmerName} ${
          p.location?.city || ''
        } ${p.location?.province || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (activeFilters.sortBy === 'price_asc') filtered.sort((a, b) => a.price - b.price);
    else if (activeFilters.sortBy === 'price_desc') filtered.sort((a, b) => b.price - a.price);
    else if (activeFilters.sortBy === 'rating') filtered.sort((a, b) => b.rating - a.rating);
    else if (activeFilters.sortBy === 'popular') {
      filtered.sort((a, b) => b.reviewsCount - a.reviewsCount);
    } else {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return filtered;
  };

  const loadData = async (overrideFilters?: FilterState) => {
    const activeFilters = overrideFilters || filters;
    setLoading(true);
    try {
      const [prodsData, catsData, hotDealsData] = await Promise.all([
        api.getProducts({
          searchQuery: activeFilters.searchQuery,
          category: activeFilters.category,
          province: activeFilters.province === 'All Regions' ? undefined : activeFilters.province,
          city: activeFilters.city,
          minPrice: activeFilters.minPrice,
          maxPrice: activeFilters.maxPrice,
          availability: activeFilters.availability,
          isOrganic: activeFilters.isOrganic,
          sortBy: activeFilters.sortBy
        }),
        api.getCategories(),
        api.getHotDeals().catch(() => [])
      ]);
      setProducts(prodsData);
      setCategories(catsData);
      if (hotDealsData && hotDealsData.length > 0) {
        setAllAds(prev => {
          const map = new Map<string, AdRequest>();
          prev.forEach(a => map.set(a.id, a));
          hotDealsData.forEach(a => map.set(a.id, a));
          return Array.from(map.values());
        });
      }
    } catch (err) {
      console.error('Failed to load marketplace products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const unsubscribe = subscribeToFirebaseProducts(undefined, fbProducts => {
      if (fbProducts && fbProducts.length > 0) {
        setProducts(prev => {
          const map = new Map<string, Product>();
          prev.forEach(p => map.set(p.id, p));
          fbProducts.forEach(p => map.set(p.id, p));
          return applyClientFilters(Array.from(map.values()), filters);
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, [
    filters.category,
    filters.province,
    filters.availability,
    filters.isOrganic,
    filters.sortBy,
    filters.searchQuery
  ]);

  useEffect(() => {
    const unsubAds = subscribeToFirebaseAdRequests(
      undefined,
      fbAds => {
        if (fbAds && fbAds.length > 0) {
          setAllAds(prev => {
            const map = new Map<string, AdRequest>();
            prev.forEach(a => {
              if (!fbAds.some(f => f.id === a.id)) {
                map.set(a.id, a);
              }
            });
            fbAds.forEach(a => map.set(a.id, a));
            return Array.from(map.values());
          });
        }
      },
      () => {}
    );

    const ticker = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      unsubAds();
      clearInterval(ticker);
    };
  }, []);

  useEffect(() => {
    allAds.forEach(ad => {
      const lifecycle = getAdLifecycle(ad, nowMs);
      if (
        lifecycle.effectiveStatus === 'expired' &&
        (ad.status === 'approved' || ad.status === 'active') &&
        !expiredSyncedRef.current.has(ad.id)
      ) {
        expiredSyncedRef.current.add(ad.id);
        expireFirebaseAdRequest(ad.id).catch(() => {});
      }
    });
  }, [allAds, nowMs]);

  useEffect(() => {
    let active = true;
    const mergeRequests = (incoming: BuyerRequest[]) => {
      setBuyerRequests(prev => {
        const map = new Map<string, BuyerRequest>();
        prev.forEach(r => map.set(r.id, r));
        incoming.forEach(r => map.set(r.id, r));
        return Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
    };

    api
      .getBuyerRequests()
      .then(list => {
        if (active && Array.isArray(list)) mergeRequests(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRequestsLoading(false);
      });

    const unsubRequests = subscribeToFirebaseBuyerRequests(
      undefined,
      fsRequests => {
        if (active && fsRequests.length > 0) mergeRequests(fsRequests);
        if (active) setRequestsLoading(false);
      },
      () => {
        if (active) setRequestsLoading(false);
      }
    );

    return () => {
      active = false;
      unsubRequests();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const mergeFarmers = (incoming: User[]) => {
      setFarmers(prev => {
        const map = new Map<string, User>();
        prev.forEach(u => map.set(u.id, u));
        incoming.forEach(u => {
          if (isSellerRole(u.role) && u.status === 'active') {
            map.set(u.id, u);
          } else {
            map.delete(u.id);
          }
        });
        return Array.from(map.values());
      });
    };

    const mergeReviews = (incoming: Review[]) => {
      setReviews(prev => {
        const map = new Map<string, Review>();
        prev.forEach(r => map.set(r.id, r));
        incoming.forEach(r => map.set(r.id, r));
        return Array.from(map.values());
      });
    };

    Promise.all([api.getUsers().catch(() => []), api.getReviews().catch(() => [])])
      .then(([usersList, reviewsList]) => {
        if (!active) return;
        if (Array.isArray(usersList)) mergeFarmers(usersList);
        if (Array.isArray(reviewsList)) mergeReviews(reviewsList);
      })
      .finally(() => {
        if (active) setFarmersLoading(false);
      });

    const unsubUsers = subscribeToFirebaseUsers(
      usersList => {
        if (active) {
          mergeFarmers(usersList);
          setFarmersLoading(false);
        }
      },
      () => {
        if (active) setFarmersLoading(false);
      }
    );

    const unsubReviews = subscribeToFirebaseReviews(
      {},
      fbReviews => {
        if (active && fbReviews.length > 0) mergeReviews(fbReviews);
      },
      () => {}
    );

    return () => {
      active = false;
      unsubUsers();
      unsubReviews();
    };
  }, []);

  const featuredAds = allAds.filter(ad => isAdActiveNow(ad, nowMs));

  const openBuyerRequests = useMemo(
    () => buyerRequests.filter(r => r.status === 'open' || r.status === 'in_discussion'),
    [buyerRequests]
  );

  const visibleBuyerRequests = showAllBuyerRequests
    ? openBuyerRequests
    : openBuyerRequests.slice(0, 3);

  const verifiedFarmerIds = useMemo(() => {
    const ids = new Set<string>();
    farmers.forEach(f => {
      if (f.farmerProfile?.verified || f.farmerProfile?.isVerified) {
        ids.add(f.id);
      }
    });
    return ids;
  }, [farmers]);

  const displayedProducts = useMemo(() => {
    if (!verifiedOnly) return products;
    if (verifiedFarmerIds.size === 0) return products;
    return products.filter(p => verifiedFarmerIds.has(p.farmerId));
  }, [products, verifiedOnly, verifiedFarmerIds]);

  const provincesCovered = useMemo(() => {
    const set = new Set<string>();
    products.forEach(p => {
      if (p.location?.province) set.add(p.location.province);
    });
    farmers.forEach(f => {
      if (f.location?.province) set.add(f.location.province);
    });
    return set.size;
  }, [products, farmers]);

  const farmerRatingsMap = useMemo(() => {
    const grouped = new Map<string, Review[]>();
    reviews.forEach(r => {
      if (!r.farmerId) return;
      const list = grouped.get(r.farmerId) || [];
      list.push(r);
      grouped.set(r.farmerId, list);
    });
    const statsMap = new Map<string, { averageRating: number; totalRatings: number }>();
    grouped.forEach((revs, farmerId) => {
      const stats = calculateFarmerRatingStats(revs);
      statsMap.set(farmerId, {
        averageRating: stats.averageRating,
        totalRatings: stats.totalRatings
      });
    });
    return statsMap;
  }, [reviews]);

  const featuredFarmers = useMemo(() => {
    return [...farmers]
      .sort((a, b) => {
        const aVer = Boolean(a.farmerProfile?.verified || a.farmerProfile?.isVerified) ? 1 : 0;
        const bVer = Boolean(b.farmerProfile?.verified || b.farmerProfile?.isVerified) ? 1 : 0;
        if (aVer !== bVer) return bVer - aVer;
        const aRev = farmerRatingsMap.get(a.id)?.totalRatings || a.farmerProfile?.totalReviews || 0;
        const bRev = farmerRatingsMap.get(b.id)?.totalRatings || b.farmerProfile?.totalReviews || 0;
        return bRev - aRev;
      })
      .slice(0, 4);
  }, [farmers, farmerRatingsMap]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchQueryChange) onSearchQueryChange(filters.searchQuery);
    loadData();
    scrollToElement('fresh-from-farmers');
  };

  const handleCategorySelect = (catId: string) => {
    const nextCat = filters.category === catId ? 'all' : catId;
    setFilters(prev => ({ ...prev, category: nextCat }));
  };

  const handleQuickTagClick = (tag: string) => {
    const nextFilters = { ...filters, searchQuery: tag };
    setFilters(nextFilters);
    if (onSearchQueryChange) onSearchQueryChange(tag);
    loadData(nextFilters);
  };

  const resetFilters = () => {
    const cleared: FilterState = {
      searchQuery: '',
      category: 'all',
      province: 'All Regions',
      city: '',
      minPrice: undefined,
      maxPrice: undefined,
      availability: 'all',
      isOrganic: false,
      sortBy: 'newest'
    };
    setVerifiedOnly(false);
    setFilters(cleared);
    if (onSearchQueryChange) onSearchQueryChange('');
    loadData(cleared);
  };

  const handleRespondToRequestAction = async (req: BuyerRequest) => {
    setRequestNotice(null);
    if (!user) {
      if (onOpenAuth) onOpenAuth('login');
      return;
    }

    if (!isSellerRole(user.role)) {
      if (user.role === 'buyer') {
        if (onNavigate) onNavigate('buyer_dashboard');
        else setRequestNotice('Manage or post your sourcing requests in Buyer Hub.');
      } else {
        setRequestNotice('Only registered farmers and fodder suppliers can submit quotes to buyer requests.');
      }
      return;
    }

    setRespondingRequestId(req.id);
    try {
      let updatedReq = req;
      try {
        updatedReq = await api.respondToBuyerRequest(req.id, user.id, user.name);
      } catch {
        const nextResponders = Array.from(
          new Set([...(req.respondedFarmerIds || []), user.id])
        );
        updatedReq = {
          ...req,
          status: 'in_discussion',
          respondedFarmerIds: nextResponders,
          responseCount: nextResponders.length,
          updatedAt: new Date().toISOString()
        };
      }

      await markFirebaseRequestResponded(req.id, user.id, req);
      await createFirebaseNotification({
        userId: req.buyerId,
        title: 'Farmer Responded to Your Request',
        message: `${user.farmerProfile?.farmName || user.name} responded regarding "${req.productName}".`,
        type: 'request',
        link: `/messages?requestId=${req.id}`,
        metadata: { requestId: req.id, farmerId: user.id }
      });

      setBuyerRequests(prev => prev.map(item => (item.id === updatedReq.id ? updatedReq : item)));
      if (onRespondToBuyerRequest) {
        onRespondToBuyerRequest(updatedReq);
      }
    } finally {
      setRespondingRequestId(null);
    }
  };

  const activeFiltersCount = [
    filters.category !== 'all',
    filters.province !== 'All Regions',
    filters.minPrice !== undefined,
    filters.maxPrice !== undefined,
    filters.availability !== 'all',
    filters.isOrganic,
    verifiedOnly,
    Boolean(filters.city?.trim())
  ].filter(Boolean).length;

  const greetingTitle = user
    ? `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`
    : 'Fresh Choices. Stronger Connections.';

  return (
    <div className="space-y-5 sm:space-y-7 pb-6 sm:pb-10">
      {/* 1. COMPACT SCENIC LIQUID GLASS HEADER BANNER */}
      <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden fb-glass">
        {!heroImgFailed && (
          <img
            src={heroPanoramaImg}
            alt="Sunlit green farmland valley"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-55"
          />
        )}
        {/* Near-Transparent Frosted / Obsidian Crystal Wash */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-white/58 via-white/36 to-white/10 dark:from-[#101114]/80 dark:via-[#101114]/56 dark:to-[#101114]/22 backdrop-blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/42 via-transparent to-transparent dark:from-white/10"
        />

        <div className="relative z-10 p-4 sm:p-6 lg:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 max-w-xl">
              <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-[#0D1117] dark:text-[#F5F7FA] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
                {greetingTitle} <span aria-hidden="true">👋</span>
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#1F2732] dark:text-[#B4BAC4] drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
                Welcome to FarmBridge, your direct agricultural marketplace across Zimbabwe.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <LiquidGlassButton
                id="hero-explore-marketplace-btn"
                variant="lime"
                size="sm"
                onClick={() => scrollToElement('fresh-from-farmers')}
              >
                <span>Shop Produce</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </LiquidGlassButton>

              {!user ? (
                <LiquidGlassButton
                  id="hero-join-farmer-btn"
                  variant="glass"
                  size="sm"
                  onClick={() => onOpenAuth && onOpenAuth('register')}
                >
                  <Users className="w-3.5 h-3.5 text-[#275E44] dark:text-[#B7E36D]" />
                  <span>Join as a Farmer</span>
                </LiquidGlassButton>
              ) : (
                <LiquidGlassButton
                  id="hero-meet-farmers-btn"
                  variant="glass"
                  size="sm"
                  onClick={() => scrollToElement('featured-farmers-section')}
                >
                  <Users className="w-3.5 h-3.5 text-[#275E44] dark:text-[#B7E36D]" />
                  <span>Farmers</span>
                </LiquidGlassButton>
              )}
            </div>
          </div>

          {/* Inline Search Bar inside Hero */}
          <form onSubmit={handleSearchSubmit} className="max-w-xl lg:hidden">
            <div className="flex items-center rounded-2xl fb-glass-subtle p-1">
              <Search className="w-4 h-4 text-[#475569] dark:text-[#9098A4] ml-2.5 shrink-0" />
              <input
                id="marketplace-search-input"
                type="text"
                value={filters.searchQuery}
                onChange={e => {
                  const val = e.target.value;
                  setFilters(prev => ({ ...prev, searchQuery: val }));
                  if (onSearchQueryChange) onSearchQueryChange(val);
                }}
                placeholder="Search products, farmers, or locations..."
                className="min-w-0 w-full px-2.5 py-1.5 bg-transparent text-[#0D1117] dark:text-[#F5F7FA] text-base sm:text-sm focus:outline-none placeholder:text-[#475569] dark:placeholder:text-[#9098A4]"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...filters, searchQuery: '' };
                    setFilters(next);
                    if (onSearchQueryChange) onSearchQueryChange('');
                    loadData(next);
                  }}
                  aria-label="Clear search"
                  className="p-1.5 text-[#475569] hover:text-[#0D1117] dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 fb-btn-accent font-semibold text-xs rounded-xl shrink-0 cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>

          {/* 4 Live Metric Stat Cards matching Reference Bento */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {loading ? '—' : products.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Products Available
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {farmersLoading ? '—' : farmers.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Verified Farmers
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {provincesCovered || '1'}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Regions Covered
                </div>
              </div>
            </div>

            <div className="rounded-2xl fb-glass-subtle p-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/28 text-[#275E44] dark:text-[#B7E36D] border border-white/60 dark:border-[#B7E36D]/30 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold text-[#0D1117] dark:text-[#F5F7FA] tabular-nums leading-none">
                  {featuredAds.length}
                </div>
                <div className="text-[11px] font-medium text-[#2B3440] dark:text-[#B4BAC4] truncate mt-1">
                  Hot Deals Active
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CATEGORY FILTER PILLS & COMPACT EXPLORER TOOLBAR */}
      <section id="fresh-from-farmers" className="space-y-4 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7] tracking-tight">
              Featured Products
            </h2>
            <p className="text-xs text-[#68717C] dark:text-[#8B929C] tabular-nums">
              {displayedProducts.length} {displayedProducts.length === 1 ? 'listing' : 'listings'} direct from local farms
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap">
            {/* Verified Farmers Toggle */}
            <div className="flex items-center p-1 rounded-full fb-glass-subtle text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setVerifiedOnly(false)}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  !verifiedOnly
                    ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/60 shadow-xs'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setVerifiedOnly(true)}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  verifiedOnly
                    ? 'bg-gradient-to-b from-[#D4F394]/95 to-[#B7E36D] text-[#16181D] border border-white/60 shadow-xs'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>Verified</span>
              </button>
            </div>

            {/* Region Dropdown */}
            <div className="relative shrink-0">
              <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <select
                id="sidebar-province-select"
                value={filters.province}
                onChange={e => setFilters(prev => ({ ...prev, province: e.target.value }))}
                aria-label="Filter by province"
                className="appearance-none fb-btn-glass text-xs font-medium rounded-full pl-8 pr-7 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#B7E36D]/40 cursor-pointer"
              >
                {PROVINCES.map(p => (
                  <option key={p} value={p} className="bg-white dark:bg-[#181A1E] text-[#16181D] dark:text-[#F5F5F7]">
                    {p}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#68717C] dark:text-[#8B929C] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Sort Dropdown */}
            <div className="relative shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#68717C] dark:text-[#8B929C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <select
                id="sort-by-select"
                value={filters.sortBy}
                onChange={e => setFilters(prev => ({ ...prev, sortBy: e.target.value as any }))}
                aria-label="Sort products"
                className="appearance-none fb-btn-glass text-xs font-medium rounded-full pl-8 pr-7 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#B7E36D]/40 cursor-pointer"
              >
                <option value="newest" className="bg-white dark:bg-[#181A1E]">Sort: Newest</option>
                <option value="price_asc" className="bg-white dark:bg-[#181A1E]">Price: Low to High</option>
                <option value="price_desc" className="bg-white dark:bg-[#181A1E]">Price: High to Low</option>
                <option value="rating" className="bg-white dark:bg-[#181A1E]">Highest Rated</option>
                <option value="popular" className="bg-white dark:bg-[#181A1E]">Most Popular</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#68717C] dark:text-[#8B929C] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Organic Pill */}
            <button
              type="button"
              onClick={() => setFilters(prev => ({ ...prev, isOrganic: !prev.isOrganic }))}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                filters.isOrganic
                  ? 'fb-btn-accent'
                  : 'fb-btn-glass text-[#525B66] dark:text-[#A1A1AA]'
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              <span>Organic</span>
            </button>

            {/* Filters Drawer Toggle */}
            <button
              id="toggle-filters-drawer-btn"
              type="button"
              onClick={() => setShowFiltersDrawer(!showFiltersDrawer)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeFiltersCount > 0 || showFiltersDrawer
                  ? 'bg-[#B7E36D]/22 border border-[#B7E36D]/75 text-[#38765A] dark:text-[#B7E36D] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'fb-btn-glass text-[#525B66] dark:text-[#A1A1AA]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {activeFiltersCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#B7E36D] text-[#16181D] text-[10px] flex items-center justify-center font-bold tabular-nums">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {(activeFiltersCount > 0 || filters.searchQuery) && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 px-2.5 py-1.5 text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Category Pills Row */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            id="category-card-all"
            type="button"
            onClick={() => handleCategorySelect('all')}
            className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              filters.category === 'all'
                ? 'bg-gradient-to-b from-[#D4F394]/95 via-[#B7E36D] to-[#A2D450]/95 text-[#16181D] border border-white/65 shadow-[0_6px_14px_-6px_rgba(132,184,52,0.48),inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'fb-glass-subtle text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>All Products</span>
          </button>

          {categories.map(cat => {
            const isSelected = filters.category === cat.id;
            return (
              <button
                key={cat.id}
                id={`category-card-${cat.slug}`}
                type="button"
                onClick={() => handleCategorySelect(cat.id)}
                className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-b from-[#D4F394]/95 via-[#B7E36D] to-[#A2D450]/95 text-[#16181D] border border-white/65 shadow-[0_6px_14px_-6px_rgba(132,184,52,0.48),inset_0_1px_0_rgba(255,255,255,0.75)]'
                    : 'fb-glass-subtle text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                {CATEGORY_ICON_MAP[cat.id] || <Carrot className="w-3.5 h-3.5" />}
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>

        {/* Expandable Filter Drawer */}
        {showFiltersDrawer && (
          <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl fb-glass space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-900/8 dark:border-white/10">
              <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs uppercase tracking-wider">
                Refine Marketplace Listings
              </h3>
              <button
                type="button"
                onClick={() => setShowFiltersDrawer(false)}
                className="p-1.5 rounded-full hover:bg-slate-900/6 dark:hover:bg-white/10 text-[#68717C] dark:text-[#8B929C] cursor-pointer"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-semibold text-[#525B66] dark:text-[#A1A1AA] block mb-1.5">
                  Max Price ($)
                </label>
                <input
                  type="number"
                  min="0"
                  max="1000"
                  value={filters.maxPrice || ''}
                  onChange={e =>
                    setFilters(prev => ({
                      ...prev,
                      maxPrice: e.target.value ? parseFloat(e.target.value) : undefined
                    }))
                  }
                  placeholder="e.g. 25"
                  className="w-full px-3.5 py-2 fb-input rounded-xl text-base sm:text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-[#525B66] dark:text-[#A1A1AA] block mb-1.5">
                  Availability
                </label>
                <select
                  value={filters.availability}
                  onChange={e => setFilters(prev => ({ ...prev, availability: e.target.value }))}
                  className="w-full px-3.5 py-2 fb-input rounded-xl text-base sm:text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="available">In Stock Only</option>
                  <option value="low_stock">Low Stock Alerts</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-[#525B66] dark:text-[#A1A1AA] block mb-1.5">
                  City / Town
                </label>
                <input
                  type="text"
                  value={filters.city}
                  onChange={e => setFilters(prev => ({ ...prev, city: e.target.value }))}
                  placeholder="e.g. Bulawayo, Harare"
                  className="w-full px-3.5 py-2 fb-input rounded-xl text-base sm:text-xs"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 flex justify-end gap-2">
              <LiquidGlassButton variant="glass" size="xs" onClick={resetFilters}>
                Reset
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="lime"
                size="xs"
                onClick={() => {
                  loadData();
                  setShowFiltersDrawer(false);
                }}
              >
                Apply Filters
              </LiquidGlassButton>
            </div>
          </div>
        )}

        {/* Contextual Specialty Callouts */}
        {filters.category === 'cat-breeding' && (
          <div className="p-4 rounded-2xl fb-glass flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#B7E36D] text-[#16181D] flex items-center justify-center shrink-0">
              <Dna className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7]">
                Breeding, Crossbreeds &amp; Hybrids
              </h3>
              <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                Verified F1 crossbred livestock, disease-resilient hybrid poultry, and certified seed varieties directly from local breeders.
              </p>
            </div>
          </div>
        )}

        {filters.category === 'cat-fodder' && (
          <div className="p-4 rounded-2xl fb-glass flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-[#16181D] flex items-center justify-center shrink-0">
              <Wheat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7]">
                Fodder, Hay Bales &amp; Animal Feed
              </h3>
              <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                High-protein lucerne hay bales, maize silage, Rhodes grass, and livestock feed concentrates from regional suppliers.
              </p>
            </div>
          </div>
        )}

        {/* Main Products Grid */}
        {loading ? (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="rounded-2xl sm:rounded-3xl fb-glass overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200 dark:bg-white/6" />
                <div className="p-3 sm:p-4 space-y-2.5">
                  <div className="h-3 bg-slate-200 dark:bg-white/10 rounded w-1/3" />
                  <div className="h-4 bg-slate-200 dark:bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-slate-200 dark:bg-white/8 rounded w-2/3" />
                  <div className="h-8 bg-slate-200 dark:bg-white/8 rounded-xl w-full mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-3xl fb-glass space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] flex items-center justify-center mx-auto">
              <Sprout className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm sm:text-base">
                No produce matches your filters
              </h3>
              <p className="text-xs text-[#525B66] dark:text-[#A1A1AA]">
                Try clearing your search term or selecting a broader region to explore available harvests.
              </p>
            </div>
            <LiquidGlassButton variant="lime" size="sm" onClick={resetFilters}>
              Reset All Filters
            </LiquidGlassButton>
          </div>
        ) : (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {displayedProducts.map(product => (
              <ProductCard
                key={product.id}
                product={product}
                onSelectProduct={onSelectProduct}
                onContactFarmer={onContactFarmer}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3. TOP FARMERS ("Meet Our Farmers") */}
      <section
        id="featured-farmers-section"
        className="space-y-4 pt-1 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7] tracking-tight">
              Top Farmers
            </h2>
            <p className="text-xs text-[#68717C] dark:text-[#8B929C]">
              Verified regional growers and fodder suppliers on FarmBridge.
            </p>
          </div>
        </div>

        {farmersLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-44 rounded-3xl fb-glass animate-pulse" />
            ))}
          </div>
        ) : featuredFarmers.length === 0 ? (
          <LiquidGlassCard className="p-6 text-center text-xs text-[#525B66] dark:text-[#A1A1AA]">
            Registered farmers and suppliers will appear here as they join FarmBridge.
          </LiquidGlassCard>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {featuredFarmers.map(farmer => {
              const farmName =
                farmer.farmerProfile?.farmName ||
                (farmer.role === 'fodder_supplier'
                  ? `${farmer.name}'s Fodder Supply`
                  : `${farmer.name}'s Farm`);
              const isVerified = Boolean(
                farmer.farmerProfile?.verified || farmer.farmerProfile?.isVerified
              );
              const liveRating = farmerRatingsMap.get(farmer.id);
              const reviewCount =
                liveRating?.totalRatings ?? farmer.farmerProfile?.totalReviews ?? 0;
              const avgRating =
                liveRating && liveRating.totalRatings > 0
                  ? liveRating.averageRating
                  : farmer.farmerProfile?.rating || 0;
              const avatarFailed = failedImgs[`farmer-${farmer.id}`];

              return (
                <LiquidGlassCard
                  key={farmer.id}
                  interactive
                  onClick={() => onSelectFarmer(farmer.id)}
                  className="p-3.5 sm:p-4 flex flex-col items-center text-center justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-2.5 w-full">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 mx-auto rounded-full bg-slate-200 dark:bg-[#181A1E] border-2 border-[#B7E36D]/60 overflow-hidden flex items-center justify-center shadow-xs">
                      {farmer.avatar && !avatarFailed ? (
                        <img
                          src={farmer.avatar}
                          alt={farmName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImgs(prev => ({ ...prev, [`farmer-${farmer.id}`]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-bold text-sm text-[#38765A] dark:text-[#B7E36D]">
                          {farmName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center justify-center gap-1">
                        <h3 className="font-bold text-xs sm:text-sm text-[#16181D] dark:text-[#F5F5F7] truncate">
                          {farmName}
                        </h3>
                        {isVerified && (
                          <ShieldCheck
                            className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0"
                            aria-label="Verified Producer"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-[#68717C] dark:text-[#8B929C] truncate mt-0.5">
                        {farmer.location?.city || 'Harare'}, {farmer.location?.province || 'Zimbabwe'}
                      </p>
                    </div>
                  </div>

                  <div className="w-full pt-2 border-t border-slate-900/6 dark:border-white/8 flex items-center justify-between text-[11px]">
                    {reviewCount > 0 && avgRating > 0 ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#16181D] dark:text-[#F5F5F7] tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{avgRating.toFixed(1)}</span>
                      </span>
                    ) : (
                      <span className="text-[#68717C] dark:text-[#8B929C]">Verified</span>
                    )}
                    <span className="font-semibold text-[#38765A] dark:text-[#B7E36D]">
                      View Farm →
                    </span>
                  </div>
                </LiquidGlassCard>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. PROMOTED HARVEST DEALS ("Hot Deals") */}
      {featuredAds.length > 0 && (
        <section id="featured-advertisements-section" className="space-y-4 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7] tracking-tight flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Hot Harvest Deals</span>
              </h2>
              <p className="text-xs text-[#68717C] dark:text-[#8B929C]">
                Admin-approved seasonal discounts currently live on FarmBridge.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full fb-glass-subtle text-[11px] font-semibold text-[#16181D] dark:text-[#F5F5F7] tabular-nums self-start sm:self-auto">
              {featuredAds.length} active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {featuredAds.map(deal => {
              const lifecycle = getAdLifecycle(deal, nowMs);
              const adImgFailed = failedImgs[`ad-${deal.id}`];
              return (
                <LiquidGlassCard
                  key={deal.id}
                  interactive
                  className="p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#B7E36D] text-[#16181D] font-bold text-[10px]">
                        {deal.discountPercentage
                          ? `${deal.discountPercentage}% Off`
                          : deal.discountText || 'Hot Deal'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectFarmer(deal.farmerId)}
                        className="text-[#38765A] dark:text-[#B7E36D] font-semibold truncate max-w-[150px] hover:underline cursor-pointer"
                      >
                        {deal.farmName || deal.farmerName}
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-200 dark:bg-[#181A1E] border border-slate-900/8 dark:border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                        {deal.productImage && !adImgFailed ? (
                          <img
                            src={deal.productImage}
                            alt={deal.dealHeadline}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImgs(prev => ({ ...prev, [`ad-${deal.id}`]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Sprout className="w-6 h-6 text-[#38765A] dark:text-[#B7E36D]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-sm text-[#16181D] dark:text-[#F5F5F7] leading-snug line-clamp-1">
                          {deal.dealHeadline}
                        </h3>
                        <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] line-clamp-1 mt-0.5">
                          {deal.dealDescription || deal.productName}
                        </p>
                        <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                          {deal.specialPrice ? (
                            <>
                              <span className="text-base font-bold text-[#38765A] dark:text-[#B7E36D]">
                                ${deal.specialPrice.toFixed(2)}
                              </span>
                              {deal.productPrice && (
                                <span className="text-xs text-[#68717C] line-through">
                                  ${deal.productPrice.toFixed(2)}
                                </span>
                              )}
                            </>
                          ) : deal.productPrice ? (
                            <span className="text-base font-bold text-[#38765A] dark:text-[#B7E36D]">
                              ${deal.productPrice.toFixed(2)}
                            </span>
                          ) : null}
                          {deal.productUnit && (
                            <span className="text-xs text-[#68717C] dark:text-[#8B929C]">
                              / {deal.productUnit}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#68717C] dark:text-[#8B929C] font-medium flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                      {lifecycle.remainingLabel}
                    </span>

                    <LiquidGlassButton
                      variant="lime"
                      size="xs"
                      onClick={() => {
                        if (deal.productId) {
                          const targetProd = products.find(p => p.id === deal.productId);
                          if (targetProd) {
                            onSelectProduct(targetProd);
                            return;
                          }
                          handleQuickTagClick(deal.productName || deal.dealHeadline);
                        } else {
                          onSelectFarmer(deal.farmerId);
                        }
                      }}
                    >
                      <span>{deal.productId ? 'View Offer' : 'Visit Farm'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </LiquidGlassButton>
                  </div>
                </LiquidGlassCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. FARMBRIDGE COMMUNITY CAROUSEL */}
      <CommunityShowcase
        onSelectFarmer={onSelectFarmer}
        onRequestQuote={post => {
          if (onRequestQuote) {
            onRequestQuote(post);
          } else {
            onSelectFarmer(post.farmerId);
          }
        }}
      />

      {/* 6. BUYER REQUESTS ("What Buyers Are Looking For") */}
      <section
        id="buyer-requests-section"
        className="space-y-4 pt-1 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#16181D] dark:text-[#F5F5F7] tracking-tight">
              Buyer Requests
            </h2>
            <p className="text-xs text-[#68717C] dark:text-[#8B929C]">
              Active sourcing requests from verified buyers. Farmers and fodder suppliers can reply directly.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {openBuyerRequests.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllBuyerRequests(prev => !prev)}
                className="text-xs font-semibold text-[#38765A] dark:text-[#B7E36D] hover:underline cursor-pointer"
              >
                {showAllBuyerRequests
                  ? 'Show Fewer'
                  : `View all (${openBuyerRequests.length})`}
              </button>
            )}
            {user?.role === 'buyer' && onNavigate && (
              <LiquidGlassButton
                variant="lime"
                size="xs"
                onClick={() => onNavigate('buyer_dashboard')}
              >
                Post a Request
              </LiquidGlassButton>
            )}
          </div>
        </div>

        {requestNotice && (
          <div className="p-3 rounded-2xl fb-glass text-xs text-[#16181D] dark:text-[#F5F5F7] flex items-center justify-between gap-3">
            <span>{requestNotice}</span>
            <button
              type="button"
              onClick={() => setRequestNotice(null)}
              className="text-[#68717C] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {requestsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-44 rounded-3xl fb-glass animate-pulse" />
            ))}
          </div>
        ) : visibleBuyerRequests.length === 0 ? (
          <LiquidGlassCard className="p-6 text-center space-y-2">
            <ClipboardList className="w-7 h-7 text-[#38765A] dark:text-[#B7E36D] mx-auto" />
            <h3 className="text-sm font-bold text-[#16181D] dark:text-[#F5F5F7]">
              No Open Buyer Requests Right Now
            </h3>
            <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-md mx-auto">
              Buyers looking for specific volumes or crops can post sourcing requests from their Buyer Hub.
            </p>
          </LiquidGlassCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {visibleBuyerRequests.map(req => {
              const hasResponded = Boolean(user && (req.respondedFarmerIds || []).includes(user.id));
              const statusLabel = req.status === 'in_discussion' ? 'In Discussion' : 'Open';
              return (
                <LiquidGlassCard
                  key={req.id}
                  interactive
                  className="p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#38765A] dark:text-[#B7E36D]">
                          {req.categoryName || 'Produce Request'}
                        </span>
                        <h3 className="font-bold text-sm sm:text-base text-[#16181D] dark:text-[#F5F5F7] leading-snug line-clamp-1 mt-0.5">
                          {req.productName}
                        </h3>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full bg-[#B7E36D]/25 text-[#38765A] dark:text-[#B7E36D] text-[10px] font-bold flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#38765A] dark:bg-[#B7E36D]" />
                        {statusLabel}
                      </span>
                    </div>

                    {req.description && (
                      <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                        {req.description}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs text-[#525B66] dark:text-[#A1A1AA] pt-1">
                      <div className="flex items-center gap-1.5 truncate">
                        <Package className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                        <span className="font-medium truncate text-[#16181D] dark:text-[#F5F5F7]">
                          {req.quantityRequired}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                        <span className="truncate">{req.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#68717C] dark:text-[#8B929C]">
                        <Calendar className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                        <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                      </div>
                      {req.preferredPrice !== undefined && (
                        <div className="text-[11px] font-bold text-[#38765A] dark:text-[#B7E36D] tabular-nums">
                          Target: ${req.preferredPrice.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-900/8 dark:border-white/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#68717C] dark:text-[#8B929C] font-medium tabular-nums">
                      {req.responseCount || 0} {(req.responseCount || 0) === 1 ? 'response' : 'responses'}
                    </span>

                    <LiquidGlassButton
                      variant="lime"
                      size="xs"
                      disabled={respondingRequestId === req.id}
                      onClick={() => handleRespondToRequestAction(req)}
                    >
                      {respondingRequestId === req.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageSquareReply className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {!user
                          ? 'Respond'
                          : isSellerRole(user.role)
                          ? hasResponded
                            ? 'Continue Chat'
                            : 'Respond'
                          : user.role === 'buyer'
                          ? 'Buyer Hub'
                          : 'View'}
                      </span>
                    </LiquidGlassButton>
                  </div>
                </LiquidGlassCard>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
