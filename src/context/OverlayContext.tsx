import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  subscribeOverlayStack,
  getOverlayStackSnapshot,
  requestCloseTopmostOverlay,
  closeAllTransientOverlays,
  closeAllOverlays,
  type OverlayStackSnapshot
} from '../utils/overlayLock';

interface OverlayContextValue {
  activeCount: number;
  hasActiveOverlay: boolean;
  topmostId: string | null;
  closeTopmost: () => boolean;
  closeTransient: () => void;
  closeAll: () => void;
}

const OverlayContext = createContext<OverlayContextValue>({
  activeCount: 0,
  hasActiveOverlay: false,
  topmostId: null,
  closeTopmost: () => false,
  closeTransient: () => {},
  closeAll: () => {}
});

export const OverlayProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const snapshot: OverlayStackSnapshot = useSyncExternalStore(
    subscribeOverlayStack,
    getOverlayStackSnapshot,
    getOverlayStackSnapshot
  );

  const transitionDuration = prefersReducedMotion ? 0 : 0.25;

  const value: OverlayContextValue = {
    activeCount: snapshot.activeCount,
    hasActiveOverlay: snapshot.activeCount > 0,
    topmostId: snapshot.topmostId,
    closeTopmost: () => requestCloseTopmostOverlay(false),
    closeTransient: closeAllTransientOverlays,
    closeAll: closeAllOverlays
  };

  return (
    <OverlayContext.Provider value={value}>
      {children}
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {snapshot.hasBackdrop && (
              <motion.div
                id="fb-global-overlay-backdrop"
                key="fb-global-overlay-backdrop"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: transitionDuration, ease: [0.22, 1, 0.36, 1] }}
                style={{ zIndex: snapshot.backdropZIndex }}
                onClick={() => requestCloseTopmostOverlay(true)}
                className="fixed inset-0 fb-overlay-backdrop touch-none overscroll-none select-none"
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </OverlayContext.Provider>
  );
};

export const useOverlayContext = (): OverlayContextValue => useContext(OverlayContext);
