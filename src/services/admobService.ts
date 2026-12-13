import { Capacitor } from '@capacitor/core';
import {
  ADMOB_AD_UNITS,
  ADMOB_APP_ID,
  ADMOB_TEST_MODE,
  type AdMobSlotKey,
} from '../config/admobConfig';

export type AdMobActivePage =
  | 'chats_list'
  | 'contacts'
  | 'calls'
  | 'updates'
  | 'features'
  | 'settings'
  | 'chat_room'
  | 'hidden';

export interface AdMobPlacementContext {
  isAdminRoute: boolean;
  isAuthenticated: boolean;
  accountStatus?: string | null;
  isMaintenanceBlocked: boolean;
  hasActiveCall: boolean;
  hasIncomingCall: boolean;
  settingsOpen: boolean;
  activeMainTab: string;
  mobileView: 'list' | 'chat';
  isDesktopViewport: boolean;
  hasActiveThreadOpen: boolean;
  isKeyboardOpen?: boolean;
}

export type AdMobBannerVisibilityContext = AdMobPlacementContext;

export interface AdMobSlotBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AdMobSlotLoadPayload {
  slotKey: AdMobSlotKey;
  adUnitId?: string;
  height?: number;
  headline?: string;
  body?: string;
  ctaLabel?: string;
  advertiser?: string;
  iconUrl?: string;
  imageUrl?: string;
}

export interface AdMobSlotRuntimeState {
  slotKey: AdMobSlotKey;
  adUnitId: string;
  unitName: string;
  format: 'banner' | 'native';
  eligible: boolean;
  loaded: boolean;
  height: number;
  payload: AdMobSlotLoadPayload | null;
}

interface NativeAndroidAdMobBridge {
  onAdPlacementChanged?: (payloadJson: string) => void;
  updateAdPlacement?: (payloadJson: string) => void;
  updateAdSlotBounds?: (boundsJson: string) => void;
  onAdSlotClicked?: (slotKey: string) => void;
  isAdMobReady?: () => boolean;
}

interface AdMobWindow extends Window {
  SKAndroidAdMob?: NativeAndroidAdMobBridge;
  AndroidAdMob?: NativeAndroidAdMobBridge;
  SMessagingAdMobBridge?: {
    notifyAdLoaded: (payload: AdMobSlotLoadPayload) => void;
    notifyAdFailed: (slotKey: AdMobSlotKey, error?: string) => void;
    notifyAdClosed: (slotKey: AdMobSlotKey) => void;
    getAdUnits: () => typeof ADMOB_AD_UNITS;
    getActivePage: () => AdMobActivePage;
  };
}

export function resolveAdMobActivePage(
  ctx: AdMobPlacementContext
): AdMobActivePage {
  if (ctx.isAdminRoute) return 'hidden';
  if (!ctx.isAuthenticated || ctx.accountStatus !== 'active') return 'hidden';
  if (ctx.isMaintenanceBlocked) return 'hidden';
  if (ctx.hasActiveCall || ctx.hasIncomingCall) return 'hidden';
  if (ctx.isKeyboardOpen) return 'hidden';

  if (ctx.settingsOpen) {
    return 'settings';
  }

  if (!ctx.isDesktopViewport && ctx.mobileView === 'chat') {
    return 'chat_room';
  }

  switch (ctx.activeMainTab) {
    case 'chats':
      if (ctx.isDesktopViewport && ctx.hasActiveThreadOpen) {
        return 'chat_room';
      }
      return 'chats_list';
    case 'contacts':
      return 'contacts';
    case 'calls':
      return 'calls';
    case 'status':
      return 'updates';
    case 'features':
      return 'features';
    default:
      return 'hidden';
  }
}

export function shouldShowHomeBanner(ctx: AdMobPlacementContext): boolean {
  return resolveAdMobActivePage(ctx) === 'chats_list';
}

export const shouldShowAdMobBanner = shouldShowHomeBanner;

export function shouldShowUpdatesNativeAd(
  ctx: AdMobPlacementContext
): boolean {
  return resolveAdMobActivePage(ctx) === 'updates';
}

export function shouldShowGlobalBanner(ctx: AdMobPlacementContext): boolean {
  const page = resolveAdMobActivePage(ctx);
  return (
    page === 'contacts' ||
    page === 'calls' ||
    page === 'features' ||
    page === 'settings'
  );
}

export function getActiveAdMobSlotKey(
  ctx: AdMobPlacementContext
): AdMobSlotKey | null {
  const page = resolveAdMobActivePage(ctx);
  if (page === 'chats_list') return 'home_banner';
  if (page === 'updates') return 'updates_native';
  if (
    page === 'contacts' ||
    page === 'calls' ||
    page === 'features' ||
    page === 'settings'
  ) {
    return 'global_banner';
  }
  return null;
}

type AdMobPluginModule = typeof import('@capacitor-community/admob');
type SlotListener = (state: AdMobSlotRuntimeState) => void;

