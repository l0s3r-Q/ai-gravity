import { Router } from 'express';
import { z } from 'zod';
import { get } from '../lib/db.js';
import { authRequired } from '../lib/auth.js';
import { ApiError, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';
import {
  awardPoints,
  fulfillRedemption,
  getPointsOverview,
  getRule,
  redeemBenefit,
} from '../services/points.js';

const router = Router();

router.get('/overview', authRequired, route((req, res) => {
  res.json(getPointsOverview(req.user.id));
}));

router.post('/checkin', authRequired, route((req, res) => {
  const result = awardPoints(req.user.id, 'daily_checkin', {
    kind: 'checkin',
    description: '每日签到',
  });
  const user = get('SELECT points, ai_tokens FROM users WHERE id = ?', req.user.id);
  res.json({
    awarded: result.awarded,
    points: result.points || 0,
    balance: user.points,
    reason: result.reason || null,
    message: result.awarded ? `签到成功，获得 ${result.points} 积分` : '今天已经签到过啦，明天再来',
  });
}));

router.post('/claim/:code', authRequired, route((req, res) => {
  const code = String(req.params.code || '');
  const rule = getRule(code);
  if (!rule || !rule.active) throw new ApiError(404, '任务不存在或已下线', 'RULE_NOT_FOUND');
  if (code === 'complete_profile' && !req.user.profile_completed) {
    throw new ApiError(400, '请先完善个人资料（头像以外的基本信息、简介与身份标签）', 'PROFILE_INCOMPLETE');
  }
  if (!['complete_profile'].includes(code)) {
    throw new ApiError(400, '该任务暂不支持手动领取', 'CLAIM_NOT_ALLOWED');
  }
  const result = awardPoints(req.user.id, code, { kind: 'task', description: rule.name });
  const fresh = get('SELECT points FROM users WHERE id = ?', req.user.id);
  res.json({
    awarded: result.awarded,
    points: result.points || 0,
    balance: fresh.points,
    message: result.awarded ? `领取成功，获得 ${result.points} 积分` : '已经领取过啦',
  });
}));

router.post('/redeem', authRequired, route(async (req, res) => {
  const body = parse(z.object({ benefit_id: z.coerce.number().int().positive('请选择兑换权益') }), req.body);
  const context = redeemBenefit(req.user.id, body.benefit_id);
  const redemption = await fulfillRedemption(context.redemption_id, context);
  const overview = getPointsOverview(req.user.id);
  res.status(201).json({
    redemption_id: redemption.id,
    redemption_no: redemption.redemption_no,
    status: redemption.status,
    voucher_code: redemption.voucher_code,
    payload: JSON.parse(redemption.payload || '{}'),
    benefit: context.benefit,
    message: redemption.status === 'fulfilled' ? '兑换成功，AI 权益已到账' : '兑换成功，运营同学会尽快为你发放',
    overview,
  });
}));

export default router;
