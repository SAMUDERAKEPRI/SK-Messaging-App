import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPortalHostname,
  isWebAppHostname,
  resolveCanonicalBrowserRedirectUrl,
  resolveHostExperience,
} from './hostRouting';

test('smessaging.web.id dan app.smessaging.web.id terpisah mandiri tanpa redirect silang', () => {
  assert.equal(isPortalHostname('smessaging.web.id'), true);
  assert.equal(isPortalHostname('www.smessaging.web.id'), true);
  assert.equal(isPortalHostname('app.smessaging.web.id'), false);

  assert.equal(isWebAppHostname('app.smessaging.web.id'), true);
  assert.equal(isWebAppHostname('com-samuderakepri.web.app'), true);
  assert.equal(isWebAppHostname('smessaging.web.id'), false);

  // Portal utama tetap melayani halaman resmi smessaging.web.id
  assert.equal(
    resolveHostExperience({ hostname: 'smessaging.web.id', search: '' }),
    'portal'
  );

  // Subdomain app langsung melayani Web App meski tanpa query ?app=1
  assert.equal(
    resolveHostExperience({ hostname: 'app.smessaging.web.id', search: '' }),
    'app'
  );

  // Aplikasi Android Capacitor selalu masuk ke mode app
  assert.equal(
    resolveHostExperience({
      hostname: 'smessaging.web.id',
      search: '',
      isNativePlatform: true,
    }),
    'app'
  );

  // Deep-link dari SLive langsung masuk ke mode app
  assert.equal(
    resolveHostExperience({
      hostname: 'smessaging.web.id',
      search: '?to=toko_batam&text=Halo&source=slive',
    }),
    'app'
  );
});

test('APK Android native tidak dialihkan ke browser eksternal saat membuka com-samuderakepri.web.app', () => {
  assert.equal(
    resolveCanonicalBrowserRedirectUrl({
      hostname: 'com-samuderakepri.web.app',
      pathname: '/',
      search: '?threadId=abc',
      hash: '',
      isNativePlatform: true,
    }),
    null
  );

  assert.equal(
    resolveCanonicalBrowserRedirectUrl({
      hostname: 'com-samuderakepri.web.app',
      pathname: '/',
      search: '?threadId=abc',
      hash: '',
      isNativePlatform: false,
    }),
    'https://app.smessaging.web.id/?threadId=abc'
  );

  assert.equal(
    resolveCanonicalBrowserRedirectUrl({
      hostname: 'smessaging-info.web.app',
      pathname: '/',
      search: '',
      hash: '#fitur',
      isNativePlatform: false,
    }),
    'https://smessaging.web.id/#fitur'
  );

  assert.equal(
    resolveCanonicalBrowserRedirectUrl({
      hostname: 'smessaging.web.id',
      pathname: '/',
      search: '',
      hash: '',
      isNativePlatform: false,
    }),
    null
  );

  assert.equal(
    resolveCanonicalBrowserRedirectUrl({
      hostname: 'app.smessaging.web.id',
      pathname: '/',
      search: '',
      hash: '',
      isNativePlatform: false,
    }),
    null
  );
});

import { isAdminOperatorPathname } from './hostRouting';

test('rute /admin terdeteksi khusus untuk dashboard operator web', () => {
  assert.equal(isAdminOperatorPathname('/admin'), true);
  assert.equal(isAdminOperatorPathname('/admin/'), true);
  assert.equal(isAdminOperatorPathname('/admin/users'), true);
  assert.equal(isAdminOperatorPathname('/'), false);
  assert.equal(isAdminOperatorPathname('/chat'), false);
  assert.equal(isAdminOperatorPathname('/admin-fake'), false);
});
