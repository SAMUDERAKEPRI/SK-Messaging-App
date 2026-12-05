import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPortalHostname,
  isWebAppHostname,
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
});
