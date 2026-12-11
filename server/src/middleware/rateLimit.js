const MAX_TRACKED_IPS = 10_000;

function extractClientIp(req) {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  if (typeof raw !== 'string') return 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

/**
 * Middleware pembatas laju permintaan (rate limiter) berbasis alamat IP di memori.
 * Mengembalikan HTTP 429 dengan pesan Bahasa Indonesia dan retryAfterSeconds saat batas terlampaui.
 */
export function createIpRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 15,
  keyPrefix = 'ip',
  nowFn = () => Date.now(),
  errorMessage,
} = {}) {
  const buckets = new Map();

  const pruneExpired = (now) => {
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  };

  return function ipRateLimitMiddleware(req, res, next) {
    const now = nowFn();
    if (buckets.size >= MAX_TRACKED_IPS) {
      pruneExpired(now);
      if (buckets.size >= MAX_TRACKED_IPS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
    }

    const clientIp = extractClientIp(req);
    const bucketKey = `${keyPrefix}:${clientIp}`;
    let entry = buckets.get(bucketKey);

    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 1,
        resetAt: now + windowMs,
      };
      buckets.set(bucketKey, entry);
      return next();
    }

    if (entry.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error:
          typeof errorMessage === 'function'
            ? errorMessage(retryAfterSeconds)
            : `Terlalu banyak permintaan OTP dari alamat IP Anda. Silakan coba lagi dalam ${retryAfterSeconds} detik.`,
        code: 'IP_RATE_LIMITED',
        retryAfterSeconds,
      });
    }

    entry.count += 1;
    return next();
  };
}

export const otpRequestIpLimiter = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'otp_req',
  errorMessage: (retryAfterSeconds) =>
    `Terlalu banyak permintaan OTP dari alamat IP Anda. Silakan tunggu ${retryAfterSeconds} detik sebelum mencoba lagi.`,
});

export const otpVerifyIpLimiter = createIpRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'otp_verify',
  errorMessage: (retryAfterSeconds) =>
    `Terlalu banyak percobaan verifikasi OTP dari alamat IP ini. Coba lagi dalam ${retryAfterSeconds} detik.`,
});

/**
 * Evaluasi aturan cooldown antar-permintaan dan batas maksimal per jam per identitas.
 * Fungsi murni agar dapat dipakai di route auth dan diuji secara deterministik.
 */
export function evaluateOtpIdentityLimits({
  latestChallenge,
  hourlyTotal,
  oldestChallengeCreatedAt,
  nowMs = Date.now(),
  cooldownSeconds = 60,
  maxPerHour = 5,
}) {
  if (latestChallenge) {
    const createdAtMs = new Date(latestChallenge.created_at).getTime();
    const resendAtMs = new Date(latestChallenge.resend_available_at).getTime();
    const cooldownUntilMs = Math.max(resendAtMs, createdAtMs + cooldownSeconds * 1000);

    if (cooldownUntilMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownUntilMs - nowMs) / 1000));
      return {
        allowed: false,
        status: 429,
        code: 'OTP_COOLDOWN',
        retryAfterSeconds,
        resendAvailableAt: cooldownUntilMs,
        error: `Tunggu ${retryAfterSeconds} detik sebelum meminta kode OTP baru.`,
      };
    }
  }

  if (hourlyTotal >= maxPerHour) {
    const oldestMs = oldestChallengeCreatedAt
      ? new Date(oldestChallengeCreatedAt).getTime()
      : nowMs;
    const resetAtMs = oldestMs + 3_600_000;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    const waitMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return {
      allowed: false,
      status: 429,
      code: 'OTP_HOURLY_LIMIT',
      retryAfterSeconds,
      resendAvailableAt: resetAtMs,
      error: `Batas maksimal ${maxPerHour} permintaan OTP per jam untuk nomor ini telah tercapai. Silakan coba lagi dalam ${waitMinutes} menit.`,
    };
  }

  return { allowed: true };
}

