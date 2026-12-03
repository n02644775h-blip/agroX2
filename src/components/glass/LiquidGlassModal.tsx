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
  tone?: 'light' | 'dark';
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
  tone = 'light',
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
      ? 'lg-glass-dark text-white'
      : 'bg-[#F8FAF7]/95 backdrop-blur-2xl border border-white/85 text-[#0B261C] shadow-[0_32px_80px_-20px_rgba(6,43,31,0.45)]';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 overflow-hidden sm:overflow-y-auto bg-[#062B1F]/70 backdrop-blur-sm sm:backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            id={id}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 20 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidthClass} rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90dvh] ${panelSurface}`}
          >
            {!hideHeader && (
              <div
                className={`px-3.5 py-2.5 sm:px-6 sm:py-4 flex flex-col shrink-0 ${
                  tone === 'dark'
                    ? 'bg-[#062B1F]/80 border-b border-white/12 text-white'
                    : 'bg-linear-to-r from-[#062B1F] via-[#0B3D2B] to-[#145A38] text-white border-b border-white/15'
                } ${headerClassName}`}
              >
                <div className="sm:hidden flex justify-center pb-1.5" aria-hidden="true">
                  <span className="w-9 h-1 rounded-full bg-white/30" />
                </div>
                <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    {icon && (
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-white/14 border border-white/25 flex items-center justify-center shrink-0">
                        {icon}
                      </div>
                    )}
                    <div className="min-w-0">
                      {title && <h2 className="font-extrabold text-sm sm:text-lg truncate text-white">{title}</h2>}
                      {subtitle && <p className="text-[11px] sm:text-xs text-[#DFF4E4]/80 truncate">{subtitle}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-[#DFF4E4] hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
