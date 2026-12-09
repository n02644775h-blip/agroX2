import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useOverlayLock } from '../../utils/overlayLock';

export type LiquidGlassOverlayVariant =
  | 'modal'
  | 'center'
  | 'right-drawer'
  | 'left-drawer'
  | 'custom';

interface LiquidGlassOverlayProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  variant?: LiquidGlassOverlayVariant;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  lockScroll?: boolean;
  trapFocus?: boolean;
  withBackdrop?: boolean;
  transient?: boolean;
  exclusiveGroup?: string;
  backdropClassName?: string;
  backdropStyle?: React.CSSProperties;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  role?: 'dialog' | 'menu' | 'alertdialog';
  id?: string;
}

const VARIANT_WRAPPER_CLASS: Record<LiquidGlassOverlayVariant, string> = {
  modal: 'items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden sm:overflow-y-auto',
  center: 'items-center justify-center p-3 sm:p-4 overflow-y-auto',
  'right-drawer': 'items-stretch justify-end p-0 overflow-hidden',
  'left-drawer': 'items-stretch justify-start p-0 overflow-hidden',
  custom: 'p-0 overflow-hidden'
};

export const LiquidGlassOverlay: React.FC<LiquidGlassOverlayProps> = ({
  isOpen,
  onClose,
  children,
  variant = 'modal',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  lockScroll = true,
  trapFocus = true,
  withBackdrop = true,
  transient = false,
  exclusiveGroup,
  backdropClassName = '',
  backdropStyle,
  ariaLabel,
  ariaLabelledBy,
  role = 'dialog',
  id
}) => {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { zIndex, isTopmost } = useOverlayLock({
    isOpen,
    onClose,
    closeOnEscape,
    closeOnBackdropClick,
    lockScroll,
    trapFocus,
    withBackdrop,
    transient,
    exclusiveGroup,
    backdropClassName,
    containerRef
  });

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  const transitionDuration = prefersReducedMotion ? 0 : 0.28;

  const content = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id={id}
          ref={containerRef}
          tabIndex={-1}
          role={role}
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: transitionDuration, ease: [0.22, 1, 0.36, 1] }}
          style={{ zIndex, ...backdropStyle }}
          onClick={(e) => {
            if (isTopmost && e.target === e.currentTarget && closeOnBackdropClick) {
              onClose?.();
            }
          }}
          className={`fixed inset-0 flex outline-none bg-transparent touch-none overscroll-none ${VARIANT_WRAPPER_CLASS[variant]} ${backdropClassName}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(content, document.body);
};
