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
      Boolean(params.get('callId'))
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
