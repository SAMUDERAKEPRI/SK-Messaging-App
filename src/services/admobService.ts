import { Capacitor } from '@capacitor/core';
import {
  ADMOB_BANNER_UNIT_ID,
  ADMOB_TEST_MODE,
} from '../config/admobConfig';

export interface AdMobBannerVisibilityContext {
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
}

export function shouldShowAdMobBanner(
  ctx: AdMobBannerVisibilityContext
): boolean {
  if (ctx.isAdminRoute) return false;
  if (!ctx.isAuthenticated || ctx.accountStatus !== 'active') return false;
  if (ctx.isMaintenanceBlocked) return false;
  if (ctx.hasActiveCall || ctx.hasIncomingCall) return false;

  if (ctx.settingsOpen) {
    return false;
  }

  if (ctx.activeMainTab !== 'chats') {
    return false;
  }

  if (!ctx.isDesktopViewport) {
    return ctx.mobileView === 'list';
  }

  return !ctx.hasActiveThreadOpen;
}

type AdMobPluginModule = typeof import('@capacitor-community/admob');

class AdMobService {
  private initialized = false;
  private initPromise: Promise<boolean> | null = null;
  private bannerCreated = false;
  private bannerVisible = false;
  private pluginMod: AdMobPluginModule | null = null;

  private isNative(): boolean {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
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

  async showBottomBanner(): Promise<boolean> {
    if (!this.isNative()) return false;
    if (this.bannerVisible) return true;

    try {
      const ok = await this.initialize();
      if (!ok) return false;

      const mod = await this.loadPlugin();
      if (!mod?.AdMob) return false;

      if (this.bannerCreated) {
        try {
          await mod.AdMob.resumeBanner();
          this.bannerVisible = true;
          return true;
        } catch {
          // Lanjutkan dengan showBanner baru bila banner sebelumnya belum aktif.
        }
      }

      await mod.AdMob.showBanner({
        adId: ADMOB_BANNER_UNIT_ID,
        adSize: mod.BannerAdSize.ADAPTIVE_BANNER,
        position: mod.BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: ADMOB_TEST_MODE,
      });
      this.bannerCreated = true;
      this.bannerVisible = true;
      return true;
    } catch {
      return false;
    }
  }

  async hideBanner(): Promise<void> {
    if (!this.isNative()) return;
    if (!this.bannerCreated && !this.bannerVisible) return;

    try {
      const mod = await this.loadPlugin();
      if (!mod?.AdMob) return;
      await mod.AdMob.hideBanner();
    } catch {
      // Abaikan error non-kritis saat menyembunyikan banner.
    } finally {
      this.bannerVisible = false;
    }
  }

  async removeBanner(): Promise<void> {
    if (!this.isNative()) return;
    if (!this.bannerCreated) return;

    try {
      const mod = await this.loadPlugin();
      if (!mod?.AdMob) return;
      await mod.AdMob.removeBanner();
    } catch {
      // Abaikan error non-kritis saat menghapus banner.
    } finally {
      this.bannerCreated = false;
      this.bannerVisible = false;
    }
  }
}

export const admobService = new AdMobService();
