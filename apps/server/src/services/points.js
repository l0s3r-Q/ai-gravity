import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { ApiError, voucherCode } from '../lib/util.js';
import { issueBenefit } from './aiProvider.js';

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

export function getRule(code) {
  return get('SELECT * FROM points_rules WHERE code = ?', code);
}

export function awardPoints(userId, ruleCode, { kind = 'task', refId = '', description = '', oncePerRef = false } = {}) {
  const rule = getRule(ruleCode);
  if (!rule || !rule.active || rule.points <= 0) return { awarded: false, reason: 'rule_inactive' };
  if (rule.frequency === 'once') {
    const exists = get(
      'SELECT id FROM points_ledger WHERE user_id = ? AND rule_code = ? LIMIT 1',
      userId,
      ruleCode,
    );
    if (exists) return { awarded: false, reason: 'already_claimed' };
  } else if (rule.frequency === 'daily') {
    const exists = get(
      'SELECT id FROM points_ledger WHERE user_id = ? AND rule_code = ? AND substr(created_at, 1, 10) = ? LIMIT 1',
      userId,
      ruleCode,
      todayUtc(),
    );
    if (exists) return { awarded: false, reason: 'already_claimed_today' };
  }
  if (oncePerRef && refId) {
    const exists = get(
      'SELECT id FROM points_ledger WHERE user_id = ? AND rule_code = ? AND ref_id = ? LIMIT 1',
      userId,
      ruleCode,
      refId,
    );
    if (exists) return { awarded: false, reason: 'already_awarded_for_ref' };
  }
  const result = tx(() => {
    const user = get('SELECT points FROM users WHERE id = ?', userId);
    if (!user) throw new ApiError(404, '用户不存在');
    const balance = Number(user.points) + Number(rule.points);
    run('UPDATE users SET points = ? WHERE id = ?', balance, userId);
    run(
      `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      userId,
      rule.points,
      balance,
      kind,
      ruleCode,
      description || rule.name,
      refId,
      nowIso(),
    );
    return balance;
  });
  return { awarded: true, points: rule.points, balance: result, rule };
}

export function adjustPoints(userId, amount, description = '管理员调整') {
  const delta = Number(amount);
  if (!Number.isFinite(delta) || delta === 0) throw new ApiError(400, '积分数额无效');
  return tx(() => {
    const user = get('SELECT points FROM users WHERE id = ?', userId);
    if (!user) throw new ApiError(404, '用户不存在');
    const balance = Number(user.points) + delta;
    if (balance < 0) throw new ApiError(400, '扣减后积分不能为负');
    run('UPDATE users SET points = ? WHERE id = ?', balance, userId);
    run(
      `INSERT INTO points_ledger (user_id, amount, balance_after, kind, description, created_at)
       VALUES (?, ?, ?, 'admin', ?, ?)`,
      userId,
      delta,
      balance,
      description,
      nowIso(),
    );
    return balance;
  });
}

export function redeemBenefit(userId, benefitId) {
  return tx(() => {
    const benefit = get('SELECT * FROM ai_benefits WHERE id = ? AND active = 1', benefitId);
    if (!benefit) throw new ApiError(404, '该权益不存在或已下架');
    if (benefit.stock <= 0) throw new ApiError(400, '该权益已被兑完');
    const user = get('SELECT * FROM users WHERE id = ?', userId);
    if (!user) throw new ApiError(404, '用户不存在');
    if (user.points < benefit.cost_points) throw new ApiError(400, '积分不足，先去签到或完成任务吧');

    const newBalance = Number(user.points) - Number(benefit.cost_points);
    run('UPDATE users SET points = ? WHERE id = ?', newBalance, userId);
    run(
      `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
       VALUES (?, ?, ?, 'redeem', 'redeem', ?, ?, ?)`,
      userId,
      -Number(benefit.cost_points),
      newBalance,
      `兑换：${benefit.title}`,
      String(benefit.id),
      nowIso(),
    );
    run('UPDATE ai_benefits SET stock = stock - 1 WHERE id = ?', benefit.id);

    const voucher = voucherCode(benefit.kind === 'token' ? 'TOK' : 'AGR');
    const isAuto = benefit.fulfillment === 'auto' && benefit.kind === 'token';
    const info = run(
      `INSERT INTO redemptions (redemption_no, user_id, benefit_id, cost_points, status, voucher_code, payload, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '{}', ?)`,
      `RDM${Date.now()}${Math.floor(Math.random() * 900 + 100)}`,
      userId,
      benefit.id,
      benefit.cost_points,
      isAuto ? 'processing' : 'pending',
      voucher,
      nowIso(),
    );
    return {
      redemption_id: info.lastInsertRowid,
      benefit,
      voucher_code: voucher,
      user,
      new_balance: newBalance,
      is_auto: isAuto,
    };
  });
}

export async function fulfillRedemption(redemptionId, context) {
  const { benefit, voucher_code: voucherCodeValue, user } = context;
  let payload = {};
  let status = benefit.fulfillment === 'auto' && benefit.kind === 'token' ? 'fulfilled' : 'pending';
  if (status === 'fulfilled') {
    try {
      payload = await issueBenefit({ benefit, user, voucherCode: voucherCodeValue, redemptionId });
    } catch (error) {
      status = 'pending';
      payload = { provider_error: error.message, retryable: true };
    }
  } else {
    payload = { manual: true, note: '运营同学将在 1 个工作日内联系你完成权益发放' };
  }
  tx(() => {
    run('UPDATE redemptions SET status = ?, payload = ? WHERE id = ?', status, JSON.stringify(payload), redemptionId);
    if (status === 'fulfilled' && benefit.kind === 'token' && Number(benefit.token_amount) > 0) {
      run('UPDATE users SET ai_tokens = ai_tokens + ? WHERE id = ?', Number(benefit.token_amount), user.id);
    }
  });
  return get('SELECT * FROM redemptions WHERE id = ?', redemptionId);
}

export function getPointsOverview(userId) {
  const user = get('SELECT points, ai_tokens FROM users WHERE id = ?', userId);
  const rules = all('SELECT * FROM points_rules WHERE active = 1 ORDER BY sort, id').map((rule) => {
    let claimed = false;
    if (rule.frequency === 'once') {
      claimed = Boolean(
        get('SELECT id FROM points_ledger WHERE user_id = ? AND rule_code = ? LIMIT 1', userId, rule.code),
      );
    } else if (rule.frequency === 'daily') {
      claimed = Boolean(
        get(
          'SELECT id FROM points_ledger WHERE user_id = ? AND rule_code = ? AND substr(created_at, 1, 10) = ? LIMIT 1',
          userId,
          rule.code,
          todayUtc(),
        ),
      );
    }
    return { ...rule, claimed };
  });
  const benefits = all('SELECT * FROM ai_benefits WHERE active = 1 ORDER BY sort, id');
  const ledger = all('SELECT * FROM points_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 30', userId);
  const redemptions = all(
    `SELECT r.*, b.title AS benefit_title, b.title_en AS benefit_title_en, b.kind AS benefit_kind, b.token_amount AS token_amount
     FROM redemptions r JOIN ai_benefits b ON b.id = r.benefit_id
     WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 30`,
    userId,
  ).map((r) => ({ ...r, payload: parseJson(r.payload, {}) }));
  return {
    points: user?.points ?? 0,
    ai_tokens: user?.ai_tokens ?? 0,
    rules,
    benefits,
    ledger,
    redemptions,
  };
}
