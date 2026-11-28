import test from 'node:test';
import assert from 'node:assert/strict';
import { sendOtpCode } from './otpSender.js';

test('otpSender mode dev mencatat kode ke log lokal tanpa panggilan HTTP', async () => {
  const logs = [];
  let fetchCalled = false;

  const result = await sendOtpCode(
    {
      method: 'phone',
      destination: '+6281234567890',
      code: '482910',
      challengeId: 'chl_dev_1',
      expiresAt: Date.now() + 300_000,
    },
    {
      config: {
        otpProvider: 'dev',
        otpTtlSeconds: 300,
      },
      logger: { info: (msg) => logs.push(msg) },
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response(null, { status: 200 });
      },
    }
  );

  assert.equal(fetchCalled, false);
  assert.equal(result.delivered, true);
  assert.equal(result.provider, 'dev');
  assert.equal(logs.length, 1);
  assert.ok(logs[0].includes('482910'));
});

test('otpSender mode sms_gateway mengirim POST JSON dengan Bearer API key', async () => {
  let capturedUrl = '';
  let capturedOptions = null;

  const result = await sendOtpCode(
    {
      method: 'phone',
      destination: '+628117778899',
      code: '901234',
      challengeId: 'chl_sms_1',
      expiresAt: Date.now() + 300_000,
    },
    {
      config: {
        otpProvider: 'sms_gateway',
        otpProviderUrl: 'https://sms.samuderakepri.example/v1/send',
        otpProviderApiKey: 'secret-gateway-key',
        otpTtlSeconds: 300,
      },
      fetchImpl: async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return new Response(JSON.stringify({ queued: true }), { status: 202 });
      },
    }
  );

  assert.equal(result.delivered, true);
  assert.equal(result.provider, 'sms_gateway');
  assert.equal(capturedUrl, 'https://sms.samuderakepri.example/v1/send');
  assert.equal(capturedOptions.method, 'POST');
  assert.equal(capturedOptions.headers.Authorization, 'Bearer secret-gateway-key');
  assert.equal(capturedOptions.headers['Content-Type'], 'application/json');

  const body = JSON.parse(capturedOptions.body);
  assert.equal(body.app, 'SK');
  assert.equal(body.publisher, 'PT Media Samudera Kepri');
  assert.equal(body.to, '+628117778899');
  assert.equal(body.code, '901234');
});

test('otpSender melempar error jika gateway membalas HTTP error atau melebihi timeout', async () => {
  await assert.rejects(
    () =>
      sendOtpCode(
        {
          method: 'phone',
          destination: '+628117778899',
          code: '123456',
          challengeId: 'chl_err_1',
          expiresAt: Date.now() + 300_000,
        },
        {
          config: {
            otpProvider: 'webhook',
            otpProviderUrl: 'https://hooks.samuderakepri.example/otp',
            otpProviderApiKey: 'key-123',
            otpTtlSeconds: 300,
          },
          fetchImpl: async () => new Response('Bad Gateway', { status: 502 }),
        }
      ),
    /HTTP 502/
  );

  await assert.rejects(
    () =>
      sendOtpCode(
        {
          method: 'phone',
          destination: '+628117778899',
          code: '123456',
          challengeId: 'chl_timeout_1',
          expiresAt: Date.now() + 300_000,
        },
        {
          config: {
            otpProvider: 'webhook',
            otpProviderUrl: 'https://hooks.samuderakepri.example/otp',
            otpProviderApiKey: 'key-123',
            otpTtlSeconds: 300,
          },
          timeoutMs: 25,
          fetchImpl: (_url, { signal }) =>
            new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () => {
                const abortErr = new Error('Aborted');
                abortErr.name = 'AbortError';
                reject(abortErr);
              });
            }),
        }
      ),
    /8 detik/
  );
});
