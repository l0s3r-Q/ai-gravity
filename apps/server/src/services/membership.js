import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { ApiError, orderNo } from '../lib/util.js';
import { getPaymentConfig } from '../lib/settings.js';

export function applyPromo(rawCode, amountCents, scope) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { promo: null, discount_cents: 0, final_cents: amountCents, code: '' };
  const promo = get('SELECT * FROM promo_codes WHERE code = ?', code);
  if (!promo || !promo.active) throw new ApiError(400, '优惠码不存在或已失效', 'PROMO_INVALID');
  const now = nowIso();
  if (promo.starts_at && promo.starts_at > now) throw new ApiError(400, '优惠码尚未生效', 'PROMO_NOT_STARTED');
  if (promo.ends_at && promo.ends_at < now) throw new ApiError(400, '优惠码已过期', 'PROMO_EXPIRED');
  if (promo.max_uses > 0 && promo.used_count >= promo.max_uses) {
    throw new ApiError(400, '优惠码使用次数已用完', 'PROMO_EXHAUSTED');
  }
  if (promo.scope !== 'all' && promo.scope !== scope) {
    throw new ApiError(400, '该优惠码不适用于本订单', 'PROMO_SCOPE');
  }
  if (amountCents < promo.min_amount_cents) {
    throw new ApiError(400, `订单满 ¥${(promo.min_amount_cents / 100).toFixed(0)} 才可使用该优惠码`, 'PROMO_MIN');
  }
  let discount = 0;
  if (promo.type === 'percent') {
    discount = Math.round((amountCents * Number(promo.value)) / 100);
  } else {
    discount = Number(promo.value);
  }
  discount = Math.max(0, Math.min(amountCents, discount));
  return {
    promo: { ...promo, type: promo.type, value: Number(promo.value) },
    discount_cents: discount,
    final_cents: amountCents - discount,
    code,
  };
}

export function createMembershipOrder(userId, planId, rawPromoCode = '') {
  const plan = get('SELECT * FROM membership_plans WHERE id = ? AND active = 1', planId);
  if (!plan) throw new ApiError(404, '会员方案不存在或已下架', 'PLAN_NOT_FOUND');
  if (plan.price_cents <= 0) throw new ApiError(400, '该方案为免费会员，无需购买', 'PLAN_FREE');
  const promoResult = applyPromo(rawPromoCode, Number(plan.price_cents), 'membership');
  const no = orderNo('MEM');
  const result = run(
    `INSERT INTO orders (order_no, user_id, type, ref_id, title, original_amount_cents, amount_cents,
                         discount_cents, promo_code, status, pay_channel, meta, created_at)
     VALUES (?, ?, 'membership', ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    no,
    userId,
    plan.id,
    `会员订阅 · ${plan.name}`,
    plan.price_cents,
    promoResult.final_cents,
    promoResult.discount_cents,
    promoResult.code,
    getPaymentConfig().wechat_enabled ? 'wechat' : 'mock',
    JSON.stringify({ plan_id: plan.id, plan_code: plan.code, duration_days: plan.duration_days }),
    nowIso(),
  );
  return {
    order: get('SELECT * FROM orders WHERE id = ?', result.lastInsertRowid),
    promo: promoResult.promo,
    plan: { ...plan, benefits: parseJson(plan.benefits, []) },
  };
}

export function fulfillMembershipWithinTx(order) {
  const meta = parseJson(order.meta, {});
  const plan = get('SELECT * FROM membership_plans WHERE id = ?', meta.plan_id || order.ref_id);
  if (!plan) throw new ApiError(400, '订单关联的会员方案不存在');
  const now = nowIso();
  const active = get(
    `SELECT * FROM memberships WHERE user_id = ? AND status = 'active' AND expires_at > ?
     ORDER BY expires_at DESC LIMIT 1`,
    order.user_id,
    now,
  );
  const durationMs = Number(plan.duration_days) * 86400 * 1000;
  let membershipId;
  if (active && Number(active.plan_id) === Number(plan.id)) {
    const newExpiry = new Date(new Date(active.expires_at).getTime() + durationMs).toISOString();
    run('UPDATE memberships SET expires_at = ?, order_id = ? WHERE id = ?', newExpiry, order.id, active.id);
    membershipId = active.id;
  } else {
    if (active) {
      run("UPDATE memberships SET status = 'expired' WHERE user_id = ? AND status = 'active'", order.user_id);
    }
    const start = new Date();
    const expires = new Date(start.getTime() + durationMs).toISOString();
    const info = run(
      `INSERT INTO memberships (user_id, plan_id, plan_code, status, start_at, expires_at, auto_renew, order_id, created_at)
       VALUES (?, ?, ?, 'active', ?, ?, 0, ?, ?)`,
      order.user_id,
      plan.id,
      plan.code,
      start.toISOString(),
      expires,
      order.id,
      now,
    );
    membershipId = info.lastInsertRowid;
  }
  if (order.promo_code) {
    run('UPDATE promo_codes SET used_count = used_count + 1 WHERE code = ?', order.promo_code);
  }
  return { membership: get('SELECT * FROM memberships WHERE id = ?', membershipId), plan };
}

export function listMembershipOrders(userId) {
  return all(
    `SELECT id, order_no, type, title, original_amount_cents, amount_cents, discount_cents, promo_code,
            status, pay_channel, paid_at, created_at, meta
     FROM orders WHERE user_id = ? AND type = 'membership' ORDER BY id DESC LIMIT 50`,
    userId,
  ).map((o) => ({ ...o, meta: parseJson(o.meta, {}) }));
}
