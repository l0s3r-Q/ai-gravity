import QRCode from 'qrcode';
import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { ApiError, randomToken } from '../lib/util.js';
import { getPaymentConfig } from '../lib/settings.js';
import { fulfillMembershipWithinTx } from './membership.js';
import { fulfillEventWithinTx } from './events.js';
import { awardPoints, getPointsOverview } from './points.js';
import { createNativeOrder, createJsapiOrder } from './wechatPay.js';

export function paymentMode() {
  return getPaymentConfig().wechat_enabled ? 'wechat' : 'mock';
}

/**
 * 为待支付订单创建支付参数。
 * Web 端：微信 Native 扫码（返回二维码 data URL）；小程序端：JSAPI 支付参数。
 * 未配置微信支付时统一返回 mock 模式，由前端调用 mock-pay 完成演示闭环。
 */
export async function createPaymentParams(order, { client = 'web', openid = '' } = {}) {
  if (order.status !== 'pending') throw new ApiError(400, '订单状态不可支付');
  if (paymentMode() === 'mock') {
    return {
      mode: 'mock',
      order_id: order.id,
      order_no: order.order_no,
      amount_cents: order.amount_cents,
      message: '当前为演示支付模式，点击「模拟支付」即可完成订单',
    };
  }
  const params = {
    order_no: order.order_no,
    description: order.title,
    amount_cents: order.amount_cents,
    openid,
  };
  if (client === 'miniprogram') {
    const data = await createJsapiOrder(params);
    return {
      mode: 'wechat',
      channel: 'jsapi',
      order_id: order.id,
      order_no: order.order_no,
      amount_cents: order.amount_cents,
      prepay_id: data.prepay_id,
      pay_params: data.pay_params,
    };
  }
  const data = await createNativeOrder(params);
  const qr_data_url = await QRCode.toDataURL(data.code_url, { margin: 1, width: 320 });
  return {
    mode: 'wechat',
    channel: 'native',
    order_id: order.id,
    order_no: order.order_no,
    amount_cents: order.amount_cents,
    code_url: data.code_url,
    qr_data_url,
  };
}

export function fulfillOrder(orderId, { channel = 'mock', transactionId = '' } = {}) {
  const order = get('SELECT * FROM orders WHERE id = ?', orderId);
  if (!order) throw new ApiError(404, '订单不存在', 'ORDER_NOT_FOUND');
  if (order.status === 'paid') return { order, already_paid: true };
  if (order.status !== 'pending') throw new ApiError(400, '订单状态不可支付');

  let result;
  try {
    result = tx(() => {
      const updated = run(
        `UPDATE orders SET status = 'paid', pay_channel = ?, transaction_id = ?, paid_at = ?
         WHERE id = ? AND status = 'pending'`,
        channel,
        transactionId,
        nowIso(),
        order.id,
      );
      if (updated.changes === 0) return null;
      if (order.type === 'membership') {
        const fulfilled = fulfillMembershipWithinTx(order);
        return { ...fulfilled, type: 'membership' };
      }
      if (order.type === 'event') {
        const fulfilled = fulfillEventWithinTx(order);
        return { ...fulfilled, type: 'event' };
      }
      throw new ApiError(400, '未知订单类型');
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw error;
  }

  if (!result) {
    return { order: get('SELECT * FROM orders WHERE id = ?', orderId), already_paid: true };
  }

  if (result.type === 'event' && result.event) {
    awardPoints(order.user_id, 'join_event', {
      kind: 'event',
      refId: `event:${result.event.id}`,
      description: `报名活动：${result.event.title}`,
      oncePerRef: true,
    });
  }

  return {
    order: get('SELECT * FROM orders WHERE id = ?', orderId),
    ...result,
  };
}

export function mockPayOrder(orderId, user) {
  const order = get('SELECT * FROM orders WHERE id = ?', orderId);
  if (!order) throw new ApiError(404, '订单不存在', 'ORDER_NOT_FOUND');
  if (Number(order.user_id) !== Number(user.id)) throw new ApiError(403, '无权支付该订单');
  if (paymentMode() !== 'mock' && process.env.ALLOW_MOCK_PAY !== 'true') {
    throw new ApiError(400, '当前已启用真实微信支付，不能使用模拟支付');
  }
  return fulfillOrder(orderId, {
    channel: 'mock',
    transactionId: `MOCK-${Date.now()}-${randomToken(4)}`,
  });
}

export function serializeOrder(order) {
  if (!order) return null;
  return { ...order, meta: parseJson(order.meta, {}) };
}

export function listOrdersForUser(userId, limit = 100) {
  return all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ?', userId, limit).map(serializeOrder);
}

export function paymentMeta() {
  return { mode: paymentMode(), mock_allowed: process.env.ALLOW_MOCK_PAY !== 'false' };
}
