import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deduplicateNormalizedPhones,
  isSamePhoneNumber,
  isValidNormalizedPhone,
  looksLikePhoneQuery,
  matchesPhoneSearch,
  normalizePhoneNumber,
} from './phoneUtils';

test('normalizePhoneNumber menyeragamkan format nomor Indonesia dan internasional', () => {
  assert.equal(normalizePhoneNumber('0812-3456-7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('(0812) 3456 7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('6281234567890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('62 0812 3456 7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('+62 812-3456-7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('0062 812 3456 7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('812 3456 7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('tel:+62 812 3456 7890'), '+6281234567890');
  assert.equal(normalizePhoneNumber('+65 9123 4567'), '+6591234567');
  assert.equal(normalizePhoneNumber('+1 (415) 555-0199'), '+14155550199');
  assert.equal(normalizePhoneNumber('   '), '');
});

test('isSamePhoneNumber dan isValidNormalizedPhone membandingkan lintas format dengan akurat', () => {
  assert.equal(isSamePhoneNumber('081234567890', '+6281234567890'), true);
  assert.equal(isSamePhoneNumber('6281234567890', '+62 812-3456-7890'), true);
  assert.equal(isSamePhoneNumber('+6591234567', '+6291234567'), false);

  assert.equal(isValidNormalizedPhone('+6281234567890'), true);
  assert.equal(isValidNormalizedPhone('+62812'), false);
  assert.equal(isValidNormalizedPhone('081234567890'), false);
});

test('matchesPhoneSearch dan looksLikePhoneQuery mendukung pencarian 08..., 628..., maupun +628...', () => {
  assert.equal(matchesPhoneSearch('+6281234567890', '081234'), true);
  assert.equal(matchesPhoneSearch('+6281234567890', '628123'), true);
  assert.equal(matchesPhoneSearch('+6281234567890', '+62 812-3456'), true);
  assert.equal(matchesPhoneSearch('+6281234567890', '7890'), true);
  assert.equal(matchesPhoneSearch('+6281234567890', '089999'), false);

  assert.equal(looksLikePhoneQuery('08123456'), true);
  assert.equal(looksLikePhoneQuery('+62 812-3456'), true);
  assert.equal(looksLikePhoneQuery('Ardiansyah 0812'), false);
  assert.equal(looksLikePhoneQuery('0812'), false);
});

test('deduplicateNormalizedPhones menghapus duplikat lintas format dan mengabaikan nomor tidak valid', () => {
  assert.deepEqual(
    deduplicateNormalizedPhones([
      '0812-3456-7890',
      '+62 812 3456 7890',
      '6281234567890',
      '123',
      '+65 9123 4567',
    ]),
    ['+6281234567890', '+6591234567']
  );
});
