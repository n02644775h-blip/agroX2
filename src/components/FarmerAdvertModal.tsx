import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  createFirebaseAdRequest,
  subscribeToFirebaseAdRequests
} from '../services/firebaseAdRequests';
import { uploadMediaAsset } from '../services/firebaseStorage';
import { getAdLifecycle, getAdStatusBadgeMeta, formatAdDate } from '../utils/adLifecycle';
import { Product, AdRequest } from '../types';
import { LiquidGlassModal, LiquidGlassButton } from './glass';
import {
  Megaphone,
  Flame,
  DollarSign,
  Upload,
  CheckCircle2,
  Clock,
  AlertCircle,
  Tag,
  ShieldCheck,
  Info,
  Sliders,
  Check,
  RefreshCw,
  Sparkles,
  FileText
} from 'lucide-react';

interface FarmerAdvertModalProps {
  onClose: () => void;
  onSuccess?: () => void;
  products: Product[];
}

const SAMPLE_POP_RECEIPTS = [
  {
    name: 'EcoCash Mobile Money Receipt ($14.00)',
    url: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&q=80&w=800'
  },
  {
    name: 'InnBucks Retail Voucher POP ($7.00)',
    url: 'https://images.unsplash.com/photo-1554224154-26032ffc0d07?auto=format&fit=crop&q=80&w=800'
  }
];

