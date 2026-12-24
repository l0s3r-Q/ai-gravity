import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { all, get, run, nowIso, parseJson } from './db.js';
import { ApiError } from './util.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'ai-gravity-dev-secret-change-in-production';
const TOKEN_TTL = '7d';

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password, hash) {
  if (!hash) return false;
  return bcrypt.compareSync(password, hash);
}

export function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

export function authRequired(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new ApiError(401, '请先登录', 'UNAUTHORIZED'));
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = get('SELECT * FROM users WHERE id = ?', Number(payload.sub));
    if (!user || user.status !== 'active') {
      return next(new ApiError(401, '账号不存在或已被停用', 'UNAUTHORIZED'));
    }
    req.user = user;
    req.userId = user.id;
    run('UPDATE users SET last_active_at = ? WHERE id = ?', nowIso(), user.id);
    return next();
  } catch {
    return next(new ApiError(401, '登录已过期，请重新登录', 'TOKEN_EXPIRED'));
  }
}

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = get('SELECT * FROM users WHERE id = ?', Number(payload.sub));
    if (user && user.status === 'active') {
      req.user = user;
      req.userId = user.id;
    }
  } catch {
    /* anonymous */
  }
  return next();
}

export function adminRequired(req, _res, next) {
  if (!req.user) return next(new ApiError(401, '请先登录', 'UNAUTHORIZED'));
  if (req.user.role !== 'admin') return next(new ApiError(403, '需要管理员权限', 'FORBIDDEN'));
  return next();
}

export const DEFAULT_PRIVACY = {
  show_phone: false,
  show_email: false,
  show_location: true,
  allow_connect: true,
  show_projects: true,
};

export function parsePrivacy(user) {
  return { ...DEFAULT_PRIVACY, ...(parseJson(user.privacy, {}) || {}) };
}

export function getFreePlan() {
  return get("SELECT * FROM membership_plans WHERE code = 'explorer' LIMIT 1");
}

export function normalizePlan(plan) {
  if (!plan) return null;
  return {
    ...plan,
    benefits: parseJson(plan.benefits, []),
    recommended: Boolean(plan.recommended),
    active: Boolean(plan.active),
  };
}

export function getMembershipInfo(userId) {
  const now = nowIso();
  run(
    "UPDATE memberships SET status = 'expired' WHERE user_id = ? AND status = 'active' AND expires_at <= ?",
    userId,
    now,
  );
  const active = get(
    `SELECT m.*, p.name AS plan_name, p.name_en AS plan_name_en, p.level AS plan_level,
            p.badge AS plan_badge, p.accent AS plan_accent, p.benefits AS plan_benefits, p.tagline AS plan_tagline
     FROM memberships m JOIN membership_plans p ON p.id = m.plan_id
     WHERE m.user_id = ? AND m.status = 'active' AND m.expires_at > ?
     ORDER BY p.level DESC, m.expires_at DESC LIMIT 1`,
    userId,
    now,
  );
  const free = getFreePlan();
  const plan = active
    ? normalizePlan({
        id: active.plan_id,
        code: active.plan_code,
        name: active.plan_name,
        name_en: active.plan_name_en,
        level: active.plan_level,
        badge: active.plan_badge,
        accent: active.plan_accent,
        benefits: active.plan_benefits,
        tagline: active.plan_tagline,
        price_cents: 0,
        duration_days: 0,
        active: 1,
        recommended: 0,
      })
    : normalizePlan(free) || null;
  return {
    plan,
    membership: active
      ? {
          id: active.id,
          plan_id: active.plan_id,
          plan_code: active.plan_code,
          status: active.status,
          start_at: active.start_at,
          expires_at: active.expires_at,
          auto_renew: Boolean(active.auto_renew),
        }
      : null,
    is_paid: Boolean(active && Number(active.plan_level) > 0),
    level: active ? Number(active.plan_level) : 0,
  };
}

export function serializeUser(user, { viewer = null, includePrivate = false, withMembership = true } = {}) {
  if (!user) return null;
  const isSelf = viewer && Number(viewer.id) === Number(user.id);
  const isAdmin = viewer && viewer.role === 'admin';
  const privacy = parsePrivacy(user);
  const canSeePrivate = includePrivate || isSelf || isAdmin;
  const out = {
    id: user.id,
    name: user.name,
    avatar: user.avatar,
    headline: user.headline,
    occupation: user.occupation,
    company: user.company,
    location: privacy.show_location || canSeePrivate ? user.location : '',
    bio: user.bio,
    website: user.website,
    role: user.role,
    status: user.status,
    member_no: user.member_no,
    identity_tags: parseJson(user.identity_tags, []),
    need_tags: parseJson(user.need_tags, []),
    skills: parseJson(user.skills, []),
    profile_completed: Boolean(user.profile_completed),
    points: user.points,
    ai_tokens: user.ai_tokens,
    created_at: user.created_at,
    last_active_at: user.last_active_at,
    privacy,
    show_contact: canSeePrivate,
    email: canSeePrivate || privacy.show_email ? user.email : null,
    phone: canSeePrivate || privacy.show_phone ? user.phone : null,
    wechat_linked: Boolean(user.wechat_openid),
  };
  if (withMembership) {
    const info = getMembershipInfo(user.id);
    out.membership = info;
    out.tier = info.plan
      ? {
          code: info.plan.code,
          name: info.plan.name,
          name_en: info.plan.name_en,
          level: info.plan.level,
          badge: info.plan.badge,
          accent: info.plan.accent,
          expires_at: info.membership?.expires_at || null,
        }
      : { code: 'explorer', name: '探索会员', name_en: 'Explorer', level: 0, badge: 'EXPLORER', accent: '#8B8F9A', expires_at: null };
  }
  return out;
}

export function getProjects(userId) {
  return all('SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC', userId);
}

export function getFullUser(user) {
  if (!user) return null;
  return {
    ...serializeUser(user, { viewer: user, includePrivate: true, withMembership: false }),
    privacy: parsePrivacy(user),
    projects: getProjects(user.id),
  };
}
