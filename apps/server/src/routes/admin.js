import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { adminRequired, authRequired, getMembershipInfo, normalizePlan, serializeUser } from '../lib/auth.js';
import { ApiError, pagination, toCsv, route, maskSecret } from '../lib/util.js';
import { parse } from '../lib/validate.js';
import { getSetting, setSetting, getPaymentConfig, DEFAULT_SETTINGS } from '../lib/settings.js';
import { adjustPoints, awardPoints } from '../services/points.js';
import { getEvent, listEvents, verifyCheckin, extractQrToken } from '../services/events.js';

const router = Router();
router.use(authRequired, adminRequired);

/* ---------------------------------- helpers --------------------------------- */

function sendCsv(res, filename, columns, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(toCsv(rows, columns));
}

function dateRange(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function userTierName(plan, membership) {
  if (!membership || !plan) return '探索会员';
  if (plan.level > 0) return plan.name;
  return '探索会员';
}

/* ----------------------------------- stats ---------------------------------- */

router.get('/stats', route((_req, res) => {
  const now = nowIso();
  const last7 = dateRange(7);
  const last30 = dateRange(30);

  const totalUsers = Number(get('SELECT COUNT(*) AS c FROM users')?.c || 0);
  const newUsers7 = Number(get('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?', last7)?.c || 0);
  const newUsers30 = Number(get('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?', last30)?.c || 0);
  const activeUsers7 = Number(get('SELECT COUNT(*) AS c FROM users WHERE last_active_at >= ?', last7)?.c || 0);
  const paidMembers = Number(
    get(
      `SELECT COUNT(DISTINCT m.user_id) AS c FROM memberships m JOIN membership_plans p ON p.id = m.plan_id
       WHERE m.status = 'active' AND m.expires_at > ? AND p.level > 0`,
      now,
    )?.c || 0,
  );
  const revenueTotal = Number(get("SELECT COALESCE(SUM(amount_cents), 0) AS v FROM orders WHERE status = 'paid'")?.v || 0);
  const revenue30 = Number(
    get("SELECT COALESCE(SUM(amount_cents), 0) AS v FROM orders WHERE status = 'paid' AND paid_at >= ?", last30)?.v || 0,
  );
  const paidOrders = Number(get("SELECT COUNT(*) AS c FROM orders WHERE status = 'paid'")?.c || 0);
  const pendingOrders = Number(get("SELECT COUNT(*) AS c FROM orders WHERE status = 'pending'")?.c || 0);

  const eventsTotal = Number(get("SELECT COUNT(*) AS c FROM events WHERE status = 'published'")?.c || 0);
  const upcomingEvents = Number(get("SELECT COUNT(*) AS c FROM events WHERE status = 'published' AND end_at >= ?", now)?.c || 0);
  const registrations = Number(
    get("SELECT COUNT(*) AS c FROM event_registrations WHERE status IN ('registered','checked_in')")?.c || 0,
  );
  const checkins = Number(get("SELECT COUNT(*) AS c FROM event_registrations WHERE status = 'checked_in'")?.c || 0);

  const publishedPosts = Number(get("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'")?.c || 0);
  const pendingPosts = Number(get("SELECT COUNT(*) AS c FROM posts WHERE status = 'pending'")?.c || 0);
  const newLeads = Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'new'")?.c || 0);
  const totalLeads = Number(get('SELECT COUNT(*) AS c FROM leads')?.c || 0);
  const pointsIssued = Number(get('SELECT COALESCE(SUM(amount), 0) AS v FROM points_ledger WHERE amount > 0')?.v || 0);
  const pointsRedeemed = Number(get('SELECT COALESCE(SUM(-amount), 0) AS v FROM points_ledger WHERE amount < 0')?.v || 0);
  const tokensIssued = Number(get('SELECT COALESCE(SUM(ai_tokens), 0) AS v FROM users')?.v || 0);

  // 14-day series
  const series = [];
  const dayMap = new Map();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const item = { date: d, label: d.slice(5), registrations: 0, revenue_cents: 0, orders: 0 };
    series.push(item);
    dayMap.set(d, item);
  }
  const regRows = all(
    'SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS c FROM users WHERE created_at >= ? GROUP BY d',
    dateRange(14),
  );
  for (const row of regRows) {
    const item = dayMap.get(row.d);
    if (item) item.registrations = Number(row.c);
  }
  const orderRows = all(
    "SELECT substr(paid_at, 1, 10) AS d, COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS v FROM orders WHERE status = 'paid' AND paid_at >= ? GROUP BY d",
    dateRange(14),
  );
  for (const row of orderRows) {
    const item = dayMap.get(row.d);
    if (item) {
      item.orders = Number(row.c);
      item.revenue_cents = Number(row.v);
    }
  }

  const planDistribution = all(
    `SELECT p.code, p.name, p.name_en, p.level, p.accent, COUNT(m.id) AS count
     FROM memberships m JOIN membership_plans p ON p.id = m.plan_id
     WHERE m.status = 'active' AND m.expires_at > ? GROUP BY p.id ORDER BY p.level DESC`,
    now,
  ).map((row) => ({ ...row, count: Number(row.count) }));

  // identity tag distribution
  const tagCounts = new Map();
  for (const row of all("SELECT identity_tags FROM users WHERE status = 'active'")) {
    for (const tag of parseJson(row.identity_tags, [])) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag, count]) => ({ tag, count }));

  const recentOrders = all(
    `SELECT o.id, o.order_no, o.type, o.title, o.amount_cents, o.status, o.created_at, u.name AS user_name
     FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 6`,
  );
  const recentLeads = all(
    `SELECT l.id, l.name, l.company, l.status, l.message, l.created_at, s.title AS service_title
     FROM leads l LEFT JOIN services s ON s.id = l.service_id ORDER BY l.id DESC LIMIT 5`,
  );
  const recentUsers = all(
    `SELECT id, name, email, phone, occupation, company, location, avatar, member_no, created_at
     FROM users ORDER BY id DESC LIMIT 6`,
  );

  res.json({
    overview: {
      total_users: totalUsers,
      new_users_7d: newUsers7,
      new_users_30d: newUsers30,
      active_users_7d: activeUsers7,
      paid_members: paidMembers,
      conversion_rate: totalUsers ? paidMembers / totalUsers : 0,
      revenue_total_cents: revenueTotal,
      revenue_30d_cents: revenue30,
      paid_orders: paidOrders,
      pending_orders: pendingOrders,
      avg_order_cents: paidOrders ? Math.round(revenueTotal / paidOrders) : 0,
      events_total: eventsTotal,
      upcoming_events: upcomingEvents,
      registrations,
      checkins,
      checkin_rate: registrations ? checkins / registrations : 0,
      published_posts: publishedPosts,
      pending_posts: pendingPosts,
      new_leads: newLeads,
      total_leads: totalLeads,
      points_issued: pointsIssued,
      points_redeemed: pointsRedeemed,
      tokens_issued: tokensIssued,
    },
    series,
    plan_distribution: planDistribution,
    top_tags: topTags,
    recent_orders: recentOrders,
    recent_leads: recentLeads,
    recent_users: recentUsers,
  });
}));

/* ----------------------------------- users ---------------------------------- */