class AdMobService {
  private initialized = false;
  private initPromise: Promise<boolean> | null = null;
  private bridgeListenersBound = false;
  private pluginMod: AdMobPluginModule | null = null;
  private activePage: AdMobActivePage = 'hidden';
  private activeSlotKey: AdMobSlotKey | null = null;
  private listeners: Map<AdMobSlotKey, Set<SlotListener>> = new Map();
  private slotStates: Map<AdMobSlotKey, AdMobSlotRuntimeState> = new Map([
    [
      'home_banner',
      {
        ...ADMOB_AD_UNITS.home_banner,
        eligible: false,
        loaded: false,
        height: 0,
        payload: null,
      },
    ],
    [
      'updates_native',
      {
        ...ADMOB_AD_UNITS.updates_native,
        eligible: false,
        loaded: false,
        height: 0,
        payload: null,
      },
    ],
    [
      'global_banner',
      {
        ...ADMOB_AD_UNITS.global_banner,
        eligible: false,
        loaded: false,
        height: 0,
        payload: null,
      },
    ],
  ]);

  private isNative(): boolean {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }

  private getNativeWebViewBridge(): NativeAndroidAdMobBridge | null {
    if (typeof window === 'undefined') return null;
    try {
      const w = window as AdMobWindow;
      return w.SKAndroidAdMob ?? w.AndroidAdMob ?? null;
    } catch {
      return null;
    }
  }

  isNativeAdBridgeAvailable(): boolean {
    return this.isNative() || Boolean(this.getNativeWebViewBridge());
  }

  private bindWebBridgeListeners(): void {
    if (this.bridgeListenersBound || typeof window === 'undefined') return;
    this.bridgeListenersBound = true;

    try {
      const w = window as AdMobWindow;
      w.SMessagingAdMobBridge = {
        notifyAdLoaded: (payload) => this.handleNativeAdLoaded(payload),
        notifyAdFailed: (slotKey) => this.handleNativeAdFailed(slotKey),
        notifyAdClosed: (slotKey) => this.handleNativeAdClosed(slotKey),
        getAdUnits: () => ADMOB_AD_UNITS,
        getActivePage: () => this.activePage,
      };

      window.addEventListener('smessaging:admob-loaded', (event) => {
        const detail = (event as CustomEvent<AdMobSlotLoadPayload>).detail;
        if (detail?.slotKey && ADMOB_AD_UNITS[detail.slotKey]) {
          this.handleNativeAdLoaded(detail);
        }
      });

      window.addEventListener('smessaging:admob-failed', (event) => {
        const detail = (event as CustomEvent<{ slotKey?: AdMobSlotKey }>).detail;
        if (detail?.slotKey && ADMOB_AD_UNITS[detail.slotKey]) {
          this.handleNativeAdFailed(detail.slotKey);
        }
      });

      window.addEventListener('smessaging:admob-closed', (event) => {
        const detail = (event as CustomEvent<{ slotKey?: AdMobSlotKey }>).detail;
        if (detail?.slotKey && ADMOB_AD_UNITS[detail.slotKey]) {
          this.handleNativeAdClosed(detail.slotKey);
        }
      });
    } catch {
      // Abaikan jika lingkungan tidak mengizinkan pendaftaran bridge pada window.
    }
  }

  private emitSlotState(slotKey: AdMobSlotKey): void {
    const state = this.getSlotState(slotKey);
    const set = this.listeners.get(slotKey);
    if (!set) return;
    for (const cb of set) {
      try {
        cb(state);
      } catch {
        // Abaikan error non-kritis dari listener UI.
      }
    }
  }

  getSlotState(slotKey: AdMobSlotKey): AdMobSlotRuntimeState {
    const existing = this.slotStates.get(slotKey);
    if (existing) {
      return { ...existing };
    }
    const def = ADMOB_AD_UNITS[slotKey];
    return {
      ...def,
      eligible: false,
      loaded: false,
      height: 0,
      payload: null,
    };
  }

  subscribeSlotState(
    slotKey: AdMobSlotKey,
    listener: SlotListener
  ): () => void {
    this.bindWebBridgeListeners();
    let set = this.listeners.get(slotKey);
    if (!set) {
      set = new Set();
      this.listeners.set(slotKey, set);
    }
    set.add(listener);
    listener(this.getSlotState(slotKey));
    return () => {
      set?.delete(listener);
    };
  }

  handleNativeAdLoaded(payload: AdMobSlotLoadPayload): void {
    if (!payload?.slotKey || !ADMOB_AD_UNITS[payload.slotKey]) return;
    const current = this.getSlotState(payload.slotKey);
    const defaultHeight =
      payload.slotKey === 'home_banner'
        ? 36
        : payload.slotKey === 'updates_native'
          ? 124
          : 54;
    const resolvedHeight =
      typeof payload.height === 'number' &&
      Number.isFinite(payload.height) &&
      payload.height > 0
        ? Math.round(payload.height)
        : defaultHeight;

    this.slotStates.set(payload.slotKey, {
      ...current,
      loaded: true,
      height: resolvedHeight,
      payload: {
        ...payload,
        adUnitId: payload.adUnitId || current.adUnitId,
      },
    });
    this.emitSlotState(payload.slotKey);
  }

