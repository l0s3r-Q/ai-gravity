import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, nowIso, parseJson } from '../lib/db.js';
import { authRequired, getMembershipInfo, optionalAuth } from '../lib/auth.js';
import { ApiError, pagination, route } from '../lib/util.js';
import { parse } from '../lib/validate.js';
import { getSetting } from '../lib/settings.js';
import { awardPoints } from '../services/points.js';

const router = Router();

const POST_TYPES = ['update', 'resource', 'cofounder', 'question', 'recruit'];

function authorCard(authorId) {
  const u = get(
    'SELECT id, name, avatar, headline, occupation, company, member_no, identity_tags FROM users WHERE id = ?',
    authorId,
  );
  if (!u) return null;
  const membership = getMembershipInfo(authorId);
  return {
    id: u.id,
    name: u.name,
    avatar: u.avatar,
    headline: u.headline,
    occupation: u.occupation,
    company: u.company,
    member_no: u.member_no,
    identity_tags: parseJson(u.identity_tags, []),
    tier: membership.plan
      ? {
          code: membership.plan.code,
          name: membership.plan.name,
          name_en: membership.plan.name_en,
          level: membership.plan.level,
          badge: membership.plan.badge,
          accent: membership.plan.accent,
        }
      : null,
  };
}

function serializePost(row) {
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
    reviewed_by: row.reviewed_by,
    review_note: row.review_note,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: authorCard(row.user_id),
    liked_by_me: Boolean(row.liked_by_me),
  };
}