router.get('/users', route((req, res) => {
  const { page, limit, offset } = pagination(req, 15, 100);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.q) {
    where.push('(name LIKE ? OR email LIKE ? OR phone LIKE ? OR company LIKE ? OR occupation LIKE ? OR member_no LIKE ?)');
    const like = `%${String(req.query.q).trim().slice(0, 50)}%`;
    params.push(like, like, like, like, like, like);
  }
  if (req.query.status) {
    where.push('status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.role) {
    where.push('role = ?');
    params.push(String(req.query.role));
  }
  if (req.query.paid === '1') {
    where.push(
      "EXISTS (SELECT 1 FROM memberships m JOIN membership_plans p ON p.id = m.plan_id WHERE m.user_id = users.id AND m.status = 'active' AND m.expires_at > ? AND p.level > 0)",
    );
    params.push(nowIso());
  }
  const whereSql = where.join(' AND ');
  const total = Number(get(`SELECT COUNT(*) AS c FROM users WHERE ${whereSql}`, ...params)?.c || 0);
  const rows = all(`SELECT * FROM users WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, limit, offset);
  const items = rows.map((u) => {
    const membership = getMembershipInfo(u.id);
    const orderStats = get(
      "SELECT COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS spent FROM orders WHERE user_id = ? AND status = 'paid'",
      u.id,
    );
    return {
      ...serializeUser(u, { viewer: req.user, includePrivate: true, withMembership: false }),
      membership,
      tier_name: userTierName(membership.plan, membership.membership),
      orders_count: Number(orderStats?.c || 0),
      spent_cents: Number(orderStats?.spent || 0),
    };
  });
  res.json({
    items,
    total,
    page,
    limit,
    has_more: offset + items.length < total,
    counts: {
      total: Number(get('SELECT COUNT(*) AS c FROM users')?.c || 0),
      active: Number(get("SELECT COUNT(*) AS c FROM users WHERE status = 'active'")?.c || 0),
      banned: Number(get("SELECT COUNT(*) AS c FROM users WHERE status = 'banned'")?.c || 0),
      admins: Number(get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'")?.c || 0),
    },
  });
}));

router.patch('/users/:id', route((req, res) => {
  const body = parse(
    z.object({
      status: z.enum(['active', 'banned']).optional(),
      role: z.enum(['user', 'admin']).optional(),
    }),
    req.body,
  );
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw new ApiError(404, '用户不存在');
  if (Number(target.id) === Number(req.user.id) && (body.status === 'banned' || body.role === 'user')) {
    throw new ApiError(400, '不能停用自己的账号或移除自己的管理员权限');
  }
  if (body.status) run('UPDATE users SET status = ? WHERE id = ?', body.status, target.id);
  if (body.role) {
    if (body.role === 'user' && target.role === 'admin') {
      const admins = Number(get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND status = 'active'")?.c || 0);
      if (admins <= 1) throw new ApiError(400, '至少保留一名管理员');
    }
    run('UPDATE users SET role = ? WHERE id = ?', body.role, target.id);
    if (body.role === 'admin') {
      run("UPDATE users SET status = 'active' WHERE id = ?", target.id);
    }
  }
  res.json({ user: serializeUser(get('SELECT * FROM users WHERE id = ?', target.id), { viewer: req.user, includePrivate: true }) });
}));

router.post('/users/:id/points', route((req, res) => {
  const body = parse(
    z.object({
      amount: z.coerce.number().int().refine((v) => v !== 0, '积分数额不能为 0'),
      description: z.string().trim().max(100).optional().default('管理员调整'),
    }),
    req.body,
  );
  const target = get('SELECT id FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw new ApiError(404, '用户不存在');
  const balance = adjustPoints(target.id, body.amount, body.description);
  res.json({ ok: true, balance });
}));

router.post('/users/:id/membership', route((req, res) => {
  const body = parse(
    z.object({
      plan_id: z.coerce.number().int().positive(),
      duration_days: z.coerce.number().int().min(1).max(3650).optional(),
    }),
    req.body,
  );
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw new ApiError(404, '用户不存在');
  const plan = get('SELECT * FROM membership_plans WHERE id = ?', body.plan_id);
  if (!plan) throw new ApiError(404, '会员方案不存在');
  if (Number(plan.level) <= 0) throw new ApiError(400, '免费方案无需授予');
  const days = body.duration_days || Number(plan.duration_days) || 30;
  const now = nowIso();
  const active = get(
    "SELECT * FROM memberships WHERE user_id = ? AND status = 'active' AND expires_at > ? ORDER BY expires_at DESC LIMIT 1",
    target.id,
    now,
  );
  if (active && Number(active.plan_id) === Number(plan.id)) {
    const newExpiry = new Date(new Date(active.expires_at).getTime() + days * 86400000).toISOString();
    run('UPDATE memberships SET expires_at = ? WHERE id = ?', newExpiry, active.id);
  } else {
    if (active) run("UPDATE memberships SET status = 'expired' WHERE user_id = ? AND status = 'active'", target.id);
    const start = new Date();
    run(
      `INSERT INTO memberships (user_id, plan_id, plan_code, status, start_at, expires_at, auto_renew, created_at)
       VALUES (?, ?, ?, 'active', ?, ?, 0, ?)`,
      target.id,
      plan.id,
      plan.code,
      start.toISOString(),
      new Date(start.getTime() + days * 86400000).toISOString(),
      now,
    );
  }
  res.json({ ok: true, membership: getMembershipInfo(target.id) });
}));

router.get('/export/users', route((_req, res) => {
  const rows = all('SELECT * FROM users ORDER BY id DESC').map((u) => {
    const membership = getMembershipInfo(u.id);
    const stats = get(
      "SELECT COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS spent FROM orders WHERE user_id = ? AND status = 'paid'",
      u.id,
    );
    return {
      id: u.id,
      member_no: u.member_no,
      name: u.name,
      email: u.email,
      phone: u.phone,
      tier: userTierName(membership.plan, membership.membership),
      identity_tags: parseJson(u.identity_tags, []).join(' / '),
      need_tags: parseJson(u.need_tags, []).join(' / '),
      points: u.points,
      ai_tokens: u.ai_tokens,
      status: u.status,
      role: u.role,
      orders: Number(stats?.c || 0),
      spent_yuan: (Number(stats?.spent || 0) / 100).toFixed(2),
      created_at: u.created_at,
      last_active_at: u.last_active_at,
    };
  });
  sendCsv(
    res,
    `users-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'id', label: 'ID' },
      { key: 'member_no', label: '会员编号' },
      { key: 'name', label: '姓名' },
      { key: 'email', label: '邮箱' },
      { key: 'phone', label: '手机号' },
      { key: 'tier', label: '会员等级' },
      { key: 'identity_tags', label: '身份标签' },
      { key: 'need_tags', label: '需求标签' },
      { key: 'points', label: '积分' },
      { key: 'ai_tokens', label: 'AI Tokens' },
      { key: 'status', label: '状态' },
      { key: 'role', label: '角色' },
      { key: 'orders', label: '付费订单数' },
      { key: 'spent_yuan', label: '累计消费(元)' },
      { key: 'created_at', label: '注册时间' },
      { key: 'last_active_at', label: '最近活跃' },
    ],
    rows,
  );
}));

/* ------------------------------ content / posts ------------------------------ */

function adminAuthor(authorId) {
  const u = get('SELECT id, name, avatar, headline, member_no FROM users WHERE id = ?', authorId);
  return u || null;
}

function adminPost(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    type: row.type,
    title: row.title,
    content: row.content,
    tags: parseJson(row.tags, []),
    status: row.status,
    like_count: row.like_count,
    comment_count: row.comment_count,
    is_pinned: Boolean(row.is_pinned),
    review_note: row.review_note,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: adminAuthor(row.user_id),
  };
}

