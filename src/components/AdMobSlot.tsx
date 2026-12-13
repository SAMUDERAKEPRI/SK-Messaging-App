import { Capacitor } from '@capacitor/core';
import { ExternalLink, Megaphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ADMOB_AD_UNITS, type AdMobSlotKey } from '../config/admobConfig';
import { useLanguage } from '../i18n/LanguageContext';
import {
  admobService,
  type AdMobActivePage,
  type AdMobNativeRect,
  type AdMobSlotRuntimeState,
} from '../services/admobService';

interface AdMobSlotProps {
  slotKey: AdMobSlotKey;
  page: AdMobActivePage;
  eligible: boolean;
  compact?: boolean;
  className?: string;
}

function intersectNativeRects(
  a: AdMobNativeRect,
  b: AdMobNativeRect
): AdMobNativeRect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const maxX = Math.min(a.x + a.width, b.x + b.width);
  const maxY = Math.min(a.y + a.height, b.y + b.height);
  return {
    x,
    y,
    width: Math.max(0, maxX - x),
    height: Math.max(0, maxY - y),
  };
}

function findScrollClippingAncestors(element: HTMLElement): HTMLElement[] {
  const ancestors: HTMLElement[] = [];
  let current = element.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    const clips = [style.overflow, style.overflowX, style.overflowY].some((v) =>
      ['auto', 'scroll', 'hidden', 'clip'].includes(v)
    );
    if (clips) {
      ancestors.push(current);
    }
    current = current.parentElement;
  }
  return ancestors;
}

function measureNativeSlotPlacement(
  element: HTMLElement
): { rect: AdMobNativeRect; clipRect: AdMobNativeRect } | null {
  if (!element.isConnected) return null;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return null;

  const domRect = element.getBoundingClientRect();
  if (domRect.width <= 0 || domRect.height <= 0) return null;

  const rect: AdMobNativeRect = {
    x: domRect.left,
    y: domRect.top,
    width: domRect.width,
    height: domRect.height,
  };

  let clipRect: AdMobNativeRect = {
    x: window.visualViewport?.offsetLeft ?? 0,
    y: window.visualViewport?.offsetTop ?? 0,
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  };

  for (const ancestor of findScrollClippingAncestors(element)) {
    const r = ancestor.getBoundingClientRect();
    clipRect = intersectNativeRects(clipRect, {
      x: r.left,
      y: r.top,
      width: r.width,
      height: r.height,
    });
  }

  clipRect = intersectNativeRects(rect, clipRect);
  if (clipRect.width <= 0 || clipRect.height <= 0) {
    return null;
  }

  return { rect, clipRect };
}

