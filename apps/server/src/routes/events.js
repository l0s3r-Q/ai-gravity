import { Router } from 'express';
import { z } from 'zod';
import { authRequired, optionalAuth } from '../lib/auth.js';
import { ApiError, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';
import {
  createEventOrder,
  getEvent,
  listEvents,
  listMyRegistrations,
} from '../services/events.js';
import { awardPoints } from '../services/points.js';
import { createPaymentParams, serializeOrder } from '../services/payments.js';

const router = Router();

router.get('/', optionalAuth, route((req, res) => {
  const events = listEvents({ viewerId: req.userId || null });
  res.json({ events });
}));

router.get('/:id', optionalAuth, route((req, res) => {
  const event = getEvent(Number(req.params.id), req.userId || null);
  if (event.status !== 'published' && req.user?.role !== 'admin') {
    throw new ApiError(404, '活动不存在');
  }
  const similar = listEvents({ viewerId: req.userId || null })
    .filter((e) => e.id !== event.id && e.status === 'published' && new Date(e.end_at).getTime() >= Date.now())
    .slice(0, 3);
  res.json({ event, similar });
}));

const registerSchema = z.object({
  promo_code: z.string().trim().max(40).optional().default(''),
  answers: z.record(z.string(), z.any()).optional().default({}),
  client: z.enum(['web', 'miniprogram']).optional(),
});

router.post('/:id/register', authRequired, route(async (req, res) => {
  const body = parse(registerSchema, req.body);
  const result = createEventOrder(Number(req.params.id), req.user, {
    promo_code: body.promo_code,
    answers: body.answers,
  });
  if (result.already_registered) {
    return res.json({
      already_registered: true,
      registration: result.registration,
      event: result.event,
      message: '你已经报名过这场活动',
    });
  }
  if (result.free) {
    const points = awardPoints(req.user.id, 'join_event', {
      kind: 'event',
      refId: `event:${result.event.id}`,
      description: `报名活动：${result.event.title}`,
      oncePerRef: true,
    });
    return res.status(201).json({
      free: true,
      registration: result.registration,
      event: result.event,
      promo_applied: result.promo_applied,
      discount_cents: result.discount_cents,
      points_awarded: points.awarded ? points.points : 0,
    });
  }
  const client = body.client || (req.headers['x-client'] === 'miniprogram' ? 'miniprogram' : 'web');
  const payment = await createPaymentParams(result.order, { client, openid: req.user.wechat_openid || '' });
  return res.status(201).json({
    free: false,
    order: serializeOrder(result.order),
    payment,
    promo: result.promo || null,
    event: result.event,
  });
}));

router.get('/me/registrations', authRequired, route((req, res) => {
  res.json({ registrations: listMyRegistrations(req.user.id) });
}));

export default router;
