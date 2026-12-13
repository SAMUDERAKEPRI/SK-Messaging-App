import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMOB_APP_ID,
  ADMOB_BANNER_UNIT_ID,
  ADMOB_NATIVE_UNIT_ID,
  ADMOB_TEST_MODE,
} from '../config/admobConfig';
import { admobService, shouldShowAdMobBanner } from './admobService';

test('admobConfig exposes official SMessaging AdMob IDs and production flag', () => {
  assert.equal(ADMOB_APP_ID, 'ca-app-pub-9612998119666642~9001485402');
  assert.equal(ADMOB_BANNER_UNIT_ID, 'ca-app-pub-9612998119666642/9592512347');
  assert.equal(ADMOB_NATIVE_UNIT_ID, 'ca-app-pub-9612998119666642/5844839020');
  assert.equal(ADMOB_TEST_MODE, false);
});

test('shouldShowAdMobBanner shows banner ONLY on Chat List and hides in settings/chat/calls/admin', () => {
  const base = {
    isAdminRoute: false,
    isAuthenticated: true,
    accountStatus: 'active',
    isMaintenanceBlocked: false,
    hasActiveCall: false,
    hasIncomingCall: false,
    settingsOpen: false,
    activeMainTab: 'chats',
    mobileView: 'list' as const,
    isDesktopViewport: false,
    hasActiveThreadOpen: false,
  };

  assert.equal(shouldShowAdMobBanner(base), true);
  assert.equal(shouldShowAdMobBanner({ ...base, settingsOpen: true, mobileView: 'chat' }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, settingsOpen: true, mobileView: 'list' }), false);

  assert.equal(shouldShowAdMobBanner({ ...base, mobileView: 'chat' }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, hasActiveCall: true }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, hasIncomingCall: true }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, settingsOpen: true, hasActiveCall: true }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, isAdminRoute: true }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, activeMainTab: 'contacts' }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, activeMainTab: 'calls' }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, accountStatus: 'pending' }), false);
  assert.equal(shouldShowAdMobBanner({ ...base, isDesktopViewport: true, hasActiveThreadOpen: true }), false);
});

test('admobService is safe no-op in non-native Node/browser environments', async () => {
  const initOk = await admobService.initialize();
  assert.equal(initOk, false);
  const shown = await admobService.showBottomBanner();
  assert.equal(shown, false);
  await admobService.hideBanner();
  await admobService.removeBanner();
});
