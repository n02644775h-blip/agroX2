import React, { useState, useEffect } from 'react';
import { Announcement } from '../types';
import { subscribeToFirebaseAnnouncements } from '../services/firebaseAnnouncements';
import { useAuth } from '../context/AuthContext';
import { DEMO_DISMISSED_ANNOUNCEMENTS_KEY } from '../demo/demoConfig';
import { demoStore } from '../demo/demoStore';
import { Bell, X, ShieldAlert } from 'lucide-react';

const readDismissedAnnouncements = (demoActive: boolean): string[] => {
  try {
    const raw = demoActive
      ? sessionStorage.getItem(DEMO_DISMISSED_ANNOUNCEMENTS_KEY)
      : localStorage.getItem('dismissed_announcements');
    return JSON.parse(raw || '[]');
  } catch {
    return [];
  }
};

export const AnnouncementsBanner: React.FC = () => {
  const { user, isDemoMode } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    readDismissedAnnouncements(demoStore.isActive())
  );

  useEffect(() => {
    setDismissedIds(readDismissedAnnouncements(isDemoMode || demoStore.isActive()));
  }, [isDemoMode]);

  useEffect(() => {
    const unsubscribe = subscribeToFirebaseAnnouncements(user?.role, (data) => {
      setAnnouncements(data);
    });
    const unsubDemo = isDemoMode
      ? demoStore.subscribe(() => {
          setDismissedIds(readDismissedAnnouncements(true));
        })
      : () => {};
    return () => {
      unsubscribe();
      unsubDemo();
    };
  }, [user?.role, isDemoMode]);

  const handleDismiss = (id: string) => {
    const updated = [...dismissedIds, id];
    setDismissedIds(updated);
    if (isDemoMode || demoStore.isActive()) {
      sessionStorage.setItem(DEMO_DISMISSED_ANNOUNCEMENTS_KEY, JSON.stringify(updated));
    } else {
      localStorage.setItem('dismissed_announcements', JSON.stringify(updated));
    }
  };

  const activeAnnouncements = announcements.filter(a => !dismissedIds.includes(a.id));
  if (activeAnnouncements.length === 0) return null;

  const current = activeAnnouncements[0];
  const isUrgent = current.priority === 'urgent';

  return (
    <div
      id="announcement-banner"
      className={`px-3 py-1.5 sm:px-4 sm:py-2 transition-colors border-b backdrop-blur-xl ${
        isUrgent
          ? 'bg-amber-500/15 dark:bg-amber-400/15 border-amber-500/30 text-amber-950 dark:text-amber-100'
          : 'fb-glass-nav text-[#16181D] dark:text-[#F5F5F7]'
      }`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {isUrgent ? (
            <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 dark:text-amber-300 shrink-0" />
          ) : (
            <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
          )}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 truncate">
            <span
              className={`font-bold text-[10px] sm:text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                isUrgent
                  ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/35'
                  : 'bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] border border-[#B7E36D]/35'
              }`}
            >
              {current.priority === 'urgent' ? 'Important' : 'Update'}
            </span>
            <span className="font-bold truncate">{current.title}:</span>
            <span className="hidden sm:inline truncate text-xs sm:text-sm text-[#525B66] dark:text-[#A1A1AA]">{current.content}</span>
          </div>
        </div>
        <button
          id={`dismiss-announcement-${current.id}`}
          onClick={() => handleDismiss(current.id)}
          className="p-1.5 rounded-full hover:bg-slate-900/8 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          aria-label="Dismiss announcement"
        >
          <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>
    </div>
  );
};