router.get('/posts', route((req, res) => {
  const { page, limit, offset } = pagination(req, 12, 100);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.status) {
    where.push('p.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.type) {
    where.push('p.type = ?');
    params.push(String(req.query.type));
  }
  if (req.query.q) {
    where.push('(p.title LIKE ? OR p.content LIKE ?)');
    const like = `%${String(req.query.q).trim().slice(0, 50)}%`;
    params.push(like, like);
  }
  const whereSql = where.join(' AND ');
  const total = Number(get(`SELECT COUNT(*) AS c FROM posts p WHERE ${whereSql}`, ...params)?.c || 0);
  const rows = all(
    `SELECT p.* FROM posts p WHERE ${whereSql} ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END, p.id DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({
    items: rows.map(adminPost),
    total,
    page,
    limit,
    has_more: offset + rows.length < total,
    counts: {
      published: Number(get("SELECT COUNT(*) AS c FROM posts WHERE status = 'published'")?.c || 0),
      pending: Number(get("SELECT COUNT(*) AS c FROM posts WHERE status = 'pending'")?.c || 0),
      rejected: Number(get("SELECT COUNT(*) AS c FROM posts WHERE status = 'rejected'")?.c || 0),
    },
  });
}));

router.patch('/posts/:id', route((req, res) => {
  const body = parse(
    z.object({
      status: z.enum(['published', 'rejected', 'pending']).optional(),
      review_note: z.string().trim().max(300).optional(),
      is_pinned: z.coerce.number().int().min(0).max(1).optional(),
    }),
    req.body,
  );
  const post = get('SELECT * FROM posts WHERE id = ?', Number(req.params.id));
  if (!post) throw new ApiError(404, '内容不存在');
  const nextStatus = body.status || post.status;
  const becamePublished = post.status !== 'published' && nextStatus === 'published';
  run(
    'UPDATE posts SET status = ?, review_note = ?, is_pinned = ?, reviewed_by = ?, updated_at = ? WHERE id = ?',
    nextStatus,
    body.review_note ?? post.review_note,
    body.is_pinned ?? post.is_pinned,
    req.user.id,
    nowIso(),
    post.id,
  );
  let pointsAwarded = 0;
  if (becamePublished) {
    const result = awardPoints(post.user_id, 'publish_post', {
      kind: 'task',
      description: '社区内容审核通过',
      refId: `post:${post.id}`,
    });
    if (result.awarded) pointsAwarded = result.points;
  }
  const fresh = get('SELECT * FROM posts WHERE id = ?', post.id);
  res.json({ post: adminPost(fresh), points_awarded: pointsAwarded });
}));

router.delete('/posts/:id', route((req, res) => {
  const post = get('SELECT * FROM posts WHERE id = ?', Number(req.params.id));
  if (!post) throw new ApiError(404, '内容不存在');
  run('DELETE FROM posts WHERE id = ?', post.id);
  res.json({ ok: true });
}));

router.get('/comments', route((req, res) => {
  const { page, limit, offset } = pagination(req, 20, 100);
  const rows = all(
    `SELECT c.*, p.title AS post_title, u.name AS user_name, u.member_no
     FROM comments c JOIN posts p ON p.id = c.post_id JOIN users u ON u.id = c.user_id
     ORDER BY c.id DESC LIMIT ? OFFSET ?`,
    limit,
    offset,
  );
  const total = Number(get('SELECT COUNT(*) AS c FROM comments')?.c || 0);
  res.json({ items: rows, total, page, limit, has_more: offset + rows.length < total });
}));

router.delete('/comments/:id', route((req, res) => {
  const comment = get('SELECT * FROM comments WHERE id = ?', Number(req.params.id));
  if (!comment) throw new ApiError(404, '评论不存在');
  tx(() => {
    run('DELETE FROM comments WHERE id = ?', comment.id);
    run('UPDATE posts SET comment_count = MAX(comment_count - 1, 0) WHERE id = ?', comment.post_id);
  });
  res.json({ ok: true });
}));

/* ---------------------------------- events ---------------------------------- */

const agendaItemSchema = z.object({
  time: z.string().trim().max(30).optional().default(''),
  title: z.string().trim().max(120).optional().default(''),
  speaker: z.string().trim().max(80).optional().default(''),
});

const speakerSchema = z.object({
  name: z.string().trim().max(80).optional().default(''),
  role: z.string().trim().max(160).optional().default(''),
  bio: z.string().trim().max(400).optional().default(''),
  avatar: z.string().trim().max(500).optional().default(''),
});

const eventSchema = z.object({
  title: z.string().trim().min(2, '活动标题至少 2 个字符').max(120),
  title_en: z.string().trim().max(160).optional().default(''),
  category: z.string().trim().max(30).optional().default('Meetup'),
  city: z.string().trim().max(40).optional().default(''),
  venue: z.string().trim().max(100).optional().default(''),
  address: z.string().trim().max(200).optional().default(''),
  cover_style: z.enum(['aurora', 'lime', 'coral', 'blue', 'ink']).optional().default('aurora'),
  start_at: z.string().trim().min(10, '请填写开始时间'),
  end_at: z.string().trim().min(10, '请填写结束时间'),
  capacity: z.coerce.number().int().min(1).max(100000).optional().default(60),
  price_cents: z.coerce.number().int().min(0).optional().default(0),
  member_price_cents: z.coerce.number().int().min(0).optional().default(0),
  summary: z.string().trim().max(400).optional().default(''),
  description: z.string().trim().max(8000).optional().default(''),
  agenda: z.array(agendaItemSchema).max(30).optional().default([]),
  speakers: z.array(speakerSchema).max(20).optional().default([]),
  status: z.enum(['draft', 'published', 'ended', 'cancelled']).optional().default('draft'),
});

function eventRowForParse(row) {
  const normalized = {
    ...row,
    agenda: parseJson(row.agenda, []),
    speakers: parseJson(row.speakers, []),
  };
  delete normalized.id;
  delete normalized.created_at;
  delete normalized.registered_count;
  delete normalized.checked_in_count;
  delete normalized.remaining;
  delete normalized.is_paid_member;
  delete normalized.my_price_cents;
  delete normalized.my_ticket_type;
  delete normalized.is_registered;
  delete normalized.my_registration_status;
  delete normalized.my_registration_id;
  return normalized;
}

function assertEventDates(data) {
  if (Number.isNaN(Date.parse(data.start_at)) || Number.isNaN(Date.parse(data.end_at))) {
    throw new ApiError(400, '活动时间格式不正确');
  }
  if (new Date(data.end_at) <= new Date(data.start_at)) throw new ApiError(400, '结束时间必须晚于开始时间');
}

router.get('/events', route((_req, res) => {
  res.json({ events: listEvents({ includeAll: true }) });
}));

router.post('/events', route((req, res) => {
  const data = parse(eventSchema, req.body);
  assertEventDates(data);
  const info = run(
    `INSERT INTO events (title, title_en, category, city, venue, address, cover_style, start_at, end_at, capacity,
                         price_cents, member_price_cents, summary, description, agenda, speakers, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.title,
    data.title_en,
    data.category,
    data.city,
    data.venue,
    data.address,
    data.cover_style,
    new Date(data.start_at).toISOString(),
    new Date(data.end_at).toISOString(),
    data.capacity,
    data.price_cents,
    data.member_price_cents,
    data.summary,
    data.description,
    JSON.stringify(data.agenda),
    JSON.stringify(data.speakers),
    data.status,
    nowIso(),
  );
  res.status(201).json({ event: getEvent(info.lastInsertRowid) });
}));

router.patch('/events/:id', route((req, res) => {
  const existing = get('SELECT * FROM events WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '活动不存在');
  const merged = { ...eventRowForParse(existing), ...req.body };
  const data = parse(eventSchema, merged);
  assertEventDates(data);
  run(
    `UPDATE events SET title = ?, title_en = ?, category = ?, city = ?, venue = ?, address = ?, cover_style = ?,
     start_at = ?, end_at = ?, capacity = ?, price_cents = ?, member_price_cents = ?, summary = ?, description = ?,
     agenda = ?, speakers = ?, status = ? WHERE id = ?`,
    data.title,
    data.title_en,
    data.category,
    data.city,
    data.venue,
    data.address,
    data.cover_style,
    new Date(data.start_at).toISOString(),
    new Date(data.end_at).toISOString(),
    data.capacity,
    data.price_cents,
    data.member_price_cents,
    data.summary,
    data.description,
    JSON.stringify(data.agenda),
    JSON.stringify(data.speakers),
    data.status,
    existing.id,
  );
  res.json({ event: getEvent(existing.id) });
}));

router.delete('/events/:id', route((req, res) => {
  const existing = get('SELECT * FROM events WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '活动不存在');
  const regs = Number(get('SELECT COUNT(*) AS c FROM event_registrations WHERE event_id = ?', existing.id)?.c || 0);
  if (regs > 0) throw new ApiError(400, '该活动已有报名记录，建议把状态改为「已取消」而不是删除');
  run('DELETE FROM events WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

router.get('/events/:id/registrations', route((req, res) => {
  const event = get('SELECT * FROM events WHERE id = ?', Number(req.params.id));
  if (!event) throw new ApiError(404, '活动不存在');
  const rows = all(
    `SELECT r.*, u.name AS user_name, u.avatar, u.member_no, u.email, u.phone
     FROM event_registrations r JOIN users u ON u.id = r.user_id
     WHERE r.event_id = ? ORDER BY r.id DESC`,
    event.id,
  ).map((r) => ({ ...r, answers: parseJson(r.answers, {}) }));
  res.json({ event, registrations: rows });
}));

router.post('/events/:id/checkin', route((req, res) => {
  const eventId = Number(req.params.id);
  const event = get('SELECT * FROM events WHERE id = ?', eventId);
  if (!event) throw new ApiError(404, '活动不存在');
  const body = parse(
    z.object({
      qr_payload: z.string().trim().optional(),
      registration_id: z.coerce.number().int().positive().optional(),
    }),
    req.body,
  );
  let payload = body.qr_payload || '';
  if (!payload && body.registration_id) {
    const reg = get('SELECT qr_token FROM event_registrations WHERE id = ? AND event_id = ?', body.registration_id, eventId);
    if (!reg) throw new ApiError(404, '报名记录不存在');
    payload = reg.qr_token;
  }
  if (!payload) throw new ApiError(400, '请扫描票券二维码或输入票券内容');
  const result = verifyCheckin(payload, req.user, eventId);
  let pointsAwarded = 0;
  if (result.registration?.user_id && !result.already_checked_in) {
    const award = awardPoints(result.registration.user_id, 'event_checkin', {
      kind: 'event',
      refId: `event:${eventId}`,
      description: `现场签到：${event.title}`,
      oncePerRef: true,
    });
    if (award.awarded) pointsAwarded = award.points;
  }
  res.json({ ...result, points_awarded: pointsAwarded });
}));

router.get('/export/registrations', route((_req, res) => {
  const rows = all(
    `SELECT r.id, r.ticket_no, r.ticket_type, r.price_cents, r.status, r.created_at, r.checked_in_at,
            e.title AS event_title, e.start_at, u.name AS user_name, u.member_no, u.phone, u.email
     FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN users u ON u.id = r.user_id
     ORDER BY r.id DESC`,
  ).map((r) => ({ ...r, price_yuan: (r.price_cents / 100).toFixed(2) }));
  sendCsv(
    res,
    `event-registrations-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'id', label: 'ID' },
      { key: 'ticket_no', label: '票号' },
      { key: 'event_title', label: '活动' },
      { key: 'start_at', label: '活动时间' },
      { key: 'user_name', label: '用户' },
      { key: 'member_no', label: '会员编号' },
      { key: 'phone', label: '手机号' },
      { key: 'email', label: '邮箱' },
      { key: 'ticket_type', label: '票种' },
      { key: 'price_yuan', label: '实付(元)' },
      { key: 'status', label: '状态' },
      { key: 'created_at', label: '报名时间' },
      { key: 'checked_in_at', label: '签到时间' },
    ],
    rows,
  );
}));

/* ---------------------------------- orders ---------------------------------- */

router.get('/orders', route((req, res) => {
  const { page, limit, offset } = pagination(req, 15, 100);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.status) {
    where.push('o.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.type) {
    where.push('o.type = ?');
    params.push(String(req.query.type));
  }
  if (req.query.q) {
    where.push('(o.order_no LIKE ? OR o.title LIKE ? OR u.name LIKE ? OR u.email LIKE ?)');
    const like = `%${String(req.query.q).trim().slice(0, 50)}%`;
    params.push(like, like, like, like);
  }
  const whereSql = where.join(' AND ');
  const total = Number(
    get(`SELECT COUNT(*) AS c FROM orders o JOIN users u ON u.id = o.user_id WHERE ${whereSql}`, ...params)?.c || 0,
  );
  const items = all(
    `SELECT o.*, u.name AS user_name, u.email AS user_email, u.member_no
     FROM orders o JOIN users u ON u.id = o.user_id WHERE ${whereSql} ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  ).map((o) => ({ ...o, meta: parseJson(o.meta, {}) }));
  res.json({ items, total, page, limit, has_more: offset + items.length < total });
}));

router.patch('/orders/:id', route((req, res) => {
  const body = parse(z.object({ action: z.enum(['cancel', 'refund']) }), req.body);
  const order = get('SELECT * FROM orders WHERE id = ?', Number(req.params.id));
  if (!order) throw new ApiError(404, '订单不存在');
  if (body.action === 'cancel') {
    if (order.status !== 'pending') throw new ApiError(400, '只有待支付订单可以取消');
    run("UPDATE orders SET status = 'cancelled' WHERE id = ?", order.id);
  } else {
    if (order.status !== 'paid') throw new ApiError(400, '只有已支付订单可以标记退款');
    tx(() => {
      run("UPDATE orders SET status = 'refunded' WHERE id = ?", order.id);
      if (order.type === 'event') {
        run("UPDATE event_registrations SET status = 'cancelled' WHERE order_id = ?", order.id);
      }
    });
  }
  res.json({
    ok: true,
    order: { ...get('SELECT * FROM orders WHERE id = ?', order.id), meta: parseJson(get('SELECT meta FROM orders WHERE id = ?', order.id).meta, {}) },
    note: body.action === 'refund' ? '已标记退款；微信支付真实退款请通过商户平台或调用退款 API 完成，会员权益需人工处理' : '',
  });
}));

router.get('/export/orders', route((_req, res) => {
  const rows = all(
    `SELECT o.*, u.name AS user_name, u.email AS user_email, u.member_no
     FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC`,
  ).map((o) => ({
    ...o,
    original_yuan: (o.original_amount_cents / 100).toFixed(2),
    discount_yuan: (o.discount_cents / 100).toFixed(2),
    amount_yuan: (o.amount_cents / 100).toFixed(2),
  }));
  sendCsv(
    res,
    `orders-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'order_no', label: '订单号' },
      { key: 'type', label: '类型' },
      { key: 'title', label: '标题' },
      { key: 'user_name', label: '用户' },
      { key: 'user_email', label: '邮箱' },
      { key: 'member_no', label: '会员编号' },
      { key: 'original_yuan', label: '原价(元)' },
      { key: 'discount_yuan', label: '优惠(元)' },
      { key: 'amount_yuan', label: '实付(元)' },
      { key: 'promo_code', label: '优惠码' },
      { key: 'status', label: '状态' },
      { key: 'pay_channel', label: '支付渠道' },
      { key: 'transaction_id', label: '交易号' },
      { key: 'paid_at', label: '支付时间' },
      { key: 'created_at', label: '创建时间' },
    ],
    rows,
  );
}));

/* ------------------------------ points & benefits ---------------------------- */

router.get('/points/rules', route((_req, res) => {
  res.json({ rules: all('SELECT * FROM points_rules ORDER BY sort ASC, id ASC') });
}));

router.patch('/points/rules/:id', route((req, res) => {
  const existing = get('SELECT * FROM points_rules WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '积分规则不存在');
  const schema = z.object({
    name: z.string().trim().min(1).max(60),
    points: z.coerce.number().int().min(0).max(100000),
    frequency: z.enum(['daily', 'once', 'unlimited']),
    description: z.string().trim().max(300).optional().default(''),
    active: z.coerce.number().int().min(0).max(1),
    sort: z.coerce.number().int().min(0).max(9999).optional().default(0),
  });
  const data = parse(schema, { ...existing, ...req.body });
  run(
    'UPDATE points_rules SET name = ?, points = ?, frequency = ?, description = ?, active = ?, sort = ? WHERE id = ?',
    data.name,
    data.points,
    data.frequency,
    data.description,
    data.active,
    data.sort,
    existing.id,
  );
  res.json({ rule: get('SELECT * FROM points_rules WHERE id = ?', existing.id) });
}));

const benefitSchema = z.object({
  title: z.string().trim().min(2, '权益名称至少 2 个字符').max(80),
  title_en: z.string().trim().max(120).optional().default(''),
  provider: z.string().trim().max(60).optional().default('AI Gravity'),
  description: z.string().trim().max(500).optional().default(''),
  cost_points: z.coerce.number().int().min(0).max(1000000),
  token_amount: z.coerce.number().int().min(0).max(1000000000).optional().default(0),
  kind: z.enum(['token', 'credit', 'coupon', 'service']).optional().default('token'),
  stock: z.coerce.number().int().min(0).max(1000000).optional().default(0),
  active: z.coerce.number().int().min(0).max(1).optional().default(1),
  sort: z.coerce.number().int().min(0).max(9999).optional().default(0),
  icon: z.string().trim().max(40).optional().default('cpu'),
  fulfillment: z.enum(['auto', 'manual']).optional().default('auto'),
});

router.get('/points/benefits', route((_req, res) => {
  res.json({ benefits: all('SELECT * FROM ai_benefits ORDER BY sort ASC, id ASC') });
}));

router.post('/points/benefits', route((req, res) => {
  const data = parse(benefitSchema, req.body);
  const info = run(
    `INSERT INTO ai_benefits (title, title_en, provider, description, cost_points, token_amount, kind, stock, active, sort, icon, fulfillment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.title,
    data.title_en,
    data.provider,
    data.description,
    data.cost_points,
    data.token_amount,
    data.kind,
    data.stock,
    data.active,
    data.sort,
    data.icon,
    data.fulfillment,
    nowIso(),
  );
  res.status(201).json({ benefit: get('SELECT * FROM ai_benefits WHERE id = ?', info.lastInsertRowid) });
}));

router.patch('/points/benefits/:id', route((req, res) => {
  const existing = get('SELECT * FROM ai_benefits WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '权益不存在');
  const data = parse(benefitSchema, { ...existing, ...req.body });
  run(
    `UPDATE ai_benefits SET title = ?, title_en = ?, provider = ?, description = ?, cost_points = ?, token_amount = ?,
     kind = ?, stock = ?, active = ?, sort = ?, icon = ?, fulfillment = ? WHERE id = ?`,
    data.title,
    data.title_en,
    data.provider,
    data.description,
    data.cost_points,
    data.token_amount,
    data.kind,
    data.stock,
    data.active,
    data.sort,
    data.icon,
    data.fulfillment,
    existing.id,
  );
  res.json({ benefit: get('SELECT * FROM ai_benefits WHERE id = ?', existing.id) });
}));

router.delete('/points/benefits/:id', route((req, res) => {
  const existing = get('SELECT * FROM ai_benefits WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '权益不存在');
  const used = Number(get('SELECT COUNT(*) AS c FROM redemptions WHERE benefit_id = ?', existing.id)?.c || 0);
  if (used > 0) {
    run('UPDATE ai_benefits SET active = 0 WHERE id = ?', existing.id);
    return res.json({ ok: true, soft_deleted: true });
  }
  run('DELETE FROM ai_benefits WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

router.get('/points/redemptions', route((req, res) => {
  const { page, limit, offset } = pagination(req, 15, 100);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.status) {
    where.push('r.status = ?');
    params.push(String(req.query.status));
  }
  const whereSql = where.join(' AND ');
  const total = Number(get(`SELECT COUNT(*) AS c FROM redemptions r WHERE ${whereSql}`, ...params)?.c || 0);
  const items = all(
    `SELECT r.*, u.name AS user_name, u.member_no, b.title AS benefit_title, b.kind AS benefit_kind,
            b.token_amount AS token_amount, b.fulfillment AS benefit_fulfillment
     FROM redemptions r JOIN users u ON u.id = r.user_id JOIN ai_benefits b ON b.id = r.benefit_id
     WHERE ${whereSql} ORDER BY r.id DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  ).map((r) => ({ ...r, payload: parseJson(r.payload, {}) }));
  res.json({ items, total, page, limit, has_more: offset + items.length < total });
}));

router.patch('/points/redemptions/:id', route((req, res) => {
  const body = parse(z.object({ status: z.enum(['fulfilled', 'pending', 'cancelled']) }), req.body);
  const redemption = get('SELECT * FROM redemptions WHERE id = ?', Number(req.params.id));
  if (!redemption) throw new ApiError(404, '兑换记录不存在');
  const benefit = get('SELECT * FROM ai_benefits WHERE id = ?', redemption.benefit_id);
  const oldStatus = redemption.status;
  if (oldStatus === body.status) {
    return res.json({ redemption: { ...redemption, payload: parseJson(redemption.payload, {}) }, unchanged: true });
  }
  tx(() => {
    if (body.status === 'cancelled') {
      const user = get('SELECT points, ai_tokens FROM users WHERE id = ?', redemption.user_id);
      let points = Number(user.points) + Number(redemption.cost_points);
      let tokens = Number(user.ai_tokens);
      if (oldStatus === 'fulfilled' && benefit.kind === 'token' && Number(benefit.token_amount) > 0) {
        tokens = Math.max(0, tokens - Number(benefit.token_amount));
      }
      run('UPDATE users SET points = ?, ai_tokens = ? WHERE id = ?', points, tokens, redemption.user_id);
      run(
        `INSERT INTO points_ledger (user_id, amount, balance_after, kind, description, ref_id, created_at)
         VALUES (?, ?, ?, 'refund', ?, ?, ?)`,
        redemption.user_id,
        redemption.cost_points,
        points,
        `兑换取消退还：${benefit.title}`,
        String(redemption.id),
        nowIso(),
      );
      run('UPDATE ai_benefits SET stock = stock + 1 WHERE id = ?', benefit.id);
      run("UPDATE redemptions SET status = 'cancelled' WHERE id = ?", redemption.id);
    } else if (body.status === 'fulfilled') {
      if (oldStatus === 'cancelled') throw new ApiError(400, '已取消的兑换不能再标记为已发放');
      const user = get('SELECT ai_tokens FROM users WHERE id = ?', redemption.user_id);
      if (benefit.kind === 'token' && Number(benefit.token_amount) > 0) {
        run('UPDATE users SET ai_tokens = ai_tokens + ? WHERE id = ?', Number(benefit.token_amount), redemption.user_id);
      }
      if (!redemption.voucher_code) {
        run("UPDATE redemptions SET voucher_code = ? WHERE id = ?", `MANUAL-${redemption.redemption_no}`, redemption.id);
      }
      run("UPDATE redemptions SET status = 'fulfilled' WHERE id = ?", redemption.id);
    } else {
      if (oldStatus === 'fulfilled' && benefit.kind === 'token' && Number(benefit.token_amount) > 0) {
        run(
          'UPDATE users SET ai_tokens = MAX(ai_tokens - ?, 0) WHERE id = ?',
          Number(benefit.token_amount),
          redemption.user_id,
        );
      }
      run("UPDATE redemptions SET status = 'pending' WHERE id = ?", redemption.id);
    }
  });
  const fresh = get('SELECT * FROM redemptions WHERE id = ?', redemption.id);
  res.json({ redemption: { ...fresh, payload: parseJson(fresh.payload, {}) } });
}));

router.get('/export/points', route((_req, res) => {
  const rows = all(
    `SELECT l.*, u.name AS user_name, u.member_no FROM points_ledger l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 5000`,
  );
  sendCsv(
    res,
    `points-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'id', label: 'ID' },
      { key: 'user_name', label: '用户' },
      { key: 'member_no', label: '会员编号' },
      { key: 'amount', label: '积分变动' },
      { key: 'balance_after', label: '变动后余额' },
      { key: 'kind', label: '类型' },
      { key: 'rule_code', label: '规则编码' },
      { key: 'description', label: '说明' },
      { key: 'created_at', label: '时间' },
    ],
    rows,
  );
}));

/* ---------------------------- services / cases / leads ---------------------- */

const serviceSchema = z.object({
  title: z.string().trim().min(2).max(80),
  title_en: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(40).optional().default(''),
  summary: z.string().trim().max(300).optional().default(''),
  summary_en: z.string().trim().max(400).optional().default(''),
  description: z.string().trim().max(4000).optional().default(''),
  deliverables: z.array(z.string().trim().max(80)).max(20).optional().default([]),
  price_from_cents: z.coerce.number().int().min(0).optional().default(0),
  icon: z.string().trim().max(40).optional().default('sparkles'),
  featured: z.coerce.number().int().min(0).max(1).optional().default(0),
  active: z.coerce.number().int().min(0).max(1).optional().default(1),
  sort: z.coerce.number().int().min(0).max(9999).optional().default(0),
});

const caseSchema = z.object({
  service_id: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2).max(100),
  client: z.string().trim().max(80).optional().default(''),
  industry: z.string().trim().max(60).optional().default(''),
  summary: z.string().trim().max(600).optional().default(''),
  metrics: z
    .array(z.object({ value: z.string().trim().max(30), label: z.string().trim().max(40) }))
    .max(8)
    .optional()
    .default([]),
  tags: z.array(z.string().trim().max(30)).max(10).optional().default([]),
  cover_style: z.enum(['aurora', 'lime', 'coral', 'blue', 'ink']).optional().default('lime'),
  active: z.coerce.number().int().min(0).max(1).optional().default(1),
  sort: z.coerce.number().int().min(0).max(9999).optional().default(0),
});

function serviceOut(row) {
  return { ...row, deliverables: parseJson(row.deliverables, []), featured: Boolean(row.featured), active: Boolean(row.active) };
}
function caseOut(row) {
  return { ...row, metrics: parseJson(row.metrics, []), tags: parseJson(row.tags, []), active: Boolean(row.active) };
}

router.get('/services', route((_req, res) => {
  res.json({
    services: all('SELECT * FROM services ORDER BY sort ASC, id ASC').map(serviceOut),
    cases: all('SELECT * FROM cases ORDER BY sort ASC, id ASC').map(caseOut),
  });
}));

router.post('/services', route((req, res) => {
  const data = parse(serviceSchema, req.body);
  const info = run(
    `INSERT INTO services (title, title_en, category, summary, summary_en, description, deliverables, price_from_cents, icon, featured, active, sort, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.title,
    data.title_en,
    data.category,
    data.summary,
    data.summary_en,
    data.description,
    JSON.stringify(data.deliverables),
    data.price_from_cents,
    data.icon,
    data.featured,
    data.active,
    data.sort,
    nowIso(),
  );
  res.status(201).json({ service: serviceOut(get('SELECT * FROM services WHERE id = ?', info.lastInsertRowid)) });
}));

router.patch('/services/:id', route((req, res) => {
  const existing = get('SELECT * FROM services WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '服务不存在');
  const data = parse(serviceSchema, { ...serviceOut(existing), ...req.body });
  run(
    `UPDATE services SET title = ?, title_en = ?, category = ?, summary = ?, summary_en = ?, description = ?,
     deliverables = ?, price_from_cents = ?, icon = ?, featured = ?, active = ?, sort = ? WHERE id = ?`,
    data.title,
    data.title_en,
    data.category,
    data.summary,
    data.summary_en,
    data.description,
    JSON.stringify(data.deliverables),
    data.price_from_cents,
    data.icon,
    data.featured,
    data.active,
    data.sort,
    existing.id,
  );
  res.json({ service: serviceOut(get('SELECT * FROM services WHERE id = ?', existing.id)) });
}));

router.delete('/services/:id', route((req, res) => {
  const existing = get('SELECT * FROM services WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '服务不存在');
  const leads = Number(get('SELECT COUNT(*) AS c FROM leads WHERE service_id = ?', existing.id)?.c || 0);
  if (leads > 0) {
    run('UPDATE services SET active = 0 WHERE id = ?', existing.id);
    return res.json({ ok: true, soft_deleted: true });
  }
  run('DELETE FROM services WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

router.post('/cases', route((req, res) => {
  const data = parse(caseSchema, req.body);
  const info = run(
    `INSERT INTO cases (service_id, title, client, industry, summary, metrics, tags, cover_style, active, sort, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.service_id || null,
    data.title,
    data.client,
    data.industry,
    data.summary,
    JSON.stringify(data.metrics),
    JSON.stringify(data.tags),
    data.cover_style,
    data.active,
    data.sort,
    nowIso(),
  );
  res.status(201).json({ case: caseOut(get('SELECT * FROM cases WHERE id = ?', info.lastInsertRowid)) });
}));

router.patch('/cases/:id', route((req, res) => {
  const existing = get('SELECT * FROM cases WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '案例不存在');
  const data = parse(caseSchema, { ...caseOut(existing), ...req.body });
  run(
    `UPDATE cases SET service_id = ?, title = ?, client = ?, industry = ?, summary = ?, metrics = ?, tags = ?,
     cover_style = ?, active = ?, sort = ? WHERE id = ?`,
    data.service_id || null,
    data.title,
    data.client,
    data.industry,
    data.summary,
    JSON.stringify(data.metrics),
    JSON.stringify(data.tags),
    data.cover_style,
    data.active,
    data.sort,
    existing.id,
  );
  res.json({ case: caseOut(get('SELECT * FROM cases WHERE id = ?', existing.id)) });
}));

router.delete('/cases/:id', route((req, res) => {
  const existing = get('SELECT * FROM cases WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '案例不存在');
  run('DELETE FROM cases WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

router.get('/leads', route((req, res) => {
  const { page, limit, offset } = pagination(req, 15, 100);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.status) {
    where.push('l.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.q) {
    where.push('(l.name LIKE ? OR l.company LIKE ? OR l.phone LIKE ? OR l.email LIKE ? OR l.message LIKE ?)');
    const like = `%${String(req.query.q).trim().slice(0, 50)}%`;
    params.push(like, like, like, like, like);
  }
  const whereSql = where.join(' AND ');
  const total = Number(get(`SELECT COUNT(*) AS c FROM leads l WHERE ${whereSql}`, ...params)?.c || 0);
  const items = all(
    `SELECT l.*, s.title AS service_title, u.member_no FROM leads l
     LEFT JOIN services s ON s.id = l.service_id LEFT JOIN users u ON u.id = l.user_id
     WHERE ${whereSql} ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({
    items,
    total,
    page,
    limit,
    has_more: offset + items.length < total,
    counts: {
      new: Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'new'")?.c || 0),
      contacted: Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'contacted'")?.c || 0),
      qualified: Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'qualified'")?.c || 0),
      won: Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'won'")?.c || 0),
      lost: Number(get("SELECT COUNT(*) AS c FROM leads WHERE status = 'lost'")?.c || 0),
    },
  });
}));

router.patch('/leads/:id', route((req, res) => {
  const existing = get('SELECT * FROM leads WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '需求不存在');
  const body = parse(
    z.object({
      status: z.enum(['new', 'contacted', 'qualified', 'won', 'lost']).optional(),
      notes: z.string().trim().max(2000).optional(),
    }),
    req.body,
  );
  run(
    'UPDATE leads SET status = ?, notes = ?, updated_at = ? WHERE id = ?',
    body.status ?? existing.status,
    body.notes ?? existing.notes,
    nowIso(),
    existing.id,
  );
  res.json({ lead: get('SELECT * FROM leads WHERE id = ?', existing.id) });
}));

router.get('/export/leads', route((_req, res) => {
  const rows = all(
    `SELECT l.*, s.title AS service_title FROM leads l LEFT JOIN services s ON s.id = l.service_id ORDER BY l.id DESC`,
  );
  sendCsv(
    res,
    `leads-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { key: 'id', label: 'ID' },
      { key: 'created_at', label: '提交时间' },
      { key: 'name', label: '称呼' },
      { key: 'company', label: '公司' },
      { key: 'phone', label: '手机号' },
      { key: 'email', label: '邮箱' },
      { key: 'service_title', label: '意向服务' },
      { key: 'budget', label: '预算' },
      { key: 'timeline', label: '时间计划' },
      { key: 'message', label: '需求描述' },
      { key: 'preferred_time', label: '期望沟通时间' },
      { key: 'status', label: '状态' },
      { key: 'notes', label: '跟进备注' },
    ],
    rows,
  );
}));

/* ------------------------------ plans & promos ------------------------------- */

const planSchema = z.object({
  code: z.string().trim().regex(/^[a-z0-9_]+$/, '编码只能包含小写字母、数字和下划线').max(30),
  name: z.string().trim().min(1).max(40),
  name_en: z.string().trim().max(60).optional().default(''),
  tagline: z.string().trim().max(120).optional().default(''),
  tagline_en: z.string().trim().max(160).optional().default(''),
  price_cents: z.coerce.number().int().min(0),
  original_price_cents: z.coerce.number().int().min(0).optional().default(0),
  duration_days: z.coerce.number().int().min(0).max(3650).optional().default(0),
  level: z.coerce.number().int().min(0).max(10).optional().default(0),
  badge: z.string().trim().max(30).optional().default(''),
  accent: z.string().trim().max(20).optional().default('#C8FF3D'),
  benefits: z.array(z.object({ zh: z.string().trim().max(120), en: z.string().trim().max(160).optional().default('') })).max(30).optional().default([]),
  recommended: z.coerce.number().int().min(0).max(1).optional().default(0),
  active: z.coerce.number().int().min(0).max(1).optional().default(1),
  sort: z.coerce.number().int().min(0).max(9999).optional().default(0),
});

router.get('/plans', route((_req, res) => {
  res.json({ plans: all('SELECT * FROM membership_plans ORDER BY sort ASC, id ASC').map(normalizePlan) });
}));

router.post('/plans', route((req, res) => {
  const data = parse(planSchema, req.body);
  if (get('SELECT id FROM membership_plans WHERE code = ?', data.code)) throw new ApiError(409, '方案编码已存在');
  if (data.level > 0 && data.price_cents <= 0) throw new ApiError(400, '付费方案价格必须大于 0');
  const info = run(
    `INSERT INTO membership_plans (code, name, name_en, tagline, tagline_en, price_cents, original_price_cents, duration_days, level, badge, accent, benefits, recommended, active, sort, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.code,
    data.name,
    data.name_en,
    data.tagline,
    data.tagline_en,
    data.price_cents,
    data.original_price_cents,
    data.duration_days,
    data.level,
    data.badge,
    data.accent,
    JSON.stringify(data.benefits),
    data.recommended,
    data.active,
    data.sort,
    nowIso(),
  );
  res.status(201).json({ plan: normalizePlan(get('SELECT * FROM membership_plans WHERE id = ?', info.lastInsertRowid)) });
}));

router.patch('/plans/:id', route((req, res) => {
  const existing = get('SELECT * FROM membership_plans WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '方案不存在');
  const data = parse(planSchema, { ...normalizePlan(existing), ...req.body });
  if (data.level > 0 && data.price_cents <= 0) throw new ApiError(400, '付费方案价格必须大于 0');
  if (data.code !== existing.code && get('SELECT id FROM membership_plans WHERE code = ? AND id != ?', data.code, existing.id)) {
    throw new ApiError(409, '方案编码已存在');
  }
  run(
    `UPDATE membership_plans SET code = ?, name = ?, name_en = ?, tagline = ?, tagline_en = ?, price_cents = ?,
     original_price_cents = ?, duration_days = ?, level = ?, badge = ?, accent = ?, benefits = ?, recommended = ?,
     active = ?, sort = ? WHERE id = ?`,
    data.code,
    data.name,
    data.name_en,
    data.tagline,
    data.tagline_en,
    data.price_cents,
    data.original_price_cents,
    data.duration_days,
    data.level,
    data.badge,
    data.accent,
    JSON.stringify(data.benefits),
    data.recommended,
    data.active,
    data.sort,
    existing.id,
  );
  res.json({ plan: normalizePlan(get('SELECT * FROM membership_plans WHERE id = ?', existing.id)) });
}));

router.delete('/plans/:id', route((req, res) => {
  const existing = get('SELECT * FROM membership_plans WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '方案不存在');
  if (existing.code === 'explorer') throw new ApiError(400, '免费探索会员方案为系统默认方案，不能删除');
  const used = Number(get('SELECT COUNT(*) AS c FROM memberships WHERE plan_id = ?', existing.id)?.c || 0);
  if (used > 0) {
    run('UPDATE membership_plans SET active = 0 WHERE id = ?', existing.id);
    return res.json({ ok: true, soft_deleted: true });
  }
  run('DELETE FROM membership_plans WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

const promoSchema = z.object({
  code: z.string().trim().min(2).max(30).transform((v) => v.toUpperCase()),
  name: z.string().trim().max(60).optional().default(''),
  type: z.enum(['percent', 'fixed']).optional().default('percent'),
  value: z.coerce.number().int().min(1),
  min_amount_cents: z.coerce.number().int().min(0).optional().default(0),
  scope: z.enum(['all', 'membership', 'event']).optional().default('all'),
  max_uses: z.coerce.number().int().min(0).optional().default(0),
  starts_at: z.string().trim().max(40).optional().default(''),
  ends_at: z.string().trim().max(40).optional().default(''),
  active: z.coerce.number().int().min(0).max(1).optional().default(1),
});

router.get('/promos', route((_req, res) => {
  res.json({ promos: all('SELECT * FROM promo_codes ORDER BY id DESC') });
}));

router.post('/promos', route((req, res) => {
  const data = parse(promoSchema, req.body);
  if (data.type === 'percent' && data.value > 100) throw new ApiError(400, '折扣百分比不能超过 100');
  if (get('SELECT id FROM promo_codes WHERE code = ?', data.code)) throw new ApiError(409, '优惠码已存在');
  const info = run(
    `INSERT INTO promo_codes (code, name, type, value, min_amount_cents, scope, max_uses, used_count, starts_at, ends_at, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    data.code,
    data.name,
    data.type,
    data.value,
    data.min_amount_cents,
    data.scope,
    data.max_uses,
    data.starts_at,
    data.ends_at,
    data.active,
    nowIso(),
  );
  res.status(201).json({ promo: get('SELECT * FROM promo_codes WHERE id = ?', info.lastInsertRowid) });
}));

router.patch('/promos/:id', route((req, res) => {
  const existing = get('SELECT * FROM promo_codes WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '优惠码不存在');
  const data = parse(promoSchema, { ...existing, ...req.body });
  if (data.type === 'percent' && data.value > 100) throw new ApiError(400, '折扣百分比不能超过 100');
  run(
    `UPDATE promo_codes SET code = ?, name = ?, type = ?, value = ?, min_amount_cents = ?, scope = ?, max_uses = ?,
     starts_at = ?, ends_at = ?, active = ? WHERE id = ?`,
    data.code,
    data.name,
    data.type,
    data.value,
    data.min_amount_cents,
    data.scope,
    data.max_uses,
    data.starts_at,
    data.ends_at,
    data.active,
    existing.id,
  );
  res.json({ promo: get('SELECT * FROM promo_codes WHERE id = ?', existing.id) });
}));

router.delete('/promos/:id', route((req, res) => {
  const existing = get('SELECT * FROM promo_codes WHERE id = ?', Number(req.params.id));
  if (!existing) throw new ApiError(404, '优惠码不存在');
  if (Number(existing.used_count) > 0) {
    run('UPDATE promo_codes SET active = 0 WHERE id = ?', existing.id);
    return res.json({ ok: true, soft_deleted: true });
  }
  run('DELETE FROM promo_codes WHERE id = ?', existing.id);
  res.json({ ok: true });
}));

/* --------------------------------- settings --------------------------------- */

function maskedSettings() {
  const ai = getSetting('ai_provider', DEFAULT_SETTINGS.ai_provider);
  const pay = getPaymentConfig();
  return {
    site: getSetting('site', DEFAULT_SETTINGS.site),
    moderation_posts_require_review: Boolean(getSetting('moderation_posts_require_review', false)),
    ai_provider: {
      mode: ai.mode || 'mock',
      base_url: ai.base_url || '',
      token_endpoint: ai.token_endpoint || '',
      model: ai.model || '',
      note: ai.note || '',
      has_api_key: Boolean(ai.api_key),
      api_key_masked: maskSecret(ai.api_key || ''),
    },
    payment: {
      mode: pay.wechat_enabled ? 'wechat' : 'mock',
      wechat_enabled: pay.wechat_enabled,
      app_id: pay.app_id,
      mch_id: pay.mch_id,
      notify_url: pay.notify_url,
      mock_allowed: process.env.ALLOW_MOCK_PAY !== 'false',
    },
  };
}

router.get('/settings', route((_req, res) => {
  res.json(maskedSettings());
}));

router.put('/settings', route((req, res) => {
  const body = req.body || {};
  if (body.site) {
    const current = getSetting('site', DEFAULT_SETTINGS.site);
    const site = {
      brand: String(body.site.brand ?? current.brand).slice(0, 40),
      brand_en: String(body.site.brand_en ?? current.brand_en).slice(0, 40),
      tagline: String(body.site.tagline ?? current.tagline).slice(0, 120),
      tagline_en: String(body.site.tagline_en ?? current.tagline_en).slice(0, 160),
      contact_email: String(body.site.contact_email ?? current.contact_email).slice(0, 120),
      wechat_id: String(body.site.wechat_id ?? current.wechat_id).slice(0, 60),
    };
    setSetting('site', site);
  }
  if (typeof body.moderation_posts_require_review === 'boolean') {
    setSetting('moderation_posts_require_review', body.moderation_posts_require_review);
  }
  if (body.ai_provider && typeof body.ai_provider === 'object') {
    const current = getSetting('ai_provider', DEFAULT_SETTINGS.ai_provider);
    const next = {
      mode: ['mock', 'openai-compatible', 'custom'].includes(body.ai_provider.mode) ? body.ai_provider.mode : current.mode,
      base_url: String(body.ai_provider.base_url ?? current.base_url ?? '').slice(0, 300),
      token_endpoint: String(body.ai_provider.token_endpoint ?? current.token_endpoint ?? '').slice(0, 300),
      model: String(body.ai_provider.model ?? current.model ?? '').slice(0, 100),
      note: String(body.ai_provider.note ?? current.note ?? '').slice(0, 500),
      api_key: current.api_key || '',
    };
    const incomingKey = body.ai_provider.api_key;
    if (typeof incomingKey === 'string' && incomingKey.trim() && !incomingKey.includes('****')) {
      next.api_key = incomingKey.trim();
    } else if (body.ai_provider.clear_api_key === true) {
      next.api_key = '';
    }
    setSetting('ai_provider', next);
  }
  res.json(maskedSettings());
}));

router.post('/ai/test', route((_req, res) => {
  const ai = getSetting('ai_provider', DEFAULT_SETTINGS.ai_provider);
  const mode = ai.mode || 'mock';
  res.json({
    ok: mode === 'mock' || Boolean(ai.base_url && ai.token_endpoint),
    mode,
    message:
      mode === 'mock'
        ? '当前为 mock 模式，兑换会签发演示 Token 权益码'
        : ai.base_url && ai.token_endpoint
          ? '供应商配置已就绪，兑换时将向 token_endpoint 请求签发'
          : '尚未配置 base_url / token_endpoint，真实兑换会进入待发放队列',
  });
}));

export default router;
