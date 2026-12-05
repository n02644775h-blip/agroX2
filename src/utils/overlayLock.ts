import { useEffect, useId, useRef, type RefObject } from 'react';

interface OverlayEntry {
  id: string;
  lockScroll: boolean;
  closeOnEscape: boolean;
  onClose?: () => void;
}

interface SavedScrollStyles {
  scrollY: number;
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyPaddingRight: string;
}

const overlayStack: OverlayEntry[] = [];
const listeners = new Set<() => void>();
let savedStyles: SavedScrollStyles | null = null;
let keyListenerAttached = false;

const notifyListeners = () => {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
};

const handleGlobalKeyDown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return;
  if (overlayStack.length === 0) return;

  const topmost = overlayStack[overlayStack.length - 1];
  if (topmost && topmost.closeOnEscape && topmost.onClose) {
    event.preventDefault();
    event.stopPropagation();
    topmost.onClose();
  }
};

const ensureKeyListener = () => {
  if (typeof window === 'undefined') return;
  if (!keyListenerAttached && overlayStack.length > 0) {
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = true;
  } else if (keyListenerAttached && overlayStack.length === 0) {
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = false;
  }
};

const applyBackgroundLock = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (savedStyles) return;

  const html = document.documentElement;
  const body = document.body;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

  savedStyles = {
    scrollY,
    htmlOverflow: html.style.overflow,
    htmlOverscrollBehavior: html.style.overscrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyOverscrollBehavior: body.style.overscrollBehavior,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyPaddingRight: body.style.paddingRight
  };

  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  html.setAttribute('data-fb-scroll-locked', 'true');

  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'none';
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';

  if (scrollbarWidth > 0) {
    const computedPaddingRight = parseFloat(window.getComputedStyle(body).paddingRight || '0') || 0;
    body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
  }

  const mainShell = document.getElementById('fb-main-shell');
  if (mainShell) {
    mainShell.setAttribute('inert', '');
    mainShell.setAttribute('aria-hidden', 'true');
  }
};

const releaseBackgroundLock = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!savedStyles) return;

  const snapshot = savedStyles;
  savedStyles = null;

  const html = document.documentElement;
  const body = document.body;

  const mainShell = document.getElementById('fb-main-shell');
  if (mainShell) {
    mainShell.removeAttribute('inert');
    mainShell.removeAttribute('aria-hidden');
  }

  html.style.overflow = snapshot.htmlOverflow;
  html.style.overscrollBehavior = snapshot.htmlOverscrollBehavior;
  html.removeAttribute('data-fb-scroll-locked');

  body.style.overflow = snapshot.bodyOverflow;
  body.style.overscrollBehavior = snapshot.bodyOverscrollBehavior;
  body.style.position = snapshot.bodyPosition;
  body.style.top = snapshot.bodyTop;
  body.style.left = snapshot.bodyLeft;
  body.style.right = snapshot.bodyRight;
  body.style.width = snapshot.bodyWidth;
  body.style.paddingRight = snapshot.bodyPaddingRight;

  // Temporarily force instant scroll restoration so smooth CSS scroll-behavior does not animate back up
  const prevScrollBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo({ top: snapshot.scrollY, left: 0, behavior: 'instant' as ScrollBehavior });
  html.style.scrollBehavior = prevScrollBehavior;
};

const syncScrollLock = () => {
  const needsLock = overlayStack.some((entry) => entry.lockScroll);
  if (needsLock) {
    applyBackgroundLock();
  } else {
    releaseBackgroundLock();
  }
  ensureKeyListener();
  notifyListeners();
};

export const acquireOverlayEntry = (entry: OverlayEntry) => {
  const existingIdx = overlayStack.findIndex((item) => item.id === entry.id);
  if (existingIdx !== -1) {
    overlayStack[existingIdx] = entry;
  } else {
    overlayStack.push(entry);
  }
  syncScrollLock();
};

export const updateOverlayEntry = (id: string, patch: Partial<Omit<OverlayEntry, 'id'>>) => {
  const existing = overlayStack.find((item) => item.id === id);
  if (!existing) return;
  Object.assign(existing, patch);
  syncScrollLock();
};

export const releaseOverlayEntry = (id: string) => {
  const idx = overlayStack.findIndex((item) => item.id === id);
  if (idx === -1) return;
  overlayStack.splice(idx, 1);
  syncScrollLock();
};

export const getOverlayIndex = (id: string): number => {
  const idx = overlayStack.findIndex((item) => item.id === id);
  return idx === -1 ? 0 : idx;
};

export const getOverlayZIndex = (id: string): number => {
  return 100 + getOverlayIndex(id) * 10;
};

export const isTopmostOverlay = (id: string): boolean => {
  if (overlayStack.length === 0) return false;
  return overlayStack[overlayStack.length - 1].id === id;
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null
  );
};

interface UseOverlayLockOptions {
  isOpen: boolean;
  onClose?: () => void;
  closeOnEscape?: boolean;
  lockScroll?: boolean;
  trapFocus?: boolean;
  containerRef?: RefObject<HTMLElement | null>;
}

export function useOverlayLock({
  isOpen,
  onClose,
  closeOnEscape = true,
  lockScroll = true,
  trapFocus = true,
  containerRef
}: UseOverlayLockOptions): { overlayId: string; zIndex: number } {
  const reactId = useId();
  const overlayId = `fb-overlay-${reactId}`;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveRef.current = document.activeElement as HTMLElement | null;

    acquireOverlayEntry({
      id: overlayId,
      lockScroll,
      closeOnEscape,
      onClose: () => onCloseRef.current?.()
    });

    // Focus container or first interactive element if focus isn't already inside
    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef?.current;
      if (!container) return;
      const active = document.activeElement;
      if (active && container.contains(active)) return;

      const focusables = getFocusableElements(container);
      const target = focusables[0] || container;
      try {
        target.focus({ preventScroll: true });
      } catch {
        // ignore focus errors on detached elements
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      releaseOverlayEntry(overlayId);

      // Only restore focus if no higher/other overlay stays active to claim focus
      if (overlayStack.length === 0) {
        const prev = previousActiveRef.current;
        if (prev && prev.isConnected && typeof prev.focus === 'function') {
          window.requestAnimationFrame(() => {
            if (overlayStack.length === 0 && prev.isConnected) {
              try {
                prev.focus({ preventScroll: true });
              } catch {
                // ignore
              }
            }
          });
        }
      }
    };
  }, [isOpen, overlayId, lockScroll]);

  useEffect(() => {
    if (!isOpen) return;
    updateOverlayEntry(overlayId, { closeOnEscape, lockScroll });
  }, [isOpen, overlayId, closeOnEscape, lockScroll]);

  // Focus trapping inside active topmost overlay
  useEffect(() => {
    if (!isOpen || !trapFocus) return;

    const handleTabTrap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      if (!isTopmostOverlay(overlayId)) return;

      const container = containerRef?.current;
      if (!container) return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else {
        if (!active || active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    document.addEventListener('keydown', handleTabTrap);
    return () => document.removeEventListener('keydown', handleTabTrap);
  }, [isOpen, trapFocus, overlayId, containerRef]);

  return {
    overlayId,
    zIndex: isOpen ? getOverlayZIndex(overlayId) : 100
  };
}
