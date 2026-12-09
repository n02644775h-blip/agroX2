import { useEffect, useId, useRef, useSyncExternalStore, type RefObject } from 'react';

export const BASE_OVERLAY_Z_INDEX = 1000;
export const OVERLAY_Z_STEP = 20;

export interface OverlayEntry {
  id: string;
  lockScroll: boolean;
  closeOnEscape: boolean;
  closeOnBackdropClick: boolean;
  withBackdrop: boolean;
  transient: boolean;
  exclusiveGroup?: string;
  backdropClassName?: string;
  containerEl: HTMLElement | null;
  onClose?: () => void;
}

export interface OverlayStackSnapshot {
  activeCount: number;
  hasBackdrop: boolean;
  backdropZIndex: number;
  backdropClassName: string;
  topmostId: string | null;
  topmostCloseOnBackdropClick: boolean;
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
let touchGuardAttached = false;
let focusScrollListenerAttached = false;
let touchStartY = 0;
let touchStartX = 0;

let cachedSnapshot: OverlayStackSnapshot = {
  activeCount: 0,
  hasBackdrop: false,
  backdropZIndex: BASE_OVERLAY_Z_INDEX - 1,
  backdropClassName: '',
  topmostId: null,
  topmostCloseOnBackdropClick: true
};

const computeSnapshot = (): OverlayStackSnapshot => {
  const activeCount = overlayStack.length;
  if (activeCount === 0) {
    return {
      activeCount: 0,
      hasBackdrop: false,
      backdropZIndex: BASE_OVERLAY_Z_INDEX - 1,
      backdropClassName: '',
      topmostId: null,
      topmostCloseOnBackdropClick: true
    };
  }

  let backdropIdx = -1;
  for (let i = overlayStack.length - 1; i >= 0; i--) {
    if (overlayStack[i].withBackdrop) {
      backdropIdx = i;
      break;
    }
  }

  const topmost = overlayStack[overlayStack.length - 1];
  const backdropOwner = backdropIdx >= 0 ? overlayStack[backdropIdx] : null;
  const backdropZIndex =
    backdropIdx >= 0
      ? BASE_OVERLAY_Z_INDEX + backdropIdx * OVERLAY_Z_STEP - 1
      : BASE_OVERLAY_Z_INDEX - 1;

  return {
    activeCount,
    hasBackdrop: backdropIdx >= 0,
    backdropZIndex,
    backdropClassName: backdropOwner?.backdropClassName || '',
    topmostId: topmost.id,
    topmostCloseOnBackdropClick: topmost.closeOnBackdropClick
  };
};

const notifyListeners = () => {
  cachedSnapshot = computeSnapshot();
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
};

export const subscribeOverlayStack = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getOverlayStackSnapshot = (): OverlayStackSnapshot => cachedSnapshot;

export const getOverlayIndex = (id: string): number => {
  return overlayStack.findIndex((item) => item.id === id);
};

export const getOverlayZIndex = (id: string, isOpenFallback = false): number => {
  const idx = getOverlayIndex(id);
  if (idx !== -1) {
    return BASE_OVERLAY_Z_INDEX + idx * OVERLAY_Z_STEP;
  }
  return isOpenFallback
    ? BASE_OVERLAY_Z_INDEX + overlayStack.length * OVERLAY_Z_STEP
    : BASE_OVERLAY_Z_INDEX;
};

export const isTopmostOverlay = (id: string): boolean => {
  if (overlayStack.length === 0) return false;
  return overlayStack[overlayStack.length - 1].id === id;
};

export const requestCloseTopmostOverlay = (viaBackdrop = false): boolean => {
  if (overlayStack.length === 0) return false;
  const topmost = overlayStack[overlayStack.length - 1];
  if (viaBackdrop && !topmost.closeOnBackdropClick) {
    return false;
  }
  if (topmost.onClose) {
    topmost.onClose();
    return true;
  }
  return false;
};

export const closeAllTransientOverlays = () => {
  const transients = overlayStack.filter((item) => item.transient && item.onClose);
  transients.forEach((item) => {
    try {
      item.onClose?.();
    } catch {
      // ignore close errors
    }
  });
};

export const closeAllOverlays = () => {
  const snapshot = [...overlayStack].reverse();
  snapshot.forEach((item) => {
    try {
      item.onClose?.();
    } catch {
      // ignore close errors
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

const findScrollableAncestor = (
  target: EventTarget | null,
  boundary: HTMLElement | null,
  axis: 'y' | 'x'
): HTMLElement | null => {
  if (!(target instanceof Element) || !boundary) return null;

  let current: HTMLElement | null = target as HTMLElement;
  while (current && current !== boundary.parentElement) {
    const style = window.getComputedStyle(current);
    if (axis === 'y') {
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && current.scrollHeight > current.clientHeight + 1) {
        return current;
      }
    } else {
      const ox = style.overflowX;
      if ((ox === 'auto' || ox === 'scroll') && current.scrollWidth > current.clientWidth + 1) {
        return current;
      }
    }
    if (current === boundary) break;
    current = current.parentElement;
  }

  return null;
};

const handleTouchStartGuard = (event: TouchEvent) => {
  if (event.touches.length !== 1) return;
  touchStartY = event.touches[0].clientY;
  touchStartX = event.touches[0].clientX;
};

const handleTouchMoveGuard = (event: TouchEvent) => {
  if (overlayStack.length === 0) return;
  if (event.touches.length > 1) return;

  const target = event.target as HTMLElement | null;
  if (!target) return;

  // Let native sliders, selects, and explicitly touch-enabled controls behave normally
  if (target.closest('input[type="range"], select, [data-fb-allow-touch]')) {
    return;
  }

  const topmost = overlayStack[overlayStack.length - 1];
  const boundary = topmost?.containerEl || null;

  // Any touch move outside the topmost active overlay must never scroll background
  if (!boundary || !boundary.contains(target)) {
    if (event.cancelable) event.preventDefault();
    return;
  }

  const touch = event.touches[0];
  const deltaY = touch.clientY - touchStartY;
  const deltaX = touch.clientX - touchStartX;
  const absY = Math.abs(deltaY);
  const absX = Math.abs(deltaX);

  // Horizontal swipe inside a horizontal scroller (e.g. thumbnail gallery / tabs)
  if (absX > absY) {
    const hScroller = findScrollableAncestor(target, boundary, 'x');
    if (hScroller) {
      const atLeft = hScroller.scrollLeft <= 0 && deltaX > 0;
      const atRight =
        hScroller.scrollLeft + hScroller.clientWidth >= hScroller.scrollWidth - 1 && deltaX < 0;
      if ((atLeft || atRight) && event.cancelable) {
        event.preventDefault();
      }
      return;
    }
  }

  const vScroller = findScrollableAncestor(target, boundary, 'y');
  if (!vScroller) {
    if (event.cancelable) event.preventDefault();
    return;
  }

  const atTop = vScroller.scrollTop <= 0 && deltaY > 0;
  const atBottom =
    vScroller.scrollTop + vScroller.clientHeight >= vScroller.scrollHeight - 1 && deltaY < 0;

  if ((atTop || atBottom) && event.cancelable) {
    event.preventDefault();
  }
};

const handleOverlayFocusIn = (event: FocusEvent) => {
  if (overlayStack.length === 0) return;
  const target = event.target as HTMLElement | null;
  if (!target) return;
  if (!target.matches('input, textarea, select')) return;

  const topmost = overlayStack[overlayStack.length - 1];
  const boundary = topmost?.containerEl;
  if (!boundary || !boundary.contains(target)) return;

  // Ensure focused input inside scrollable overlay stays visible when mobile keyboard opens
  window.setTimeout(() => {
    if (!target.isConnected) return;
    try {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    } catch {
      // ignore scroll errors
    }
  }, 220);
};

const ensureGlobalListeners = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const hasActive = overlayStack.length > 0;
  const needsLock = overlayStack.some((entry) => entry.lockScroll);

  if (!keyListenerAttached && hasActive) {
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = true;
  } else if (keyListenerAttached && !hasActive) {
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = false;
  }

  if (!touchGuardAttached && needsLock) {
    document.addEventListener('touchstart', handleTouchStartGuard, { passive: true });
    document.addEventListener('touchmove', handleTouchMoveGuard, { passive: false });
    touchGuardAttached = true;
  } else if (touchGuardAttached && !needsLock) {
    document.removeEventListener('touchstart', handleTouchStartGuard);
    document.removeEventListener('touchmove', handleTouchMoveGuard);
    touchGuardAttached = false;
  }

  if (!focusScrollListenerAttached && hasActive) {
    document.addEventListener('focusin', handleOverlayFocusIn);
    focusScrollListenerAttached = true;
  } else if (focusScrollListenerAttached && !hasActive) {
    document.removeEventListener('focusin', handleOverlayFocusIn);
    focusScrollListenerAttached = false;
  }
};

const syncInertStates = () => {
  if (typeof document === 'undefined') return;

  const mainShell = document.getElementById('fb-main-shell');
  const hasActive = overlayStack.length > 0;

  if (mainShell) {
    if (hasActive) {
      mainShell.setAttribute('inert', '');
      mainShell.setAttribute('aria-hidden', 'true');
    } else {
      mainShell.removeAttribute('inert');
      mainShell.removeAttribute('aria-hidden');
    }
  }

  overlayStack.forEach((entry, idx) => {
    const el = entry.containerEl;
    if (!el) return;
    const isTop = idx === overlayStack.length - 1;
    if (isTop) {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
      el.removeAttribute('data-fb-overlay-background');
      el.setAttribute('data-fb-overlay-active', 'true');
    } else {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('data-fb-overlay-background', 'true');
      el.removeAttribute('data-fb-overlay-active');
    }
  });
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
};

const releaseBackgroundLock = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!savedStyles) return;

  const snapshot = savedStyles;
  savedStyles = null;

  const html = document.documentElement;
  const body = document.body;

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

  // Restore exact scroll offset instantaneously without CSS smooth scroll animation
  const prevScrollBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo({ top: snapshot.scrollY, left: 0, behavior: 'instant' as ScrollBehavior });
  html.style.scrollBehavior = prevScrollBehavior;
};

const syncOverlayEnvironment = () => {
  const needsLock = overlayStack.some((entry) => entry.lockScroll);
  if (needsLock) {
    applyBackgroundLock();
  } else {
    releaseBackgroundLock();
  }
  syncInertStates();
  ensureGlobalListeners();
  notifyListeners();
};

export const acquireOverlayEntry = (entry: OverlayEntry) => {
  // Close any transient menus/drawers or competing overlays in the same exclusive group
  const displaced: OverlayEntry[] = [];
  for (let i = overlayStack.length - 1; i >= 0; i--) {
    const existing = overlayStack[i];
    if (existing.id === entry.id) continue;
    const sameExclusiveGroup =
      Boolean(entry.exclusiveGroup) && existing.exclusiveGroup === entry.exclusiveGroup;
    if (existing.transient || sameExclusiveGroup) {
      displaced.push(existing);
    }
  }

  displaced.forEach((item) => {
    try {
      item.onClose?.();
    } catch {
      // ignore close errors
    }
  });

  const existingIdx = overlayStack.findIndex((item) => item.id === entry.id);
  if (existingIdx !== -1) {
    overlayStack[existingIdx] = entry;
  } else {
    overlayStack.push(entry);
  }
  syncOverlayEnvironment();
};

export const updateOverlayEntry = (id: string, patch: Partial<Omit<OverlayEntry, 'id'>>) => {
  const existing = overlayStack.find((item) => item.id === id);
  if (!existing) return;
  Object.assign(existing, patch);
  syncOverlayEnvironment();
};

export const releaseOverlayEntry = (id: string) => {
  const idx = overlayStack.findIndex((item) => item.id === id);
  if (idx === -1) return;
  overlayStack.splice(idx, 1);
  syncOverlayEnvironment();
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
  closeOnBackdropClick?: boolean;
  lockScroll?: boolean;
  trapFocus?: boolean;
  withBackdrop?: boolean;
  transient?: boolean;
  exclusiveGroup?: string;
  backdropClassName?: string;
  containerRef?: RefObject<HTMLElement | null>;
}

export function useOverlayLock({
  isOpen,
  onClose,
  closeOnEscape = true,
  closeOnBackdropClick = true,
  lockScroll = true,
  trapFocus = true,
  withBackdrop = true,
  transient = false,
  exclusiveGroup,
  backdropClassName = '',
  containerRef
}: UseOverlayLockOptions): { overlayId: string; zIndex: number; isTopmost: boolean } {
  const reactId = useId();
  const overlayId = `fb-overlay-${reactId}`;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Subscribe to stack mutations so stacked overlays always receive updated zIndex & topmost status
  useSyncExternalStore(subscribeOverlayStack, getOverlayStackSnapshot, getOverlayStackSnapshot);

  const previousActiveRef = useRef<HTMLElement | null>(null);
  const lastZIndexRef = useRef<number>(BASE_OVERLAY_Z_INDEX);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveRef.current = document.activeElement as HTMLElement | null;

    acquireOverlayEntry({
      id: overlayId,
      lockScroll,
      closeOnEscape,
      closeOnBackdropClick,
      withBackdrop,
      transient,
      exclusiveGroup,
      backdropClassName,
      containerEl: containerRef?.current || null,
      onClose: () => onCloseRef.current?.()
    });

    // Register containerRef node after AnimatePresence mounts and move keyboard focus cleanly
    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef?.current || null;
      if (container) {
        updateOverlayEntry(overlayId, { containerEl: container });

        const active = document.activeElement;
        if (!active || !container.contains(active)) {
          const focusables = getFocusableElements(container);
          const target = focusables[0] || container;
          try {
            target.focus({ preventScroll: true });
          } catch {
            // ignore focus errors on detached elements
          }
        }
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      releaseOverlayEntry(overlayId);

      // Restore previous focus only when returning to base page (or let underlying overlay reclaim)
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
  }, [isOpen, overlayId, lockScroll, transient, exclusiveGroup]);

  useEffect(() => {
    if (!isOpen) return;
    updateOverlayEntry(overlayId, {
      closeOnEscape,
      closeOnBackdropClick,
      lockScroll,
      withBackdrop,
      backdropClassName,
      containerEl: containerRef?.current || null
    });
  }, [
    isOpen,
    overlayId,
    closeOnEscape,
    closeOnBackdropClick,
    lockScroll,
    withBackdrop,
    backdropClassName,
    containerRef
  ]);

  // Focus trapping strictly inside the active topmost overlay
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

  const activeZIndex = isOpen ? getOverlayZIndex(overlayId, true) : lastZIndexRef.current;
  if (isOpen) {
    lastZIndexRef.current = activeZIndex;
  }

  return {
    overlayId,
    zIndex: activeZIndex,
    isTopmost: isOpen ? isTopmostOverlay(overlayId) : false
  };
}