export function AdMobSlot({
  slotKey,
  page,
  eligible,
  compact = false,
  className = '',
}: AdMobSlotProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [slotState, setSlotState] = useState<AdMobSlotRuntimeState>(() =>
    admobService.getSlotState(slotKey)
  );
  const isNativePlatform = (() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    return admobService.subscribeSlotState(slotKey, setSlotState);
  }, [slotKey]);

  const isVisible = eligible && slotState.eligible && slotState.loaded;
  const unitDef = ADMOB_AD_UNITS[slotKey];

  // Sinkronkan margin native untuk banner atas (home_banner) dan banner bawah (global_banner)
  useEffect(() => {
    if (!eligible || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    if (slotKey !== 'home_banner' && slotKey !== 'global_banner') {
      return;
    }

    const measureBannerMargin = () => {
      if (slotKey === 'home_banner') {
        const headerEl = document.querySelector<HTMLElement>(
          '[data-chat-header="true"]'
        );
        const margin = headerEl
          ? Math.max(0, Math.round(headerEl.getBoundingClientRect().bottom))
          : 0;
        admobService.reportBannerMargin('home_banner', margin);
        return;
      }

      if (page === 'settings') {
        admobService.reportBannerMargin('global_banner', 0);
        return;
      }

      const navEl = document.querySelector<HTMLElement>(
        '[data-bottom-tab-bar="true"]'
      );
      if (navEl) {
        const navRect = navEl.getBoundingClientRect();
        const bottomOffset = Math.max(
          0,
          Math.round(window.innerHeight - navRect.top)
        );
        admobService.reportBannerMargin('global_banner', bottomOffset);
      } else {
        admobService.reportBannerMargin('global_banner', 0);
      }
    };

    measureBannerMargin();
    const rafId = window.requestAnimationFrame(measureBannerMargin);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(measureBannerMargin);
      const anchor =
        slotKey === 'home_banner'
          ? document.querySelector('[data-chat-header="true"]')
          : page === 'settings'
            ? null
            : document.querySelector('[data-bottom-tab-bar="true"]');
      if (anchor) {
        resizeObserver.observe(anchor);
      }
    }

    window.addEventListener('resize', measureBannerMargin, { passive: true });
    window.visualViewport?.addEventListener('resize', measureBannerMargin, {
      passive: true,
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', measureBannerMargin);
      window.visualViewport?.removeEventListener('resize', measureBannerMargin);
    };
  }, [eligible, isVisible, page, slotKey]);

  // Laporkan geometri DOM ke bridge web / Native Ad overlay Android
  useEffect(() => {
    const el = containerRef.current;
    if (!eligible || !el || typeof window === 'undefined') {
      admobService.reportSlotBounds(slotKey, page, null);
      if (slotKey === 'updates_native') {
        admobService.reportNativePlacement('updates_native', null, false);
      }
      return;
    }

    const sendBounds = (allowDirect = false) => {
      const rect = el.getBoundingClientRect();
      admobService.reportSlotBounds(slotKey, page, {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });

      if (slotKey === 'updates_native') {
        if (!isVisible) {
          admobService.reportNativePlacement('updates_native', null, false);
          return;
        }
        const nativeBounds = measureNativeSlotPlacement(el);
        admobService.reportNativePlacement(
          'updates_native',
          nativeBounds,
          allowDirect
        );
      }
    };

    sendBounds(false);
    const rafId = window.requestAnimationFrame(() => sendBounds(false));

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => sendBounds(false));
      resizeObserver.observe(el);
    }

    const scrollAncestors =
      slotKey === 'updates_native' ? findScrollClippingAncestors(el) : [];
    const onScrollMotion = () => sendBounds(true);

    for (const ancestor of scrollAncestors) {
      ancestor.addEventListener('scroll', onScrollMotion, { passive: true });
    }
    const onWindowResize = () => sendBounds(false);
    window.addEventListener('resize', onWindowResize, { passive: true });
    window.visualViewport?.addEventListener('resize', onWindowResize, {
      passive: true,
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      for (const ancestor of scrollAncestors) {
        ancestor.removeEventListener('scroll', onScrollMotion);
      }
      window.removeEventListener('resize', onWindowResize);
      window.visualViewport?.removeEventListener('resize', onWindowResize);
      admobService.reportSlotBounds(slotKey, page, null);
      if (slotKey === 'updates_native') {
        admobService.reportNativePlacement('updates_native', null, false);
      }
    };
  }, [eligible, isVisible, page, slotKey]);

  if (!isVisible) {
    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        data-admob-slot={slotKey}
        data-admob-unit-id={unitDef.adUnitId}
        data-admob-unit-name={unitDef.unitName}
        data-admob-page={page}
        data-admob-state="hidden"
        style={{ display: 'none', height: 0 }}
        className="m-0 hidden h-0 w-0 overflow-hidden border-0 p-0"
      />
    );
  }

  const payload = slotState.payload;
  const headline = payload?.headline?.trim() || '';
  const body = payload?.body?.trim() || '';
  const advertiser = payload?.advertiser?.trim() || t.admob.sponsoredLabel;
  const ctaLabel = payload?.ctaLabel?.trim() || t.admob.defaultCta;
  const reservedHeight = Math.max(
    compact ? 32 : slotKey === 'updates_native' ? 320 : 50,
    slotState.height
  );

  // Di APK Android native, Google Mobile Ads SDK merender view native/AdView langsung
  // pada koordinat dock ini — sediakan ruang transparan dengan tinggi presisi tanpa kotak abu-abu.
  if (isNativePlatform) {
    if (slotKey === 'updates_native') {
      return (
        <div
          ref={containerRef}
          data-admob-slot={slotKey}
          data-admob-unit-id={unitDef.adUnitId}
          data-admob-unit-name={unitDef.unitName}
          data-admob-page={page}
          data-admob-state="loaded"
          aria-label={t.admob.sponsoredLabel}
          style={{
            height: `${reservedHeight}px`,
            minHeight: `${reservedHeight}px`,
          }}
          className={`w-full min-w-[144px] shrink-0 overflow-hidden rounded-2xl ${className}`}
        />
      );
    }

    return (
      <div
        ref={containerRef}
        data-admob-slot={slotKey}
        data-admob-unit-id={unitDef.adUnitId}
        data-admob-unit-name={unitDef.unitName}
        data-admob-page={page}
        data-admob-state="loaded"
        aria-label={t.admob.sponsoredLabel}
        style={{
          height: `${reservedHeight}px`,
          minHeight: `${reservedHeight}px`,
        }}
        className={`w-full shrink-0 overflow-hidden ${className}`}
      />
    );
  }

  if (compact) {
    return (
      <div
        ref={containerRef}
        data-admob-slot={slotKey}
        data-admob-unit-id={unitDef.adUnitId}
        data-admob-unit-name={unitDef.unitName}
        data-admob-page={page}
        data-admob-state="loaded"
        style={{ minHeight: `${Math.min(44, reservedHeight)}px` }}
        className={`flex min-w-0 max-w-[168px] shrink items-center justify-end overflow-hidden sm:max-w-[220px] ${className}`}
      >
        {headline ? (
          <button
            type="button"
            onClick={() => admobService.notifySlotClicked(slotKey)}
            aria-label={t.admob.openAdAria(headline)}
            className="inline-flex min-h-[32px] w-full items-center gap-1.5 rounded-full border border-sky-200/90 bg-gradient-to-r from-[#F4FAFF] to-[#E0F2FE]/80 px-2.5 py-1 text-left transition-colors hover:border-[#00B4F0]"
          >
            <span className="inline-flex shrink-0 items-center rounded-md bg-white px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#0369A1] ring-1 ring-sky-200/80">
              {t.admob.adBadge}
            </span>
            <span className="truncate text-[11px] font-semibold text-[#0A2540]">
              {headline}
            </span>
          </button>
        ) : (
          <div className="w-full" style={{ height: `${Math.min(44, reservedHeight)}px` }} />
        )}
      </div>
    );
  }

  if (slotKey === 'updates_native') {
    return (
      <aside
        ref={containerRef}
        data-admob-slot={slotKey}
        data-admob-unit-id={unitDef.adUnitId}
        data-admob-unit-name={unitDef.unitName}
        data-admob-page={page}
        data-admob-state="loaded"
        aria-label={t.admob.sponsoredLabel}
        style={{ minHeight: `${reservedHeight}px` }}
        className={`overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-br from-[#F4FAFF] via-white to-[#ECFEFF]/70 p-3.5 shadow-2xs ${className}`}
      >
        {headline ? (
          <div className="flex items-start gap-3">
            {payload?.iconUrl ? (
              <img
                src={payload.iconUrl}
                alt=""
                className="h-11 w-11 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0077B6] to-[#005F99] text-white shadow-xs">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#0369A1]">
                  {t.admob.adBadge}
                </span>
                <span className="truncate text-[10px] font-semibold text-slate-600">
                  {advertiser}
                </span>
              </div>

              <p className="mt-1.5 truncate text-xs font-bold text-[#0A2540]">
                {headline}
              </p>
              {body && (
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#475569]">
                  {body}
                </p>
              )}

              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => admobService.notifySlotClicked(slotKey)}
                  aria-label={t.admob.openAdAria(headline)}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-sky-50"
                >
                  <span>{ctaLabel}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full" style={{ height: `${reservedHeight}px` }} />
        )}
      </aside>
    );
  }

  return (
    <aside
      ref={containerRef}
      data-admob-slot={slotKey}
      data-admob-unit-id={unitDef.adUnitId}
      data-admob-unit-name={unitDef.unitName}
      data-admob-page={page}
      data-admob-state="loaded"
      aria-label={t.admob.sponsoredLabel}
      style={{ minHeight: `${reservedHeight}px` }}
      className={`overflow-hidden rounded-2xl border border-sky-200/80 bg-[#F4FAFF]/90 px-3 py-2 ${className}`}
    >
      {headline ? (
        <button
          type="button"
          onClick={() => admobService.notifySlotClicked(slotKey)}
          aria-label={t.admob.openAdAria(headline)}
          className="flex w-full items-center justify-between gap-2.5 text-left"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="inline-flex shrink-0 items-center rounded-md border border-sky-200 bg-white px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#0369A1]">
              {t.admob.adBadge}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#0A2540]">
                {headline}
              </p>
              {body && (
                <p className="truncate text-[11px] text-[#52667A]">{body}</p>
              )}
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0369A1]">
            {ctaLabel}
          </span>
        </button>
      ) : (
        <div className="w-full" style={{ height: `${reservedHeight}px` }} />
      )}
    </aside>
  );
}
