import { Capacitor } from '@capacitor/core';

export type HostExperience = 'portal' | 'app';

export const WEB_APP_HOSTNAMES = [
  'app.smessaging.web.id',
  'com-samuderakepri.web.app',
  'com-samuderakepri.firebaseapp.com',
] as const;

export const PORTAL_HOSTNAMES = [
  'smessaging.web.id',
  'www.smessaging.web.id',
  'smessaging-info.web.app',
  'smessaging-info.firebaseapp.com',
] as const;

export function normalizeHostname(rawHostname?: string | null): string {
  return (rawHostname ?? '').trim().toLowerCase().replace(/\.+$/, '');
}

export function isWebAppHostname(rawHostname?: string | null): boolean {
  const host = normalizeHostname(rawHostname);
  return (WEB_APP_HOSTNAMES as readonly string[]).includes(host);
}

export function isPortalHostname(rawHostname?: string | null): boolean {
  const host = normalizeHostname(rawHostname);
  return (PORTAL_HOSTNAMES as readonly string[]).includes(host);
}

export function resolveHostExperience(options: {
  hostname?: string | null;
  search?: string | null;
  isNativePlatform?: boolean;
}): HostExperience {
  if (options.isNativePlatform) {
    return 'app';
  }

  const host = normalizeHostname(options.hostname);
  if (isWebAppHostname(host)) {
    return 'app';
  }

  try {
    const params = new URLSearchParams(options.search ?? '');
    if (
      params.get('app') === '1' ||
      params.get('autostart') === '1' ||
      Boolean(params.get('threadId')) ||
      Boolean(params.get('callId')) ||
      Boolean(params.get('to')) ||
      Boolean(params.get('text')) ||
      params.get('source') === 'slive'
    ) {
      return 'app';
    }
  } catch {
    // Abaikan jika URLSearchParams tidak valid.
  }

  if (isPortalHostname(host)) {
    return 'portal';
  }

  return 'portal';
}

export function shouldBypassLandingForCurrentWindow(): boolean {
  let hostname = '';
  let search = '';
  try {
    if (typeof window !== 'undefined' && window.location) {
      hostname = window.location.hostname || '';
      search = window.location.search || '';
    }
  } catch {
    hostname = '';
    search = '';
  }

  return (
    resolveHostExperience({
      hostname,
      search,
      isNativePlatform: Capacitor.isNativePlatform(),
    }) === 'app'
  );
}

export function resolveCanonicalBrowserRedirectUrl(options: {
  hostname?: string | null;
  pathname?: string | null;
  search?: string | null;
  hash?: string | null;
  isNativePlatform?: boolean;
}): string | null {
  if (options.isNativePlatform) {
    return null;
  }

  const host = normalizeHostname(options.hostname);
  const targetPath = `${options.pathname ?? ''}${options.search ?? ''}${options.hash ?? ''}`;

  if (host === 'smessaging-info.web.app' || host === 'smessaging-info.firebaseapp.com') {
    return `https://smessaging.web.id${targetPath}`;
  }
  if (host === 'com-samuderakepri.web.app' || host === 'com-samuderakepri.firebaseapp.com') {
    return `https://app.smessaging.web.id${targetPath}`;
  }

  return null;
}

export function isAdminOperatorPathname(pathname?: string | null): boolean {
  const clean = (pathname ?? '').trim().toLowerCase().replace(/\/+$/, '');
  return clean === '/admin' || clean.startsWith('/admin/');
}

export function isAdminOperatorWindow(): boolean {
  try {
    if (Capacitor.isNativePlatform()) {
      return false;
    }
    if (typeof window !== 'undefined' && window.location) {
      return isAdminOperatorPathname(window.location.pathname);
    }
  } catch {
    // Abaikan jika window/Capacitor tidak tersedia.
  }
  return false;
}
