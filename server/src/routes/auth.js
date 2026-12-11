import crypto from 'node:crypto';
import express from 'express';
import { env } from '../config/env.js';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, signAccessToken } from '../middleware/auth.js';
import {
  evaluateOtpIdentityLimits,
  otpRequestIpLimiter,
  otpVerifyIpLimiter,
} from '../middleware/rateLimit.js';
import { sendOtpCode } from '../services/otpSender.js';

const router = express.Router();

const AVATAR_PALETTES = [
  'bg-[#0B4F8A] text-white',
  'bg-slate-700 text-white',
  'bg-sky-700 text-white',
  'bg-amber-700 text-white',
  'bg-emerald-700 text-white',
  'bg-indigo-700 text-white',
];

function pickAvatarColor(seed) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

function hashOtpCode(challengeId, code) {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${challengeId}:${code}`)
    .digest('hex');
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizePhoneValue(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return null;

  let normalizedDigits = digits;
  if (trimmed.startsWith('0')) {
    normalizedDigits = `62${digits.replace(/^0+/, '')}`;
  } else if (digits.startsWith('0')) {
    normalizedDigits = `62${digits.replace(/^0+/, '')}`;
  }

  if (normalizedDigits.length < 9 || normalizedDigits.length > 15) {
    return null;
  }
  return `+${normalizedDigits}`;
}

function normalizeIdentity(method, value) {
  if (method === 'phone') {
    const normalized = normalizePhoneValue(value);
    return normalized ? { valid: true, value: normalized } : { valid: false };
  }
  if (method === 'email' && typeof value === 'string') {
    const email = value.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return { valid: true, value: email };
    }
  }
  return { valid: false };
}

function mapUserRow(row) {
  return {
    id: row.id,
    displayName: row.display_name,
    bio: row.bio,
    phoneNumber: row.phone_number ?? undefined,
    email: row.email ?? undefined,
    avatarColor: row.avatar_color,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

router.post('/otp/request', otpRequestIpLimiter, async (req, res) => {
  try {
    const method = req.body?.method === 'email' ? 'email' : 'phone';
    const check = normalizeIdentity(method, req.body?.value);
    if (!check.valid) {
      return res.status(400).json({
        error:
          method === 'phone'
            ? 'Format nomor HP tidak valid. Gunakan format internasional, misalnya +6281234567890.'
            : 'Format email tidak valid.',
      });
    }

    const now = Date.now();
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const challengeId = `chl_${crypto.randomUUID()}`;
    const codeHash = hashOtpCode(challengeId, otpCode);
    const expiresAtMs = now + env.otpTtlSeconds * 1000;
    const resendAvailableAtMs = now + env.otpCooldownSeconds * 1000;

    const gate = await withTransaction(async (client) => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `${method}:${check.value}`,
      ]);

      const latestRes = await client.query(
        `SELECT id, resend_available_at, created_at
         FROM otp_challenges
         WHERE identity_method = $1 AND identity_value = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [method, check.value]
      );

      const hourlyRes = await client.query(
        `SELECT COUNT(*)::int AS total, MIN(created_at) AS oldest_at
         FROM otp_challenges
         WHERE identity_method = $1
           AND identity_value = $2
           AND created_at >= NOW() - INTERVAL '1 hour'`,
        [method, check.value]
      );

      const decision = evaluateOtpIdentityLimits({
        latestChallenge: latestRes.rows[0] ?? null,
        hourlyTotal: hourlyRes.rows[0]?.total ?? 0,
        oldestChallengeCreatedAt: hourlyRes.rows[0]?.oldest_at ?? null,
        nowMs: now,
        cooldownSeconds: env.otpCooldownSeconds,
        maxPerHour: env.otpMaxPerHour,
      });

      if (!decision.allowed) {
        return decision;
      }

      await client.query(
        `INSERT INTO otp_challenges
           (id, identity_method, identity_value, code_hash, expires_at, resend_available_at)
         VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0), to_timestamp($6 / 1000.0))`,
        [challengeId, method, check.value, codeHash, expiresAtMs, resendAvailableAtMs]
      );

      return { allowed: true };
    });

    if (!gate.allowed) {
      res.set('Retry-After', String(gate.retryAfterSeconds));
      return res.status(gate.status).json({
        error: gate.error,
        code: gate.code,
        retryAfterSeconds: gate.retryAfterSeconds,
        resendAvailableAt: gate.resendAvailableAt,
      });
    }

    try {
      await sendOtpCode({
        method,
        destination: check.value,
        code: otpCode,
        challengeId,
        expiresAt: expiresAtMs,
      });
    } catch (sendErr) {
      // Hapus challenge yang baru dicatat agar kegagalan gateway tidak mengunci cooldown pengguna.
      try {
        await query(`DELETE FROM otp_challenges WHERE id = $1`, [challengeId]);
      } catch (cleanupErr) {
        console.error('[SK Auth] Gagal membersihkan tantangan OTP setelah gagal kirim:', cleanupErr);
      }

      console.error('[SK Auth] Pengiriman OTP ke penyedia gagal:', sendErr);
      return res.status(502).json({
        error:
          'Gagal mengirim kode OTP ke layanan SMS/Gateway. Silakan coba kembali beberapa saat lagi.',
        code: 'OTP_DELIVERY_FAILED',
      });
    }

    return res.status(200).json({
      challengeId,
      expiresAt: expiresAtMs,
      expiresInSeconds: env.otpTtlSeconds,
      resendAvailableAt: resendAvailableAtMs,
      retryAfterSeconds: env.otpCooldownSeconds,
      ...(env.exposeDevOtp ? { devCode: otpCode } : {}),
    });
  } catch (err) {
    console.error('[SK Auth] Gagal membuat tantangan OTP:', err);
    return res.status(500).json({ error: 'Gagal memproses permintaan OTP.' });
  }
});

