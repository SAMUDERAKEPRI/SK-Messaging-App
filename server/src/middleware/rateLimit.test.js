import test from 'node:test';
import assert from 'node:assert/strict';
import { createIpRateLimiter, evaluateOtpIdentityLimits } from './rateLimit.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('createIpRateLimiter memblokir permintaan berlebih dengan HTTP 429 Bahasa Indonesia dan retryAfterSeconds', () => {
  let fakeNow = 1_700_000_000_000;
  const limiter = createIpRateLimiter({
    windowMs: 60_000,
    maxRequests: 2,
    keyPrefix: 'test_otp',
    nowFn: () => fakeNow,
  });

  let nextCalls = 0;
  const req = { ip: '::ffff:203.0.113.10' };

  limiter(req, createMockRes(), () => {
    nextCalls += 1;
  });
  limiter(req, createMockRes(), () => {
    nextCalls += 1;
  });
  assert.equal(nextCalls, 2);

  const blockedRes = createMockRes();
  limiter(req, blockedRes, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.code, 'IP_RATE_LIMITED');
  assert.equal(blockedRes.body.retryAfterSeconds, 60);
  assert.equal(blockedRes.headers['Retry-After'], '60');
  assert.match(blockedRes.body.error, /Terlalu banyak permintaan/i);

  // Setelah jendela waktu berlalu, permintaan diizinkan kembali
  fakeNow += 61_000;
  limiter(req, createMockRes(), () => {
    nextCalls += 1;
  });
  assert.equal(nextCalls, 3);
});

test('evaluateOtpIdentityLimits menegakkan cooldown per nomor HP dan batas maksimal per jam', () => {
  const now = 1_700_000_000_000;

  const cooldownBlocked = evaluateOtpIdentityLimits({
    latestChallenge: {
      created_at: new Date(now - 15_000).toISOString(),
      resend_available_at: new Date(now + 45_000).toISOString(),
    },
    hourlyTotal: 1,
    oldestChallengeCreatedAt: new Date(now - 15_000).toISOString(),
    nowMs: now,
    cooldownSeconds: 60,
    maxPerHour: 5,
  });

  assert.equal(cooldownBlocked.allowed, false);
  assert.equal(cooldownBlocked.status, 429);
  assert.equal(cooldownBlocked.code, 'OTP_COOLDOWN');
  assert.equal(cooldownBlocked.retryAfterSeconds, 45);
  assert.match(cooldownBlocked.error, /45 detik/);

  const hourlyBlocked = evaluateOtpIdentityLimits({
    latestChallenge: {
      created_at: new Date(now - 120_000).toISOString(),
      resend_available_at: new Date(now - 60_000).toISOString(),
    },
    hourlyTotal: 5,
    oldestChallengeCreatedAt: new Date(now - 1_800_000).toISOString(),
    nowMs: now,
    cooldownSeconds: 60,
    maxPerHour: 5,
  });

  assert.equal(hourlyBlocked.allowed, false);
  assert.equal(hourlyBlocked.status, 429);
  assert.equal(hourlyBlocked.code, 'OTP_HOURLY_LIMIT');
  assert.equal(hourlyBlocked.retryAfterSeconds, 1800);
  assert.match(hourlyBlocked.error, /5 permintaan OTP per jam/);

  const allowed = evaluateOtpIdentityLimits({
    latestChallenge: {
      created_at: new Date(now - 90_000).toISOString(),
      resend_available_at: new Date(now - 30_000).toISOString(),
    },
    hourlyTotal: 2,
    oldestChallengeCreatedAt: new Date(now - 600_000).toISOString(),
    nowMs: now,
    cooldownSeconds: 60,
    maxPerHour: 5,
  });
  assert.equal(allowed.allowed, true);
});
