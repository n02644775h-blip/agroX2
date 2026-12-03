import React, { useState, useEffect } from 'react';
import {
  checkStorageAccessStatus,
  requestStorageAccessPermission,
  setCookie,
  getCookie
} from '../services/cookieService';
import { ShieldCheck, Cookie, CheckCircle2, X } from 'lucide-react';

export const CookieAccessBanner: React.FC = () => {
  const [showPrompt, setShowPrompt] = useState(false);
  const [accessGranted, setAccessGranted] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('agrox_cookie_prompt_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let isMounted = true;

    async function evaluateAccess() {
      if (dismissed) return;
      const status = await checkStorageAccessStatus();
      if (!isMounted) return;
      if (status.isIframe) {
        if (!status.hasAccess) {
          setShowPrompt(true);
        } else {
          setAccessGranted(true);
        }
      }
    }

    evaluateAccess();
    return () => {
      isMounted = false;
    };
  }, [dismissed]);

  const handleGrantAccess = async () => {
    setIsRequesting(true);
    try {
      const granted = await requestStorageAccessPermission();
      setCookie('agrox_cookie_enabled', 'true', 365);

      if (granted || getCookie('agrox_cookie_enabled') === 'true') {
        setAccessGranted(true);
        setShowPrompt(false);
        window.dispatchEvent(new CustomEvent('agrox_storage_access_granted'));
        setTimeout(() => {
          setAccessGranted(false);
        }, 4000);
      } else {
        setShowPrompt(false);
      }
    } catch (err) {
      console.warn('Error during cookie permission request:', err);
      setShowPrompt(false);
    } finally {
      setIsRequesting(false);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    try {
      sessionStorage.setItem('agrox_cookie_prompt_dismissed', 'true');
    } catch {}
    setDismissed(true);
  };

  if (accessGranted) {
    return (
      <div className="fb-glass-nav text-[#16181D] dark:text-[#F5F5F7] px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-semibold flex items-center justify-between">
        <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
          <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
          <span className="truncate">Cookie &amp; storage access enabled for session persistence.</span>
        </div>
      </div>
    );
  }

  if (!showPrompt || dismissed) {
    return null;
  }

  return (
    <div
      id="cookie-access-request-banner"
      className="fb-glass-nav text-[#16181D] dark:text-[#F5F5F7] px-3 py-2 sm:px-4 sm:py-2.5 shadow-sm md:sticky md:top-0 z-45"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 text-xs">
        <div className="flex items-center gap-2 text-left min-w-0 flex-1">
          <div className="p-1 sm:p-1.5 bg-[#B7E36D]/20 border border-[#B7E36D]/35 rounded-lg sm:rounded-xl shrink-0">
            <Cookie className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38765A] dark:text-[#B7E36D]" />
          </div>
          <div className="min-w-0 truncate sm:whitespace-normal">
            <span className="font-bold">Keep Signed In:</span>{' '}
            <span className="text-[#525B66] dark:text-[#A1A1AA]">
              Allow cookies so your login stays saved.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 justify-end">
          <button
            id="allow-cookie-access-btn"
            onClick={handleGrantAccess}
            disabled={isRequesting}
            className="px-2.5 sm:px-3.5 py-1.5 fb-btn-accent rounded-full font-bold shadow-xs transition-all flex items-center gap-1 text-[11px] sm:text-xs cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isRequesting ? 'Requesting...' : 'Allow Cookie Access'}</span>
            <span className="sm:hidden">{isRequesting ? '...' : 'Allow'}</span>
          </button>
          <button
            onClick={handleDismiss}
            className="p-1 text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white rounded-full hover:bg-slate-900/8 dark:hover:bg-white/10 transition-colors cursor-pointer"
            title="Dismiss notification"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
