import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { authRequired, getMembershipInfo, optionalAuth, parsePrivacy, serializeUser } from '../lib/auth.js';
import { ApiError, pagination, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';

const router = Router();

export function connectionStatus(viewerId, targetId) {
  if (!viewerId || Number(viewerId) === Number(targetId)) {
    return { status: viewerId ? 'self' : 'none', connection_id: null };
  }
  const c = get(
    `SELECT * FROM connections
     WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
     ORDER BY id DESC LIMIT 1`,
    viewerId,
    targetId,
    targetId,
    viewerId,
  );
  if (!c) return { status: 'none', connection_id: null };
  if (c.status === 'accepted') return { status: 'accepted', connection_id: c.id };
  if (c.status === 'pending') {
    return {
      status: Number(c.requester_id) === Number(viewerId) ? 'pending_out' : 'pending_in',
      connection_id: c.id,
      message: c.message,
    };
  }
  return { status: 'rejected', connection_id: c.id };
}

function publicMember(row, viewer) {
  const user = serializeUser(row, { viewer });
  const projects = get('SELECT * FROM projects WHERE user_id = ? ORDER BY created_at DESC', row.id);
  const showProjects = viewer && (Number(viewer.id) === Number(row.id) || viewer.role === 'admin');
  const privacy = parsePrivacy(row);
  return {
    ...user,
    projects: showProjects || privacy.show_projects ? projects : [],
    connection_status: connectionStatus(viewer?.id, row.id),
    stats: {
      accepted_connections: Number(
        get("SELECT COUNT(*) AS c FROM connections WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)", row.id, row.id)?.c || 0,
      ),
      posts: Number(get("SELECT COUNT(*) AS c FROM posts WHERE user_id = ? AND status = 'published'", row.id)?.c || 0),
      events: Number(
        get("SELECT COUNT(*) AS c FROM event_registrations WHERE user_id = ? AND status IN ('registered','checked_in')", row.id)?.c || 0,
      ),
    },
  };
}

router.get('/members', optionalAuth, route((req, res) => {
  const { page, limit, offset } = pagination(req, 12, 48);
  const where = ["status = 'active'", "role != 'admin'"];
  const params = [];
  if (req.userId && req.query.exclude_self !== '0') {
    where.push('id != ?');
    params.push(req.userId);
  }
  const q = String(req.query.q || '').trim().slice(0, 50);
  if (q) {
    where.push('(name LIKE ? OR headline LIKE ? OR company LIKE ? OR occupation LIKE ? OR bio LIKE ? OR skills LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
  }
  if (req.query.identity) {
    where.push('identity_tags LIKE ?');
    params.push(`%"${String(req.query.identity).replaceAll('"', '')}"%`);
  }
  if (req.query.need) {
    where.push('need_tags LIKE ?');
    params.push(`%"${String(req.query.need).replaceAll('"', '')}"%`);
  }
  if (req.query.location) {
    where.push('location LIKE ?');
    params.push(`%${String(req.query.location).trim().slice(0, 30)}%`);
  }
  const whereSql = where.join(' AND ');
  const total = Number(get(`SELECT COUNT(*) AS c FROM users WHERE ${whereSql}`, ...params)?.c || 0);
  const rows = all(
    `SELECT * FROM users WHERE ${whereSql} ORDER BY points DESC, created_at ASC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({
    items: rows.map((row) => publicMember(row, req.user)),
    total,
    page,
    limit,
    has_more: offset + rows.length < total,
  });
}));

router.get('/users/:id', optionalAuth, route((req, res) => {
  const row = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!row || (row.status !== 'active' && req.user?.role !== 'admin')) throw new ApiError(404, '用户不存在');
  res.json({ user: publicMember(row, req.user) });
}));

router.get('/connections', authRequired, route((req, res) => {
  const me = req.user.id;
  const mapRow = (c, otherId) => {
    const other = get('SELECT * FROM users WHERE id = ?', otherId);
    return {
      id: c.id,
      status: c.status,
      message: c.message,
      created_at: c.created_at,
      responded_at: c.responded_at,
      user: other ? serializeUser(other, { viewer: req.user }) : null,
    };
  };
  const incoming = all(
    "SELECT * FROM connections WHERE addressee_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 100",
    me,
  ).map((c) => mapRow(c, c.requester_id));
  const outgoing = all(
    "SELECT * FROM connections WHERE requester_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 100",
    me,
  ).map((c) => mapRow(c, c.addressee_id));
  const accepted = all(
    "SELECT * FROM connections WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?) ORDER BY COALESCE(responded_at, created_at) DESC LIMIT 200",
    me,
    me,
  ).map((c) => mapRow(c, Number(c.requester_id) === Number(me) ? c.addressee_id : c.requester_id));
  res.json({ incoming, outgoing, accepted });
}));

const connectSchema = z.object({
  user_id: z.coerce.number().int().positive(),
  message: z.string().trim().max(200).optional().default(''),
});

router.post('/connections', authRequired, route((req, res) => {
  const body = parse(connectSchema, req.body);
  const me = req.user.id;
  const target = get('SELECT * FROM users WHERE id = ?', body.user_id);
  if (!target || target.status !== 'active') throw new ApiError(404, '用户不存在');
  if (Number(target.id) === Number(me)) throw new ApiError(400, '不能与自己建立连接');
  const privacy = parsePrivacy(target);
  if (!privacy.allow_connect) throw new ApiError(403, '对方暂未开放连接申请');

  const existing = get(
    `SELECT * FROM connections
     WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
     ORDER BY id DESC LIMIT 1`,
    me,
    target.id,
    target.id,
    me,
  );
  if (existing) {
    if (existing.status === 'accepted') {
      return res.json({ status: 'accepted', already: true, connection_id: existing.id, message: '你们已经建立连接' });
    }
    if (existing.status === 'pending') {
      if (Number(existing.requester_id) === Number(me)) {
        return res.json({ status: 'pending_out', already: true, connection_id: existing.id, message: '申请已发送，等待对方通过' });
      }
      // 对方已向我发起申请 → 直接接受，形成双向连接
      run("UPDATE connections SET status = 'accepted', responded_at = ? WHERE id = ?", nowIso(), existing.id);
      return res.json({ status: 'accepted', auto_accepted: true, connection_id: existing.id, message: '已与对方建立连接' });
    }
    // rejected → 重新发起
    run(
      `UPDATE connections SET requester_id = ?, addressee_id = ?, status = 'pending', message = ?,
       created_at = ?, responded_at = NULL WHERE id = ?`,
      me,
      target.id,
      body.message,
      nowIso(),
      existing.id,
    );
    return res.json({ status: 'pending_out', connection_id: existing.id, message: '连接申请已发送' });
  }
  const info = run(
    "INSERT INTO connections (requester_id, addressee_id, status, message, created_at) VALUES (?, ?, 'pending', ?, ?)",
    me,
    target.id,
    body.message,
    nowIso(),
  );
  res.status(201).json({ status: 'pending_out', connection_id: info.lastInsertRowid, message: '连接申请已发送' });
}));

router.patch('/connections/:id', authRequired, route((req, res) => {
  const body = parse(z.object({ action: z.enum(['accept', 'reject']) }), req.body);
  const conn = get('SELECT * FROM connections WHERE id = ?', Number(req.params.id));
  if (!conn) throw new ApiError(404, '连接申请不存在');
  if (Number(conn.addressee_id) !== Number(req.user.id)) throw new ApiError(403, '无权处理该申请');
  if (conn.status !== 'pending') throw new ApiError(400, '该申请已处理');
  const status = body.action === 'accept' ? 'accepted' : 'rejected';
  run('UPDATE connections SET status = ?, responded_at = ? WHERE id = ?', status, nowIso(), conn.id);
  res.json({ status, connection_id: conn.id });
}));

router.delete('/connections/:id', authRequired, route((req, res) => {
  const conn = get('SELECT * FROM connections WHERE id = ?', Number(req.params.id));
  if (!conn) throw new ApiError(404, '连接不存在');
  if (Number(conn.requester_id) !== Number(req.user.id) && Number(conn.addressee_id) !== Number(req.user.id)) {
    throw new ApiError(403, '无权操作该连接');
  }
  run('DELETE FROM connections WHERE id = ?', conn.id);
  res.json({ ok: true });
}));

export default router;
