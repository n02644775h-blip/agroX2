import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AppNotification } from '../types';
import { pushNotificationService } from '../services/pushNotificationService';
import { LiquidGlassModal } from './glass';
import {
  Bell,
  X,
  Package,
  MessageSquare,
  AlertTriangle,
  Radio,
  CheckCheck,
  Clock,
  Megaphone,
  Sparkles,
  BellRing,
  Trash2
} from 'lucide-react';

interface NotificationsModalProps {
  onClose: () => void;
  onSelectNotification: (notif: AppNotification) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  onClose,
  onSelectNotification
}) => {
  const {
    user,
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    clearAllNotifications
  } = useAuth();
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    pushNotificationService.getPermissionStatus()
  );
  const [enablingPush, setEnablingPush] = useState(false);

  const handleEnablePush = async () => {
    if (!user?.id) return;
    setEnablingPush(true);
    try {
      pushNotificationService.setUserPushEnabled(true);
      const res = await pushNotificationService.initializeForUser(user.id, true);
      setPushPerm(res.permission);
    } finally {
      setEnablingPush(false);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'order':
        return <Package className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      case 'message':
        return <MessageSquare className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />;
      case 'request':
        return <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'post':
        return <Sparkles className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />;
      case 'announcement':
        return <Radio className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'inventory':
        return <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      default:
        return <Bell className="w-4 h-4 text-[#525B66] dark:text-[#A1A1AA]" />;
    }
  };

  return (
    <LiquidGlassModal
      isOpen={true}
      onClose={onClose}
      hideHeader
      maxWidthClass="max-w-lg"
    >
      <div className="flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#F5F6F8] dark:bg-[#1F2227] flex items-center justify-between border-b border-slate-900/10 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#B7E36D]/20 dark:bg-[#B7E36D]/15 border border-[#B7E36D]/40 flex items-center justify-center">
              <Bell className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
            </div>
            <div>
              <h2 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-base">Activity Notifications</h2>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA]">Live order, message & marketplace updates</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {notifications.some(n => !n.read) && (
              <button
                type="button"
                onClick={markAllNotificationsAsRead}
                className="text-xs font-bold text-[#38765A] dark:text-[#B7E36D] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                id="notifications-clear-all-btn"
                onClick={clearAllNotifications}
                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-2 rounded-full bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/20 text-[#525B66] dark:text-[#A1A1AA] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {pushPerm === 'default' && user?.id && (
          <div className="px-4 py-2.5 bg-[#B7E36D]/15 border-b border-[#B7E36D]/25 flex items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2 text-[#16181D] dark:text-[#F5F5F7] font-semibold">
              <BellRing className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>Turn on push alerts for instant order &amp; delivery updates</span>
            </div>
            <button
              type="button"
              disabled={enablingPush}
              onClick={handleEnablePush}
              className="px-3 py-1.5 rounded-xl fb-btn-accent font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
            >
              {enablingPush ? 'Enabling...' : 'Enable'}
            </button>
          </div>
        )}

        {/* List */}
        <div className="overflow-y-auto fb-scroll-contain p-3 flex-1 space-y-2">
          {notifications.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#68717C] dark:text-[#8B929C] space-y-2">
              <Bell className="w-8 h-8 text-[#68717C]/50 dark:text-[#8B929C]/50 mx-auto" />
              <p>You have no notifications right now.</p>
            </div>
          ) : (
            notifications.map(notif => (
              <div
                key={notif.id}
                className={`w-full rounded-2xl flex items-start gap-2 transition-all border ${
                  notif.read
                    ? 'bg-slate-50/70 hover:bg-slate-100/80 dark:bg-white/4 dark:hover:bg-white/8 border-slate-900/6 dark:border-white/8'
                    : 'bg-[#B7E36D]/14 hover:bg-[#B7E36D]/20 dark:bg-[#B7E36D]/12 dark:hover:bg-[#B7E36D]/18 border-[#38765A]/20 dark:border-[#B7E36D]/30 shadow-xs'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    markNotificationAsRead(notif.id);
                    onSelectNotification(notif);
                  }}
                  className="flex-1 min-w-0 text-left p-3.5 flex items-start gap-3 cursor-pointer"
                >
                  <div className="p-2 rounded-xl bg-white dark:bg-[#24272C] border border-slate-900/8 dark:border-white/10 shadow-2xs shrink-0 mt-0.5">
                    {getIcon(notif.type)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className={`text-xs truncate ${notif.read ? 'font-semibold text-[#16181D] dark:text-[#F5F5F7]' : 'font-extrabold text-[#16181D] dark:text-white'}`}>
                        {notif.title}
                      </h4>
                      <span className="text-[10px] text-[#68717C] dark:text-[#8B929C] flex items-center gap-1 shrink-0 tabular-nums">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">{notif.message}</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteNotification(notif.id)}
                  aria-label={`Delete notification ${notif.title}`}
                  title="Remove notification"
                  className="p-2 mt-2 mr-2 rounded-xl text-[#68717C] dark:text-[#8B929C] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </LiquidGlassModal>
  );
};
