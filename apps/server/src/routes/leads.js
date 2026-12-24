import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, nowIso } from '../lib/db.js';
import { authRequired, optionalAuth } from '../lib/auth.js';
import { ApiError, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';

const router = Router();

const leadSchema = z.object({
  name: z.string().trim().min(2, '请填写称呼').max(40),
  company: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().max(120).optional().default(''),
  service_id: z.coerce.number().int().positive().optional().nullable(),
  budget: z.string().trim().max(40).optional().default(''),
  timeline: z.string().trim().max(40).optional().default(''),
  message: z.string().trim().min(5, '请简单描述你的需求').max(1500),
  preferred_time: z.string().trim().max(80).optional().default(''),
});

router.post('/', optionalAuth, route((req, res) => {
  const body = parse(leadSchema, req.body);
  if (!body.phone && !body.email) throw new ApiError(400, '请至少留下手机号或邮箱，方便我们联系你');
  if (body.service_id) {
    const service = get('SELECT id FROM services WHERE id = ? AND active = 1', body.service_id);
    if (!service) throw new ApiError(400, '所选服务不存在');
  }
  const info = run(
    `INSERT INTO leads (user_id, name, company, phone, email, service_id, budget, timeline, message, preferred_time, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
    req.user?.id || null,
    body.name,
    body.company,
    body.phone,
    body.email,
    body.service_id || null,
    body.budget,
    body.timeline,
    body.message,
    body.preferred_time,
    nowIso(),
    nowIso(),
  );
  res.status(201).json({
    ok: true,
    lead_id: info.lastInsertRowid,
    message: '需求已提交，我们的顾问会在 1 个工作日内与你联系',
  });
}));

router.get('/mine', authRequired, route((req, res) => {
  const leads = all(
    `SELECT l.*, s.title AS service_title FROM leads l LEFT JOIN services s ON s.id = l.service_id
     WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 50`,
    req.user.id,
  );
  res.json({ leads });
}));

export default router;
