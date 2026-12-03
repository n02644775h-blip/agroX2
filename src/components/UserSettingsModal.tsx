import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { isSellerRole } from '../types';
import { DeleteAccountModal } from './DeleteAccountModal';
import { ContactSupportModal } from './ContactSupportModal';
import { pushNotificationService } from '../services/pushNotificationService';
import { LiquidGlassModal, LiquidGlassButton, ThemeToggle } from './glass';
import {
  User as UserIcon,
  MapPin,
  Phone,
  Mail,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Settings,
  Lock,
  ChevronDown,
  ChevronUp,
  Headphones,
  Bell,
  BellOff,
  RotateCcw,
  LogOut,
  Sparkles,
  Palette
} from 'lucide-react';

interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccountDeleted?: () => void;
}

const PROVINCES = [
  'Harare',
  'Bulawayo',
  'Manicaland',
  'Mashonaland Central',
  'Mashonaland East',
  'Mashonaland West',
  'Masvingo',
  'Matabeleland North',
  'Matabeleland South',
  'Midlands'
];

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  isOpen,
  onClose,
  onAccountDeleted
}) => {
  const { user, isDemoMode, resetDemoData, logout, updateUserProfile } = useAuth();
  const { isDark } = useTheme();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [province, setProvince] = useState(user?.location?.province || 'Harare');
  const [city, setCity] = useState(user?.location?.city || 'Harare');
  const [address, setAddress] = useState(
    user?.buyerProfile?.preferredDeliveryAddress || user?.location?.address || ''
  );

  const [isEditExpanded, setIsEditExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => pushNotificationService.isUserPushEnabled());
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    pushNotificationService.getPermissionStatus()
  );
  const [togglingPush, setTogglingPush] = useState(false);

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setProvince(user.location?.province || 'Harare');
      setCity(user.location?.city || 'Harare');
      setAddress(user.buyerProfile?.preferredDeliveryAddress || user.location?.address || '');
      setIsEditExpanded(false);
      setSavedMsg('');
      setErrorMsg('');
      setPushEnabled(pushNotificationService.isUserPushEnabled());
      setPushPermission(pushNotificationService.getPermissionStatus());
    }
  }, [user, isOpen]);

  const handleTogglePushAlerts = async () => {
    if (!user) return;
    setTogglingPush(true);
    setErrorMsg('');
    try {
      if (pushEnabled && pushPermission === 'granted') {
        await pushNotificationService.disableForUser(user.id);
        setPushEnabled(false);
        setSavedMsg('Order push alerts paused for this device.');
      } else {
        pushNotificationService.setUserPushEnabled(true);
        const state = await pushNotificationService.initializeForUser(user.id, true);
        setPushPermission(state.permission);
        setPushEnabled(state.enabled || state.permission === 'granted');
        if (state.permission === 'denied') {
          setErrorMsg('Browser notifications are blocked in site settings. Enable permission in your browser bar to receive desktop alerts.');
        } else {
          setSavedMsg('Order push alerts enabled for new orders & status updates!');
        }
      }
    } finally {
      setTogglingPush(false);
    }
  };

  if (!user) return null;

  const isSeller = isSellerRole(user.role);
  const isAdmin = user.role === 'admin';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedMsg('');

    const cleanCity = city.trim();
    const cleanAddress = address.trim();
    if (isAdmin && !name.trim()) {
      setErrorMsg('Full name cannot be empty.');
      return;
    }
    if (!cleanCity) {
      setErrorMsg('City / District cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        ...(isAdmin ? { name: name.trim(), phone: phone.trim() } : {}),
        location: {
          ...(user.location || { country: 'Zimbabwe' }),
          country: user.location?.country || 'Zimbabwe',
          province,
          city: cleanCity,
          address: cleanAddress
        },
        buyerProfile:
          user.role === 'buyer'
            ? {
                ...(user.buyerProfile || {}),
                preferredDeliveryAddress: cleanAddress
              }
            : user.buyerProfile
      });
      setSavedMsg('Changes saved successfully!');
      setIsEditExpanded(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <LiquidGlassModal
        isOpen={isOpen}
        onClose={onClose}
        title="User Settings"
        subtitle="Manage your personal profile, appearance, and account preferences"
        icon={<Settings className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D]" />}
        maxWidthClass="max-w-lg"
      >
        <div className="p-5 sm:p-6 space-y-4 text-xs">
          {savedMsg && (
            <div className="p-3.5 rounded-2xl bg-[#B7E36D]/20 border border-[#38765A]/25 dark:border-[#B7E36D]/35 text-[#16181D] dark:text-[#F5F5F7] font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Profile Summary Card */}
          <div className="flex items-center gap-3 p-3.5 rounded-2xl fb-glass-subtle">
            <img
              src={user.avatar}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-2 border-[#B7E36D]/70 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] truncate text-sm">{user.name}</div>
              <div className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] flex items-center gap-1 truncate">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#38765A] dark:text-[#B7E36D] mt-0.5 capitalize flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>{isDemoMode ? 'Demo Account' : `${user.role.replace('_', ' ')} Account`}</span>
                </span>
                {isDemoMode && (
                  <span className="px-2 py-0.5 rounded-full bg-[#B7E36D]/20 border border-[#B7E36D]/45 text-[#16181D] dark:text-[#B7E36D] text-[9px] font-extrabold uppercase tracking-wide">
                    Interactive Sandbox
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Appearance & Glass Theme */}
          <div className="p-4 rounded-2xl fb-glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Interface Theme</span>
              </div>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                {isDark ? 'Obsidian Glass Dark Mode' : 'Frosted Glass Light Mode'}
              </p>
            </div>
            <div className="w-full sm:w-48 shrink-0">
              <ThemeToggle />
            </div>
          </div>

          {/* Locked Identity Section (Non-Admin Users) */}
          <div className="p-4 rounded-2xl fb-glass-subtle space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                <span>Protected Identity Details</span>
              </div>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                  <Lock className="w-2.5 h-2.5" />
                  Locked
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] mb-1 flex items-center gap-1">
                  <UserIcon className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Full Name</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => isAdmin && setName(e.target.value)}
                  disabled={!isAdmin}
                  readOnly={!isAdmin}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-base sm:text-xs ${
                    !isAdmin
                      ? 'bg-slate-900/5 dark:bg-white/5 border-slate-900/10 dark:border-white/10 text-[#525B66] dark:text-[#A1A1AA] cursor-not-allowed'
                      : 'fb-input'
                  }`}
                />
              </div>

              <div>
                <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] mb-1 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Phone Number</span>
                </label>
                <input
                  type="text"
                  value={phone || (!isAdmin ? 'Not provided' : '')}
                  onChange={(e) => isAdmin && setPhone(e.target.value)}
                  disabled={!isAdmin}
                  readOnly={!isAdmin}
                  placeholder="+263 77 ..."
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-base sm:text-xs ${
                    !isAdmin
                      ? 'bg-slate-900/5 dark:bg-white/5 border-slate-900/10 dark:border-white/10 text-[#525B66] dark:text-[#A1A1AA] cursor-not-allowed'
                      : 'fb-input'
                  }`}
                />
              </div>
            </div>

            {!isAdmin && !isDemoMode && (
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-slate-900/8 dark:border-white/10">
                <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] leading-snug">
                  Full name and phone number can only be changed through FarmBridge Support.
                </p>
                <button
                  type="button"
                  id="settings-contact-support-btn"
                  onClick={() => setShowSupportModal(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl fb-btn-glass text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Contact Support</span>
                </button>
              </div>
            )}
          </div>

          {/* Location Summary + Collapsible Edit Profile Section */}
          <div className="p-4 rounded-2xl fb-glass-subtle space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                  <span>Location &amp; Delivery Settings</span>
                </div>
                <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] truncate mt-0.5">
                  {user.location?.city || city}, {user.location?.province || province}
                  {(user.buyerProfile?.preferredDeliveryAddress || user.location?.address)
                    ? ` · ${user.buyerProfile?.preferredDeliveryAddress || user.location?.address}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                id="user-settings-toggle-edit-btn"
                onClick={() => {
                  setIsEditExpanded((prev) => !prev);
                  setErrorMsg('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl fb-btn-glass font-bold text-[11px] shrink-0 cursor-pointer"
              >
                <span>{isEditExpanded ? 'Minimize' : 'Edit Profile'}</span>
                {isEditExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {isEditExpanded && (
              <form onSubmit={handleSave} className="space-y-3.5 pt-3 border-t border-slate-900/10 dark:border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] mb-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                      <span>Province *</span>
                    </label>
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl fb-input text-base sm:text-xs"
                    >
                      {PROVINCES.map((prov) => (
                        <option key={prov} value={prov} className="bg-white dark:bg-[#181A1E] text-[#16181D] dark:text-[#F5F5F7]">
                          {prov}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">City / District *</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Harare"
                      className="w-full px-3.5 py-2.5 rounded-xl fb-input text-base sm:text-xs"
                      required
                    />
                  </div>

                  {!isSeller && (
                    <div className="sm:col-span-2">
                      <label className="font-bold text-[#16181D] dark:text-[#F5F5F7] block mb-1">
                        Default Delivery Address
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street address, suburb, landmarks"
                        className="w-full px-3.5 py-2.5 rounded-xl fb-input text-base sm:text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <LiquidGlassButton
                    type="button"
                    variant="light"
                    size="sm"
                    onClick={() => setIsEditExpanded(false)}
                    disabled={saving}
                  >
                    Cancel
                  </LiquidGlassButton>
                  <LiquidGlassButton
                    id="user-settings-save-changes-btn"
                    type="submit"
                    variant="lime"
                    size="sm"
                    disabled={saving}
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </LiquidGlassButton>
                </div>
              </form>
            )}
          </div>

          {/* Push Notifications Preference */}
          <div className="p-4 rounded-2xl fb-glass-subtle flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] flex items-center gap-1.5">
                {pushEnabled && pushPermission !== 'denied' ? (
                  <Bell className="w-3.5 h-3.5 text-[#38765A] dark:text-[#B7E36D]" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>Order Push Alerts</span>
              </div>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] mt-0.5 leading-snug">
                {pushPermission === 'denied'
                  ? 'Blocked in browser settings. In-app alerts still appear.'
                  : pushEnabled && pushPermission === 'granted'
                    ? 'Active: instant alerts for new orders & delivery status changes.'
                    : 'Get instant alerts for new orders and status updates.'}
              </p>
            </div>
            <button
              type="button"
              id="user-settings-toggle-push-btn"
              disabled={togglingPush}
              onClick={handleTogglePushAlerts}
              className={`px-3.5 py-2 rounded-xl font-bold text-[11px] transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                pushEnabled && pushPermission === 'granted'
                  ? 'bg-[#B7E36D]/20 text-[#38765A] dark:text-[#B7E36D] border border-[#38765A]/25 dark:border-[#B7E36D]/35 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300'
                  : 'fb-btn-accent'
              }`}
            >
              {togglingPush
                ? 'Updating...'
                : pushEnabled && pushPermission === 'granted'
                  ? 'Enabled'
                  : 'Enable Alerts'}
            </button>
          </div>

          {/* Account Management / Demo Sandbox Controls */}
          {isDemoMode ? (
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 space-y-3">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#16181D] dark:text-[#F5F5F7]">
                    Interactive Demo Sandbox
                  </div>
                  <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] mt-0.5">
                    Reset all sample orders, messages, reviews, favorites, and cart items back to the initial Bulawayo demonstration state, or exit demo mode.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="settings-reset-demo-btn"
                  onClick={() => {
                    resetDemoData();
                    setSavedMsg('Demo sandbox reset to initial Bulawayo buyer state!');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl fb-btn-accent font-bold text-xs cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Demo Data</span>
                </button>
                <button
                  type="button"
                  id="settings-exit-demo-btn"
                  onClick={async () => {
                    await logout();
                    onClose();
                    if (onAccountDeleted) onAccountDeleted();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-bold text-xs hover:bg-rose-500/20 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit Demo Mode</span>
                </button>
              </div>
            </div>
          ) : !isAdmin ? (
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#68717C] dark:text-[#8B929C]">
                  Account Management
                </div>
                <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA]">
                  Permanently close your FarmBridge account and remove personal data.
                </p>
              </div>
              <button
                type="button"
                id="user-settings-delete-account-btn"
                onClick={() => setShowDeleteModal(true)}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline shrink-0 cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          ) : null}
        </div>
      </LiquidGlassModal>

      <DeleteAccountModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onDeleted={() => {
          setShowDeleteModal(false);
          onClose();
          if (onAccountDeleted) onAccountDeleted();
        }}
      />

      <ContactSupportModal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
      />
    </>
  );
};