  handleNativeAdFailed(slotKey: AdMobSlotKey): void {
    if (!ADMOB_AD_UNITS[slotKey]) return;
    const current = this.getSlotState(slotKey);
    if (!current.loaded && current.height === 0 && !current.payload) return;
    this.slotStates.set(slotKey, {
      ...current,
      loaded: false,
      height: 0,
      payload: null,
    });
    this.emitSlotState(slotKey);
  }

  handleNativeAdClosed(slotKey: AdMobSlotKey): void {
    this.handleNativeAdFailed(slotKey);
  }

  private async loadPlugin(): Promise<AdMobPluginModule | null> {
    if (this.pluginMod) return this.pluginMod;
    try {
      const mod = await import('@capacitor-community/admob');
      this.pluginMod = mod;
      return mod;
    } catch {
      return null;
    }
  }

  async initialize(): Promise<boolean> {
    this.bindWebBridgeListeners();
    if (!this.isNative()) return false;
    if (this.initialized) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const mod = await this.loadPlugin();
        if (!mod?.AdMob) return false;
        await mod.AdMob.initialize({
          initializeForTesting: ADMOB_TEST_MODE,
        });
        this.initialized = true;
        return true;
      } catch {
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  syncPlacementState(ctx: AdMobPlacementContext): void {
    this.bindWebBridgeListeners();
    const nextPage = resolveAdMobActivePage(ctx);
    const nextSlotKey = getActiveAdMobSlotKey(ctx);
    this.activePage = nextPage;
    this.activeSlotKey = nextSlotKey;

    const slotKeys: AdMobSlotKey[] = [
      'home_banner',
      'updates_native',
      'global_banner',
    ];
    for (const key of slotKeys) {
      const current = this.getSlotState(key);
      const nextEligible = nextSlotKey === key;
      if (current.eligible !== nextEligible) {
        this.slotStates.set(key, {
          ...current,
          eligible: nextEligible,
        });
        this.emitSlotState(key);
      }
    }

    if (typeof window === 'undefined') return;

    const signalPayload = {
      appId: ADMOB_APP_ID,
      testMode: ADMOB_TEST_MODE,
      activePage: nextPage,
      activeSlotKey: nextSlotKey,
      activeUnit: nextSlotKey ? ADMOB_AD_UNITS[nextSlotKey] : null,
      adUnits: ADMOB_AD_UNITS,
      isKeyboardOpen: Boolean(ctx.isKeyboardOpen),
      inChatRoom: nextPage === 'chat_room',
    };

    try {
      const bridge = this.getNativeWebViewBridge();
      const serialized = JSON.stringify(signalPayload);
      bridge?.onAdPlacementChanged?.(serialized);
      bridge?.updateAdPlacement?.(serialized);
      window.dispatchEvent(
        new CustomEvent('smessaging:admob-placement', {
          detail: signalPayload,
        })
      );
    } catch {
      // Abaikan error bridge jika wrapper native belum tersedia.
    }
  }

  reportSlotBounds(
    slotKey: AdMobSlotKey,
    page: AdMobActivePage,
    bounds: AdMobSlotBounds | null
  ): void {
    if (typeof window === 'undefined') return;
    const bridge = this.getNativeWebViewBridge();
    if (!bridge?.updateAdSlotBounds) return;
    try {
      const unit = ADMOB_AD_UNITS[slotKey];
      bridge.updateAdSlotBounds(
        JSON.stringify({
          slotKey,
          adUnitId: unit.adUnitId,
          unitName: unit.unitName,
          format: unit.format,
          page,
          visible: Boolean(bounds && this.activeSlotKey === slotKey),
          bounds,
        })
      );
    } catch {
      // Abaikan error pengukuran posisi slot native.
    }
  }

  notifySlotClicked(slotKey: AdMobSlotKey): void {
    if (typeof window === 'undefined') return;
    try {
      this.getNativeWebViewBridge()?.onAdSlotClicked?.(slotKey);
      window.dispatchEvent(
        new CustomEvent('smessaging:admob-click', {
          detail: {
            slotKey,
            adUnitId: ADMOB_AD_UNITS[slotKey].adUnitId,
            page: this.activePage,
          },
        })
      );
    } catch {
      // Abaikan.
    }
  }

  async showBottomBanner(): Promise<boolean> {
    // Slot iklan di bawah Bottom Navigation Bar telah dinonaktifkan permanen.
    return false;
  }

  async hideBanner(): Promise<void> {
    if (!this.isNative()) return;
    try {
      const mod = await this.loadPlugin();
      if (!mod?.AdMob) return;
      await mod.AdMob.hideBanner();
    } catch {
      // Abaikan error non-kritis saat menyembunyikan banner.
    }
  }

  async removeBanner(): Promise<void> {
    if (!this.isNative()) return;
    try {
      const mod = await this.loadPlugin();
      if (!mod?.AdMob) return;
      await mod.AdMob.removeBanner();
    } catch {
      // Abaikan error non-kritis saat menghapus banner.
    }
  }
}

export const admobService = new AdMobService();