export const FarmerAdvertModal: React.FC<FarmerAdvertModalProps> = ({
  onClose,
  onSuccess,
  products = []
}) => {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [myAds, setMyAds] = useState<AdRequest[]>([]);
  const [loadingAds, setLoadingAds] = useState(true);
  const [activeTab, setActiveTab] = useState<'create' | 'my_campaigns'>('create');

  const hasProducts = products && products.length > 0;
  const [produceMode, setProduceMode] = useState<'catalog' | 'custom'>(
    hasProducts ? 'catalog' : 'custom'
  );

  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');

  const [customProduceName, setCustomProduceName] = useState('');
  const [customPrice, setCustomPrice] = useState('1.50');
  const [customUnit, setCustomUnit] = useState(user?.role === 'fodder_supplier' ? 'bale' : 'kg');
  const [customCategory, setCustomCategory] = useState(
    user?.role === 'fodder_supplier' ? 'Fodder & Animal Feed' : 'Vegetables'
  );
  const [customImageUrl] = useState('');

  const [dealHeadline, setDealHeadline] = useState('');
  const [dealDescription, setDealDescription] = useState('');
  const [discountPercentage, setDiscountPercentage] = useState<number>(20);
  const [specialPrice, setSpecialPrice] = useState<string>('');
  const [days, setDays] = useState<number>(7);
  const [paymentMethod, setPaymentMethod] = useState<
    'ecocash' | 'onemoney' | 'innbucks' | 'bank_transfer' | 'cash'
  >('ecocash');
  const [paymentReference, setPaymentReference] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [popUrl, setPopUrl] = useState<string>(SAMPLE_POP_RECEIPTS[0].url);
  const [popFileName, setPopFileName] = useState<string>('EcoCash_POP_Payment_Receipt.jpg');
  const [isCompressingPop, setIsCompressingPop] = useState(false);
  const [popUploadProgress, setPopUploadProgress] = useState<number>(0);
  const [popUploadNotice, setPopUploadNotice] = useState<string>('');
  const popAbortRef = useRef<AbortController | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSuccess, setFormSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0];

  useEffect(() => {
    if (products && products.length > 0 && !selectedProductId) {
      setSelectedProductId(products[0].id);
      setProduceMode('catalog');
    }
  }, [products, selectedProductId]);

  useEffect(() => {
    if (produceMode === 'catalog' && selectedProduct) {
      if (!dealHeadline || dealHeadline.startsWith('🔥 Special Harvest Deal:')) {
        setDealHeadline(`🔥 Special Harvest Deal: ${selectedProduct.name}`);
      }
      if (selectedProduct.price) {
        const discounted = (selectedProduct.price * (1 - discountPercentage / 100)).toFixed(2);
        setSpecialPrice(discounted);
      }
    } else if (produceMode === 'custom' && customProduceName) {
      if (!dealHeadline || dealHeadline.startsWith('🔥 Special Harvest Deal:')) {
        setDealHeadline(`🔥 Special Harvest Deal: ${customProduceName}`);
      }
    }
  }, [selectedProductId, selectedProduct, produceMode, customProduceName, discountPercentage]);

  const farmerId = user?.id || (user as any)?.uid || '';

  const loadMyAds = async () => {
    if (!farmerId) return;
    setLoadingAds(true);
    try {
      const list = await api.getAdRequests({ farmerId });
      if (list && Array.isArray(list)) {
        setMyAds((prev) => {
          const map = new Map<string, AdRequest>();
          prev.forEach((a) => map.set(a.id, a));
          list.forEach((a) => map.set(a.id, a));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
    } catch (err) {
      console.warn('Could not fetch ad requests from API:', err);
    } finally {
      setLoadingAds(false);
    }
  };

  useEffect(() => {
    if (!farmerId) return;

    const unsubscribe = subscribeToFirebaseAdRequests(
      { farmerId },
      (fbAds) => {
        if (fbAds && fbAds.length > 0) {
          setMyAds((prev) => {
            const map = new Map<string, AdRequest>();
            prev.forEach((a) => map.set(a.id, a));
            fbAds.forEach((a) => map.set(a.id, a));
            return Array.from(map.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
          setLoadingAds(false);
        }
      },
      (err) => {
        console.warn('Firestore adRequests listener warning:', err);
      }
    );

    loadMyAds();

    const ticker = setInterval(() => setNowMs(Date.now()), 30000);

    return () => {
      unsubscribe();
      clearInterval(ticker);
    };
  }, [farmerId]);

  const handleDiscountChange = (pct: number) => {
    setDiscountPercentage(pct);
    const basePrice =
      produceMode === 'catalog' ? selectedProduct?.price : parseFloat(customPrice) || 0;
    if (basePrice) {
      const discounted = (basePrice * (1 - pct / 100)).toFixed(2);
      setSpecialPrice(discounted);
    }
  };

  const handleCancelPopUpload = () => {
    popAbortRef.current?.abort();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const controller = new AbortController();
    popAbortRef.current = controller;

    setIsCompressingPop(true);
    setPopUploadProgress(5);
    setPopUploadNotice('');
    setErrorMsg('');

    try {
      const result = await uploadMediaAsset({
        file,
        folder: 'pop',
        userId: farmerId || 'farmer-1',
        allowVideo: false,
        allowPdf: true,
        compressImages: true,
        maxDimension: 1000,
        onProgress: (pct) => setPopUploadProgress(pct),
        signal: controller.signal
      });

      if (result.canceled) {
        setErrorMsg('Proof of payment upload cancelled.');
        return;
      }

      if (!result.ok || !result.url) {
        setErrorMsg(result.errorMessage || 'Failed to upload proof of payment.');
        return;
      }

      setPopUrl(result.url);
      setPopFileName(result.fileName || file.name);
      setPopUploadNotice('Proof of payment uploaded successfully!');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to upload proof of payment.');
    } finally {
      if (popAbortRef.current === controller) {
        popAbortRef.current = null;
      }
      setIsCompressingPop(false);
      setPopUploadProgress(0);
    }
  };

  const totalFee = days * 1.0;

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('Please log in to submit an advertising request.');
      return;
    }

    const currentFarmerId = user.id || (user as any)?.uid || 'farmer-1';
    const isCustom = produceMode === 'custom' || !hasProducts;

    const prodName = isCustom
      ? customProduceName.trim()
      : selectedProduct?.name || 'Farm Produce';
    const parsedCustomPrice = parseFloat(customPrice);
    const prodPrice = isCustom
      ? Number.isFinite(parsedCustomPrice) && parsedCustomPrice >= 0
        ? parsedCustomPrice
        : undefined
      : typeof selectedProduct?.price === 'number' && Number.isFinite(selectedProduct.price)
        ? selectedProduct.price
        : undefined;
    const prodUnit = isCustom ? customUnit.trim() || 'kg' : selectedProduct?.unit || 'kg';
    const prodCategory = isCustom
      ? customCategory
      : selectedProduct?.categoryName || selectedProduct?.category || 'Fresh Produce';
    const defaultImg =
      customCategory === 'Fodder & Animal Feed' || user.role === 'fodder_supplier'
        ? 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800'
        : 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800';
    const prodImage = isCustom
      ? customImageUrl.trim() || defaultImg
      : selectedProduct?.images?.[0] || defaultImg;

    if (isCustom && !prodName) {
      setErrorMsg('Please enter the name of the produce or fodder you want to advertise.');
      return;
    }

    const finalHeadline = dealHeadline.trim() || `🔥 Special Harvest Deal: ${prodName}`;
    if (!finalHeadline) {
      setErrorMsg('Please provide a campaign headline.');
      return;
    }

    if (!popUrl) {
      setErrorMsg('Please upload a Proof of Payment (POP) screenshot or select a sample.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const finalDays = Math.min(Math.max(Math.round(Number(days)) || 1, 1), 30);
      const dailyRate = 1.0;
      const totalAmount = finalDays * dailyRate;
      const rawDiscount = Number(discountPercentage);
      const discountPct = Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : undefined;
      const parsedSpecial = specialPrice ? parseFloat(specialPrice) : NaN;
      const safeSpecialPrice =
        Number.isFinite(parsedSpecial) && parsedSpecial > 0 ? parsedSpecial : undefined;
      const discountText = discountPct
        ? `${discountPct}% OFF`
        : safeSpecialPrice !== undefined
          ? `Special: $${safeSpecialPrice.toFixed(2)}`
          : 'PROMO DEAL';

      const payload: Partial<AdRequest> = {
        farmerId: currentFarmerId,
        farmerName: user.name || 'Farmer',
        farmerAvatar: user.avatar || '',
        farmName:
          user.farmerProfile?.farmName ||
          `${user.name || 'Farmer'}'s ${user.role === 'fodder_supplier' ? 'Fodder Supply' : 'Farm'}`,
        farmerEmail: user.email || '',
        farmerPhone: user.phone || '',
        productId: isCustom ? undefined : selectedProduct?.id,
        productName: prodName,
        productImage: prodImage,
        productPrice: prodPrice,
        productUnit: prodUnit,
        category: prodCategory,
        categoryName: prodCategory,
        dealHeadline: finalHeadline,
        dealDescription:
          dealDescription.trim() ||
          `Special promotional offer for ${prodName} direct from ${user.farmerProfile?.farmName || user.name || 'our farm'}.`,
        discountPercentage: discountPct,
        specialPrice: safeSpecialPrice,
        discountText,
        days: finalDays,
        durationDays: finalDays,
        dailyRate,
        totalAmount,
        totalFee: totalAmount,
        proofOfPaymentUrl: popUrl,
        proofOfPaymentFileName: popFileName || 'Proof_of_Payment.jpg',
        paymentMethod,
        paymentReference: paymentReference.trim() || `TXN-${Date.now().toString().slice(-6)}`,
        status: 'sent'
      };

      let savedFbAd: AdRequest | null = null;
      try {
        savedFbAd = await createFirebaseAdRequest(payload);
      } catch (fbErr) {
        console.warn('Firestore ad save warning:', fbErr);
      }

      try {
        await api.createAdRequest({
          ...payload,
          id: savedFbAd?.id
        });
      } catch (apiErr) {
        console.warn('API store ad sync warning:', apiErr);
        if (!savedFbAd) {
          throw apiErr;
        }
      }

      setFormSuccess(true);
      await loadMyAds();

      setTimeout(() => {
        setFormSuccess(false);
        setActiveTab('my_campaigns');
      }, 1200);

      if (onSuccess) onSuccess();
    } catch (err: any) {
      console.error('Failed to create ad request:', err);
      setErrorMsg(err?.message || 'Failed to submit advertising request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LiquidGlassModal
      id="farmer-advert-modal-dialog"
      isOpen
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      icon={<Flame className="w-5 h-5 text-amber-500 fill-amber-500" />}
      title="Hot Deals & Featured Promotions ($1/Day)"
      subtitle="Boost your harvest visibility on the marketplace homepage with verified admin approval"
    >
      {/* Hidden compatibility ID for close button */}
      <span id="close-farmer-advert-modal-btn" className="sr-only" onClick={onClose} />

      {/* Tab Toggle Navigation */}
      <div className="px-4 sm:px-6 pt-3 bg-[#F5F6F8]/80 dark:bg-[#1F2227]/80 border-b border-slate-900/8 dark:border-white/10 flex items-center gap-2 text-xs font-bold shrink-0 overflow-x-auto">
        <button
          id="tab-request-advert-btn"
          type="button"
          onClick={() => setActiveTab('create')}
          className={`px-4 py-2.5 rounded-t-2xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
            activeTab === 'create'
              ? 'bg-white dark:bg-[#24272C] border-[#38765A] dark:border-[#B7E36D] text-[#16181D] dark:text-[#F5F5F7] shadow-xs'
              : 'border-transparent text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
          }`}
        >
          <Megaphone className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
          <span>Request New Advertisement</span>
        </button>

        <button
          id="tab-my-campaigns-btn"
          type="button"
          onClick={() => setActiveTab('my_campaigns')}
          className={`px-4 py-2.5 rounded-t-2xl transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === 'my_campaigns'
              ? 'bg-white dark:bg-[#24272C] border-[#38765A] dark:border-[#B7E36D] text-[#16181D] dark:text-[#F5F5F7] shadow-xs'
              : 'border-transparent text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
          }`}
        >
          <Clock className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
          <span>Advertising Requests &amp; State</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#B7E36D] text-[#101114] text-[10px] font-extrabold tabular-nums">
            {myAds.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Create Request */}
      {activeTab === 'create' && (
        <form onSubmit={handleSubmitAd} className="p-4 sm:p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {formSuccess && (
            <div className="p-4 rounded-xl bg-[#B7E36D]/20 border border-[#38765A]/25 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>
                Advertising request submitted successfully! Status is now:{' '}
                <strong>Pending Admin Review</strong>
              </span>
            </div>
          )}

          {/* Step 1: Select Produce */}
          <div className="fb-glass-subtle p-4 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-1.5 text-xs uppercase tracking-wider">
                <Tag className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                <span>1. Select Produce to Feature</span>
              </label>
              {hasProducts && (
                <div className="flex items-center gap-1 fb-glass-subtle p-0.5 rounded-xl text-[11px]">
                  <button
                    type="button"
                    onClick={() => setProduceMode('catalog')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      produceMode === 'catalog'
                        ? 'bg-[#B7E36D] text-[#101114]'
                        : 'text-[#525B66] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Listed Products
                  </button>
                  <button
                    type="button"
                    onClick={() => setProduceMode('custom')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      produceMode === 'custom'
                        ? 'bg-[#B7E36D] text-[#101114]'
                        : 'text-[#525B66] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Custom Harvest
                  </button>
                </div>
              )}
            </div>

            {produceMode === 'catalog' && hasProducts ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pr-1">
                {products.map((prod) => {
                  const isSelected = selectedProductId === prod.id;
                  return (
                    <div
                      key={prod.id}
                      onClick={() => setSelectedProductId(prod.id)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                        isSelected
                          ? 'bg-[#B7E36D]/16 border-[#38765A] dark:border-[#B7E36D] ring-1 ring-[#B7E36D]/60 shadow-xs'
                          : 'bg-white/80 dark:bg-white/5 border-slate-900/10 dark:border-white/10 hover:border-[#38765A]/45 dark:hover:border-[#B7E36D]/45'
                      }`}
                    >
                      <img
                        src={
                          prod.images?.[0] ||
                          'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800'
                        }
                        alt={prod.name}
                        className="w-12 h-12 rounded-xl object-cover bg-white dark:bg-[#24272C] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{prod.name}</div>
                        <div className="text-[#525B66] dark:text-[#A1A1AA] text-[11px] tabular-nums">
                          ${prod.price.toFixed(2)} / {prod.unit} • Stock: {prod.quantityAvailable}
                        </div>
                      </div>
                      {isSelected && (
                        <div className="w-5 h-5 rounded-full bg-[#B7E36D] text-[#101114] flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3 bg-white/80 dark:bg-white/5 p-4 rounded-2xl border border-slate-900/10 dark:border-white/10">
                <div className="flex items-center gap-1.5 text-[#525B66] dark:text-[#A1A1AA] text-[11px]">
                  <Sparkles className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                  <span>
                    Promote your harvest, bulk produce, or seasonal special direct to customers:
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                      Produce / Harvest Name *
                    </label>
                    <input
                      type="text"
                      value={customProduceName}
                      onChange={(e) => setCustomProduceName(e.target.value)}
                      placeholder="e.g. Farm-Fresh Roma Tomatoes or Butternut"
                      className="fb-input w-full px-3 py-2 rounded-xl font-semibold text-base sm:text-xs"
                      required={produceMode === 'custom' || !hasProducts}
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Category</label>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="fb-input w-full px-3 py-2 rounded-xl text-base sm:text-xs"
                    >
                      <option value="Vegetables">Vegetables</option>
                      <option value="Fruits">Fruits</option>
                      <option value="Grains & Cereals">Grains &amp; Cereals</option>
                      <option value="Fodder & Animal Feed">Fodder &amp; Animal Feed</option>
                      <option value="Livestock & Poultry">Livestock &amp; Poultry</option>
                      <option value="Dairy & Eggs">Dairy &amp; Eggs</option>
                      <option value="Tubers">Tubers</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                      Regular Price ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={customPrice}
                      onChange={(e) => setCustomPrice(e.target.value)}
                      placeholder="1.50"
                      className="fb-input w-full px-3 py-2 rounded-xl font-bold tabular-nums text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Unit of Sale</label>
                    <input
                      type="text"
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value)}
                      placeholder="kg, crate, bag, bunch"
                      className="fb-input w-full px-3 py-2 rounded-xl text-base sm:text-xs"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Campaign Duration Slider */}
          <div className="bg-amber-500/12 p-4 sm:p-5 rounded-3xl border border-amber-500/30 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <label className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                  <span>2. Campaign Duration &amp; Pricing Slider</span>
                </label>
                <p className="text-[#525B66] dark:text-[#A1A1AA] text-xs">
                  Flat promotional fee of <strong>$1.00 per day</strong> (Range: 1 to 30 days)
                </p>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="text-2xl font-black text-[#16181D] dark:text-[#F5F5F7]">${totalFee.toFixed(2)}</div>
                <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] font-semibold">
                  {days} {days === 1 ? 'day' : 'days'} @ $1/day
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <input
                id="ad-days-slider"
                type="range"
                min={1}
                max={30}
                step={1}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-900/15 dark:bg-white/15 rounded-lg appearance-none cursor-pointer accent-[#38765A] dark:accent-[#B7E36D]"
              />
              <div className="flex justify-between text-[11px] text-[#525B66] dark:text-[#A1A1AA] font-bold px-1 tabular-nums">
                <span>1 Day ($1)</span>
                <span>7 Days ($7)</span>
                <span>14 Days ($14)</span>
                <span>21 Days ($21)</span>
                <span>30 Days ($30)</span>
              </div>
            </div>
          </div>

          {/* Step 3: Headline & Discount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">Deal Headline *</label>
              <input
                type="text"
                value={dealHeadline}
                onChange={(e) => setDealHeadline(e.target.value)}
                placeholder="e.g. 🔥 Flash 25% Off Farm-Fresh Roma Tomatoes!"
                className="fb-input w-full px-3.5 py-2.5 rounded-xl font-semibold text-base sm:text-xs"
                required
              />
            </div>

            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                Special Discount (%)
              </label>
              <div className="flex items-center gap-2">
                {[10, 15, 20, 25, 30].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleDiscountChange(pct)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex-1 cursor-pointer tabular-nums ${
                      discountPercentage === pct
                        ? 'bg-[#B7E36D] text-[#101114] shadow-xs'
                        : 'fb-glass-subtle text-[#16181D] dark:text-[#F5F5F7] hover:bg-slate-900/8 dark:hover:bg-white/10'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                Special Discount Price ($)
              </label>
              <div className="relative">
                <DollarSign className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  step="0.01"
                  value={specialPrice}
                  onChange={(e) => setSpecialPrice(e.target.value)}
                  placeholder="1.20"
                  className="fb-input w-full pl-8 pr-3 py-2 rounded-xl font-bold tabular-nums text-base sm:text-xs"
                />
              </div>
              {produceMode === 'catalog' && selectedProduct && (
                <p className="text-[10px] text-[#525B66] dark:text-[#A1A1AA] mt-1 tabular-nums">
                  Standard regular price: ${selectedProduct.price.toFixed(2)} /{' '}
                  {selectedProduct.unit}
                </p>
              )}
            </div>

            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                Deal Highlights / Promotion Notes
              </label>
              <input
                type="text"
                value={dealDescription}
                onChange={(e) => setDealDescription(e.target.value)}
                placeholder="e.g. Plump sweet produce picked daily. Minimum order 10kg."
                className="fb-input w-full px-3.5 py-2 rounded-xl text-base sm:text-xs"
              />
            </div>
          </div>

          {/* Step 4: POP Upload */}
          <div className="fb-glass-subtle p-4 sm:p-5 rounded-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-xs uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                <span>3. Payment Method &amp; Proof of Payment (POP)</span>
              </label>
              <span className="text-[#38765A] dark:text-[#B7E36D] font-extrabold text-xs tabular-nums">
                Pay Exactly: ${totalFee.toFixed(2)}
              </span>
            </div>

            <div className="p-3.5 bg-white/80 dark:bg-white/5 rounded-2xl border border-slate-900/10 dark:border-white/10 text-[#16181D] dark:text-[#F5F5F7] text-xs space-y-1">
              <div className="font-bold text-[#38765A] dark:text-[#B7E36D] mb-1 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                <span>Direct FarmBridge Advertising Accounts:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                <div>
                  <strong className="text-[#16181D] dark:text-[#F5F5F7]">EcoCash Biller Code:</strong> 99482 (FarmBridge Ads) or 0772 900 112
                </div>
                <div>
                  <strong className="text-[#16181D] dark:text-[#F5F5F7]">InnBucks Account:</strong> @AGROX-ADS (#99812)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Payment Method Used
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl text-base sm:text-xs"
                >
                  <option value="ecocash">EcoCash Mobile Money</option>
                  <option value="onemoney">OneMoney Mobile Wallet</option>
                  <option value="innbucks">InnBucks Remittance</option>
                  <option value="bank_transfer">Bank Transfer / Zipit</option>
                  <option value="cash">AgriConnect Cash Depot</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                  Transaction Ref / Reference No.
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. EC-88912-7741 or INB9904"
                  className="fb-input w-full px-3.5 py-2.5 rounded-xl font-mono text-base sm:text-xs"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                Upload Proof of Payment (POP Screenshot / PDF / Receipt) *
              </label>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                {popUrl && (
                  <div className="relative group shrink-0">
                    {popUrl.startsWith('data:application/pdf') ||
                    popFileName.toLowerCase().endsWith('.pdf') ||
                    popUrl.toLowerCase().includes('.pdf') ? (
                      <div className="w-20 h-20 rounded-xl border-2 border-[#38765A] dark:border-[#B7E36D] shadow-xs bg-[#B7E36D]/20 flex flex-col items-center justify-center text-[#16181D] dark:text-[#F5F5F7] p-2 text-center">
                        <FileText className="w-7 h-7 text-[#38765A] dark:text-[#B7E36D] mb-1" />
                        <span className="text-[9px] font-bold leading-tight truncate w-full">
                          PDF POP
                        </span>
                      </div>
                    ) : (
                      <img
                        src={popUrl}
                        alt="Proof of payment"
                        className="w-20 h-20 rounded-xl object-cover border-2 border-[#38765A] dark:border-[#B7E36D] shadow-xs bg-white dark:bg-[#24272C]"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/55 rounded-xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white text-[10px] font-bold">
                      POP Ready
                    </div>
                  </div>
                )}

                <div className="flex-1 space-y-2 w-full">
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept="image/*,.pdf"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isCompressingPop}
                      className="fb-btn-glass px-4 py-2.5 border-2 border-dashed border-slate-900/20 dark:border-white/20 hover:border-[#38765A] dark:hover:border-[#B7E36D] rounded-xl font-bold flex items-center gap-2 transition-colors flex-1 justify-center cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                      <span className="truncate">
                        {isCompressingPop
                          ? `Uploading (${popUploadProgress}%)...`
                          : popFileName
                            ? `Selected: ${popFileName}`
                            : 'Choose POP File / Screenshot'}
                      </span>
                    </button>
                    {isCompressingPop && (
                      <button
                        type="button"
                        onClick={handleCancelPopUpload}
                        className="px-3 py-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-bold text-[11px] hover:bg-rose-500/25 cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {popUploadNotice && !isCompressingPop && (
                    <div className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{popUploadNotice}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-[11px] text-[#525B66] dark:text-[#A1A1AA] flex-wrap">
                    <span className="font-bold">Sample POP:</span>
                    {SAMPLE_POP_RECEIPTS.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setPopUrl(s.url);
                          setPopFileName(s.name);
                        }}
                        className="text-[#38765A] dark:text-[#B7E36D] underline hover:opacity-80 truncate cursor-pointer"
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-900/8 dark:border-white/10">
            <div className="text-[#525B66] dark:text-[#A1A1AA] text-xs tabular-nums">
              Total Campaign Cost:{' '}
              <strong className="text-[#16181D] dark:text-[#F5F5F7] text-base">${totalFee.toFixed(2)}</strong> ({days}{' '}
              days)
            </div>
            <div className="flex items-center gap-2">
              <LiquidGlassButton variant="light" size="sm" onClick={onClose}>
                Cancel
              </LiquidGlassButton>
              <LiquidGlassButton
                id="submit-ad-request-btn"
                type="submit"
                variant="lime"
                size="sm"
                disabled={isSubmitting || isCompressingPop}
              >
                <Megaphone className="w-4 h-4" />
                <span>
                  {isSubmitting ? 'Submitting Request...' : 'Request Access & Submit POP'}
                </span>
              </LiquidGlassButton>
            </div>
          </div>
        </form>
      )}

      {/* Tab 2: My Campaigns */}
      {activeTab === 'my_campaigns' && (
        <div className="p-4 sm:p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-sm">
              Your Advertisement Requests History
            </h3>
            <button
              type="button"
              onClick={loadMyAds}
              className="text-xs text-[#38765A] dark:text-[#B7E36D] font-bold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Status
            </button>
          </div>

          {loadingAds ? (
            <div className="py-12 text-center text-[#525B66] dark:text-[#A1A1AA]">
              Loading campaign statuses...
            </div>
          ) : myAds.length === 0 ? (
            <div className="py-12 text-center text-[#525B66] dark:text-[#A1A1AA] fb-glass-subtle rounded-2xl space-y-2.5">
              <Megaphone className="w-8 h-8 text-[#525B66]/45 dark:text-[#A1A1AA]/45 mx-auto" />
              <p className="font-bold text-[#16181D] dark:text-[#F5F5F7]">No advertisement requests yet</p>
              <p className="text-xs">
                Create your first $1/day Hot Deal to feature on the homepage.
              </p>
              <LiquidGlassButton
                variant="lime"
                size="sm"
                onClick={() => setActiveTab('create')}
              >
                Create Ad Request
              </LiquidGlassButton>
            </div>
          ) : (
            <div className="space-y-4">
              {myAds.map((ad) => {
                const lifecycle = getAdLifecycle(ad, nowMs);
                const badge = getAdStatusBadgeMeta(lifecycle.effectiveStatus);
                const daysCount = lifecycle.durationDays;
                const totalCost = Number(ad.totalAmount ?? ad.totalFee ?? daysCount * 1.0);

                const isApprovedOrActive =
                  lifecycle.effectiveStatus === 'approved' ||
                  lifecycle.effectiveStatus === 'active';
                const isExpired = lifecycle.effectiveStatus === 'expired';
                const isRejected = lifecycle.effectiveStatus === 'rejected';
                const isUnderReview = ad.status === 'under_review';

                return (
                  <div
                    key={ad.id}
                    className="fb-glass-subtle rounded-2xl p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900/8 dark:border-white/10 pb-3">
                      <div className="flex items-center gap-3">
                        {ad.productImage && (
                          <img
                            src={ad.productImage}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover bg-white dark:bg-[#24272C]"
                          />
                        )}
                        <div>
                          <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-sm">{ad.dealHeadline}</div>
                          <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] tabular-nums">
                            {ad.productName} • {daysCount} Days • Total:{' '}
                            <strong className="text-[#16181D] dark:text-[#F5F5F7]">${totalCost.toFixed(2)}</strong>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 self-start sm:self-center ${badge.className}`}
                      >
                        {isApprovedOrActive ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isRejected ? (
                          <AlertCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {badge.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-white/70 dark:bg-white/5 p-3 rounded-xl border border-slate-900/8 dark:border-white/10 text-[11px] tabular-nums">
                      <div>
                        <div className="text-[#525B66] dark:text-[#A1A1AA] font-medium">Start Date</div>
                        <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">
                          {formatAdDate(lifecycle.startDateIso)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#525B66] dark:text-[#A1A1AA] font-medium">Expiry Date</div>
                        <div className="font-bold text-[#16181D] dark:text-[#F5F5F7]">
                          {formatAdDate(lifecycle.endDateIso)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#525B66] dark:text-[#A1A1AA] font-medium">Remaining</div>
                        <div
                          className={`font-bold ${
                            lifecycle.effectiveStatus === 'active'
                              ? 'text-[#38765A] dark:text-[#B7E36D]'
                              : isExpired
                                ? 'text-[#525B66] dark:text-[#A1A1AA]'
                                : isRejected
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {lifecycle.remainingLabel}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-white/60 dark:bg-white/4 rounded-xl border border-slate-900/8 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-[#38765A] dark:text-[#B7E36D]">1. Pending</span>
                        <span
                          className={
                            isUnderReview || isApprovedOrActive || isExpired
                              ? 'text-[#38765A] dark:text-[#B7E36D]'
                              : 'text-[#525B66]/45 dark:text-[#A1A1AA]/45'
                          }
                        >
                          2. Approved / Active
                        </span>
                        <span
                          className={
                            isExpired
                              ? 'text-[#16181D] dark:text-[#F5F5F7]'
                              : isRejected
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#525B66]/45 dark:text-[#A1A1AA]/45'
                          }
                        >
                          3. {isRejected ? 'Rejected' : 'Expired'}
                        </span>
                      </div>

                      <div className="w-full bg-slate-900/12 dark:bg-white/12 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            isRejected
                              ? 'w-full bg-rose-500'
                              : isExpired
                                ? 'w-full bg-slate-400 dark:bg-white/40'
                                : isApprovedOrActive
                                  ? 'w-2/3 bg-[#38765A] dark:bg-[#B7E36D]'
                                  : 'w-1/3 bg-amber-400'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                      <div>
                        <strong className="text-[#16181D] dark:text-[#F5F5F7]">POP Reference:</strong> {ad.paymentReference || 'Direct Receipt'} (
                        {ad.paymentMethod})
                        {ad.proofOfPaymentFileName && ` • ${ad.proofOfPaymentFileName}`}
                      </div>
                      {(ad.adminNotes || ad.adminFeedback) && (
                        <div className="p-2 rounded-lg bg-[#B7E36D]/15 text-[#16181D] dark:text-[#F5F5F7] italic w-full border border-[#38765A]/20 dark:border-[#B7E36D]/25">
                          <strong>Admin Feedback:</strong> &ldquo;
                          {ad.adminNotes || ad.adminFeedback}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </LiquidGlassModal>
  );
};
