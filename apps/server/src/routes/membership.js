import { Router } from 'express';
import { z } from 'zod';
import { all, get } from '../lib/db.js';
import { authRequired, getMembershipInfo, normalizePlan } from '../lib/auth.js';
import { parse } from '../lib/validate.js';
import { applyPromo, createMembershipOrder, listMembershipOrders } from '../services/membership.js';
import { createPaymentParams, paymentMeta, serializeOrder } from '../services/payments.js';
import { route } from '../lib/util.js';

const router = Router();

router.get('/plans', route((_req, res) => {
  const plans = all('SELECT * FROM membership_plans WHERE active = 1 ORDER BY sort ASC, price_cents ASC').map(normalizePlan);
  res.json({ plans, payment: paymentMeta() });
}));

router.get('/me', authRequired, route((req, res) => {
  const membership = getMembershipInfo(req.user.id);
  res.json({
    membership,
    card: {
      member_no: req.user.member_no,
      name: req.user.name,
      member_since: req.user.created_at,
    },
    orders: listMembershipOrders(req.user.id),
    payment: paymentMeta(),
  });
}));

router.post('/promos/validate', authRequired, route((req, res) => {
  const body = parse(
    z.object({
      code: z.string().trim().min(1, '请输入优惠码'),
      amount_cents: z.number().int().min(0),
      scope: z.enum(['membership', 'event']).optional().default('membership'),
    }),
    req.body,
  );
  const result = applyPromo(body.code, body.amount_cents, body.scope);
  res.json({
    valid: Boolean(result.promo),
    promo: result.promo
      ? { code: result.code, name: result.promo.name, type: result.promo.type, value: result.promo.value }
      : null,
    discount_cents: result.discount_cents,
    final_cents: result.final_cents,
  });
}));

router.post('/orders', authRequired, route(async (req, res) => {
  const body = parse(
    z.object({
      plan_id: z.coerce.number().int().positive('请选择会员方案'),
      promo_code: z.string().trim().max(40).optional().default(''),
      client: z.enum(['web', 'miniprogram']).optional(),
    }),
    req.body,
  );
  const { order, plan } = createMembershipOrder(req.user.id, body.plan_id, body.promo_code);
  const client = body.client || (req.headers['x-client'] === 'miniprogram' ? 'miniprogram' : 'web');
  const payment = await createPaymentParams(order, { client, openid: req.user.wechat_openid || '' });
  res.status(201).json({ order: serializeOrder(order), plan, payment });
}));

export default router;
