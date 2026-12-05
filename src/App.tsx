import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import { useCart } from './context/CartContext';
import { mobileService } from './services/mobileService';
import { LiquidGlassDefs, LiquidGlassModal, LiquidGlassButton } from './components/glass';
import { Navbar } from './components/Navbar';
import { DesktopAppSidebar } from './components/DesktopAppSidebar';
import { DesktopRightRail } from './components/DesktopRightRail';
import { AnnouncementsBanner } from './components/AnnouncementsBanner';
import { CookieAccessBanner } from './components/CookieAccessBanner';
import { Marketplace } from './components/Marketplace';
import { FarmerDashboard } from './components/FarmerDashboard';
import { BuyerDashboard } from './components/BuyerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { OrderManagement } from './components/OrderManagement';
import { MessagingHub } from './components/MessagingHub';
import { FarmProfileView } from './components/FarmProfileView';
import { FavoritesView } from './components/FavoritesView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { AddEditProductModal } from './components/AddEditProductModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ReviewModal } from './components/ReviewModal';
import { ReportModal } from './components/ReportModal';
import { AuthModal, AuthModalMode } from './components/AuthModal';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminAccessModal } from './components/AdminAccessModal';
import { FarmerProfileModal } from './components/FarmerProfileModal';
import { AndroidBottomNav } from './components/AndroidBottomNav';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { AndroidDeviceShell } from './components/AndroidDeviceShell';
import { OrderConfirmationModal } from './components/OrderConfirmationModal';
import { UserSettingsModal } from './components/UserSettingsModal';
import { TariroChatbot } from './components/TariroChatbot';
import { pushNotificationService } from './services/pushNotificationService';
import { api } from './services/api';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase/config';
import { parseFirestoreProduct } from './services/firebaseProducts';
import { DEMO_VIEW_STORAGE_KEY, isDemoUserId } from './demo/demoConfig';
import { demoStore } from './demo/demoStore';
import { Product, Order, User, AppNotification, MediaPost, BuyerRequest, isSellerRole } from './types';
import {
  Phone,
  Mail,
  MapPin,
  Lock,
  AlertTriangle,
  CheckCircle2,
  BellRing,
  X
} from 'lucide-react';

const PROTECTED_VIEWS = new Set([
  'farmer_dashboard',
  'buyer_dashboard',
  'admin',
  'orders',
  'messages',
  'favorites'
]);

