import 'dotenv/config';

const ALLOWED_OTP_PROVIDERS = new Set(['dev', 'webhook', 'sms_gateway']);

function parsePositiveInt(raw, fallback, varName) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Variabel lingkungan ${varName} harus berupa bilangan bulat positif.`);
  }
  return parsed;
}

function parseOtpProvider(raw) {
  const provider = (raw || 'dev').trim().toLowerCase();
  if (!ALLOWED_OTP_PROVIDERS.has(provider)) {
    throw new Error(
      'Variabel lingkungan OTP_PROVIDER harus bernilai dev, webhook, atau sms_gateway.'
    );
  }
  return provider;
}

function parseOtpProviderUrl(raw, provider) {
  const value = raw?.trim() || '';
  if (provider === 'dev') {
    return value;
  }
  if (!value) {
    throw new Error(
      `Variabel lingkungan OTP_PROVIDER_URL wajib diisi saat OTP_PROVIDER=${provider}.`
    );
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Variabel lingkungan OTP_PROVIDER_URL bukan URL yang valid.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Variabel lingkungan OTP_PROVIDER_URL harus menggunakan protokol http atau https.');
  }
  return parsed.toString();
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error('Variabel lingkungan DATABASE_URL wajib diisi sebelum menjalankan server SK.');
}

const jwtSecret = process.env.JWT_SECRET?.trim();
if (!jwtSecret || (isProduction && jwtSecret.length < 32)) {
  throw new Error(
    isProduction
      ? 'Variabel lingkungan JWT_SECRET wajib diisi minimal 32 karakter pada mode produksi.'
      : 'Variabel lingkungan JWT_SECRET wajib diisi.'
  );
}

const otpProvider = parseOtpProvider(process.env.OTP_PROVIDER);
const otpProviderUrl = parseOtpProviderUrl(process.env.OTP_PROVIDER_URL, otpProvider);
const otpProviderApiKey = process.env.OTP_PROVIDER_API_KEY?.trim() || '';

if (otpProvider !== 'dev' && isProduction && !otpProviderApiKey) {
  throw new Error(
    `Variabel lingkungan OTP_PROVIDER_API_KEY wajib diisi pada mode produksi saat OTP_PROVIDER=${otpProvider}.`
  );
}

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

export const env = Object.freeze({
  port: parsePositiveInt(process.env.PORT, 8080, 'PORT'),
  nodeEnv,
  isProduction,
  databaseUrl,
  pgSsl: process.env.PGSSL === 'true',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  otpProvider,
  otpProviderUrl,
  otpProviderApiKey,
  otpTtlSeconds: parsePositiveInt(process.env.OTP_TTL_SECONDS, 300, 'OTP_TTL_SECONDS'),
  otpCooldownSeconds: parsePositiveInt(
    process.env.OTP_COOLDOWN_SECONDS,
    60,
    'OTP_COOLDOWN_SECONDS'
  ),
  otpMaxPerHour: parsePositiveInt(process.env.OTP_MAX_PER_HOUR, 5, 'OTP_MAX_PER_HOUR'),
  exposeDevOtp: process.env.EXPOSE_DEV_OTP === 'true' && !isProduction,
  corsOrigins,
});
