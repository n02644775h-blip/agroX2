import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';

interface LiquidGlassModalProps {
  isOpen?: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  id?: string;
  tone?: 'light' | 'dark' | 'auto';
  headerClassName?: string;
  hideHeader?: boolean;
}

export const LiquidGlassModal: React.FC<LiquidGlassModalProps> = ({
  isOpen = true,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidthClass = 'max-w-lg',
  id,
  tone = 'auto',
  headerClassName = '',
  hideHeader = false
}) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const savedScrollY = window.scrollY;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      if (Math.abs(window.scrollY - savedScrollY) > 2) {
        window.scrollTo({ top: savedScrollY, behavior: 'instant' as ScrollBehavior });
      }
    };
  }, [isOpen, onClose]);

  const panelSurface =
    tone === 'dark'
      ? 'bg-gradient-to-b from-[#2A2D35]/94 via-[#1C1F25]/92 to-[#14161A]/95 backdrop-blur-2xl border border-white/16 text-[#F5F5F7] shadow-[0_32px_84px_-18px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.22)]'
      : 'fb-glass-elevated';

  const headerTone =
    tone === 'dark'
      ? 'bg-gradient-to-b from-white/6 to-transparent border-b border-white/10 text-[#F5F5F7]'
      : 'bg-gradient-to-b from-white/55 to-white/15 dark:from-white/6 dark:to-transparent border-b border-slate-900/8 dark:border-white/10 text-[#16181D] dark:text-[#F5F5F7]';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 overflow-hidden sm:overflow-y-auto bg-slate-900/45 dark:bg-black/68 backdrop-blur-sm sm:backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            id={id}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 20 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidthClass} rounded-t-[28px] sm:rounded-3xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90dvh] ${panelSurface}`}
          >
            {!hideHeader && (
              <div className={`px-4 py-3 sm:px-6 sm:py-4 flex flex-col shrink-0 ${headerTone} ${headerClassName}`}>
                <div className="sm:hidden flex justify-center pb-1.5" aria-hidden="true">
                  <span className="w-9 h-1 rounded-full bg-slate-900/18 dark:bg-white/28" />
                </div>
                <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    {icon && (
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#B7E36D]/22 text-[#38765A] dark:text-[#B7E36D] border border-[#B7E36D]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center justify-center shrink-0">
                        {icon}
                      </div>
                    )}
                    <div className="min-w-0">
                      {title && (
                        <h2 className="font-bold text-sm sm:text-base truncate text-[#16181D] dark:text-[#F5F5F7]">
                          {title}
                        </h2>
                      )}
                      {subtitle && (
                        <p className="text-[11px] sm:text-xs text-[#525B66] dark:text-[#A1A1AA] truncate">
                          {subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="fb-icon-glass p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
