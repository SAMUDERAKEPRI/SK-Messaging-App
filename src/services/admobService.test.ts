import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMOB_AD_UNITS,
  ADMOB_APP_ID,
  ADMOB_BANNER_UNIT_ID,
  ADMOB_GLOBAL_BANNER_UNIT_ID,
  ADMOB_NATIVE_UNIT_ID,
  ADMOB_TEST_MODE,
  USE_TEST_ADS,
} from '../config/admobConfig';
import {
  admobService,
  getActiveAdMobSlotKey,
  resolveAdMobActivePage,
  shouldShowAdMobBanner,
  shouldShowGlobalBanner,
  shouldShowHomeBanner,
  shouldShowUpdatesNativeAd,
} from './admobService';

const BASE_CONTEXT = {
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
  isKeyboardOpen: false,
};

test('admobConfig exposes all 3 official SMessaging AdMob IDs and production flag', () => {
  assert.equal(ADMOB_APP_ID, 'ca-app-pub-9612998119666642~9001485402');
  assert.equal(ADMOB_BANNER_UNIT_ID, 'ca-app-pub-9612998119666642/9592512347');
  assert.equal(ADMOB_NATIVE_UNIT_ID, 'ca-app-pub-9612998119666642/5844839020');
  assert.equal(
    ADMOB_GLOBAL_BANNER_UNIT_ID,
    'ca-app-pub-9612998119666642/7710618293'
  );
  assert.equal(ADMOB_AD_UNITS.home_banner.unitName, 'SMessaging_Home_Banner');
  assert.equal(
    ADMOB_AD_UNITS.updates_native.unitName,
    'SMessaging_ChatList_Native'
  );
  assert.equal(
    ADMOB_AD_UNITS.global_banner.unitName,
    'SMessaging Banner Global'
  );
  assert.equal(USE_TEST_ADS, false);
  assert.equal(ADMOB_TEST_MODE, false);
});

test('shouldShowHomeBanner shows banner ONLY on Chat List and hides in settings/chat/calls/keyboard/admin', () => {
  assert.equal(shouldShowHomeBanner(BASE_CONTEXT), true);
  assert.equal(shouldShowAdMobBanner(BASE_CONTEXT), true);

  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, settingsOpen: true, mobileView: 'chat' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, settingsOpen: true, mobileView: 'list' }),
    false
  );
  assert.equal(shouldShowHomeBanner({ ...BASE_CONTEXT, mobileView: 'chat' }), false);
  assert.equal(shouldShowHomeBanner({ ...BASE_CONTEXT, isKeyboardOpen: true }), false);
  assert.equal(shouldShowHomeBanner({ ...BASE_CONTEXT, hasActiveCall: true }), false);
  assert.equal(shouldShowHomeBanner({ ...BASE_CONTEXT, hasIncomingCall: true }), false);
  assert.equal(shouldShowHomeBanner({ ...BASE_CONTEXT, isAdminRoute: true }), false);
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, activeMainTab: 'contacts' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, activeMainTab: 'calls' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, activeMainTab: 'status' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, activeMainTab: 'features' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({ ...BASE_CONTEXT, accountStatus: 'pending' }),
    false
  );
  assert.equal(
    shouldShowHomeBanner({
      ...BASE_CONTEXT,
      isDesktopViewport: true,
      hasActiveThreadOpen: true,
    }),
    false
  );
});

