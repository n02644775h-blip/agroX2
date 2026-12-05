import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Store,
  FileText,
  MessageSquare,
  Bell,
  User,
  Plus,
  ShoppingCart,
  LayoutDashboard,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { isSellerRole } from '../types';

interface AndroidBottomNavProps {
  currentView: string;
  onNavigate: (view: string) => void;
  onOpenNotifications: () => void;
  onOpenCart: () => void;
  onOpenAddProduct?: () => void;
}

export const AndroidBottomNav: React.FC<AndroidBottomNavProps> = ({
  currentView,
  onNavigate,
  onOpenNotifications,
  onOpenCart,
  onOpenAddProduct
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { user, unreadNotifsCount, unreadMessagesCount } = useAuth();
  const { totalItems } = useCart();

  const isFarmer = isSellerRole(user?.role);
  const isAdmin = user?.role === 'admin';

  const getPortalView = () => {
    if (isFarmer) return 'farmer_dashboard';
    if (isAdmin) return 'admin';
    return 'buyer_dashboard';
  };

  const portalViewName = isFarmer ? 'farmer_dashboard' : isAdmin ? 'admin' : 'buyer_dashboard';
  const isPortalActive = currentView === portalViewName || currentView === 'farm_profile';

  const tabs = [
    {
      id: 'android-nav-marketplace',
      key: 'marketplace',
      label: 'Market',
      active: currentView === 'marketplace',
      icon: <Store className="w-4 h-4" />,
      badge: 0,
      onClick: () => onNavigate('marketplace')
    },
    {
      id: 'android-nav-orders',
      key: 'orders',
      label: 'Orders',
      active: currentView === 'orders',
      icon: <FileText className="w-4 h-4" />,
      badge: 0,
      onClick: () => onNavigate('orders')
    },
    {
      id: 'android-nav-messages',
      key: 'messages',
      label: 'Chat',
      active: currentView === 'messages',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: unreadMessagesCount,
      onClick: () => onNavigate('messages')
    },
    {
      id: 'android-nav-alerts',
      key: 'alerts',
      label: 'Alerts',
      active: currentView === 'notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadNotifsCount,
      onClick: onOpenNotifications
    },
    {
      id: 'android-nav-portal',
      key: 'portal',
      label: user?.role === 'fodder_supplier' ? 'Fodder' : isFarmer ? 'Farm' : isAdmin ? 'Admin' : 'Hub',
      active: isPortalActive,
      icon: isFarmer ? (
        <LayoutDashboard className="w-4 h-4" />
      ) : isAdmin ? (
        <ShieldCheck className="w-4 h-4" />
      ) : (
        <User className="w-4 h-4" />
      ),
      badge: 0,
      onClick: () => onNavigate(getPortalView())
    }
  ];

  return (
    <>
      {/* Suspended Floating Action Button above Liquid Glass Capsule */}
      <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] right-3 z-40 flex flex-col items-end gap-2 md:hidden">
        {!isFarmer && !isAdmin && (
          <button
            id="android-fab-cart"
            onClick={onOpenCart}
            className="relative w-12 h-12 rounded-full fb-btn-accent flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            aria-label="Open Shopping Cart"
          >
            <ShoppingCart className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-[#16181D] text-[#B7E36D] font-bold text-[10px] rounded-full flex items-center justify-center border-2 border-white dark:border-[#101114] shadow-sm tabular-nums">
                {totalItems}
              </span>
            )}
          </button>
        )}

        {isFarmer && onOpenAddProduct && (
          <button
            id="android-fab-add-produce"
            onClick={onOpenAddProduct}
            className="w-12 h-12 rounded-full fb-btn-accent flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            aria-label="Add Produce Listing"
          >
            <Plus className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* iOS 26 Floating Liquid Glass Capsule Navigation */}
      <div className="fixed bottom-[max(env(safe-area-inset-bottom,0px),10px)] inset-x-3 z-40 md:hidden pointer-events-none">
        <nav
          id="android-bottom-navigation"
          aria-label="Mobile navigation"
          className="relative overflow-hidden pointer-events-auto max-w-md mx-auto fb-floating-capsule rounded-[28px] px-1.5 py-1.5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white to-transparent opacity-95 dark:opacity-80"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-white/85 to-transparent opacity-80 dark:opacity-45"
          />
          <div className="relative z-10 grid grid-cols-5 items-center gap-0.5">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                id={tab.id}
                type="button"
                onClick={tab.onClick}
                className={`relative flex flex-col items-center justify-center gap-1 h-[52px] px-1 rounded-[22px] transition-transform active:scale-92 cursor-pointer ${
                  tab.active
                    ? 'text-[#16181D]'
                    : 'text-[#1E242E] dark:text-[#D4D8E0] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                {tab.active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'mobile-capsule-active-pill'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[22px] bg-gradient-to-b from-[#DCF7A2]/74 via-[#B7E36D]/66 to-[#9ED14A]/70 border border-white/85 shadow-[0_8px_18px_-6px_rgba(132,184,52,0.48),inset_0_2px_0_rgba(255,255,255,0.95),inset_0_-1px_0_rgba(255,255,255,0.45)]"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center">
                  {tab.icon}
                  {tab.badge > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-4 h-4 px-0.5 text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums border ${
                        tab.active
                          ? 'bg-[#16181D] text-[#B7E36D] border-white/80'
                          : 'bg-[#B7E36D] text-[#16181D] border-white dark:border-[#181A1E]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`relative z-10 text-[10px] tracking-tight leading-none truncate max-w-full ${
                    tab.active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </>
  );
};

