import React, { useState, useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { isSellerRole } from '../types';
import { ThemeToggle, LiquidGlassOverlay } from './glass';
import {
  ShoppingBag,
  MessageSquare,
  Bell,
  Heart,
  PlusCircle,
  Menu,
  X,
  LayoutDashboard,
  ShieldCheck,
  ChevronDown,
  Store,
  FileText,
  LogOut,
  MapPin,
  Megaphone,
  Settings,
  Search,
  Users,
  ClipboardList,
  RotateCcw
} from 'lucide-react';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string, data?: any) => void;
  onOpenAuth: (initialMode?: 'login' | 'register') => void;
  onOpenAddProduct?: () => void;
  onOpenNotifications?: () => void;
  onOpenCart?: () => void;
  onOpenSettings?: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onSearchSubmit?: (query: string) => void;
  onScrollToSection?: (sectionId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  onOpenAuth,
  onOpenAddProduct,
  onOpenNotifications,
  onOpenCart,
  onOpenSettings,
  searchQuery = '',
  onSearchChange,
  onSearchSubmit,
  onScrollToSection
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { user, isDemoMode, resetDemoData, logout, unreadNotifsCount, unreadMessagesCount } = useAuth();
  const { totalItems, openCart } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [activeAnchor, setActiveAnchor] = useState<string>('marketplace');
  const [dropdownAnchor, setDropdownAnchor] = useState<{ top: number; right: number }>({ top: 64, right: 16 });
  const [mobileDrawerTop, setMobileDrawerTop] = useState<number>(56);
  const headerRef = useRef<HTMLElement | null>(null);
  const userMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (currentView !== 'marketplace') {
      setActiveAnchor(currentView);
    } else if (!['community', 'requests'].includes(activeAnchor)) {
      setActiveAnchor('marketplace');
    }
  }, [currentView]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    setMobileSearchOpen(false);
  }, [currentView]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleMq = () => {
      if (mq.matches) {
        setMobileMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    mq.addEventListener('change', handleMq);
    return () => mq.removeEventListener('change', handleMq);
  }, []);

  useEffect(() => {
    if (!userDropdownOpen) return;
    const updateAnchor = () => {
      const rect = userMenuBtnRef.current?.getBoundingClientRect();
      if (rect) {
        setDropdownAnchor({
          top: Math.round(rect.bottom + 10),
          right: Math.max(12, Math.round(window.innerWidth - rect.right))
        });
      }
    };
    updateAnchor();
    window.addEventListener('resize', updateAnchor);
    return () => window.removeEventListener('resize', updateAnchor);
  }, [userDropdownOpen]);

  useEffect(() => {
    if (!mobileMenuOpen && !mobileSearchOpen) return;
    const updateTop = () => {
      const rect = headerRef.current?.getBoundingClientRect();
      setMobileDrawerTop(rect ? Math.max(0, Math.round(rect.bottom)) : 56);
    };
    updateTop();
    window.addEventListener('resize', updateTop);
    return () => window.removeEventListener('resize', updateTop);
  }, [mobileMenuOpen, mobileSearchOpen]);

  const handleNav = (view: string, data?: any) => {
    setActiveAnchor(view);
    onNavigate(view, data);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
  };

  const handleSectionLink = (sectionId: string, anchorKey: string) => {
    setActiveAnchor(anchorKey);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
    if (onScrollToSection) {
      onScrollToSection(sectionId);
    } else {
      onNavigate('marketplace', { scrollTo: sectionId });
    }
  };

  const handleSearchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = localSearch.trim();
    if (onSearchChange) onSearchChange(trimmed);
    if (onSearchSubmit) {
      onSearchSubmit(trimmed);
    } else {
      handleSectionLink('fresh-from-farmers', 'marketplace');
    }
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
  };

  const getRoleLabel = () => {
    if (!user) return '';
    if (isDemoMode) return 'Demo Account';
    if (user.role === 'fodder_supplier') return 'Fodder Supplier';
    if (user.role === 'farmer') return 'Farmer';
    if (user.role === 'admin') return 'Administrator';
    return 'Buyer';
  };

  const renderNavPill = (isActive: boolean) =>
    isActive ? (
      <motion.span
        layoutId={prefersReducedMotion ? undefined : 'navbar-liquid-pill'}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="absolute inset-0 rounded-full bg-gradient-to-b from-[#D4F394]/95 via-[#B7E36D] to-[#A2D450]/95 border border-white/65 shadow-[0_6px_16px_-6px_rgba(132,184,52,0.52),inset_0_1px_0_rgba(255,255,255,0.78)]"
      />
    ) : null;

  return (
    <header ref={headerRef} className="sticky top-0 z-40 fb-glass-nav border-b transition-colors">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
          {/* Left: FarmBridge Brand Mark */}
          <div className="flex items-center gap-3 lg:gap-5 shrink-0 min-w-0">
            <button
              type="button"
              id="navbar-brand-logo"
              onClick={() => handleNav('marketplace')}
              className="flex items-center gap-2 sm:gap-2.5 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36D] rounded-xl cursor-pointer"
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                <img
                  src="/assets/farmbridge-logo-white.png"
                  alt="FarmBridge logo"
                  className="w-full h-full object-contain fb-brand-mark"
                />
              </div>
              <div className="leading-none">
                <span className="text-base sm:text-lg font-bold tracking-tight text-[#16181D] dark:text-[#F5F5F7] block">
                  FarmBridge<span className="text-[#38765A] dark:text-[#B7E36D]">.</span>
                </span>
              </div>
            </button>

            {/* Tablet-only Quick Nav Pills (Desktop uses Left Sidebar) */}
            <nav
              aria-label="Primary sections"
              className="hidden md:flex lg:hidden items-center gap-1 p-1 rounded-full fb-glass-subtle text-xs font-medium whitespace-nowrap"
            >
              <button
                type="button"
                onClick={() => handleNav('marketplace')}
                className={`relative px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
                  currentView === 'marketplace' && activeAnchor === 'marketplace'
                    ? 'text-[#16181D] font-semibold'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                {renderNavPill(currentView === 'marketplace' && activeAnchor === 'marketplace')}
                <span className="relative z-10">Marketplace</span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() =>
                    handleNav(
                      isSellerRole(user.role)
                        ? 'farmer_dashboard'
                        : user.role === 'admin'
                        ? 'admin'
                        : 'buyer_dashboard'
                    )
                  }
                  className={`relative px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
                    currentView.includes('dashboard') || currentView === 'admin'
                      ? 'text-[#16181D] font-semibold'
                      : 'text-[#525B66] dark:text-[#A1A1AA]'
                  }`}
                >
                  {renderNavPill(currentView.includes('dashboard') || currentView === 'admin')}
                  <span className="relative z-10">Dashboard</span>
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => handleNav('orders')}
                  className={`relative px-3 py-1.5 rounded-full transition-colors cursor-pointer ${
                    currentView === 'orders'
                      ? 'text-[#16181D] font-semibold'
                      : 'text-[#525B66] dark:text-[#A1A1AA]'
                  }`}
                >
                  {renderNavPill(currentView === 'orders')}
                  <span className="relative z-10">Orders</span>
                </button>
              )}
            </nav>
          </div>

          {/* Center: Clean Liquid Glass Search Pill (Desktop) */}
          <form
            onSubmit={handleSearchFormSubmit}
            className="hidden lg:flex items-center flex-1 max-w-xl relative"
          >
            <Search className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                if (onSearchChange) onSearchChange(e.target.value);
              }}
              placeholder="Search products, farmers, or locations..."
              aria-label="Search marketplace"
              className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm fb-input rounded-full placeholder:text-[#68717C] dark:placeholder:text-[#8B929C]"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  if (onSearchChange) onSearchChange('');
                  if (onSearchSubmit) onSearchSubmit('');
                }}
                aria-label="Clear search"
                className="absolute right-3.5 text-[#68717C] dark:text-[#8B929C] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              id="navbar-search-toggle"
              onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
              className="lg:hidden fb-icon-glass p-2 rounded-full text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
              title="Search produce"
              aria-label="Search produce"
            >
              <Search className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {isDemoMode && (
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-[#B7E36D]/22 border border-[#B7E36D]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] text-[#38765A] dark:text-[#B7E36D] text-[10px] font-bold tracking-wide uppercase whitespace-nowrap">
                  Demo Mode
                </span>
                <button
                  type="button"
                  id="navbar-reset-demo-btn"
                  onClick={() => resetDemoData()}
                  title="Reset interactive demo sandbox"
                  className="hidden sm:inline-flex xl:hidden fb-btn-glass items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Reset</span>
                </button>
              </div>
            )}

            {isSellerRole(user?.role) && onOpenAddProduct && (
              <button
                type="button"
                id="navbar-add-product-btn"
                onClick={onOpenAddProduct}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 fb-btn-accent text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>{user?.role === 'fodder_supplier' ? 'Add Fodder' : 'List Produce'}</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                id="navbar-messages-btn"
                onClick={() => handleNav('messages', { channel: 'direct' })}
                className={`hidden sm:inline-flex fb-icon-glass relative p-2 rounded-full cursor-pointer ${
                  currentView === 'messages'
                    ? 'ring-2 ring-[#B7E36D]/55 text-[#38765A] dark:text-[#B7E36D]'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white'
                }`}
                title="Messages"
                aria-label="Messages"
              >
                <MessageSquare className="w-5 h-5" />
                {unreadMessagesCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#B7E36D] text-[#16181D] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                    {unreadMessagesCount}
                  </span>
                )}
              </button>
            )}

            {user && (
              <button
                type="button"
                id="navbar-notifications-btn"
                onClick={() => {
                  if (onOpenNotifications) onOpenNotifications();
                  else handleNav('notifications');
                }}
                className="hidden sm:inline-flex fb-icon-glass relative p-2 rounded-full text-[#16181D] dark:text-[#F5F5F7] cursor-pointer"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#B7E36D] text-[#16181D] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              id="navbar-cart-btn"
              onClick={() => {
                if (onOpenCart) onOpenCart();
                else openCart();
              }}
              className="fb-icon-glass relative p-2 rounded-full text-[#16181D] dark:text-[#F5F5F7] cursor-pointer"
              title="Shopping Cart"
              aria-label={`Shopping Cart (${totalItems} items)`}
            >
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
              {totalItems > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#B7E36D] text-[#16181D] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {totalItems}
                </span>
              )}
            </button>

            {user ? (
              <div className="relative pl-1 sm:pl-2 border-l border-slate-900/10 dark:border-white/10">
                <button
                  ref={userMenuBtnRef}
                  type="button"
                  id="navbar-user-menu-btn"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="fb-btn-glass flex items-center gap-2 p-0.5 sm:p-1 sm:pr-2.5 rounded-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36D] cursor-pointer"
                  aria-label="User account menu"
                  aria-expanded={userDropdownOpen}
                >
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#B7E36D]/25 border border-[#B7E36D]/60 overflow-hidden flex items-center justify-center shrink-0">
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-bold text-[#38765A] dark:text-[#B7E36D] text-xs">
                        {user.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="hidden sm:block text-left leading-tight max-w-[115px]">
                    <p className="text-xs font-semibold text-[#16181D] dark:text-[#F5F5F7] truncate">{user.name}</p>
                    <p className="text-[10px] text-[#68717C] dark:text-[#8B929C] font-medium truncate">
                      {getRoleLabel()}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#68717C] dark:text-[#8B929C] hidden sm:block" />
                </button>

                <LiquidGlassOverlay
                  isOpen={userDropdownOpen}
                  onClose={() => setUserDropdownOpen(false)}
                  variant="custom"
                  transient
                  exclusiveGroup="navbar-popover"
                  role="menu"
                  ariaLabel="Account menu"
                >
                  <motion.div
                    id="user-dropdown-menu"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                    style={{ top: dropdownAnchor.top, right: dropdownAnchor.right }}
                    onClick={(e) => e.stopPropagation()}
                    className="fixed w-64 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5.5rem)] overflow-y-auto fb-scroll-contain fb-glass-elevated rounded-2xl py-2 origin-top-right"
                  >
                    <div className="px-4 py-2.5 border-b border-slate-900/8 dark:border-white/10">
                      <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] text-xs truncate">
                        {user.name}
                      </div>
                      <div className="text-[11px] text-[#68717C] dark:text-[#8B929C] truncate">
                        {user.email}
                      </div>
                      <div className="text-[11px] text-[#38765A] dark:text-[#B7E36D] font-semibold mt-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {user.location.city}, {user.location.province}
                        </span>
                      </div>
                    </div>

                    <div className="py-1">
                      {isSellerRole(user.role) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleNav('farmer_dashboard')}
                            className="w-full text-left px-4 py-2 text-xs text-[#16181D] dark:text-[#F5F5F7] hover:bg-slate-900/5 dark:hover:bg-white/8 flex items-center gap-2.5 font-medium cursor-pointer"
                          >
                            <LayoutDashboard className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                            {user.role === 'fodder_supplier' ? 'Fodder Supplier Portal' : 'Farmer Portal'}
                          </button>
                          <button
                            type="button"
                            id="navbar-my-farm-profile-btn"
                            onClick={() => handleNav('farm_profile', { farmerId: user.id })}
                            className="w-full text-left px-4 py-2 text-xs text-[#16181D] dark:text-[#F5F5F7] hover:bg-slate-900/5 dark:hover:bg-white/8 flex items-center gap-2.5 font-medium cursor-pointer"
                          >
                            <Store className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                            My Farm Profile &amp; Updates
                          </button>
                        </>
                      )}

                      {user.role === 'buyer' && (
                        <button
                          type="button"
                          onClick={() => handleNav('buyer_dashboard')}
                          className="w-full text-left px-4 py-2 text-xs text-[#16181D] dark:text-[#F5F5F7] hover:bg-slate-900/5 dark:hover:bg-white/8 flex items-center gap-2.5 font-medium cursor-pointer"
                        >
                          <LayoutDashboard className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                          Buyer Dashboard
                        </button>
                      )}

                      {user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleNav('admin')}
                          className="w-full text-left px-4 py-2 text-xs text-[#16181D] dark:text-[#F5F5F7] hover:bg-slate-900/5 dark:hover:bg-white/8 flex items-center gap-2.5 font-medium cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                          Admin Portal
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleNav('orders')}
                        className="w-full text-left px-4 py-2 text-xs text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8 hover:text-[#16181D] dark:hover:text-white flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        Orders &amp; History
                      </button>

                      {user.role === 'buyer' && (
                        <button
                          type="button"
                          onClick={() => handleNav('favorites')}
                          className="w-full text-left px-4 py-2 text-xs text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8 hover:text-[#16181D] dark:hover:text-white flex items-center gap-2.5 font-medium cursor-pointer"
                        >
                          <Heart className="w-4 h-4" />
                          Saved Items
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleNav('messages', { channel: 'announcements' })}
                        className="w-full text-left px-4 py-2 text-xs text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8 hover:text-[#16181D] dark:hover:text-white flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <Megaphone className="w-4 h-4" />
                        Announcements
                      </button>

                      {onOpenSettings && (
                        <button
                          type="button"
                          id="navbar-user-settings-btn"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onOpenSettings();
                          }}
                          className="w-full text-left px-4 py-2 text-xs text-[#525B66] dark:text-[#A1A1AA] hover:bg-slate-900/5 dark:hover:bg-white/8 hover:text-[#16181D] dark:hover:text-white flex items-center gap-2.5 font-medium cursor-pointer"
                        >
                          <Settings className="w-4 h-4" />
                          Profile &amp; Theme Settings
                        </button>
                      )}

                      {isDemoMode && (
                        <button
                          type="button"
                          id="dropdown-reset-demo-btn"
                          onClick={() => {
                            resetDemoData();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2 text-xs text-[#38765A] dark:text-[#B7E36D] hover:bg-slate-900/5 dark:hover:bg-white/8 flex items-center gap-2.5 font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Reset Demo Data
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-900/8 dark:border-white/10 mt-1 pt-1">
                      <button
                        type="button"
                        id="navbar-logout-btn"
                        onClick={() => {
                          logout();
                          setUserDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 font-semibold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        {isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}
                      </button>
                    </div>
                  </motion.div>
                </LiquidGlassOverlay>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 pl-1 sm:pl-2 border-l border-slate-900/10 dark:border-white/10">
                <button
                  type="button"
                  id="navbar-login-btn"
                  onClick={() => onOpenAuth('login')}
                  className="fb-btn-glass px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  id="navbar-register-btn"
                  onClick={() => onOpenAuth('register')}
                  className="hidden sm:inline-flex px-4 py-1.5 text-xs font-semibold fb-btn-accent rounded-full transition-all whitespace-nowrap cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            )}

            <button
              type="button"
              id="navbar-mobile-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="fb-icon-glass p-2 rounded-full text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white lg:hidden cursor-pointer shrink-0"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

      </div>

      {/* Expandable Search Spotlight Overlay (Mobile / Tablet) */}
      <LiquidGlassOverlay
        isOpen={mobileSearchOpen}
        onClose={() => setMobileSearchOpen(false)}
        variant="custom"
        transient
        exclusiveGroup="navbar-popover"
        ariaLabel="Search FarmBridge marketplace"
      >
        <motion.div
          id="mobile-search-spotlight"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
          style={{ top: mobileDrawerTop }}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 fb-glass-elevated border-x-0 border-t-0 rounded-b-3xl px-3.5 py-3.5 shadow-xl"
        >
          <form
            onSubmit={handleSearchFormSubmit}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#68717C] dark:text-[#8B929C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  if (onSearchChange) onSearchChange(e.target.value);
                }}
                placeholder="Search products, farms, fodder..."
                className="w-full pl-9 pr-3 py-2 text-base sm:text-xs fb-input rounded-full"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] fb-btn-accent text-xs font-semibold rounded-full shrink-0 cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
              className="fb-icon-glass p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#525B66] dark:text-[#A1A1AA] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </LiquidGlassOverlay>

      {/* Mobile & Tablet Liquid Glass Navigation Drawer */}
      <LiquidGlassOverlay
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        variant="custom"
        transient
        exclusiveGroup="navbar-popover"
        ariaLabel="Mobile navigation menu"
      >
        <motion.div
          id="mobile-menu-drawer"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          style={{ top: mobileDrawerTop }}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 fb-glass-elevated border-x-0 border-t-0 rounded-b-3xl px-3.5 pt-2.5 pb-6 space-y-3 max-h-[calc(100dvh-3.75rem)] overflow-y-auto fb-scroll-contain"
        >
          <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-900/8 dark:border-white/10">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#525B66] dark:text-[#A1A1AA]">
              Navigation
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="fb-icon-glass p-1.5 rounded-full text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleNav('marketplace')}
                className="fb-glass-subtle flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs font-semibold text-left cursor-pointer"
              >
              <Store className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>Marketplace</span>
            </button>

            <button
              type="button"
              onClick={() => handleSectionLink('farmbridge-community-section', 'community')}
              className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>Community</span>
            </button>

            <button
              type="button"
              onClick={() => handleSectionLink('buyer-requests-section', 'requests')}
              className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>Buyer Requests</span>
            </button>

            {isSellerRole(user?.role) ? (
              <button
                type="button"
                onClick={() => handleNav('farmer_dashboard')}
                className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                <span>{user?.role === 'fodder_supplier' ? 'Supplier Hub' : 'Farmer Hub'}</span>
              </button>
            ) : user?.role === 'admin' ? (
              <button
                type="button"
                onClick={() => handleNav('admin')}
                className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                <span>Admin Portal</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (user ? handleNav('buyer_dashboard') : onOpenAuth('login'))}
                className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                <span>Dashboard</span>
              </button>
            )}

            {user && (
              <>
                {isSellerRole(user.role) && (
                  <button
                    type="button"
                    onClick={() => handleNav('farm_profile', { farmerId: user.id })}
                    className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer col-span-2"
                  >
                    <Store className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                    <span>My Farm Profile &amp; Updates</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleNav('orders')}
                  className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                  <span>Orders</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNav('messages', { channel: 'direct' })}
                  className="flex items-center gap-2 p-3 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold text-left cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
                  <span>Messages</span>
                </button>
              </>
            )}
          </div>

          {!user && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAuth('register');
              }}
              className="w-full py-2.5 min-h-[44px] rounded-2xl fb-btn-accent text-xs font-bold cursor-pointer"
            >
              Create Account
            </button>
          )}

          {user && onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenSettings();
              }}
              className="w-full flex items-center justify-center gap-2 p-2.5 min-h-[44px] rounded-2xl text-xs fb-glass-subtle hover:bg-white/90 dark:hover:bg-white/10 transition-colors font-semibold cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
              <span>User Settings</span>
            </button>
          )}

          {isDemoMode && (
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 p-2.5 min-h-[44px] rounded-2xl text-xs text-[#38765A] dark:text-[#B7E36D] bg-[#B7E36D]/18 border border-[#B7E36D]/40 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Demo Data</span>
            </button>
          )}

            {/* Theme Switcher inside Mobile Menu */}
            <div className="pt-2 border-t border-slate-900/8 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-[#525B66] dark:text-[#A1A1AA]">
                  Appearance
                </span>
              </div>
              <ThemeToggle />
            </div>
        </motion.div>
      </LiquidGlassOverlay>
    </header>
  );
};