router.post('/otp/verify', otpVerifyIpLimiter, async (req, res) => {
  try {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/[^\d]/g, '') : '';
    const preferredName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 60) : '';

    if (!challengeId || code.length !== 6) {
      return res.status(400).json({ error: 'Challenge ID dan kode OTP 6 digit wajib diisi.' });
    }

    const result = await withTransaction(async (client) => {
      const challengeRes = await client.query(
        `SELECT id, identity_method, identity_value, code_hash, attempts, expires_at, consumed_at
         FROM otp_challenges
         WHERE id = $1
         FOR UPDATE`,
        [challengeId]
      );

      if (challengeRes.rowCount === 0) {
        return { status: 400, error: 'Sesi OTP tidak ditemukan.' };
      }

      const row = challengeRes.rows[0];
      if (row.consumed_at) {
        return { status: 400, error: 'Kode OTP sudah digunakan.' };
      }
      if (new Date(row.expires_at).getTime() < Date.now()) {
        return { status: 400, error: 'Kode OTP sudah kedaluwarsa. Silakan kirim ulang.' };
      }
      if (row.attempts >= 5) {
        return { status: 429, error: 'Terlalu banyak percobaan OTP. Minta kode baru.' };
      }

      const candidateHash = hashOtpCode(challengeId, code);
      if (!safeEqualHex(candidateHash, row.code_hash)) {
        await client.query(
          `UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1`,
          [challengeId]
        );
        return { status: 401, error: 'Kode OTP salah. Periksa kembali 6 digit angka Anda.' };
      }

      await client.query(
        `UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1`,
        [challengeId]
      );

      const isPhone = row.identity_method === 'phone';
      const existingUser = await client.query(
        isPhone
          ? `SELECT * FROM users WHERE phone_number = $1 LIMIT 1`
          : `SELECT * FROM users WHERE email = $1 LIMIT 1`,
        [row.identity_value]
      );

      let userRow;
      if (existingUser.rowCount > 0) {
        userRow = existingUser.rows[0];
        if (preferredName && userRow.display_name === 'Pengguna SK') {
          const updated = await client.query(
            `UPDATE users SET display_name = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
            [preferredName, userRow.id]
          );
          userRow = updated.rows[0];
        }
      } else {
        const displayName = preferredName || 'Pengguna SK';
        const avatarColor = pickAvatarColor(row.identity_value);
        const inserted = await client.query(
          `INSERT INTO users (phone_number, email, display_name, avatar_color)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [
            isPhone ? row.identity_value : null,
            isPhone ? null : row.identity_value,
            displayName,
            avatarColor,
          ]
        );
        userRow = inserted.rows[0];
      }

      const token = signAccessToken(userRow);
      const expiresAt = Date.now() + 7 * 86_400_000;

      return {
        status: 200,
        body: {
          token,
          expiresAt,
          user: mapUserRow(userRow),
        },
      };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json(result.body);
  } catch (err) {
    console.error('[SK Auth] Gagal memverifikasi OTP:', err);
    return res.status(500).json({ error: 'Gagal memverifikasi kode OTP.' });
  }
});

router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 60) : '';
    const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 160) : '';

    if (!displayName) {
      return res.status(400).json({ error: 'Nama tampilan tidak boleh kosong.' });
    }

    const updated = await query(
      `UPDATE users
       SET display_name = $1, bio = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [displayName, bio, req.auth.userId]
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Profil pengguna tidak ditemukan.' });
    }

    return res.status(200).json({ user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    console.error('[SK Auth] Gagal memperbarui profil:', err);
    return res.status(500).json({ error: 'Gagal menyimpan pembaruan profil.' });
  }
});

export default router;
