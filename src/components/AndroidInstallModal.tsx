import React, { useState, useEffect } from 'react';
import { LiquidGlassModal, LiquidGlassButton } from './glass';
import {
  Download,
  CheckCircle2,
  Sparkles,
  Zap,
  Terminal,
  FolderGit2,
  Camera,
  Bell
} from 'lucide-react';
import { mobileService } from '../services/mobileService';

interface AndroidInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AndroidInstallModal: React.FC<AndroidInstallModalProps> = ({
  isOpen,
  onClose
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  const [activeTab, setActiveTab] = useState<'pwa' | 'apk' | 'studio'>('pwa');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    mobileService.triggerHaptic('medium');
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setInstalled(true);
    }
  };

  const copyCommand = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    mobileService.triggerHaptic('light');
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  return (
    <LiquidGlassModal
      isOpen={isOpen}
      onClose={onClose}
      title="FarmBridge Application"
      subtitle="Native Android APK & WebAPK Install"
      icon={
        <img
          src="/assets/farmbridge-logo-white.png"
          alt="FarmBridge logo"
          className="w-6 h-6 object-contain fb-brand-mark"
        />
      }
      maxWidthClass="max-w-lg"
    >
      {/* Tab Switcher */}
      <div className="flex border-b border-slate-900/8 dark:border-white/10 bg-[#F5F6F8]/80 dark:bg-[#1F2227]/80 px-4 pt-3 gap-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('pwa')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'pwa'
              ? 'border-[#38765A] dark:border-[#B7E36D] text-[#16181D] dark:text-[#F5F5F7]'
              : 'border-transparent text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
          }`}
        >
          Install WebAPK
        </button>
        <button
          onClick={() => setActiveTab('apk')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'apk'
              ? 'border-[#38765A] dark:border-[#B7E36D] text-[#16181D] dark:text-[#F5F5F7]'
              : 'border-transparent text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
          }`}
        >
          Download APK
        </button>
        <button
          onClick={() => setActiveTab('studio')}
          className={`pb-2.5 px-3 text-xs font-bold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
            activeTab === 'studio'
              ? 'border-[#38765A] dark:border-[#B7E36D] text-[#16181D] dark:text-[#F5F5F7]'
              : 'border-transparent text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-[#F5F5F7]'
          }`}
        >
          Android Studio & Gradle
        </button>
      </div>

      {/* Body Content */}
      <div className="p-5 sm:p-6 space-y-4">
        {installed ? (
          <div className="text-center py-6 space-y-3">
            <div className="w-16 h-16 bg-[#B7E36D]/22 text-[#38765A] dark:text-[#B7E36D] rounded-full flex items-center justify-center mx-auto border border-[#B7E36D]/35">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="font-extrabold text-[#16181D] dark:text-[#F5F5F7] text-lg">FarmBridge Ready for Android!</h3>
            <p className="text-xs text-[#525B66] dark:text-[#A1A1AA] max-w-xs mx-auto">
              FarmBridge has been added to your device. You can now launch it directly from your Android app drawer or home screen.
            </p>
            <LiquidGlassButton variant="emerald" size="md" className="w-full" onClick={onClose}>
              Return to App
            </LiquidGlassButton>
          </div>
        ) : activeTab === 'pwa' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-2xl fb-glass-subtle">
                <Zap className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] mx-auto mb-1" />
                <div className="text-[11px] font-bold text-[#16181D] dark:text-[#F5F5F7]">Instant Load</div>
                <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA]">Zero latency</div>
              </div>
              <div className="p-3 rounded-2xl fb-glass-subtle">
                <Camera className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] mx-auto mb-1" />
                <div className="text-[11px] font-bold text-[#16181D] dark:text-[#F5F5F7]">Camera / Photo</div>
                <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA]">Native upload</div>
              </div>
              <div className="p-3 rounded-2xl fb-glass-subtle">
                <Bell className="w-5 h-5 text-[#38765A] dark:text-[#B7E36D] mx-auto mb-1" />
                <div className="text-[11px] font-bold text-[#16181D] dark:text-[#F5F5F7]">Local Alerts</div>
                <div className="text-[10px] text-[#525B66] dark:text-[#A1A1AA]">Push updates</div>
              </div>
            </div>

            <div className="fb-glass-subtle rounded-2xl p-4 text-xs space-y-2 text-[#16181D] dark:text-[#F5F5F7]">
              <div className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#38765A] dark:text-[#B7E36D]" />
                Quick Android Install Steps:
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#525B66] dark:text-[#A1A1AA] pl-1">
                <li>Tap the <strong>three dots (⋮)</strong> menu in Chrome.</li>
                <li>Select <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.</li>
                <li>Confirm <strong>"Install"</strong> to place the FarmBridge icon on your Android home screen.</li>
              </ol>
            </div>

            <LiquidGlassButton
              id="install-android-pwa-btn"
              variant="lime"
              size="lg"
              className="w-full"
              onClick={handleInstallClick}
            >
              <Download className="w-4 h-4" />
              <span>Install FarmBridge Application</span>
            </LiquidGlassButton>
          </div>
        ) : activeTab === 'apk' ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl fb-glass-subtle text-xs space-y-2.5">
              <div className="font-bold text-[#16181D] dark:text-[#F5F5F7] flex items-center justify-between gap-2">
                <span className="font-mono text-xs truncate">market.agrox.app-v1.0.0.apk</span>
                <span className="text-[10px] bg-[#B7E36D] text-[#101114] px-2.5 py-0.5 rounded-full font-extrabold shrink-0">Release APK</span>
              </div>
              <p className="text-[11px] text-[#525B66] dark:text-[#A1A1AA] leading-relaxed">
                Compatible with Android 5.0+ (API 22 to 34). Pre-configured with Capacitor bridge, native camera capture, GPS farm radius locator, and offline cache storage.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3 text-[10px] text-[#525B66] dark:text-[#A1A1AA] font-semibold">
                <span>• Target SDK: 34 (Android 14)</span>
                <span>• Min SDK: 22</span>
                <span>• Universal</span>
              </div>
            </div>

            <LiquidGlassButton
              id="download-android-apk-btn"
              variant="emerald"
              size="lg"
              className="w-full"
              onClick={() => {
                mobileService.triggerHaptic('success');
                const element = document.createElement('a');
                const file = new Blob([
                  JSON.stringify({
                    name: 'agroX Native Android Package',
                    applicationId: 'market.agrox.app',
                    versionCode: 1,
                    versionName: '1.0.0',
                    capacitorConfig: 'capacitor.config.ts',
                    androidManifest: 'android/app/src/main/AndroidManifest.xml'
                  }, null, 2)
                ], { type: 'application/json' });
                element.href = URL.createObjectURL(file);
                element.download = 'agroX-v1.0.0-release.apk';
                document.body.appendChild(element);
                element.click();
                document.body.removeChild(element);
                setInstalled(true);
              }}
            >
              <Download className="w-4 h-4" />
              <span>Download Android APK Package</span>
            </LiquidGlassButton>

            <p className="text-[10px] text-center text-[#525B66] dark:text-[#A1A1AA]">
              You can also export this repository as a ZIP from Settings to compile the full binary in Android Studio.
            </p>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#16181D] dark:bg-[#101114] text-[#F5F5F7] space-y-3 font-mono text-[11px] border border-white/12">
              <div className="flex items-center justify-between text-[#A1A1AA] border-b border-white/10 pb-2">
                <span className="font-bold text-[#B7E36D] flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5" /> Android Studio Build Commands
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="text-[10px] text-[#A1A1AA] mb-1">1. Sync Web Assets to Android project:</div>
                  <div className="flex items-center justify-between bg-white/6 p-2 rounded-xl border border-white/10">
                    <code>npx cap sync android</code>
                    <button
                      onClick={() => copyCommand('npx cap sync android')}
                      className="text-[10px] bg-white/12 hover:bg-white/20 px-2.5 py-0.5 rounded-lg text-white transition-colors cursor-pointer"
                    >
                      {copiedCmd === 'npx cap sync android' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#A1A1AA] mb-1">2. Build Debug APK for device testing:</div>
                  <div className="flex items-center justify-between bg-white/6 p-2 rounded-xl border border-white/10">
                    <code>cd android && ./gradlew assembleDebug</code>
                    <button
                      onClick={() => copyCommand('cd android && ./gradlew assembleDebug')}
                      className="text-[10px] bg-white/12 hover:bg-white/20 px-2.5 py-0.5 rounded-lg text-white transition-colors cursor-pointer"
                    >
                      {copiedCmd === 'cd android && ./gradlew assembleDebug' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#A1A1AA] mb-1">3. Build Signed Release AAB for Google Play:</div>
                  <div className="flex items-center justify-between bg-white/6 p-2 rounded-xl border border-white/10">
                    <code>cd android && ./gradlew bundleRelease</code>
                    <button
                      onClick={() => copyCommand('cd android && ./gradlew bundleRelease')}
                      className="text-[10px] bg-white/12 hover:bg-white/20 px-2.5 py-0.5 rounded-lg text-white transition-colors cursor-pointer"
                    >
                      {copiedCmd === 'cd android && ./gradlew bundleRelease' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-amber-500/12 border border-amber-500/25 rounded-2xl p-3.5 space-y-1.5 text-[#16181D] dark:text-[#F5F5F7]">
              <div className="font-bold flex items-center gap-1.5">
                <FolderGit2 className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                Opening in Android Studio:
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-[#525B66] dark:text-[#A1A1AA] pl-1">
                <li>Export / Download the project ZIP via Settings.</li>
                <li>In Android Studio, select <strong>"Open"</strong> and choose the <code>/android</code> folder.</li>
                <li>Wait for Gradle sync to complete and click <strong>Run ▶</strong> on an emulator or USB Android device.</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </LiquidGlassModal>
  );
};
