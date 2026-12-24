import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { get, run, tx, nowIso, parseJson } from '../lib/db.js';
import {
  authRequired,
  getMembershipInfo,
  getFullUser,
  hashPassword,
  parsePrivacy,
  serializeUser,
  signToken,
  verifyPassword,
} from '../lib/auth.js';
import { ApiError, randomDigits, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';
import { DEFAULT_PRIVACY } from '../lib/auth.js';
import { paymentMeta } from '../services/payments.js';

const router = Router();

function computeProfileCompleted(user, projects = []) {
  const tags = parseJson(user.identity_tags, []);
  const hasBasics = Boolean(
    user.name &&
      user.headline &&
      user.bio &&
      String(user.bio).trim().length >= 8 &&
      (user.occupation || user.company) &&
      Array.isArray(tags) &&
      tags.length > 0,
  );
  return hasBasics ? 1 : 0;
}

export function meResponse(user) {
  const full = getFullUser(user);
  const membership = getMembershipInfo(user.id);
  const plan = membership.plan;
  const tier = plan
    ? {
        code: plan.code,
        name: plan.name,
        name_en: plan.name_en,
        level: plan.level,
        badge: plan.badge,
        accent: plan.accent,
        expires_at: membership.membership?.expires_at || null,
      }
    : { code: 'explorer', name: '探索会员', name_en: 'Explorer', level: 0, badge: 'EXPLORER', accent: '#8B8F9A', expires_at: null };
  return {
    ...full,
    membership,
    tier,
  };
}

function authPayload(user) {
  const fresh = get('SELECT * FROM users WHERE id = ?', user.id);
  return {
    token: signToken(fresh),
    user: meResponse(fresh),
    payment: paymentMeta(),
  };
}

function assignMemberNo(userId) {
  const year = new Date().getFullYear();
  const no = `AG${year}${String(userId).padStart(6, '0')}`;
  run('UPDATE users SET member_no = ? WHERE id = ? AND (member_no IS NULL OR member_no = \'\')', no, userId);
  return no;
}

function verifyOtp(target, code, purposes = ['login', 'register']) {
  if (!/^\d{6}$/.test(String(code || ''))) throw new ApiError(400, '验证码格式不正确', 'OTP_INVALID');
  const row = get(
    `SELECT * FROM verification_codes
     WHERE target = ? AND purpose IN (${purposes.map(() => '?').join(',')}) AND used = 0
     ORDER BY id DESC LIMIT 1`,
    target,
    ...purposes,
  );
  if (!row) throw new ApiError(400, '请先获取验证码', 'OTP_MISSING');
  if (row.expires_at < nowIso()) throw new ApiError(400, '验证码已过期，请重新获取', 'OTP_EXPIRED');
  if (String(row.code) !== String(code)) throw new ApiError(400, '验证码错误', 'OTP_WRONG');
  run('UPDATE verification_codes SET used = 1 WHERE id = ?', row.id);
}

const registerSchema = z.object({
  email: z.string().trim().email('邮箱格式不正确').optional().or(z.literal('')),
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/, '手机号格式不正确').optional().or(z.literal('')),
  password: z.string().min(8, '密码至少 8 位').max(64),
  name: z.string().trim().min(2, '昵称至少 2 个字符').max(30),
  otp_code: z.string().optional(),
  identity_tags: z.array(z.string()).optional(),
  need_tags: z.array(z.string()).optional(),
});

