/**
 * Switch pengujian AdMob sementara untuk verifikasi APK:
 * Ubah ke `true` saat ingin memastikan slot banner & native tampil memakai Google Test Ads,
 * lalu kembalikan ke `false` sebelum rilis produksi Play Store.
 */
export const USE_TEST_ADS = false;

export const ADMOB_TEST_BANNER_UNIT_ID = 'ca-app-pub-3940256099942544/6300978111';
export const ADMOB_TEST_NATIVE_UNIT_ID = 'ca-app-pub-3940256099942544/2247696110';

export const ADMOB_APP_ID = 'ca-app-pub-9612998119666642~9001485402';

export const ADMOB_BANNER_UNIT_ID = USE_TEST_ADS
  ? ADMOB_TEST_BANNER_UNIT_ID
  : 'ca-app-pub-9612998119666642/9592512347';
export const ADMOB_HOME_BANNER_UNIT_ID = ADMOB_BANNER_UNIT_ID;
export const ADMOB_BANNER_UNIT_NAME = 'SMessaging_Home_Banner';
export const ADMOB_HOME_BANNER_UNIT_NAME = ADMOB_BANNER_UNIT_NAME;

export const ADMOB_NATIVE_UNIT_ID = USE_TEST_ADS
  ? ADMOB_TEST_NATIVE_UNIT_ID
  : 'ca-app-pub-9612998119666642/5844839020';
export const ADMOB_UPDATES_NATIVE_UNIT_ID = ADMOB_NATIVE_UNIT_ID;
export const ADMOB_NATIVE_UNIT_NAME = 'SMessaging_ChatList_Native';
export const ADMOB_UPDATES_NATIVE_UNIT_NAME = ADMOB_NATIVE_UNIT_NAME;

export const ADMOB_GLOBAL_BANNER_UNIT_ID = USE_TEST_ADS
  ? ADMOB_TEST_BANNER_UNIT_ID
  : 'ca-app-pub-9612998119666642/7710618293';
export const ADMOB_GLOBAL_BANNER_UNIT_NAME = 'SMessaging Banner Global';

export type AdMobSlotKey = 'home_banner' | 'updates_native' | 'global_banner';

export interface AdMobUnitDefinition {
  slotKey: AdMobSlotKey;
  adUnitId: string;
  unitName: string;
  format: 'banner' | 'native';
}

export const ADMOB_AD_UNITS: Record<AdMobSlotKey, AdMobUnitDefinition> = {
  home_banner: {
    slotKey: 'home_banner',
    adUnitId: ADMOB_HOME_BANNER_UNIT_ID,
    unitName: ADMOB_HOME_BANNER_UNIT_NAME,
    format: 'banner',
  },
  updates_native: {
    slotKey: 'updates_native',
    adUnitId: ADMOB_UPDATES_NATIVE_UNIT_ID,
    unitName: ADMOB_UPDATES_NATIVE_UNIT_NAME,
    format: 'native',
  },
  global_banner: {
    slotKey: 'global_banner',
    adUnitId: ADMOB_GLOBAL_BANNER_UNIT_ID,
    unitName: ADMOB_GLOBAL_BANNER_UNIT_NAME,
    format: 'banner',
  },
};

/**
 * Alias kompatibilitas untuk status mode uji AdMob aktif.
 */
export const ADMOB_TEST_MODE = USE_TEST_ADS;
