import { Router } from 'express';
import { get, run } from '../lib/db.js';
import { authRequired } from '../lib/auth.js';
import { ApiError, route } from '../lib/util.js';
import {
  createPaymentParams,
  fulfillOrder,
  listOrdersForUser,
  mockPayOrder,
  paymentMeta,
  paymentMode,
  serializeOrder,
} from '../services/payments.js';
import { verifyNotifySignature, decryptNotifyResource } from '../services/wechatPay.js';

const router = Router();

router.get('/orders', authRequired, route((req, res) => {
  res.json({ orders: listOrdersForUser(req.user.id), payment: paymentMeta() });
}));

function loadOwnOrder(req) {
  const order = get('SELECT * FROM orders WHERE id = ?', Number(req.params.id));
  if (!order) throw new ApiError(404, '订单不存在', 'ORDER_NOT_FOUND');
  if (Number(order.user_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    throw new ApiError(403, '无权访问该订单');
  }
  return order;
}

router.get('/orders/:id', authRequired, route((req, res) => {
  const order = loadOwnOrder(req);
  res.json({ order: serializeOrder(order) });
}));

router.post('/orders/:id/pay', authRequired, route(async (req, res) => {
  const order = loadOwnOrder(req);
  if (order.status !== 'pending') throw new ApiError(400, '订单状态不可支付');
  const client = req.body?.client || (req.headers['x-client'] === 'miniprogram' ? 'miniprogram' : 'web');
  const payment = await createPaymentParams(order, { client, openid: req.user.wechat_openid || '' });
  res.json({ order: serializeOrder(order), payment });
}));

router.post('/orders/:id/mock-pay', authRequired, route((req, res) => {
  const result = mockPayOrder(Number(req.params.id), req.user);
  const fresh = get('SELECT * FROM orders WHERE id = ?', Number(req.params.id));
  res.json({
    ...result,
    order: serializeOrder(fresh),
    payment: paymentMeta(),
    mode: paymentMode(),
  });
}));

router.post('/orders/:id/cancel', authRequired, route((req, res) => {
  const order = loadOwnOrder(req);
  if (order.status !== 'pending') throw new ApiError(400, '只有待支付订单可以取消');
  run("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'", order.id);
  res.json({ ok: true, order: serializeOrder(get('SELECT * FROM orders WHERE id = ?', order.id)) });
}));

/**
 * 微信支付 v3 回调。
 * 生产环境请配置 WECHAT_PLATFORM_CERT_PATH 以校验收到的签名。
 */
router.post('/payments/wechat/notify', route((req, res) => {
  try {
    const verdict = verifyNotifySignature(req.headers, req.rawBody || JSON.stringify(req.body || {}));
    if (!verdict.verified && !String(verdict.reason).startsWith('platform_cert')) {
      console.error('[wechat-notify] signature check failed:', verdict.reason);
      return res.status(401).json({ code: 'FAIL', message: '签名校验失败' });
    }
    const payload = req.body || {};
    if (!payload.resource) return res.status(400).json({ code: 'FAIL', message: '缺少 resource' });
    const transaction = decryptNotifyResource(payload.resource);
    if (transaction.trade_state !== 'SUCCESS') {
      return res.json({ code: 'SUCCESS', message: '已忽略非成功状态' });
    }
    const order = get('SELECT * FROM orders WHERE order_no = ?', transaction.out_trade_no);
    if (!order) return res.status(404).json({ code: 'FAIL', message: '订单不存在' });
    if (Number(transaction.amount?.total) !== Number(order.amount_cents)) {
      return res.status(400).json({ code: 'FAIL', message: '金额不一致' });
    }
    fulfillOrder(order.id, { channel: 'wechat', transactionId: transaction.transaction_id || '' });
    return res.json({ code: 'SUCCESS', message: '成功' });
  } catch (error) {
    console.error('[wechat-notify] error:', error);
    return res.status(500).json({ code: 'FAIL', message: error.message || '处理失败' });
  }
}));

export default router;