router.get('/', optionalAuth, route((req, res) => {
  const { page, limit, offset } = pagination(req, 10, 50);
  const viewerId = req.userId || 0;
  const where = ["p.status = 'published'"];
  const params = [viewerId];

  if (req.query.type && POST_TYPES.includes(req.query.type)) {
    where.push('p.type = ?');
    params.push(req.query.type);
  }
  if (req.query.tag) {
    where.push('p.tags LIKE ?');
    params.push(`%"${String(req.query.tag).replaceAll('"', '')}"%`);
  }
  if (req.query.q) {
    where.push('(p.title LIKE ? OR p.content LIKE ? OR p.tags LIKE ?)');
    const q = `%${String(req.query.q).trim().slice(0, 50)}%`;
    params.push(q, q, q);
  }
  if (req.query.mine === '1' && req.userId) {
    where.push('p.user_id = ?');
    params.push(req.userId);
  }

  const whereSql = where.join(' AND ');
  const sortSql = req.query.sort === 'hot'
    ? 'p.is_pinned DESC, (p.like_count * 2 + p.comment_count * 3) DESC, p.created_at DESC'
    : 'p.is_pinned DESC, p.created_at DESC';

  const rows = all(
    `SELECT p.*, (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) AS liked_by_me
     FROM posts p WHERE ${whereSql} ORDER BY ${sortSql} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const total = Number(get(`SELECT COUNT(*) AS c FROM posts p WHERE ${whereSql}`, ...params.slice(1))?.c || 0);
  res.json({
    items: rows.map(serializePost),
    total,
    page,
    limit,
    has_more: offset + rows.length < total,
  });
}));

const createPostSchema = z.object({
  type: z.enum(POST_TYPES).optional().default('update'),
  title: z.string().trim().max(100).optional().default(''),
  content: z.string().trim().min(2, '内容至少 2 个字符').max(3000, '内容最多 3000 字'),
  tags: z.array(z.string().trim().min(1).max(24)).max(6).optional().default([]),
});

router.post('/', authRequired, route((req, res) => {
  const body = parse(createPostSchema, req.body);
  const requireReview = Boolean(getSetting('moderation_posts_require_review', false));
  const status = requireReview ? 'pending' : 'published';
  const tags = [...new Set(body.tags.map((t) => t.replace(/^#/, '').trim()).filter(Boolean))].slice(0, 6);
  const info = run(
    `INSERT INTO posts (user_id, type, title, content, tags, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    req.user.id,
    body.type,
    body.title,
    body.content,
    JSON.stringify(tags),
    status,
    nowIso(),
    nowIso(),
  );
  let pointsAwarded = 0;
  if (status === 'published') {
    const result = awardPoints(req.user.id, 'publish_post', {
      kind: 'task',
      description: '发布社区动态',
    });
    if (result.awarded) pointsAwarded = result.points;
  }
  const post = serializePost(get('SELECT * FROM posts WHERE id = ?', info.lastInsertRowid));
  res.status(201).json({
    post: { ...post, liked_by_me: false },
    pending_review: status === 'pending',
    points_awarded: pointsAwarded,
    message: status === 'pending' ? '内容已提交，等待运营审核后展示' : '发布成功',
  });
}));

router.get('/:id', optionalAuth, route((req, res) => {
  const viewerId = req.userId || 0;
  const row = get(
    `SELECT p.*, (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) AS liked_by_me
     FROM posts p WHERE p.id = ?`,
    viewerId,
    Number(req.params.id),
  );
  if (!row) throw new ApiError(404, '动态不存在');
  if (row.status !== 'published' && Number(row.user_id) !== Number(viewerId) && req.user?.role !== 'admin') {
    throw new ApiError(404, '动态不存在或未通过审核');
  }
  res.json({ post: serializePost(row) });
}));

router.delete('/:id', authRequired, route((req, res) => {
  const post = get('SELECT * FROM posts WHERE id = ?', Number(req.params.id));
  if (!post) throw new ApiError(404, '动态不存在');
  if (Number(post.user_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    throw new ApiError(403, '只能删除自己发布的内容');
  }
  run('DELETE FROM posts WHERE id = ?', post.id);
  res.json({ ok: true });
}));

router.post('/:id/like', authRequired, route((req, res) => {
  const post = get("SELECT * FROM posts WHERE id = ? AND status = 'published'", Number(req.params.id));
  if (!post) throw new ApiError(404, '动态不存在或未通过审核');
  const existing = get('SELECT * FROM post_likes WHERE post_id = ? AND user_id = ?', post.id, req.user.id);
  let liked;
  if (existing) {
    run('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', post.id, req.user.id);
    run('UPDATE posts SET like_count = MAX(like_count - 1, 0) WHERE id = ?', post.id);
    liked = false;
  } else {
    run('INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', post.id, req.user.id, nowIso());
    run('UPDATE posts SET like_count = like_count + 1 WHERE id = ?', post.id);
    liked = true;
  }
  const fresh = get('SELECT like_count FROM posts WHERE id = ?', post.id);
  res.json({ liked, like_count: fresh.like_count });
}));

router.get('/:id/comments', optionalAuth, route((req, res) => {
  const post = get("SELECT id FROM posts WHERE id = ? AND status = 'published'", Number(req.params.id));
  if (!post) throw new ApiError(404, '动态不存在');
  const rows = all(
    "SELECT * FROM comments WHERE post_id = ? AND status = 'published' ORDER BY created_at ASC LIMIT 200",
    post.id,
  );
  res.json({
    comments: rows.map((c) => ({
      ...c,
      author: authorCard(c.user_id),
    })),
  });
}));

router.post('/:id/comments', authRequired, route((req, res) => {
  const body = parse(z.object({ content: z.string().trim().min(1, '评论不能为空').max(500, '评论最多 500 字') }), req.body);
  const post = get("SELECT id FROM posts WHERE id = ? AND status = 'published'", Number(req.params.id));
  if (!post) throw new ApiError(404, '动态不存在或未通过审核');
  const info = run(
    "INSERT INTO comments (post_id, user_id, content, status, created_at) VALUES (?, ?, ?, 'published', ?)",
    post.id,
    req.user.id,
    body.content,
    nowIso(),
  );
  run('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?', post.id);
  const comment = get('SELECT * FROM comments WHERE id = ?', info.lastInsertRowid);
  res.status(201).json({ comment: { ...comment, author: authorCard(comment.user_id) } });
}));

export default router;
