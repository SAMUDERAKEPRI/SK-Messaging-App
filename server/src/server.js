import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { pool, query } from './db/pool.js';
import { attachWsGateway } from './realtime/wsGateway.js';
import authRouter from './routes/auth.js';
import threadsRouter from './routes/threads.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    return res.status(200).json({
      ok: true,
      service: 'sk-server',
      publisher: 'PT Media Samudera Kepri',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      service: 'sk-server',
      error: 'Koneksi database PostgreSQL belum siap.',
      detail: env.isProduction ? undefined : err.message,
    });
  }
});

app.use('/v1/auth', authRouter);
app.use('/v1/threads', threadsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
});

const httpServer = http.createServer(app);
const wss = attachWsGateway(httpServer);

httpServer.listen(env.port, () => {
  console.info(
    `[SK Server] Berjalan di port ${env.port} (${env.nodeEnv}) — Oleh PT Media Samudera Kepri`
  );
});

async function shutdown(signal) {
  console.info(`[SK Server] Menerima sinyal ${signal}, menutup koneksi...`);
  wss.close();
  httpServer.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
