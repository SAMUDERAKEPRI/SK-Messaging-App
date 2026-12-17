import test from 'node:test';
import assert from 'node:assert/strict';
import { getTranslation } from '../i18n/translations';
import { resolveSponsorDisplay, sanitizeSponsorUrl } from './sponsorConfig';

test('sanitizeSponsorUrl hanya menerima skema http:// atau https:// yang valid', () => {
  assert.equal(sanitizeSponsorUrl('https://samuderakepri.co.id/promo'), 'https://samuderakepri.co.id/promo');
  assert.equal(sanitizeSponsorUrl('  http://example.com  '), 'http://example.com');
  assert.equal(sanitizeSponsorUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSponsorUrl('data:text/html,hi'), '');
  assert.equal(sanitizeSponsorUrl('   '), '');
});

test('resolveSponsorDisplay memakai data custom admin saat sponsor aktif dan terisi', () => {
  const t = getTranslation('id');
  const resolved = resolveSponsorDisplay(
    {
      enabled: true,
      pillLabel: 'Promo Mitra',
      title: 'Samudera Cloud 50% Off',
      description: 'Nikmati promo layanan bisnis maritim Kepri.',
      ctaLabel: 'Kunjungi Mitra',
      ctaUrl: 'https://samuderakepri.co.id',
    },
    t
  );

  assert.deepEqual(resolved, {
    enabled: true,
    pillLabel: 'Promo Mitra',
    title: 'Samudera Cloud 50% Off',
    description: 'Nikmati promo layanan bisnis maritim Kepri.',
    ctaLabel: 'Kunjungi Mitra',
    ctaUrl: 'https://samuderakepri.co.id',
  });
});

test('resolveSponsorDisplay memakai fallback i18n jika field kosong dan menghormati enabled: false', () => {
  const t = getTranslation('en');
  const resolvedDisabled = resolveSponsorDisplay(
    {
      enabled: false,
      pillLabel: '   ',
      title: '',
      description: '',
      ctaLabel: '',
      ctaUrl: '',
    },
    t
  );

  assert.equal(resolvedDisabled.enabled, false);
  assert.equal(resolvedDisabled.pillLabel, t.chats.sponsorPillLabel);
  assert.equal(resolvedDisabled.title, t.sponsor.title);
  assert.equal(resolvedDisabled.description, t.sponsor.description);
  assert.equal(resolvedDisabled.ctaLabel, t.sponsor.infoButton);
  assert.equal(resolvedDisabled.ctaUrl, '');
});
