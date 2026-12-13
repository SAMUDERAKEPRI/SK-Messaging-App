import { Capacitor } from '@capacitor/core';
import type {
  AdMobPlugin,
  BannerAdOptions,
  NativeAdStyle,
} from '@capacitor-community/admob';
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
  hasBlockingModal?: boolean;
}

export type AdMobBannerVisibilityContext = AdMobPlacementContext;

export interface AdMobSlotBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AdMobNativeRect = AdMobSlotBounds;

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
  capacitorAdMobPlacements?: {
    postMessage: (message: string) => void;
  };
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
  if (ctx.hasBlockingModal) return 'hidden';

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

interface NativeAdPlacementBatchPayload {
  feedId: string;
  sessionId: string;
  sequence: number;
  placements: Array<{
    feedId: string;
    slotKey: string;
    generation: number;
    visible: boolean;
    rect?: AdMobNativeRect;
    clipRect?: AdMobNativeRect;
  }>;
}

interface NativeAdBridgeMethods {
  startNativeAdFeed?: (options: { feedId: string; sessionId: string }) => Promise<void>;
  destroyNativeAdFeed?: (options: { feedId: string; sessionId: string }) => Promise<void>;
  loadNativeAd?: (options: {
    feedId: string;
    sessionId: string;
    slotKey: string;
    adId?: string;
    template: string;
    isTesting?: boolean;
    style?: NativeAdStyle;
  }) => Promise<void>;
  updateNativeAdPlacements?: (options: NativeAdPlacementBatchPayload) => Promise<void>;
  removeNativeAd?: (options: { feedId: string; sessionId: string; slotKey: string }) => Promise<void>;
}

type AdMobPluginModule = typeof import('@capacitor-community/admob');
type ExtendedAdMobPlugin = AdMobPlugin & NativeAdBridgeMethods;
type SlotListener = (state: AdMobSlotRuntimeState) => void;

const NATIVE_FEED_ID = 'smessaging_updates_feed';
const NATIVE_SLOT_HEIGHT_DP = 320;
const FAILED_RETRY_COOLDOWN_MS = 45_000;

const NATIVE_CARD_STYLE: NativeAdStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#BAE6FD',
  borderWidth: 1,
  cornerRadius: 16,
  headlineColor: '#0A2540',
  headlineFontSize: 15,
  bodyColor: '#52667A',
  bodyFontSize: 12,
  callToActionBackgroundColor: '#0099E5',
  callToActionTextColor: '#FFFFFF',
  callToActionFontSize: 13,
};

let nativeSessionCounter = 0;
function createNativeSessionId(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback jika randomUUID tidak tersedia.
  }
  nativeSessionCounter += 1;
  return `sm_${Date.now()}_${nativeSessionCounter}`;
}

class AdMobService {
  private initialized = false;
  private initPromise: Promise<boolean> | null = null;
  private bridgeListenersBound = false;
  private pluginListenersBound = false;
  private pluginMod: AdMobPluginModule | null = null;

  private contextPage: AdMobActivePage = 'hidden';
  private contextSlotKey: AdMobSlotKey | null = null;
  private contextIsKeyboardOpen = false;
  private overlaySuppressions: Set<string> = new Set();

  private activePage: AdMobActivePage = 'hidden';
  private activeSlotKey: AdMobSlotKey | null = null;

  private bannerMargins: Record<'home_banner' | 'global_banner', number> = {
    home_banner: 0,
    global_banner: 0,
  };

  private nativeSyncQueue: Promise<void> = Promise.resolve();
  private currentNativeBannerSlot: 'home_banner' | 'global_banner' | null = null;
  private currentNativeBannerUnitId: string | null = null;
  private currentNativeBannerPosition: string | null = null;
  private currentNativeBannerMargin: number | null = null;
  private lastKnownBannerHeight = 0;

  private nativeFeedStarted = false;
  private nativeFeedSessionId = '';
  private nativeAdState: 'idle' | 'loading' | 'loaded' | 'failed' = 'idle';
  private nativePlacementSequence = 0;
  private lastNativePlacementSignature = '';
  private lastNativeBounds: {
    rect: AdMobNativeRect;
    clipRect: AdMobNativeRect;
  } | null = null;

  private failedCooldownUntil: Partial<Record<AdMobSlotKey, number>> = {};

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

