import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { isSellerRole } from '../types';
import { ThemeToggle } from './glass';
import {
  LayoutDashboard,
  Store,
  ShoppingBag,
  FileText,
  MessageSquare,
  ClipboardList,
  Heart,
  Users,
  Flame,
  Newspaper,
  Settings,
  Bell,
  ShieldCheck,
  Crown,
  LogOut,
  LogIn,
  RotateCcw,
  PlusCircle,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

interface DesktopAppSidebarProps {
  currentView: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: (view: string, data?: any) => void;
  onScrollToSection: (sectionId: string) => void;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenAddProduct: () => void;
}

interface NavEntry {
  id: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

export const DesktopAppSidebar: React.FC<DesktopAppSidebarProps> = ({
  currentView,
  collapsed,
  onToggleCollapse,
  onNavigate,
  onScrollToSection,
  onOpenCart,
  onOpenNotifications,
  onOpenSettings,
  onOpenAuth,
  onOpenAddProduct
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { user, isDemoMode, resetDemoData, logout, unreadNotifsCount, unreadMessagesCount, favorites } = useAuth();
  const { totalItems } = useCart();

  const isSeller = isSellerRole(user?.role);
  const isAdmin = user?.role === 'admin';

  const dashboardTarget = isSeller
    ? 'farmer_dashboard'
    : isAdmin
    ? 'admin'
    : 'buyer_dashboard';

  const navItems: NavEntry[] = [
    ...(user
      ? [
          {
            id: 'dashboard',
            label: isSeller ? (user.role === 'fodder_supplier' ? 'Supplier Hub' : 'Farmer Hub') : isAdmin ? 'Admin Portal' : 'Dashboard',
            icon: isAdmin ? <ShieldCheck className="w-4 h-4" /> : <LayoutDashboard className="w-4 h-4" />,
            active: currentView === dashboardTarget,
            onClick: () => onNavigate(dashboardTarget)
          }
        ]
      : []),
    {
      id: 'marketplace',
      label: 'Marketplace',
      icon: <Store className="w-4 h-4" />,
      active: currentView === 'marketplace',
      onClick: () => onNavigate('marketplace')
    },
    ...(!isSeller && !isAdmin
      ? [
          {
            id: 'cart',
            label: 'My Cart',
            icon: <ShoppingBag className="w-4 h-4" />,
            active: false,
            badge: totalItems > 0 ? totalItems : undefined,
            onClick: onOpenCart
          }
        ]
      : []),
    ...(isSeller
      ? [
          {
            id: 'add_produce',
            label: user?.role === 'fodder_supplier' ? 'Add Fodder' : 'Add Listing',
            icon: <PlusCircle className="w-4 h-4" />,
            active: false,
            onClick: onOpenAddProduct
          }
        ]
      : []),
    ...(user
      ? [
          {
            id: 'orders',
            label: 'My Orders',
            icon: <FileText className="w-4 h-4" />,
            active: currentView === 'orders',
            onClick: () => onNavigate('orders')
          },
          {
            id: 'messages',
            label: 'Messages',
            icon: <MessageSquare className="w-4 h-4" />,
            active: currentView === 'messages',
            badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
            onClick: () => onNavigate('messages', { channel: 'direct' })
          }
        ]
      : []),
    {
      id: 'requests',
      label: 'Buyer Requests',
      icon: <ClipboardList className="w-4 h-4" />,
      active: false,
      onClick: () => onScrollToSection('buyer-requests-section')
    },
    ...(user?.role === 'buyer'
      ? [
          {
            id: 'favorites',
            label: 'Saved Items',
            icon: <Heart className="w-4 h-4" />,
            active: currentView === 'favorites',
            badge: favorites.length > 0 ? favorites.length : undefined,
            onClick: () => onNavigate('favorites')
          }
        ]
      : []),
    {
      id: 'farmers',
      label: 'Farmers',
      icon: <Users className="w-4 h-4" />,
      active: currentView === 'farm_profile',
      onClick: () => onScrollToSection('featured-farmers-section')
    },
    {
      id: 'deals',
      label: 'Hot Deals',
      icon: <Flame className="w-4 h-4" />,
      active: false,
      onClick: () => onScrollToSection('featured-advertisements-section')
    },
    {
      id: 'community',
      label: 'Community',
      icon: <Newspaper className="w-4 h-4" />,
      active: false,
      onClick: () => onScrollToSection('farmbridge-community-section')
    },
    ...(user
      ? [
          {
            id: 'notifications',
            label: 'Notifications',
            icon: <Bell className="w-4 h-4" />,
            active: false,
            badge: unreadNotifsCount > 0 ? unreadNotifsCount : undefined,
            onClick: onOpenNotifications
          },
          {
            id: 'settings',
            label: 'Profile Settings',
            icon: <Settings className="w-4 h-4" />,
            active: false,
            onClick: onOpenSettings
          }
        ]
      : [])
  ];

  return (
    <aside
      aria-label="Workspace navigation"
      className={`hidden lg:flex flex-col shrink-0 transition-[width] duration-250 ease-out ${
        collapsed ? 'w-[76px]' : 'w-[244px]'
      }`}
    >
      <div className="fb-sidebar rounded-3xl sticky top-[76px] h-[calc(100vh-92px)] flex flex-col justify-between p-3 overflow-y-auto no-scrollbar">
        <div className="space-y-3">
          {/* Top Brand + Collapse Row */}
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-1.5 pt-1`}>
            {!collapsed && (
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#68717C] dark:text-[#8B929C]">
                Navigation
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="fb-icon-glass p-1.5 rounded-xl text-[#68717C] dark:text-[#8B929C] hover:text-[#16181D] dark:hover:text-white cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={item.onClick}
                className={`relative w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-2xl text-[13px] transition-colors cursor-pointer ${
                  item.active
                    ? 'text-[#16181D] font-semibold'
                    : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7] hover:bg-white/55 dark:hover:bg-white/8 font-medium'
                }`}
              >
                {item.active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'desktop-sidebar-active-pill'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#D4F394]/95 via-[#B7E36D] to-[#A2D450]/95 border border-white/65 shadow-[0_8px_18px_-8px_rgba(132,184,52,0.52),inset_0_1.5px_0_rgba(255,255,255,0.78)]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <span className={item.active ? 'text-[#16181D]' : 'text-[#68717C] dark:text-[#8B929C]'}>
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`relative z-10 min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                      item.active ? 'bg-[#16181D] text-[#B7E36D]' : 'bg-[#B7E36D] text-[#16181D]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {collapsed && item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#B7E36D]" />
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Bottom Controls: Demo / Verified Banner + Theme Switch + Auth */}
        <div className="pt-3 mt-3 border-t border-slate-900/8 dark:border-white/10 space-y-2.5">
          {!collapsed && isDemoMode && (
            <div className="p-3 rounded-2xl fb-glass-subtle space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-[#B7E36D]/25 text-[#38765A] dark:text-[#B7E36D] border border-[#B7E36D]/35 flex items-center justify-center shrink-0">
                  <Crown className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">
                    Demo Account
                  </p>
                  <p className="text-[10px] text-[#68717C] dark:text-[#8B929C] truncate">
                    Interactive Buyer Sandbox
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => resetDemoData()}
                className="fb-btn-glass w-full py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Reset Sandbox</span>
              </button>
            </div>
          )}

          {/* Theme Switcher */}
          <ThemeToggle compact={collapsed} showTextLabels={!collapsed} />

          {/* Sign Out / Log In */}
          {user ? (
            <button
              type="button"
              id="sidebar-logout-btn"
              onClick={() => logout()}
              title={isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2' : 'justify-start px-3.5'
              } gap-2.5 py-2.5 rounded-2xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer`}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}</span>}
            </button>
          ) : (
            <button
              type="button"
              id="sidebar-login-btn"
              onClick={() => onOpenAuth('login')}
              title="Sign In"
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2' : 'justify-center px-3.5'
              } gap-2 py-2.5 rounded-2xl text-xs font-semibold fb-btn-accent cursor-pointer`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Sign In</span>}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
