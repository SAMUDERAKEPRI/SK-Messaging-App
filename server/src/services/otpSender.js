const OTP_HTTP_TIMEOUT_MS = 8000;

/**
 * Layanan pengiriman OTP terpisah berdasarkan konfigurasi OTP_PROVIDER:
 * - 'dev': mencatat OTP ke log server lokal tanpa memanggil layanan eksternal
 * - 'webhook' / 'sms_gateway': mengirim HTTP POST JSON dengan Bearer API key dan timeout 8 detik
 */
export async function sendOtpCode(payload, options = {}) {
  const {
    method,
    destination,
    code,
    challengeId,
    expiresAt,
  } = payload;

  const config = options.config ?? (await import('../config/env.js')).env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? console;
  const timeoutMs = options.timeoutMs ?? OTP_HTTP_TIMEOUT_MS;

  const provider = config.otpProvider || 'dev';

  if (provider === 'dev') {
    logger.info(`[SK OTP DEV] ${method} ${destination} -> kode: ${code} (challenge: ${challengeId})`);
    return {
      delivered: true,
      provider: 'dev',
    };
  }

  if (provider !== 'webhook' && provider !== 'sms_gateway') {
    throw new Error(`Penyedia OTP "${provider}" tidak dikenali.`);
  }

  const targetUrl = config.otpProviderUrl?.trim();
  if (!targetUrl) {
    throw new Error('OTP_PROVIDER_URL belum dikonfigurasi pada server.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const ttlMinutes = Math.max(1, Math.round((config.otpTtlSeconds || 300) / 60));
    const headers = {
      'Content-Type': 'application/json',
    };
    if (config.otpProviderApiKey) {
      headers.Authorization = `Bearer ${config.otpProviderApiKey}`;
    }

    const response = await fetchImpl(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        app: 'SK',
        publisher: 'PT Media Samudera Kepri',
        provider,
        channel: method === 'email' ? 'email' : 'sms',
        method,
        to: destination,
        code,
        challengeId,
        expiresAt: new Date(expiresAt).toISOString(),
        message: `Kode verifikasi SK Anda adalah ${code}. Berlaku ${ttlMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Penyedia OTP merespons status HTTP ${response.status}.`
      );
    }

    return {
      delivered: true,
      provider,
      status: response.status,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Pengiriman OTP ke penyedia layanan melebihi batas waktu 8 detik.'
      );
    }
    throw err instanceof Error
      ? err
      : new Error('Gagal mengirim kode OTP melalui penyedia eksternal.');
  } finally {
    clearTimeout(timer);
  }
}