  private async bindNativePluginListeners(
    mod: AdMobPluginModule
  ): Promise<void> {
    if (this.pluginListenersBound || !this.isNative()) return;
    this.pluginListenersBound = true;

    const extAdMob = mod.AdMob as ExtendedAdMobPlugin;
    const { BannerAdPluginEvents, NativeAdPluginEvents } = mod;

    try {
      await extAdMob.addListener(
        BannerAdPluginEvents.SizeChanged,
        (info: { width?: number; height?: number }) => {
          const slotKey = this.currentNativeBannerSlot;
          if (!slotKey) return;
          const h = typeof info?.height === 'number' ? Math.round(info.height) : 0;
          if (h > 0) {
            this.lastKnownBannerHeight = h;
            delete this.failedCooldownUntil[slotKey];
            this.handleNativeAdLoaded({
              slotKey,
              adUnitId: ADMOB_AD_UNITS[slotKey].adUnitId,
              height: h,
            });
          }
        }
      );

      await extAdMob.addListener(BannerAdPluginEvents.Loaded, () => {
        const slotKey = this.currentNativeBannerSlot;
        if (!slotKey) return;
        delete this.failedCooldownUntil[slotKey];
        const fallbackHeight =
          this.lastKnownBannerHeight > 0 ? this.lastKnownBannerHeight : 54;
        this.handleNativeAdLoaded({
          slotKey,
          adUnitId: ADMOB_AD_UNITS[slotKey].adUnitId,
          height: fallbackHeight,
        });
      });

      await extAdMob.addListener(
        BannerAdPluginEvents.FailedToLoad,
        (err?: { code?: number; message?: string }) => {
          const slotKey = this.currentNativeBannerSlot;
          this.currentNativeBannerUnitId = null;
          this.currentNativeBannerPosition = null;
          this.currentNativeBannerMargin = null;
          this.lastKnownBannerHeight = 0;
          console.warn('[SMessaging AdMob] Banner gagal dimuat:', {
            slotKey,
            adUnitId: slotKey ? ADMOB_AD_UNITS[slotKey].adUnitId : null,
            code: err?.code,
            message: err?.message,
            testMode: ADMOB_TEST_MODE,
          });
          if (slotKey) {
            this.failedCooldownUntil[slotKey] =
              Date.now() + FAILED_RETRY_COOLDOWN_MS;
            this.handleNativeAdFailed(slotKey);
          }
        }
      );

      await extAdMob.addListener(BannerAdPluginEvents.AdImpression, () => {
        // Iklan banner tampil ke layar.
      });

      if (NativeAdPluginEvents) {
        await extAdMob.addListener(
          NativeAdPluginEvents.Loaded as never,
          ((info: { feedId?: string; sessionId?: string; slotKey?: string }) => {
            if (
              info?.feedId !== NATIVE_FEED_ID ||
              info?.sessionId !== this.nativeFeedSessionId ||
              info?.slotKey !== 'updates_native'
            ) {
              return;
            }
            this.nativeAdState = 'loaded';
            delete this.failedCooldownUntil.updates_native;
            this.handleNativeAdLoaded({
              slotKey: 'updates_native',
              adUnitId: ADMOB_AD_UNITS.updates_native.adUnitId,
              height: NATIVE_SLOT_HEIGHT_DP,
            });
            if (this.lastNativeBounds && this.activeSlotKey === 'updates_native') {
              void this.pushNativePlacementUpdate(
                this.lastNativeBounds.rect,
                this.lastNativeBounds.clipRect,
                false
              );
            }
          }) as never
        );

        await extAdMob.addListener(
          NativeAdPluginEvents.FailedToLoad as never,
          ((info: {
            feedId?: string;
            sessionId?: string;
            slotKey?: string;
            code?: number;
            message?: string;
          }) => {
            if (
              info?.feedId !== NATIVE_FEED_ID ||
              info?.sessionId !== this.nativeFeedSessionId ||
              info?.slotKey !== 'updates_native'
            ) {
              return;
            }
            console.warn('[SMessaging AdMob] Native ad gagal dimuat:', {
              slotKey: 'updates_native',
              adUnitId: ADMOB_AD_UNITS.updates_native.adUnitId,
              code: info?.code,
              message: info?.message,
              testMode: ADMOB_TEST_MODE,
            });
            this.nativeAdState = 'failed';
            this.failedCooldownUntil.updates_native =
              Date.now() + FAILED_RETRY_COOLDOWN_MS;
            this.handleNativeAdFailed('updates_native');
          }) as never
        );

        await extAdMob.addListener(
          NativeAdPluginEvents.Clicked as never,
          ((info: { slotKey?: string }) => {
            if (info?.slotKey === 'updates_native') {
              this.notifySlotClicked('updates_native');
            }
          }) as never
        );
      }
    } catch (err) {
      console.warn('[SMessaging AdMob] Gagal memasang listener native:', err);
      this.pluginListenersBound = false;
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
        ? 54
        : payload.slotKey === 'updates_native'
          ? NATIVE_SLOT_HEIGHT_DP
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
        if (!mod?.AdMob) {
          console.warn('[SMessaging AdMob] Plugin @capacitor-community/admob tidak tersedia.');
          return false;
        }
        await this.bindNativePluginListeners(mod);
        await mod.AdMob.initialize({
          initializeForTesting: ADMOB_TEST_MODE,
        });
        this.initialized = true;
        return true;
      } catch (err) {
        console.warn('[SMessaging AdMob] Gagal menginisialisasi AdMob SDK:', err);
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  setOverlaySuppression(key: string, suppressed: boolean): void {
    const hadKey = this.overlaySuppressions.has(key);
    if (hadKey === suppressed) return;
    if (suppressed) {
      this.overlaySuppressions.add(key);
    } else {
      this.overlaySuppressions.delete(key);
    }
    this.applyEffectivePlacement();
  }

  reportBannerMargin(
    slotKey: 'home_banner' | 'global_banner',
    marginDp: number
  ): void {
    const cleanMargin = Math.max(0, Math.round(marginDp));
    if (this.bannerMargins[slotKey] === cleanMargin) return;
    this.bannerMargins[slotKey] = cleanMargin;

    if (this.isNative() && this.activeSlotKey === slotKey) {
      this.enqueueNativeReconcile();
    }
  }

  reportNativePlacement(
    slotKey: 'updates_native',
    bounds: { rect: AdMobNativeRect; clipRect: AdMobNativeRect } | null,
    allowDirect = false
  ): void {
    if (slotKey !== 'updates_native') return;
    this.lastNativeBounds = bounds;
    if (!this.isNative() || !this.nativeFeedStarted || this.nativeAdState !== 'loaded') {
      return;
    }
    void this.pushNativePlacementUpdate(
      bounds?.rect ?? null,
      bounds?.clipRect ?? null,
      allowDirect
    );
  }

  private async pushNativePlacementUpdate(
    rect: AdMobNativeRect | null,
    clipRect: AdMobNativeRect | null,
    allowDirect: boolean
  ): Promise<void> {
    if (!this.nativeFeedStarted || !this.nativeFeedSessionId) return;
    const mod = await this.loadPlugin();
    if (!mod?.AdMob) return;
    const extAdMob = mod.AdMob as ExtendedAdMobPlugin;

    const shouldShow = Boolean(
      this.activeSlotKey === 'updates_native' &&
        this.nativeAdState === 'loaded' &&
        rect &&
        clipRect &&
        rect.width >= 144 &&
        rect.height >= 300 &&
        clipRect.width > 0 &&
        clipRect.height > 0
    );

    const roundedRect = rect
      ? {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      : undefined;
    const roundedClip = clipRect
      ? {
          x: Math.round(clipRect.x),
          y: Math.round(clipRect.y),
          width: Math.round(clipRect.width),
          height: Math.round(clipRect.height),
        }
      : undefined;

    const signature = JSON.stringify({
      sessionId: this.nativeFeedSessionId,
      visible: shouldShow,
      rect: shouldShow ? roundedRect : undefined,
      clipRect: shouldShow ? roundedClip : undefined,
    });
    if (signature === this.lastNativePlacementSignature) {
      return;
    }
    this.lastNativePlacementSignature = signature;

    const batch: NativeAdPlacementBatchPayload = {
      feedId: NATIVE_FEED_ID,
      sessionId: this.nativeFeedSessionId,
      sequence: ++this.nativePlacementSequence,
      placements: [
        {
          feedId: NATIVE_FEED_ID,
          slotKey: 'updates_native',
          generation: 1,
          visible: shouldShow,
          ...(shouldShow && roundedRect && roundedClip
            ? { rect: roundedRect, clipRect: roundedClip }
            : {}),
        },
      ],
    };

    try {
      const channel = (window as AdMobWindow).capacitorAdMobPlacements;
      if (allowDirect && channel && typeof channel.postMessage === 'function') {
        channel.postMessage(JSON.stringify(batch));
        return;
      }
    } catch {
      // Fallback ke Capacitor bridge reguler.
    }

    try {
      await extAdMob.updateNativeAdPlacements?.(batch);
    } catch (err) {
      console.warn('[SMessaging AdMob] Gagal menyinkronkan posisi Native Ad:', err);
      this.lastNativePlacementSignature = '';
    }
  }

  syncPlacementState(ctx: AdMobPlacementContext): void {
    this.bindWebBridgeListeners();
    this.contextPage = resolveAdMobActivePage(ctx);
    this.contextSlotKey = getActiveAdMobSlotKey(ctx);
    this.contextIsKeyboardOpen = Boolean(ctx.isKeyboardOpen);
    this.applyEffectivePlacement();
  }

  private applyEffectivePlacement(): void {
    const suppressed = this.overlaySuppressions.size > 0;
    const nextPage: AdMobActivePage = suppressed ? 'hidden' : this.contextPage;
    const nextSlotKey: AdMobSlotKey | null = suppressed
      ? null
      : this.contextSlotKey;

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

    if (this.isNative()) {
      this.enqueueNativeReconcile();
    }

    if (typeof window === 'undefined') return;

    const signalPayload = {
      appId: ADMOB_APP_ID,
      testMode: ADMOB_TEST_MODE,
      activePage: nextPage,
      activeSlotKey: nextSlotKey,
      activeUnit: nextSlotKey ? ADMOB_AD_UNITS[nextSlotKey] : null,
      adUnits: ADMOB_AD_UNITS,
      isKeyboardOpen: this.contextIsKeyboardOpen,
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

  private enqueueNativeReconcile(): void {
    this.nativeSyncQueue = this.nativeSyncQueue
      .then(() => this.reconcileNativeAds())
      .catch(() => {});
  }

  private async teardownNativeBanner(mod: AdMobPluginModule): Promise<void> {
    if (this.currentNativeBannerSlot) {
      this.handleNativeAdFailed(this.currentNativeBannerSlot);
    }
    if (this.currentNativeBannerUnitId !== null || this.currentNativeBannerSlot !== null) {
      this.currentNativeBannerSlot = null;
      this.currentNativeBannerUnitId = null;
      this.currentNativeBannerPosition = null;
      this.currentNativeBannerMargin = null;
      this.lastKnownBannerHeight = 0;
      await mod.AdMob.removeBanner().catch(() => {});
    }
  }

  private async teardownNativeFeed(mod: AdMobPluginModule): Promise<void> {
    if (!this.nativeFeedStarted) return;
    const extAdMob = mod.AdMob as ExtendedAdMobPlugin;
    const oldSessionId = this.nativeFeedSessionId;

    this.nativeFeedStarted = false;
    this.nativeFeedSessionId = '';
    this.nativeAdState = 'idle';
    this.lastNativePlacementSignature = '';
    this.handleNativeAdFailed('updates_native');

    if (oldSessionId) {
      await extAdMob
        .updateNativeAdPlacements?.({
          feedId: NATIVE_FEED_ID,
          sessionId: oldSessionId,
          sequence: ++this.nativePlacementSequence,
          placements: [
            {
              feedId: NATIVE_FEED_ID,
              slotKey: 'updates_native',
              generation: 1,
              visible: false,
            },
          ],
        })
        .catch(() => {});

      await extAdMob
        .removeNativeAd?.({
          feedId: NATIVE_FEED_ID,
          sessionId: oldSessionId,
          slotKey: 'updates_native',
        })
        .catch(() => {});

      await extAdMob
        .destroyNativeAdFeed?.({
          feedId: NATIVE_FEED_ID,
          sessionId: oldSessionId,
        })
        .catch(() => {});
    }
  }

  private async reconcileNativeAds(): Promise<void> {
    if (!this.isNative()) return;

    const ready = await this.initialize();
    if (!ready) return;

    const mod = await this.loadPlugin();
    if (!mod?.AdMob) return;

    const desiredSlot = this.activeSlotKey;
    const now = Date.now();

    // 1. Bersihkan format iklan yang sudah tidak aktif terlebih dahulu
    if (desiredSlot !== 'home_banner' && desiredSlot !== 'global_banner') {
      await this.teardownNativeBanner(mod);
    }
    if (desiredSlot !== 'updates_native') {
      await this.teardownNativeFeed(mod);
    }

    if (!desiredSlot) {
      return;
    }

    const cooldownUntil = this.failedCooldownUntil[desiredSlot] ?? 0;
    if (cooldownUntil > now) {
      return;
    }

    // 2. Tampilkan Banner (`home_banner` atau `global_banner`)
    if (desiredSlot === 'home_banner' || desiredSlot === 'global_banner') {
      const unitId = ADMOB_AD_UNITS[desiredSlot].adUnitId;
      const position =
        desiredSlot === 'home_banner'
          ? mod.BannerAdPosition.TOP_CENTER
          : mod.BannerAdPosition.BOTTOM_CENTER;
      const margin = this.bannerMargins[desiredSlot] ?? 0;

      // Plugin @capacitor-community/admob memiliki bug pada BannerExecutor.updateExistingAdView
      // yang tidak mengganti adUnitId jika mAdView lama masih terpasang. Hapus dulu jika berganti unit.
      if (
        this.currentNativeBannerUnitId !== null &&
        this.currentNativeBannerUnitId !== unitId
      ) {
        await this.teardownNativeBanner(mod);
      }

      if (
        this.currentNativeBannerUnitId === unitId &&
        this.currentNativeBannerPosition === position &&
        this.currentNativeBannerMargin === margin
      ) {
        return;
      }

      this.currentNativeBannerSlot = desiredSlot;
      this.currentNativeBannerUnitId = unitId;
      this.currentNativeBannerPosition = position;
      this.currentNativeBannerMargin = margin;

      const options: BannerAdOptions = {
        adId: unitId,
        adSize: mod.BannerAdSize.ADAPTIVE_BANNER,
        position,
        margin,
        isTesting: ADMOB_TEST_MODE,
      };

      try {
        await mod.AdMob.showBanner(options);
      } catch (err) {
        console.warn('[SMessaging AdMob] showBanner gagal:', {
          slotKey: desiredSlot,
          adUnitId: unitId,
          error: err,
        });
        this.currentNativeBannerUnitId = null;
        this.currentNativeBannerPosition = null;
        this.currentNativeBannerMargin = null;
        this.failedCooldownUntil[desiredSlot] =
          Date.now() + FAILED_RETRY_COOLDOWN_MS;
        this.handleNativeAdFailed(desiredSlot);
      }
      return;
    }

    // 3. Muat Native Advanced Ad pada Tab Pembaruan (`updates_native`)
    if (desiredSlot === 'updates_native') {
      const extAdMob = mod.AdMob as ExtendedAdMobPlugin;
      if (typeof extAdMob.startNativeAdFeed !== 'function' || typeof extAdMob.loadNativeAd !== 'function') {
        console.warn('[SMessaging AdMob] API Native Ad (@capacitor-community/admob) tidak tersedia di runtime ini.');
        return;
      }

      if (!this.nativeFeedStarted) {
        const sessionId = createNativeSessionId();
        try {
          await extAdMob.startNativeAdFeed({
            feedId: NATIVE_FEED_ID,
            sessionId,
          });
          this.nativeFeedStarted = true;
          this.nativeFeedSessionId = sessionId;
          this.nativeAdState = 'idle';
          this.lastNativePlacementSignature = '';
        } catch (err) {
          console.warn('[SMessaging AdMob] startNativeAdFeed gagal:', err);
          this.nativeFeedStarted = false;
          this.nativeFeedSessionId = '';
          this.failedCooldownUntil.updates_native =
            Date.now() + FAILED_RETRY_COOLDOWN_MS;
          return;
        }
      }

      if (this.activeSlotKey !== 'updates_native') {
        await this.teardownNativeFeed(mod);
        return;
      }

      if (this.nativeAdState === 'idle') {
        this.nativeAdState = 'loading';
        const activeSession = this.nativeFeedSessionId;
        try {
          await extAdMob.loadNativeAd({
            feedId: NATIVE_FEED_ID,
            sessionId: activeSession,
            slotKey: 'updates_native',
            adId: ADMOB_AD_UNITS.updates_native.adUnitId,
            template: (mod.NativeAdTemplate?.Medium ?? 'medium') as never,
            isTesting: ADMOB_TEST_MODE,
            style: NATIVE_CARD_STYLE,
          });
        } catch (err) {
          console.warn('[SMessaging AdMob] loadNativeAd gagal:', {
            adUnitId: ADMOB_AD_UNITS.updates_native.adUnitId,
            error: err,
          });
          if (this.nativeFeedSessionId === activeSession) {
            this.nativeAdState = 'failed';
            this.failedCooldownUntil.updates_native =
              Date.now() + FAILED_RETRY_COOLDOWN_MS;
            this.handleNativeAdFailed('updates_native');
          }
        }
      }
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
    this.nativeSyncQueue = this.nativeSyncQueue
      .then(async () => {
        const mod = await this.loadPlugin();
        if (!mod?.AdMob) return;
        await mod.AdMob.hideBanner();
      })
      .catch(() => {});
    return this.nativeSyncQueue;
  }

  async removeBanner(): Promise<void> {
    if (!this.isNative()) return;
    this.nativeSyncQueue = this.nativeSyncQueue
      .then(async () => {
        const mod = await this.loadPlugin();
        if (!mod?.AdMob) return;
        await this.teardownNativeBanner(mod);
      })
      .catch(() => {});
    return this.nativeSyncQueue;
  }
}

export const admobService = new AdMobService();
