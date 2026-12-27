import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Download, Share2, WifiOff, X } from 'lucide-react';
import type { Language } from '../lib/types.ts';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export type PushPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as PushPermissionState;
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result as PushPermissionState;
  } catch {
    return 'denied';
  }
}

export async function sendLocalPushNotification(
  title: string,
  body: string,
  tag = 'dzpf-notification'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export const PWAInstallButton: React.FC<{ language?: Language; compact?: boolean }> = ({
  language = 'en',
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#0B5345]/25 bg-[#0B5345] text-white font-semibold hover:bg-[#083F34] transition whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{language === 'ha' ? 'Saka Manhaja' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[#D4DFD9] bg-white text-[#0B5345] font-semibold hover:bg-[#F4F6F5] transition whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>{language === 'ha' ? 'Saka a iOS' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1E1A]/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-[#DCE4E0]">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold text-[#0F1E1A]">
                  {language === 'ha' ? 'Saka DZPF a iPhone / iPad' : 'Install DZPF on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-[#4B5F59] hover:bg-[#F4F6F5] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#4B5F59] list-decimal list-inside">
                <li>
                  {language === 'ha'
                    ? 'Danna maɓallin Share a kasan Safari.'
                    : 'Tap the Share button in Safari.'}
                </li>
                <li>
                  {language === 'ha'
                    ? 'Zabi "Add to Home Screen" don amfani ba tare da intanet ba.'
                    : 'Scroll down and tap "Add to Home Screen" for offline access.'}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#0B5345] py-2 text-xs font-semibold text-white hover:bg-[#083F34] cursor-pointer"
              >
                {language === 'ha' ? 'Rufe' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ language?: Language }> = ({ language = 'en' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#9A7B06] px-3.5 py-2 text-xs font-semibold text-white shadow-lg border border-[#D4AC0D]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {language === 'ha'
          ? 'Yanayin Babu Intanet — Ana amfani da bayanan da aka adana a na’ura.'
          : 'Offline Mode — Using cached local records. Changes sync when reconnected.'}
      </span>
    </div>
  );
};

export const PushToggleButton: React.FC<{
  language?: Language;
  onStatusChange?: (status: PushPermissionState) => void;
}> = ({ language = 'en', onStatusChange }) => {
  const [permission, setPermission] = useState<PushPermissionState>(() => getPushPermissionState());
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    setPermission(getPushPermissionState());
  }, []);

  if (permission === 'unsupported') return null;

  const handleEnable = async () => {
    if (permission === 'granted') {
      await sendLocalPushNotification(
        language === 'ha' ? 'DZPF Sanarwa' : 'DZPF Notifications Active',
        language === 'ha'
          ? 'Za ka rika samun sabbin sanarwa da tabbacin kudi a nan.'
          : 'You will receive alerts for official notices and payment confirmations.'
      );
      return;
    }
    if (permission === 'denied') {
      setShowTip((prev) => !prev);
      return;
    }
    const next = await requestPushPermission();
    setPermission(next);
    onStatusChange?.(next);
    if (next === 'denied') {
      setShowTip(true);
      return;
    }
    if (next === 'granted') {
      setShowTip(false);
      await sendLocalPushNotification(
        language === 'ha' ? 'An Kunna Sanarwar DZPF' : 'DZPF Alerts Enabled',
        language === 'ha'
          ? 'Godewa! Za mu rika sanar da kai duk lokacin da aka fitar da sanarwa.'
          : 'You are now subscribed to DZPF notices and payout updates.'
      );
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleEnable}
        title={
          permission === 'granted'
            ? 'Send test notification'
            : permission === 'denied'
            ? 'Notifications blocked — tap for help'
            : 'Enable push notifications'
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
          permission === 'granted'
            ? 'border-[#0B5345]/25 bg-[#0B5345]/8 text-[#0B5345] hover:bg-[#0B5345]/15'
            : permission === 'denied'
            ? 'border-[#E5E9E7] bg-[#F4F6F5] text-[#6B7D77]'
            : 'border-[#D4AC0D]/50 bg-[#FEF9E7] text-[#7D6608] hover:bg-[#FCF3CF]'
        }`}
      >
        {permission === 'denied' ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">
          {permission === 'granted'
            ? language === 'ha'
              ? 'An Kunna'
              : 'Alerts On'
            : permission === 'denied'
            ? language === 'ha'
              ? 'An Rufe'
              : 'Alerts Off'
            : language === 'ha'
            ? 'Kunna Sanarwa'
            : 'Enable Alerts'}
        </span>
      </button>
      {showTip && permission === 'denied' && (
        <div
          role="status"
          className="fixed sm:absolute left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0 top-[4.5rem] sm:top-full sm:mt-2 z-50 w-[calc(100vw-2rem)] max-w-[300px] sm:w-[280px] rounded-xl bg-white border border-[#DCE3E0] shadow-lg p-3.5 text-xs text-[#0F1E1A]"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="font-bold text-[#0B5345]">
              {language === 'ha' ? 'Sanarwa A Rufe Take' : 'Alerts Blocked in Preview'}
            </span>
            <button
              type="button"
              onClick={() => setShowTip(false)}
              className="text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#4B5F59]">
            {language === 'ha'
              ? 'Wannan shafin gwaji yana rufe sanarwar waya. Bude app din a Chrome ko Safari (ko ka saka shi a wayarka) sannan ka kunna izinin sanarwa.'
              : 'Notifications are blocked inside this preview frame. Open or install the app in Chrome or Safari and allow Notifications in browser settings.'}
          </p>
        </div>
      )}
    </div>
  );
};