test('shouldShowUpdatesNativeAd shows native ad ONLY on Pembaruan/Updates tab', () => {
  assert.equal(
    shouldShowUpdatesNativeAd({ ...BASE_CONTEXT, activeMainTab: 'status' }),
    true
  );
  assert.equal(
    shouldShowUpdatesNativeAd({ ...BASE_CONTEXT, activeMainTab: 'chats' }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({ ...BASE_CONTEXT, activeMainTab: 'contacts' }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({ ...BASE_CONTEXT, activeMainTab: 'calls' }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({ ...BASE_CONTEXT, activeMainTab: 'features' }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({
      ...BASE_CONTEXT,
      activeMainTab: 'status',
      settingsOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({
      ...BASE_CONTEXT,
      activeMainTab: 'status',
      mobileView: 'chat',
    }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({
      ...BASE_CONTEXT,
      activeMainTab: 'status',
      isKeyboardOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowUpdatesNativeAd({
      ...BASE_CONTEXT,
      activeMainTab: 'status',
      hasActiveCall: true,
    }),
    false
  );
});

test('shouldShowGlobalBanner shows ONLY on Contacts, Calls, Features, and Profile & Settings', () => {
  assert.equal(
    shouldShowGlobalBanner({ ...BASE_CONTEXT, activeMainTab: 'contacts' }),
    true
  );
  assert.equal(
    shouldShowGlobalBanner({ ...BASE_CONTEXT, activeMainTab: 'calls' }),
    true
  );
  assert.equal(
    shouldShowGlobalBanner({ ...BASE_CONTEXT, activeMainTab: 'features' }),
    true
  );
  assert.equal(
    shouldShowGlobalBanner({
      ...BASE_CONTEXT,
      activeMainTab: 'chats',
      settingsOpen: true,
    }),
    true
  );

  // Never on Chat list, Updates, Chat Room, Keyboard open, or Calls/Admin
  assert.equal(
    shouldShowGlobalBanner({ ...BASE_CONTEXT, activeMainTab: 'chats' }),
    false
  );
  assert.equal(
    shouldShowGlobalBanner({ ...BASE_CONTEXT, activeMainTab: 'status' }),
    false
  );
  assert.equal(
    shouldShowGlobalBanner({
      ...BASE_CONTEXT,
      activeMainTab: 'contacts',
      mobileView: 'chat',
    }),
    false
  );
  assert.equal(
    shouldShowGlobalBanner({
      ...BASE_CONTEXT,
      activeMainTab: 'contacts',
      isKeyboardOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowGlobalBanner({
      ...BASE_CONTEXT,
      activeMainTab: 'calls',
      hasActiveCall: true,
    }),
    false
  );
  assert.equal(
    shouldShowGlobalBanner({
      ...BASE_CONTEXT,
      activeMainTab: 'features',
      isAdminRoute: true,
    }),
    false
  );

  assert.equal(resolveAdMobActivePage({ ...BASE_CONTEXT, activeMainTab: 'status' }), 'updates');
  assert.equal(getActiveAdMobSlotKey({ ...BASE_CONTEXT, activeMainTab: 'chats' }), 'home_banner');
  assert.equal(getActiveAdMobSlotKey({ ...BASE_CONTEXT, activeMainTab: 'status' }), 'updates_native');
  assert.equal(getActiveAdMobSlotKey({ ...BASE_CONTEXT, activeMainTab: 'contacts' }), 'global_banner');
  assert.equal(getActiveAdMobSlotKey({ ...BASE_CONTEXT, mobileView: 'chat' }), null);
  assert.equal(
    getActiveAdMobSlotKey({ ...BASE_CONTEXT, hasBlockingModal: true }),
    null
  );
  assert.equal(
    resolveAdMobActivePage({
      ...BASE_CONTEXT,
      activeMainTab: 'status',
      hasBlockingModal: true,
    }),
    'hidden'
  );
});

test('admobService slots default to hidden/zero height until loaded and reset on fail/close', () => {
  const initialHome = admobService.getSlotState('home_banner');
  const initialUpdates = admobService.getSlotState('updates_native');
  const initialGlobal = admobService.getSlotState('global_banner');

  assert.equal(initialHome.loaded, false);
  assert.equal(initialHome.height, 0);
  assert.equal(initialUpdates.loaded, false);
  assert.equal(initialUpdates.height, 0);
  assert.equal(initialGlobal.loaded, false);
  assert.equal(initialGlobal.height, 0);

  admobService.syncPlacementState({ ...BASE_CONTEXT, activeMainTab: 'status' });
  assert.equal(admobService.getSlotState('updates_native').eligible, true);
  assert.equal(admobService.getSlotState('home_banner').eligible, false);
  assert.equal(admobService.getSlotState('global_banner').eligible, false);

  // Overlay suppression hides active slot cleanly and restores on release
  admobService.setOverlaySuppression('status_overlay', true);
  assert.equal(admobService.getSlotState('updates_native').eligible, false);
  admobService.setOverlaySuppression('status_overlay', false);
  assert.equal(admobService.getSlotState('updates_native').eligible, true);

  admobService.handleNativeAdLoaded({
    slotKey: 'updates_native',
    headline: 'Test Ad',
    height: 320,
  });
  const loadedUpdates = admobService.getSlotState('updates_native');
  assert.equal(loadedUpdates.loaded, true);
  assert.equal(loadedUpdates.height, 320);

  admobService.handleNativeAdFailed('updates_native');
  const failedUpdates = admobService.getSlotState('updates_native');
  assert.equal(failedUpdates.loaded, false);
  assert.equal(failedUpdates.height, 0);

  admobService.handleNativeAdLoaded({ slotKey: 'global_banner', height: 50 });
  assert.equal(admobService.getSlotState('global_banner').loaded, true);
  admobService.handleNativeAdClosed('global_banner');
  assert.equal(admobService.getSlotState('global_banner').loaded, false);
  assert.equal(admobService.getSlotState('global_banner').height, 0);
});

test('admobService is safe no-op in non-native Node/browser environments', async () => {
  const initOk = await admobService.initialize();
  assert.equal(initOk, false);
  const shown = await admobService.showBottomBanner();
  assert.equal(shown, false);
  admobService.reportBannerMargin('home_banner', 64);
  admobService.reportBannerMargin('global_banner', 60);
  admobService.reportNativePlacement('updates_native', {
    rect: { x: 16, y: 200, width: 328, height: 320 },
    clipRect: { x: 16, y: 200, width: 328, height: 320 },
  });
  await admobService.hideBanner();
  await admobService.removeBanner();
});