export function App() {
  const {
    user,
    loading: authLoading,
    isDemoMode,
    logout,
    suspensionNotice,
    clearSuspensionNotice,
    accountDeletionNotice,
    clearAccountDeletionNotice
  } = useAuth();
  const { openCart, openCheckout, isCheckoutOpen, closeCheckout } = useCart();

  // Navigation State with persistence across refreshes (demo isolated to sessionStorage)
  const [currentView, setCurrentView] = useState<string>(() => {
    try {
      if (demoStore.isActive()) {
        const savedDemo = sessionStorage.getItem(DEMO_VIEW_STORAGE_KEY) || 'marketplace';
        if (savedDemo === 'admin' || savedDemo === 'farmer_dashboard') {
          return 'marketplace';
        }
        return savedDemo;
      }
      const saved = localStorage.getItem('agrox_current_view') || 'marketplace';
      if (PROTECTED_VIEWS.has(saved)) {
        const hasSession =
          Boolean(localStorage.getItem('agrox_user')) ||
          Boolean(localStorage.getItem('fb_active_user')) ||
          Boolean(localStorage.getItem('agrox_current_user'));
        return hasSession ? saved : 'marketplace';
      }
      return saved;
    } catch {
      return 'marketplace';
    }
  });
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);
  const [selectedOrderForTracking, setSelectedOrderForTracking] = useState<Order | null>(null);
  const [chatRecipientId, setChatRecipientId] = useState<string | null>(null);
  const [chatRecipientUser, setChatRecipientUser] = useState<User | null>(null);
  const [chatProductId, setChatProductId] = useState<string | null>(null);
  const [chatProduct, setChatProduct] = useState<Product | null>(null);
  const [chatPost, setChatPost] = useState<MediaPost | null>(null);
  const [chatBuyerRequest, setChatBuyerRequest] = useState<BuyerRequest | null>(null);
  const [messagesChannel, setMessagesChannel] = useState<'direct' | 'announcements'>('direct');
  const [pendingChatProduct, setPendingChatProduct] = useState<Product | null>(null);
  const [pendingChatUser, setPendingChatUser] = useState<User | null>(null);
  const [pendingChatPost, setPendingChatPost] = useState<MediaPost | null>(null);
  const [farmerInitialTab, setFarmerInitialTab] = useState<'overview' | 'orders' | 'products' | 'posts' | 'requests' | 'advertising' | 'profile'>('overview');

  // Modal States
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [confirmedOrders, setConfirmedOrders] = useState<Order[] | null>(null);
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [reportProduct, setReportProduct] = useState<Product | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthModalMode>('login');
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAdminAccessOpen, setIsAdminAccessOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isFarmerProfileOpen, setIsFarmerProfileOpen] = useState(false);
  const [isUserSettingsOpen, setIsUserSettingsOpen] = useState(false);
  const [isAndroidView, setIsAndroidView] = useState(false);
  const [marketplaceSearchQuery, setMarketplaceSearchQuery] = useState('');
  const [pendingScrollSection, setPendingScrollSection] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<'support' | 'privacy' | 'terms' | null>(null);
  const [livePushToast, setLivePushToast] = useState<AppNotification | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  const wasSignedInRef = useRef<boolean>(false);

  const clearProtectedSessionUi = () => {
    setSelectedProduct(null);
    setEditingProduct(null);
    setIsAddProductOpen(false);
    setConfirmedOrders(null);
    setReviewOrder(null);
    setReportProduct(null);
    setIsNotificationsOpen(false);
    setIsAdminAccessOpen(false);
    setIsFarmerProfileOpen(false);
    setIsUserSettingsOpen(false);
    setSelectedFarmerId(null);
    setSelectedOrderForTracking(null);
    setChatRecipientId(null);
    setChatRecipientUser(null);
    setChatProductId(null);
    setChatProduct(null);
    setChatPost(null);
    setChatBuyerRequest(null);
    setPendingChatProduct(null);
    setPendingChatPost(null);
    setPendingChatUser(null);
    setCurrentView('marketplace');
    try {
      if (demoStore.isActive()) {
        sessionStorage.removeItem(DEMO_VIEW_STORAGE_KEY);
      } else {
        localStorage.removeItem('agrox_current_view');
        sessionStorage.removeItem('agrox_current_view');
      }
    } catch {}
  };

  // Enforce Sign-Out -> Login redirect + block protected views when unauthenticated + enforce demo buyer boundaries
  useEffect(() => {
    if (authLoading) return;

    if (user) {
      wasSignedInRef.current = true;
      if (isDemoUserId(user.id) && (currentView === 'admin' || currentView === 'farmer_dashboard')) {
        setCurrentView('buyer_dashboard');
        try {
          sessionStorage.setItem(DEMO_VIEW_STORAGE_KEY, 'buyer_dashboard');
        } catch {}
      }
      if (window.location.hash === '#login' || window.location.hash === '#verified') {
        try {
          window.history.replaceState({ view: currentView }, '', `#${currentView}`);
        } catch {}
      }
      return;
    }

    const justSignedOut = wasSignedInRef.current;
    if (justSignedOut) {
      wasSignedInRef.current = false;
      clearProtectedSessionUi();
      try {
        window.history.replaceState({ view: 'marketplace', auth: 'login', loggedOut: true }, '', '#login');
      } catch {}
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }

    if (PROTECTED_VIEWS.has(currentView)) {
      clearProtectedSessionUi();
      try {
        window.history.replaceState({ view: 'marketplace', auth: 'login', loggedOut: true }, '', '#login');
      } catch {}
      setAuthMode('login');
      setIsAuthOpen(true);
    }
  }, [user, authLoading, currentView]);

  // Browser Back / Forward guard for protected views when unauthenticated
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const targetView =
        (event.state && typeof event.state.view === 'string' && event.state.view) ||
        window.location.hash.replace(/^#/, '') ||
        'marketplace';

      if (!user && !authLoading) {
        if (PROTECTED_VIEWS.has(targetView) || PROTECTED_VIEWS.has(currentView) || window.location.hash === '#login') {
          clearProtectedSessionUi();
          try {
            window.history.replaceState({ view: 'marketplace', auth: 'login', loggedOut: true }, '', '#login');
          } catch {}
          setAuthMode('login');
          setIsAuthOpen(true);
          return;
        }
      }

      if (targetView && targetView !== 'login' && (user || !PROTECTED_VIEWS.has(targetView))) {
        setCurrentView(targetView);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user, authLoading, currentView]);

  // Listen for incoming real-time / FCM order push notifications
  useEffect(() => {
    let dismissTimer: number | undefined;
    const unsub = pushNotificationService.onIncomingPushToast((notif) => {
      setLivePushToast(notif as AppNotification);
      if (dismissTimer) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        setLivePushToast(null);
      }, 7000);
    });
    return () => {
      unsub();
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  // Initialize native Capacitor mobile services (Splash Screen, Status Bar, Back Button)
  useEffect(() => {
    mobileService.initMobileApp();

    const backListener = mobileService.registerBackButton(() => {
      if (selectedProduct) { setSelectedProduct(null); return true; }
      if (isAddProductOpen) { setIsAddProductOpen(false); return true; }
      if (isCheckoutOpen) { closeCheckout(); return true; }
      if (reviewOrder) { setReviewOrder(null); return true; }
      if (reportProduct) { setReportProduct(null); return true; }
      if (isAuthOpen) { setIsAuthOpen(false); return true; }
      if (isNotificationsOpen) { setIsNotificationsOpen(false); return true; }
      if (isAdminAccessOpen) { setIsAdminAccessOpen(false); return true; }
      if (isInstallModalOpen) { setIsInstallModalOpen(false); return true; }

      if (currentView !== 'marketplace') {
        setCurrentView('marketplace');
        return true;
      }
      return false;
    });

    return () => {
      if (backListener && typeof (backListener as any).then === 'function') {
        (backListener as any).then((handle: any) => handle?.remove?.());
      }
    };
  }, [
    selectedProduct,
    isAddProductOpen,
    isCheckoutOpen,
    reviewOrder,
    reportProduct,
    isAuthOpen,
    isNotificationsOpen,
    isAdminAccessOpen,
    isInstallModalOpen,
    currentView
  ]);

  const openChatWithProduct = (prod: Product) => {
    const sellerFallback: User = {
      id: prod.farmerId,
      name: prod.farmerName || 'Farm Seller',
      email: '',
      phone: '',
      role: prod.sellerRole || (prod.category === 'cat-fodder' ? 'fodder_supplier' : 'farmer'),
      avatar: prod.farmerAvatar || 'https://images.unsplash.com/photo-1595273670150-bd0c3c392e46?auto=format&fit=crop&q=80&w=400',
      location: {
        country: 'Zimbabwe',
        province: prod.location?.province || 'Harare',
        city: prod.location?.city || 'Harare',
        community: prod.location?.community
      },
      status: 'active',
      createdAt: prod.createdAt || new Date().toISOString(),
      farmerProfile: {
        farmName: prod.farmName || `${prod.farmerName}'s Farm`,
        isVerified: true
      }
    };
    setChatRecipientId(prod.farmerId);
    setChatRecipientUser(sellerFallback);
    setChatProductId(prod.id);
    setChatProduct(prod);
    setChatPost(null);
    setChatBuyerRequest(null);
    setMessagesChannel('direct');
    setSelectedProduct(null);
    setCurrentView('messages');
    try {
      localStorage.setItem('agrox_current_view', 'messages');
      window.history.pushState({ view: 'messages' }, '', '#messages');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openChatWithPost = (post: MediaPost) => {
    const sellerFallback: User = {
      id: post.farmerId,
      name: post.farmerName || 'Farm Seller',
      email: '',
      phone: '',
      role: post.sellerRole || 'farmer',
      avatar: post.farmerAvatar || '/images/community/community_tomato_greenhouse.jpg',
      location: {
        country: 'Zimbabwe',
        province: 'Harare',
        city: post.location || 'Harare'
      },
      status: 'active',
      createdAt: post.createdAt || new Date().toISOString(),
      farmerProfile: {
        farmName: post.farmName || `${post.farmerName}'s Farm`,
        isVerified: true
      }
    };
    setChatRecipientId(post.farmerId);
    setChatRecipientUser(sellerFallback);
    setChatProductId(post.taggedProductId || null);
    setChatProduct(null);
    setChatPost(post);
    setChatBuyerRequest(null);
    setMessagesChannel('direct');
    setCurrentView('messages');
    try {
      localStorage.setItem('agrox_current_view', 'messages');
      window.history.pushState({ view: 'messages' }, '', '#messages');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleRequestQuoteFromPost = (post: MediaPost) => {
    if (!user) {
      setPendingChatPost(post);
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }
    openChatWithPost(post);
  };

  const handleRespondToBuyerRequest = (req: BuyerRequest) => {
    const buyerFallback: User = {
      id: req.buyerId,
      name: req.buyerName || 'Marketplace Buyer',
      email: '',
      phone: req.buyerPhone || '',
      role: 'buyer',
      avatar: req.buyerAvatar || '',
      location: {
        country: 'Zimbabwe',
        province: 'Harare',
        city: req.location || 'Harare'
      },
      status: 'active',
      createdAt: req.createdAt || new Date().toISOString()
    };
    setChatRecipientId(req.buyerId);
    setChatRecipientUser(buyerFallback);
    setChatProductId(null);
    setChatProduct(null);
    setChatPost(null);
    setChatBuyerRequest(req);
    setMessagesChannel('direct');
    setCurrentView('messages');
    try {
      localStorage.setItem('agrox_current_view', 'messages');
      window.history.pushState({ view: 'messages' }, '', '#messages');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Automatically open pending 1-on-1 chat once user completes login
  useEffect(() => {
    if (!user) return;
    if (pendingChatProduct) {
      const targetProd = pendingChatProduct;
      setPendingChatProduct(null);
      setIsAuthOpen(false);
      openChatWithProduct(targetProd);
    } else if (pendingChatPost) {
      const targetPost = pendingChatPost;
      setPendingChatPost(null);
      setIsAuthOpen(false);
      openChatWithPost(targetPost);
    } else if (pendingChatUser) {
      const targetUser = pendingChatUser;
      setPendingChatUser(null);
      setIsAuthOpen(false);
      setChatRecipientId(targetUser.id);
      setChatRecipientUser(targetUser);
      setChatProductId(null);
      setChatProduct(null);
      setChatPost(null);
      setChatBuyerRequest(null);
      setMessagesChannel('direct');
      setCurrentView('messages');
      try {
        window.history.pushState({ view: 'messages' }, '', '#messages');
      } catch {}
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [user, pendingChatProduct, pendingChatPost, pendingChatUser]);

  useEffect(() => {
    if (currentView === 'marketplace' && pendingScrollSection) {
      const targetId = pendingScrollSection;
      setPendingScrollSection(null);
      const timer = setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [currentView, pendingScrollSection]);

  const handleScrollToSection = (sectionId: string) => {
    mobileService.triggerHaptic('light');
    if (currentView !== 'marketplace') {
      setPendingScrollSection(sectionId);
      setCurrentView('marketplace');
      try {
        if (isDemoMode || demoStore.isActive()) {
          sessionStorage.setItem(DEMO_VIEW_STORAGE_KEY, 'marketplace');
        } else {
          localStorage.setItem('agrox_current_view', 'marketplace');
        }
      } catch {}
    } else {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleNavigate = (view: string, data?: any) => {
    mobileService.triggerHaptic('light');
    if (!user && PROTECTED_VIEWS.has(view)) {
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }
    const resolvedView =
      (isDemoMode || demoStore.isActive()) && (view === 'farmer_dashboard' || view === 'admin')
        ? 'buyer_dashboard'
        : view;
    if (resolvedView === 'messages' && data?.channel) {
      setMessagesChannel(data.channel);
    }
    if (data?.scrollTo) {
      setPendingScrollSection(data.scrollTo);
    }
    const isViewChanging = resolvedView !== currentView;
    setCurrentView(resolvedView);
    try {
      if (isDemoMode || demoStore.isActive()) {
        sessionStorage.setItem(DEMO_VIEW_STORAGE_KEY, resolvedView);
      } else {
        localStorage.setItem('agrox_current_view', resolvedView);
      }
      if (isViewChanging) {
        window.history.pushState({ view: resolvedView }, '', `#${resolvedView}`);
      }
    } catch (e) {
      console.warn('Could not save current view:', e);
    }
    if (isViewChanging && !data?.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    if (resolvedView === 'farm_profile' && data?.farmerId) {
      setSelectedFarmerId(data.farmerId);
    }
    if (resolvedView === 'orders' && data?.selectedOrder) {
      setSelectedOrderForTracking(data.selectedOrder);
    }
  };

  const handleSelectFarmer = (farmerId: string) => {
    setSelectedFarmerId(farmerId);
    setSelectedProduct(null);
    setCurrentView('farm_profile');
    try {
      window.history.pushState({ view: 'farm_profile' }, '', '#farm_profile');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleContactFarmerFromProduct = (prod: Product) => {
    if (!user) {
      setPendingChatProduct(prod);
      setSelectedProduct(null);
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }
    openChatWithProduct(prod);
  };

  const handleContactFarmerFromUser = (farmer: User) => {
    if (!user) {
      setPendingChatUser(farmer);
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }
    setChatRecipientId(farmer.id);
    setChatRecipientUser(farmer);
    setChatProductId(null);
    setChatProduct(null);
    setMessagesChannel('direct');
    setCurrentView('messages');
    try {
      window.history.pushState({ view: 'messages' }, '', '#messages');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleContactFromOrder = (recipientId: string, _orderId?: string) => {
    if (!user) {
      setAuthMode('login');
      setIsAuthOpen(true);
      return;
    }
    setChatRecipientId(recipientId);
    setChatRecipientUser(null);
    setChatProductId(null);
    setChatProduct(null);
    setMessagesChannel('direct');
    setCurrentView('messages');
    try {
      window.history.pushState({ view: 'messages' }, '', '#messages');
    } catch {}
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectNotification = (notif: AppNotification) => {
    setIsNotificationsOpen(false);
    if (notif.type === 'order') {
      if (isSellerRole(user?.role)) {
        setFarmerInitialTab('orders');
        setCurrentView('farmer_dashboard');
      } else {
        setCurrentView('orders');
      }
    } else if (notif.type === 'message' || notif.type === 'post') {
      setMessagesChannel('direct');
      setCurrentView('messages');
    } else if (notif.type === 'request') {
      if (notif.link?.includes('/messages')) {
        setMessagesChannel('direct');
        setCurrentView('messages');
      } else if (isSellerRole(user?.role)) {
        setFarmerInitialTab('requests');
        setCurrentView('farmer_dashboard');
      } else {
        setCurrentView('buyer_dashboard');
      }
    } else if (notif.type === 'inventory' && isSellerRole(user?.role)) {
      setFarmerInitialTab('products');
      setCurrentView('farmer_dashboard');
    }
  };

  return (
    <AndroidDeviceShell
      isAndroidView={isAndroidView}
      setIsAndroidView={setIsAndroidView}
    >
      <div id="fb-main-shell" className="min-h-screen bg-[#F1F3F6] dark:bg-[#101114] text-[#16181D] dark:text-[#F5F5F7] flex flex-col selection:bg-[#B7E36D] selection:text-[#16181D] pb-[calc(5.4rem+env(safe-area-inset-bottom,0px))] md:pb-0 relative overflow-x-clip transition-colors">
        <LiquidGlassDefs />

        {/* Browser Cookie & Storage Access Authorization Banner */}
        <CookieAccessBanner />

        {/* Platform Announcements Banner */}
        <AnnouncementsBanner />

        {/* Main Liquid Glass Navigation Bar */}
        <Navbar
          currentView={currentView}
          onNavigate={handleNavigate}
          onOpenAuth={(mode) => {
            setAuthMode(mode || 'login');
            setIsAuthOpen(true);
          }}
          onOpenNotifications={() => {
            setIsNotificationsOpen(true);
          }}
          onOpenCart={openCart}
          onOpenAddProduct={() => {
            setEditingProduct(null);
            setIsAddProductOpen(true);
          }}
          onOpenSettings={() => {
            setIsUserSettingsOpen(true);
          }}
          searchQuery={marketplaceSearchQuery}
          onSearchChange={setMarketplaceSearchQuery}
          onSearchSubmit={(q) => {
            setMarketplaceSearchQuery(q);
            handleScrollToSection('fresh-from-farmers');
          }}
          onScrollToSection={handleScrollToSection}
        />

        {/* Desktop 3-Column Liquid Glass Workspace Container */}
        <div className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-8 sm:pb-12 flex items-start gap-5 xl:gap-6">
          {currentView !== 'farmer_dashboard' && currentView !== 'admin' && (
            <DesktopAppSidebar
              currentView={currentView}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              onNavigate={handleNavigate}
              onScrollToSection={handleScrollToSection}
              onOpenCart={openCart}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              onOpenSettings={() => setIsUserSettingsOpen(true)}
              onOpenAuth={(mode) => {
                setAuthMode(mode || 'login');
                setIsAuthOpen(true);
              }}
              onOpenAddProduct={() => {
                setEditingProduct(null);
                setIsAddProductOpen(true);
              }}
            />
          )}

          {/* Center Main Application Canvas */}
          <main className="flex-1 min-w-0 w-full">
            {accountDeletionNotice && (
              <div
                role="status"
                className="mb-5 p-4 rounded-2xl fb-glass border border-[#B7E36D]/45 text-[#16181D] dark:text-[#F5F5F7] flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 text-xs sm:text-sm font-medium">
                  <CheckCircle2 className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] shrink-0 mt-0.5" />
                  <span>{accountDeletionNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={clearAccountDeletionNotice}
                  className="p-1.5 rounded-xl hover:bg-slate-900/6 dark:hover:bg-white/10 text-[#525B66] dark:text-[#A1A1AA] transition-colors shrink-0 cursor-pointer"
                  aria-label="Dismiss account deletion confirmation"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {suspensionNotice && (
              <div
                role="alert"
                className="mb-5 p-4 rounded-2xl bg-rose-500/10 backdrop-blur-md border border-rose-500/30 text-rose-700 dark:text-rose-200 flex items-start justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start gap-3 text-xs sm:text-sm font-medium">
                  <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                  <span>{suspensionNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={clearSuspensionNotice}
                  className="p-1.5 rounded-xl hover:bg-rose-500/15 text-rose-500 transition-colors shrink-0 cursor-pointer"
                  aria-label="Dismiss suspension notice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

          {currentView === 'marketplace' && (
            <Marketplace
              onSelectProduct={setSelectedProduct}
              onSelectFarmer={handleSelectFarmer}
              onContactFarmer={handleContactFarmerFromProduct}
              onRequestQuote={handleRequestQuoteFromPost}
              onRespondToBuyerRequest={handleRespondToBuyerRequest}
              onOpenAuth={(mode) => {
                setAuthMode(mode);
                setIsAuthOpen(true);
              }}
              onNavigate={handleNavigate}
              externalSearchQuery={marketplaceSearchQuery}
              onSearchQueryChange={setMarketplaceSearchQuery}
            />
          )}

          {currentView === 'farmer_dashboard' && !isDemoMode && (
            <FarmerDashboard
              initialTab={farmerInitialTab}
              onOpenAddProduct={() => {
                setEditingProduct(null);
                setIsAddProductOpen(true);
              }}
              onEditProduct={(p) => {
                setEditingProduct(p);
                setIsAddProductOpen(true);
              }}
              onViewProduct={setSelectedProduct}
              onViewFarm={handleSelectFarmer}
              onViewOrder={(o) => {
                setSelectedOrderForTracking(o);
                setCurrentView('orders');
              }}
              onRespondToRequest={handleRespondToBuyerRequest}
              onNavigate={handleNavigate}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              onOpenSettings={() => setIsUserSettingsOpen(true)}
            />
          )}

          {currentView === 'buyer_dashboard' && (
            <BuyerDashboard
              onNavigate={handleNavigate}
              onSelectProduct={setSelectedProduct}
              onOpenReviewModal={setReviewOrder}
              onOpenSettings={() => setIsUserSettingsOpen(true)}
              onOpenMessagesForRequest={() => {
                setMessagesChannel('direct');
                setCurrentView('messages');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
            />
          )}

          {currentView === 'admin' && !isDemoMode && <AdminDashboard />}

          {currentView === 'orders' && (
            <OrderManagement
              initialSelectedOrder={selectedOrderForTracking}
              onContactFarmer={handleContactFromOrder}
              onOpenReviewModal={setReviewOrder}
              onOpenAuth={(mode) => {
                setAuthMode(mode);
                setIsAuthOpen(true);
              }}
            />
          )}

          {currentView === 'messages' && (
            <MessagingHub
              initialRecipientId={chatRecipientId}
              initialRecipientUser={chatRecipientUser}
              initialProductId={chatProductId}
              initialProduct={chatProduct}
              initialPost={chatPost}
              initialBuyerRequest={chatBuyerRequest}
              defaultChannel={messagesChannel}
            />
          )}

          {currentView === 'favorites' && (
            <FavoritesView
              onBack={() => setCurrentView('marketplace')}
              onSelectProduct={setSelectedProduct}
            />
          )}

          {currentView === 'farm_profile' && selectedFarmerId && (
            <FarmProfileView
              farmerId={selectedFarmerId}
              onBack={() => setCurrentView('marketplace')}
              onSelectProduct={setSelectedProduct}
              onContactFarmer={handleContactFarmerFromUser}
              onRequestQuote={handleRequestQuoteFromPost}
            />
          )}
          </main>

          {/* Right Contextual Rail (Cart, Order Tracking, Agricultural News, Hot Deals) */}
          {(currentView === 'marketplace' || currentView === 'buyer_dashboard') && (
            <DesktopRightRail
              onNavigate={handleNavigate}
              onOpenCart={openCart}
              onOpenCheckout={openCheckout}
              onSelectProduct={setSelectedProduct}
              onScrollToSection={handleScrollToSection}
            />
          )}
        </div>

        {/* Clean Obsidian & Frosted Liquid Glass Footer */}
        <footer className="border-t border-slate-900/8 dark:border-white/10 bg-[#F5F6F8]/85 dark:bg-[#14161A]/90 backdrop-blur-xl text-[#525B66] dark:text-[#A1A1AA] text-xs py-7 sm:py-10 mt-auto">
          <div className="max-w-[1600px] mx-auto px-3.5 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8">
              <div className="space-y-2.5 sm:space-y-3 col-span-2 lg:col-span-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 flex items-center justify-center shrink-0">
                    <img
                      src="/assets/farmbridge-logo-white.png"
                      alt="FarmBridge logo"
                      className="w-full h-full object-contain fb-brand-mark"
                    />
                  </div>
                  <span className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-base tracking-tight">
                    FarmBridge<span className="text-[#38765A] dark:text-[#B7E36D]">.</span>
                  </span>
                </div>
                <p className="text-[#68717C] dark:text-[#8B929C] text-xs leading-relaxed max-w-xs">
                  Connecting buyers directly with local farmers and fodder suppliers for fresh harvest produce, transparent sourcing, and reliable farm-gate delivery.
                </p>
              </div>

              <div className="space-y-3">
                <h5 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs uppercase tracking-wider">
                  Marketplace
                </h5>
                <ul className="space-y-2">
                  <li>
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('fresh-from-farmers')}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Browse Produce
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('featured-farmers-section')}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Meet Our Farmers
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => (user ? handleNavigate('orders') : setIsAuthOpen(true))}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Order Tracking
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        if (user?.role === 'buyer') handleNavigate('buyer_dashboard');
                        else if (isSellerRole(user?.role)) handleNavigate('farmer_dashboard');
                        else setIsAuthOpen(true);
                      }}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Account Dashboard
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <h5 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs uppercase tracking-wider">
                  Community
                </h5>
                <ul className="space-y-2">
                  <li>
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('farmbridge-community-section')}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      FarmBridge Community
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('buyer-requests-section')}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Buyer Requests
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setInfoModal('support')}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Help &amp; Support
                    </button>
                  </li>
                  <li>
                    <button
                      id="footer-install-application-btn"
                      type="button"
                      onClick={() => setIsInstallModalOpen(true)}
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors cursor-pointer"
                    >
                      Install Application
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5 sm:space-y-3 col-span-2 sm:col-span-1">
                <h5 className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs uppercase tracking-wider">
                  Contact &amp; Legal
                </h5>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <a
                      href="tel:+263716930165"
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors"
                    >
                      +263 716 930 165
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <a
                      href="mailto:farmbridge2026@gmail.com"
                      className="hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors break-all"
                    >
                      farmbridge2026@gmail.com
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <span>Bulawayo, Zimbabwe</span>
                  </div>
                </div>
                <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setInfoModal('privacy')}
                    className="hover:text-[#38765A] dark:hover:text-[#B7E36D] underline-offset-2 hover:underline cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  <span className="opacity-30">·</span>
                  <button
                    type="button"
                    onClick={() => setInfoModal('terms')}
                    className="hover:text-[#38765A] dark:hover:text-[#B7E36D] underline-offset-2 hover:underline cursor-pointer"
                  >
                    Terms &amp; Conditions
                  </button>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-900/8 dark:border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[#68717C] dark:text-[#8B929C] text-[11px]">
              <div>© {new Date().getFullYear()} FarmBridge Agricultural Marketplace. All rights reserved.</div>
              <div className="flex items-center gap-4">
                <span>{isDemoMode ? 'Interactive Demo Sandbox' : 'Direct Farm Trade'}</span>
                {!isDemoMode && (
                  <>
                    <span>·</span>
                    <button
                      id="footer-bottom-admin-access-link"
                      type="button"
                      onClick={() => setIsAdminAccessOpen(true)}
                      className="text-[#525B66] dark:text-[#A1A1AA] hover:text-[#38765A] dark:hover:text-[#B7E36D] transition-colors inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Admin Access</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </footer>

        {/* Modals & Overlays */}
        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onSelectFarmer={handleSelectFarmer}
            onContactFarmer={handleContactFarmerFromProduct}
            onReportProduct={(p) => {
              setSelectedProduct(null);
              setReportProduct(p);
            }}
            onSelectRelatedProduct={setSelectedProduct}
          />
        )}

        {isAdminAccessOpen && !isDemoMode && (
          <AdminAccessModal
            isOpen={isAdminAccessOpen}
            onClose={() => setIsAdminAccessOpen(false)}
            onSuccess={() => {
              setIsAdminAccessOpen(false);
              setCurrentView('admin');
              try {
                window.history.pushState({ view: 'admin' }, '', '#admin');
              } catch {}
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          />
        )}

        {isAddProductOpen && (
          <AddEditProductModal
            product={editingProduct}
            onClose={() => {
              setIsAddProductOpen(false);
              setEditingProduct(null);
            }}
            onSuccess={() => {
              setIsAddProductOpen(false);
              setEditingProduct(null);
            }}
          />
        )}

        <CartDrawer />

        {isCheckoutOpen && (
          <CheckoutModal
            onClose={closeCheckout}
            onRequireAuth={() => {
              setAuthMode('login');
              setIsAuthOpen(true);
            }}
            onOrderSuccess={(orders) => {
              closeCheckout();
              setConfirmedOrders(orders);
            }}
          />
        )}

        {confirmedOrders && confirmedOrders.length > 0 && (
          <OrderConfirmationModal
            orders={confirmedOrders}
            onViewOrders={(primaryOrder) => {
              setConfirmedOrders(null);
              setSelectedOrderForTracking(primaryOrder);
              handleNavigate('orders', { selectedOrder: primaryOrder });
            }}
            onReturnHome={() => {
              setConfirmedOrders(null);
              handleNavigate('marketplace');
            }}
          />
        )}

        {reviewOrder && (
          <ReviewModal
            order={reviewOrder}
            onClose={() => setReviewOrder(null)}
            onSuccess={() => {
              setReviewOrder(null);
            }}
          />
        )}

        {reportProduct && (
          <ReportModal
            product={reportProduct}
            onClose={() => setReportProduct(null)}
          />
        )}

        {isAuthOpen && (
          <AuthModal
            initialMode={authMode}
            onClose={() => {
              setIsAuthOpen(false);
              setPendingChatProduct(null);
              setPendingChatPost(null);
              setPendingChatUser(null);
            }}
          />
        )}

        {isNotificationsOpen && (
          <NotificationsModal
            onClose={() => setIsNotificationsOpen(false)}
            onSelectNotification={handleSelectNotification}
          />
        )}

        {isFarmerProfileOpen && (
          <FarmerProfileModal
            onClose={() => setIsFarmerProfileOpen(false)}
            onSuccess={() => {
              setIsFarmerProfileOpen(false);
            }}
          />
        )}

        <UserSettingsModal
          isOpen={isUserSettingsOpen}
          onClose={() => setIsUserSettingsOpen(false)}
          onAccountDeleted={() => {
            setIsUserSettingsOpen(false);
            handleNavigate('marketplace');
          }}
        />

        {/* Android Material 3 Bottom Navigation Bar */}
        <AndroidBottomNav
          currentView={currentView}
          onNavigate={handleNavigate}
          onOpenNotifications={() => {
            setIsNotificationsOpen(true);
          }}
          onOpenCart={openCart}
          onOpenAddProduct={() => {
            setEditingProduct(null);
            setIsAddProductOpen(true);
          }}
        />

        {/* Android PWA / APK Install Modal */}
        <AndroidInstallModal
          isOpen={isInstallModalOpen}
          onClose={() => setIsInstallModalOpen(false)}
        />

        {/* Footer Info Modal (Help & Support, Privacy Policy, Terms & Conditions) */}
        <LiquidGlassModal
          isOpen={Boolean(infoModal)}
          onClose={() => setInfoModal(null)}
          title={
            infoModal === 'support'
              ? 'Help & Support'
              : infoModal === 'privacy'
              ? 'Privacy Policy'
              : 'Terms & Conditions'
          }
          subtitle="FarmBridge Agricultural Marketplace"
          icon={
            <img
              src="/assets/farmbridge-logo-white.png"
              alt="FarmBridge logo"
              className="w-6 h-6 object-contain fb-brand-mark"
            />
          }
          maxWidthClass="max-w-lg"
        >
          <div className="p-6 space-y-4">
            {infoModal === 'support' && (
              <div className="space-y-3 text-xs text-[#525B66] dark:text-[#A1A1AA] leading-relaxed">
                <p>
                  Need help with an order, Proof of Payment verification, or connecting with a local producer? Reach our marketplace support desk directly:
                </p>
                <div className="p-4 rounded-2xl fb-glass-subtle space-y-2.5">
                  <div className="flex items-center gap-2 font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                    <Phone className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <a href="tel:+263716930165" className="hover:underline">
                      +263 716 930 165 (Mon–Sat, 08:00–17:00)
                    </a>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                    <Mail className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <a href="mailto:farmbridge2026@gmail.com" className="hover:underline break-all">
                      farmbridge2026@gmail.com
                    </a>
                  </div>
                  <div className="flex items-center gap-2 font-semibold text-[#16181D] dark:text-[#F5F5F7]">
                    <MapPin className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <span>Bulawayo, Zimbabwe</span>
                  </div>
                </div>
              </div>
            )}

            {infoModal === 'privacy' && (
              <div className="space-y-3 text-xs text-[#525B66] dark:text-[#A1A1AA] leading-relaxed">
                <p>
                  FarmBridge collects only the contact, delivery, and farm profile details required to fulfill agricultural orders and enable 1-on-1 messaging between buyers and sellers.
                </p>
                <p>
                  Uploaded Proof of Payment files and order histories are visible solely to the buyer, the fulfilling producer, and authorized platform administrators. You may delete your account at any time from User Settings.
                </p>
              </div>
            )}

            {infoModal === 'terms' && (
              <div className="space-y-3 text-xs text-[#525B66] dark:text-[#A1A1AA] leading-relaxed">
                <p>
                  Producers on FarmBridge agree to list accurate harvest availability, pricing, and regional pickup or delivery terms. Buyers agree to submit authentic Proof of Payment for electronic orders or settle Cash on Delivery upon receipt.
                </p>
                <p>
                  Disputes or listing concerns can be reported directly from any product page for administrative review.
                </p>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <LiquidGlassButton type="button" variant="lime" size="sm" onClick={() => setInfoModal(null)}>
                Close
              </LiquidGlassButton>
            </div>
          </div>
        </LiquidGlassModal>

        {/* Incoming Foreground Push Toast for Order Alerts */}
        {livePushToast && (
          <div
            role="status"
            className="fixed top-15 sm:top-20 right-3 left-3 sm:left-auto sm:right-6 sm:max-w-sm z-50 fb-glass-elevated rounded-2xl p-3 sm:p-3.5 border border-[#B7E36D]/45 flex items-start gap-2.5 sm:gap-3 animate-in fade-in slide-in-from-top-3 duration-200"
          >
            <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/20 border border-[#B7E36D]/40 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
            </div>
            <button
              type="button"
              onClick={() => {
                handleSelectNotification(livePushToast);
                setLivePushToast(null);
              }}
              className="flex-1 text-left min-w-0"
            >
              <p className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{livePushToast.title}</p>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] line-clamp-2 mt-0.5 leading-snug">
                {livePushToast.message}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setLivePushToast(null)}
              aria-label="Dismiss notification alert"
              className="p-1 rounded-lg text-[#68717C] hover:text-[#16181D] dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TARIRO AI Agricultural Assistant Floating Launcher & Chat Popup */}
        <TariroChatbot
          onSelectProductById={async (prodId) => {
            if (isDemoMode || demoStore.isActive()) {
              const demoProd = demoStore.getProductById(prodId);
              if (demoProd) setSelectedProduct(demoProd);
              return;
            }
            try {
              const prod = await api.getProductById(prodId);
              if (prod) {
                setSelectedProduct(prod);
                return;
              }
            } catch {
              // Fallback to Firestore direct read
            }
            try {
              const snap = await getDoc(doc(db, 'products', prodId));
              if (snap.exists()) {
                setSelectedProduct(parseFirestoreProduct(snap.id, snap.data()));
              }
            } catch {
              // ignore
            }
          }}
        />
      </div>
    </AndroidDeviceShell>
  );
}
export default App;