router.post('/register', route((req, res) => {
  const body = parse(registerSchema, req.body);
  if (!body.email && !body.phone) throw new ApiError(400, '请填写邮箱或手机号');
  if (body.email && get('SELECT id FROM users WHERE email = ?', body.email.toLowerCase())) {
    throw new ApiError(409, '该邮箱已注册，请直接登录', 'EMAIL_EXISTS');
  }
  if (body.phone) {
    if (get('SELECT id FROM users WHERE phone = ?', body.phone)) {
      throw new ApiError(409, '该手机号已注册，请直接登录', 'PHONE_EXISTS');
    }
    verifyOtp(body.phone, body.otp_code, ['register', 'login']);
  }
  const email = body.email ? body.email.toLowerCase() : null;
  const info = run(
    `INSERT INTO users (email, phone, password_hash, name, identity_tags, need_tags, privacy, member_no, created_at, last_active_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
    email,
    body.phone || null,
    hashPassword(body.password),
    body.name,
    JSON.stringify(body.identity_tags || []),
    JSON.stringify(body.need_tags || []),
    JSON.stringify(DEFAULT_PRIVACY),
    nowIso(),
    nowIso(),
  );
  assignMemberNo(info.lastInsertRowid);
  const user = get('SELECT * FROM users WHERE id = ?', info.lastInsertRowid);
  res.status(201).json(authPayload(user));
}));

const loginSchema = z.object({
  account: z.string().trim().min(1).optional(),
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  password: z.string().min(1, '请输入密码'),
});

router.post('/login', route((req, res) => {
  const body = parse(loginSchema, req.body);
  const account = (body.account || body.email || body.phone || '').trim();
  if (!account) throw new ApiError(400, '请输入邮箱或手机号');
  let user;
  if (account.includes('@')) {
    user = get('SELECT * FROM users WHERE email = ?', account.toLowerCase());
  } else if (/^1[3-9]\d{9}$/.test(account)) {
    user = get('SELECT * FROM users WHERE phone = ?', account);
  } else {
    user = get('SELECT * FROM users WHERE email = ? OR phone = ?', account.toLowerCase(), account);
  }
  if (!user || !verifyPassword(body.password, user.password_hash)) {
    throw new ApiError(401, '账号或密码错误', 'BAD_CREDENTIALS');
  }
  if (user.status !== 'active') throw new ApiError(403, '账号已被停用，请联系管理员', 'ACCOUNT_DISABLED');
  res.json(authPayload(user));
}));

const otpSchema = z.object({
  target: z.string().trim().min(1, '请填写手机号或邮箱'),
  purpose: z.enum(['login', 'register']).optional().default('login'),
});

router.post('/otp', route((req, res) => {
  const body = parse(otpSchema, req.body);
  const target = body.target.toLowerCase().startsWith('1') ? body.target : body.target.toLowerCase();
  if (!/^1[3-9]\d{9}$/.test(target) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
    throw new ApiError(400, '请输入正确的手机号或邮箱');
  }
  const recent = get(
    `SELECT * FROM verification_codes WHERE target = ? AND created_at > ? ORDER BY id DESC LIMIT 1`,
    target,
    new Date(Date.now() - 60 * 1000).toISOString(),
  );
  if (recent && process.env.NODE_ENV === 'production') {
    throw new ApiError(429, '验证码发送过于频繁，请 60 秒后再试');
  }
  const code = randomDigits(6);
  run('UPDATE verification_codes SET used = 1 WHERE target = ? AND purpose = ? AND used = 0', target, body.purpose);
  run(
    `INSERT INTO verification_codes (target, purpose, code, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)`,
    target,
    body.purpose,
    code,
    new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    nowIso(),
  );
  // 生产环境在此接入短信 / 邮件服务商；开发环境直接返回验证码便于联调。
  const expose = process.env.NODE_ENV !== 'production' || process.env.DEV_EXPOSE_OTP === 'true';
  res.json({
    sent: true,
    target,
    channel: target.includes('@') ? 'email' : 'sms',
    expires_in: 600,
    dev_code: expose ? code : undefined,
    message: expose ? '开发模式验证码已返回' : '验证码已发送，请注意查收',
  });
}));

const otpLoginSchema = z.object({
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/, '手机号格式不正确'),
  code: z.string().trim().min(4, '请输入验证码'),
  name: z.string().trim().min(2).max(30).optional(),
});

router.post('/otp-login', route((req, res) => {
  const body = parse(otpLoginSchema, req.body);
  verifyOtp(body.phone, body.code, ['login', 'register']);
  let user = get('SELECT * FROM users WHERE phone = ?', body.phone);
  if (!user) {
    const info = run(
      `INSERT INTO users (phone, name, privacy, member_no, created_at, last_active_at)
       VALUES (?, ?, ?, '', ?, ?)`,
      body.phone,
      body.name || `探索者 ${body.phone.slice(-4)}`,
      JSON.stringify(DEFAULT_PRIVACY),
      nowIso(),
      nowIso(),
    );
    assignMemberNo(info.lastInsertRowid);
    user = get('SELECT * FROM users WHERE id = ?', info.lastInsertRowid);
  }
  if (user.status !== 'active') throw new ApiError(403, '账号已被停用，请联系管理员');
  res.json(authPayload(user));
}));

const wechatSchema = z.object({
  code: z.string().trim().min(1, '缺少微信登录 code'),
  mock_openid: z.string().trim().optional(),
  nickname: z.string().trim().max(30).optional(),
  avatar: z.string().trim().max(500).optional(),
});

router.post('/wechat', route(async (req, res) => {
  const body = parse(wechatSchema, req.body);
  const appId = process.env.WECHAT_APP_ID || '';
  const secret = process.env.WECHAT_APP_SECRET || '';
  let openid = '';
  let unionid = '';
  let mockMode = false;

  if (appId && secret) {
    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', secret);
    url.searchParams.set('js_code', body.code);
    url.searchParams.set('grant_type', 'authorization_code');
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok || data.errcode || !data.openid) {
      throw new ApiError(502, `微信登录失败：${data.errmsg || 'invalid code'}`, 'WECHAT_LOGIN_FAILED');
    }
    openid = data.openid;
    unionid = data.unionid || '';
  } else {
    mockMode = true;
    openid = body.mock_openid
      ? `mock_${body.mock_openid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
      : `mock_${crypto.createHash('sha256').update(body.code).digest('hex').slice(0, 24)}`;
  }

  let user = get('SELECT * FROM users WHERE wechat_openid = ? OR (wechat_unionid IS NOT NULL AND wechat_unionid = ?)', openid, unionid || '__none__');
  if (!user) {
    const suffix = randomDigits(4);
    const info = run(
      `INSERT INTO users (wechat_openid, wechat_unionid, name, avatar, privacy, member_no, created_at, last_active_at)
       VALUES (?, ?, ?, ?, ?, '', ?, ?)`,
      openid,
      unionid || null,
      body.nickname || `微信探索者 ${suffix}`,
      body.avatar || '',
      JSON.stringify(DEFAULT_PRIVACY),
      nowIso(),
      nowIso(),
    );
    assignMemberNo(info.lastInsertRowid);
    user = get('SELECT * FROM users WHERE id = ?', info.lastInsertRowid);
  }
  if (user.status !== 'active') throw new ApiError(403, '账号已被停用，请联系管理员');
  res.json({ ...authPayload(user), wechat_mock: mockMode });
}));

router.get('/me', authRequired, route((req, res) => {
  res.json({ user: meResponse(req.user), payment: paymentMeta() });
}));

const projectSchema = z.object({
  title: z.string().trim().min(1, '项目名称不能为空').max(80),
  role: z.string().trim().max(60).optional().default(''),
  description: z.string().trim().max(600).optional().default(''),
  link: z.string().trim().max(300).optional().default(''),
  start_date: z.string().trim().max(20).optional().default(''),
  end_date: z.string().trim().max(20).optional().default(''),
});

const privacySchema = z.object({
  show_phone: z.boolean().optional(),
  show_email: z.boolean().optional(),
  show_location: z.boolean().optional(),
  allow_connect: z.boolean().optional(),
  show_projects: z.boolean().optional(),
}).partial();

const updateMeSchema = z.object({
  name: z.string().trim().min(2, '昵称至少 2 个字符').max(30).optional(),
  avatar: z.string().trim().max(600000).optional(),
  headline: z.string().trim().max(120).optional(),
  occupation: z.string().trim().max(60).optional(),
  company: z.string().trim().max(80).optional(),
  location: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(800).optional(),
  website: z.string().trim().max(200).optional(),
  identity_tags: z.array(z.string().trim().max(30)).max(12).optional(),
  need_tags: z.array(z.string().trim().max(30)).max(12).optional(),
  skills: z.array(z.string().trim().max(30)).max(20).optional(),
  privacy: privacySchema.optional(),
  projects: z.array(projectSchema).max(12).optional(),
});

router.patch('/me', authRequired, route((req, res) => {
  const body = parse(updateMeSchema, req.body);
  const current = req.user;
  const privacy = { ...parsePrivacy(current), ...(body.privacy || {}) };
  const next = {
    name: body.name ?? current.name,
    avatar: body.avatar ?? current.avatar,
    headline: body.headline ?? current.headline,
    occupation: body.occupation ?? current.occupation,
    company: body.company ?? current.company,
    location: body.location ?? current.location,
    bio: body.bio ?? current.bio,
    website: body.website ?? current.website,
    identity_tags: body.identity_tags ?? parseJson(current.identity_tags, []),
    need_tags: body.need_tags ?? parseJson(current.need_tags, []),
    skills: body.skills ?? parseJson(current.skills, []),
    privacy,
  };
  const completed = computeProfileCompleted(
    { ...next, identity_tags: JSON.stringify(next.identity_tags) },
    body.projects || [],
  );

  tx(() => {
    run(
      `UPDATE users SET name = ?, avatar = ?, headline = ?, occupation = ?, company = ?, location = ?, bio = ?,
       website = ?, identity_tags = ?, need_tags = ?, skills = ?, privacy = ?, profile_completed = ?,
       last_active_at = ? WHERE id = ?`,
      next.name,
      next.avatar,
      next.headline,
      next.occupation,
      next.company,
      next.location,
      next.bio,
      next.website,
      JSON.stringify(next.identity_tags),
      JSON.stringify(next.need_tags),
      JSON.stringify(next.skills),
      JSON.stringify(privacy),
      completed,
      nowIso(),
      current.id,
    );
    if (Array.isArray(body.projects)) {
      run('DELETE FROM projects WHERE user_id = ?', current.id);
      for (const project of body.projects) {
        run(
          `INSERT INTO projects (user_id, title, role, description, link, start_date, end_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          current.id,
          project.title,
          project.role || '',
          project.description || '',
          project.link || '',
          project.start_date || '',
          project.end_date || '',
          nowIso(),
        );
      }
    }
  });
  const fresh = get('SELECT * FROM users WHERE id = ?', current.id);
  res.json({ user: meResponse(fresh), payment: paymentMeta() });
}));

router.post('/me/password', authRequired, route((req, res) => {
  const body = parse(
    z.object({
      current_password: z.string().min(1),
      new_password: z.string().min(8, '新密码至少 8 位').max(64),
    }),
    req.body,
  );
  if (!verifyPassword(body.current_password, req.user.password_hash)) {
    throw new ApiError(400, '当前密码不正确', 'BAD_PASSWORD');
  }
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.new_password), req.user.id);
  res.json({ ok: true });
}));

export default router;
