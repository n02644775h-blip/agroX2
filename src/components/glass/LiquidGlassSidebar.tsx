import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { LiquidGlassOverlay } from './LiquidGlassOverlay';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
  buttonId?: string;
}

interface LiquidGlassSidebarProps {
  brandTitle?: string;
  sectionTitle?: string;
  items: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  footerAction?: {
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
    id?: string;
  };
  secondaryLinks?: SidebarNavItem[];
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  layoutNamespace?: string;
  showThemeToggle?: boolean;
  userSummary?: {
    name: string;
    subtitle: string;
    avatar?: string;
  };
}

export const LiquidGlassSidebar: React.FC<LiquidGlassSidebarProps> = ({
  brandTitle = 'FarmBridge',
  sectionTitle = 'HUB NAVIGATION',
  items,
  activeId,
  onSelect,
  footerAction,
  secondaryLinks,
  mobileOpen = false,
  onCloseMobile,
  layoutNamespace = 'hub-sidebar',
  showThemeToggle = false,
  userSummary
}) => {
  const prefersReducedMotion = useReducedMotion();

  const renderSidebarBody = (inMobileDrawer: boolean) => (
    <div className="flex flex-col h-full justify-between p-4 text-[#16181D] dark:text-[#F5F5F7]">
      <div className="space-y-4">
        {/* Brand Row */}
        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <img
                src="/assets/farmbridge-logo-white.png"
                alt="FarmBridge logo"
                className="w-full h-full object-contain fb-brand-mark"
              />
            </div>
            <span className="font-bold text-base tracking-tight text-[#16181D] dark:text-[#F5F5F7] truncate">
              {brandTitle}
            </span>
          </div>
          {inMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-xl bg-slate-900/6 dark:bg-white/10 hover:bg-slate-900/12 dark:hover:bg-white/18 text-[#525B66] dark:text-[#F5F5F7]"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {userSummary && (
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-2xl fb-glass-subtle">
            {userSummary.avatar ? (
              <img
                src={userSummary.avatar}
                alt={userSummary.name}
                className="w-9 h-9 rounded-full object-cover border border-[#B7E36D]/60 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#B7E36D]/25 text-[#38765A] dark:text-[#B7E36D] font-bold text-xs flex items-center justify-center shrink-0">
                {userSummary.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] text-[#68717C] dark:text-[#8B929C] uppercase tracking-wider font-semibold">
                Workspace
              </p>
              <p className="text-xs font-bold text-[#16181D] dark:text-[#F5F5F7] truncate">{userSummary.name}</p>
              <p className="text-[10px] text-[#38765A] dark:text-[#B7E36D] font-medium truncate">
                {userSummary.subtitle}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="px-3 text-[10px] font-bold tracking-widest uppercase text-[#68717C] dark:text-[#8B929C]">
            {sectionTitle}
          </div>

          <nav className="space-y-1">
            {items.map((item) => {
              const active = activeId === item.id;
              return (
                <button
                  key={item.id}
                  id={item.buttonId}
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    if (inMobileDrawer && onCloseMobile) onCloseMobile();
                  }}
                  className={`relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[#16181D] font-semibold'
                      : 'text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/6'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : `${layoutNamespace}-active-pill`}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#D4F394]/95 via-[#B7E36D] to-[#A2D450]/95 border border-white/65 shadow-[0_8px_18px_-8px_rgba(132,184,52,0.52),inset_0_1.5px_0_rgba(255,255,255,0.78)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <span className={active ? 'text-[#16181D]' : 'text-[#525B66] dark:text-[#A1A1AA]'}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && Number(item.badge) > 0 && (
                    <span
                      className={`relative z-10 min-w-5 h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                        active
                          ? 'bg-[#16181D] text-[#B7E36D]'
                          : 'bg-[#B7E36D] text-[#16181D]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {secondaryLinks && secondaryLinks.length > 0 && (
            <div className="pt-3 mt-3 border-t border-slate-900/8 dark:border-white/10 space-y-1">
              {secondaryLinks.map((sec) => (
                <button
                  key={sec.id}
                  id={sec.buttonId}
                  type="button"
                  onClick={() => {
                    onSelect(sec.id);
                    if (inMobileDrawer && onCloseMobile) onCloseMobile();
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-2xl text-xs font-medium text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/6 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[#68717C] dark:text-[#8B929C]">{sec.icon}</span>
                    <span className="truncate">{sec.label}</span>
                  </span>
                  {sec.badge !== undefined && Number(sec.badge) > 0 && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#B7E36D]/25 text-[#38765A] dark:text-[#B7E36D] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {sec.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="pt-4 mt-4 border-t border-slate-900/8 dark:border-white/10 space-y-2.5">
        {showThemeToggle && <ThemeToggle />}
        {footerAction && (
          <button
            id={footerAction.id}
            type="button"
            onClick={() => {
              footerAction.onClick();
              if (inMobileDrawer && onCloseMobile) onCloseMobile();
            }}
            className="fb-btn-glass w-full flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
          >
            {footerAction.icon}
            <span>{footerAction.label}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0">
        <div className="fb-sidebar rounded-3xl sticky top-20 min-h-[600px] max-h-[calc(100vh-6rem)] overflow-y-auto">
          {renderSidebarBody(false)}
        </div>
      </aside>

      <LiquidGlassOverlay
        isOpen={mobileOpen}
        onClose={onCloseMobile}
        variant="left-drawer"
        backdropClassName="lg:hidden"
        ariaLabel={brandTitle}
      >
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { x: -280 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { x: -280 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="fb-glass-elevated w-[min(82vw,288px)] h-full rounded-r-3xl border-l-0 overflow-y-auto fb-scroll-contain"
        >
          {renderSidebarBody(true)}
        </motion.div>
      </LiquidGlassOverlay>
    </>
  );
};
