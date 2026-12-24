import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from './lib/db.js';
import { ApiError } from './lib/util.js';
import { paymentMode } from './services/payments.js';

import authRouter from './routes/auth.js';
import metaRouter from './routes/meta.js';
import membershipRouter from './routes/membership.js';
import pointsRouter from './routes/points.js';
import eventsRouter from './routes/events.js';
import ticketsRouter from './routes/tickets.js';
import postsRouter from './routes/posts.js';
import networkRouter from './routes/network.js';
import servicesRouter from './routes/services.js';
import leadsRouter from './routes/leads.js';
import uploadsRouter from './routes/uploads.js';
import paymentsRouter from './routes/payments.js';
import adminRouter from './routes/admin.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const origins = process.env.WEB_ORIGIN
  ? process.env.WEB_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : true;
app.use(
  cors({
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Client'],
    maxAge: 86400,
  }),
);
app.use(express.json({ limit: '5mb', verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

const uploadDir = path.join(SERVER_ROOT, 'data', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', express.static(uploadDir, { maxAge: '7d', fallthrough: true }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ai-gravity-api',
    version: '1.0.0',
    payment_mode: paymentMode(),
    time: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/meta', metaRouter);
app.use('/api/membership', membershipRouter);
app.use('/api/points', pointsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/posts', postsRouter);
app.use('/api', networkRouter);
app.use('/api/services', servicesRouter);
app.use('/api/leads', leadsRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api', paymentsRouter);
app.use('/api/admin', adminRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
});

// 生产模式可直接由后端托管 Web 构建产物（npm run build 后生效）
const webDist = path.resolve(SERVER_ROOT, '../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    if (req.method !== 'GET') return next();
    return res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details || undefined },
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: '请求体不是合法的 JSON' } });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: { code: 'FILE_TOO_LARGE', message: '文件过大' } });
  }
  console.error('[server error]', err);
  return res.status(500).json({ error: { code: 'INTERNAL', message: '服务器内部错误，请稍后重试' } });
});

export default app;
