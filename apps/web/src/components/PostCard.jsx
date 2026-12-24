import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Heart,
  Loader2,
  MessageCircle,
  Pin,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Avatar from './Avatar.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import { timeAgo } from '../lib/format.js';

export default function PostCard({ post, onDelete, onChange }) {
  const { user } = useAuth();
  const { t, lang, pick } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [liked, setLiked] = useState(Boolean(post.liked_by_me));
  const [likeCount, setLikeCount] = useState(Number(post.like_count || 0));
  const [commentOpen, setCommentOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sending, setSending] = useState(false);
  const [commentCount, setCommentCount] = useState(Number(post.comment_count || 0));
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const author = post.author || {};
  const isOwner = user && Number(user.id) === Number(post.user_id);
  const longContent = (post.content || '').length > 260;

  const ensureLogin = () => {
    if (user) return true;
    toast.info(t('common.loginRequired'));
    navigate(`/login?next=${encodeURIComponent('/community')}`);
    return false;
  };

  const toggleLike = async () => {
    if (!ensureLogin()) return;
    const prev = { liked, likeCount };
    setLiked(!liked);
    setLikeCount((c) => c + (liked ? -1 : 1));
    try {
      const data = await api.post(`/posts/${post.id}/like`, {});
      setLiked(data.liked);
      setLikeCount(data.like_count);
      onChange?.({ ...post, liked_by_me: data.liked, like_count: data.like_count });
    } catch (e) {
      setLiked(prev.liked);
      setLikeCount(prev.likeCount);
      toast.error(e.message);
    }
  };

  const loadComments = async () => {
    setLoadingComments(true);
    try {
      const data = await api.get(`/posts/${post.id}/comments`);
      setComments(data.comments || []);
      setCommentsLoaded(true);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoadingComments(false);
    }
  };

  const toggleComments = () => {
    const next = !commentOpen;
    setCommentOpen(next);
    if (next && !commentsLoaded) loadComments();
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!ensureLogin()) return;
    const content = commentText.trim();
    if (!content) return;
    setSending(true);
    try {
      const data = await api.post(`/posts/${post.id}/comments`, { content });
      setComments((prev) => [...prev, data.comment]);
      setCommentCount((c) => c + 1);
      setCommentText('');
      toast.success('评论已发布');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('确定删除这条动态吗？删除后无法恢复。')) return;
    setDeleting(true);
    try {
      await api.del(`/posts/${post.id}`);
      toast.success('动态已删除');
      onDelete?.(post.id);
    } catch (e) {
      toast.error(e.message);
      setDeleting(false);
    }
  };

  return (
    <article className="post-card" id={`post-${post.id}`}>
      <div className="post-head">
        <Link to={`/u/${author.id}`} className="post-author-link">
          <Avatar user={author} size={44} />
        </Link>
        <div className="post-author-info">
          <div className="post-author-line">
            <Link to={`/u/${author.id}`} className="post-author-name">
              {author.name}
            </Link>
            {Number(author.tier?.level || 0) > 0 && (
              <span className="post-tier" style={{ '--tier': author.tier.accent || '#C9FF3D' }}>
                <Sparkles size={10} /> {pick(author.tier, 'name')}
              </span>
            )}
            {post.is_pinned && (
              <span className="post-pinned">
                <Pin size={11} /> 置顶
              </span>
            )}
          </div>
          <span className="post-author-sub">
            {[author.headline || author.occupation, timeAgo(post.created_at, lang)].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="post-head-right">
          <span className={`post-type post-type-${post.type}`}>{t(`post.type.${post.type}`)}</span>
          {isOwner && (
            <button type="button" className="icon-btn icon-btn-sm danger" onClick={handleDelete} disabled={deleting} title="删除动态">
              {deleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={15} />}
            </button>
          )}
        </div>
      </div>

      {post.title && (
        <h3 className="post-title">
          {post.title}
          {post.status === 'pending' && <span className="post-pending-pill">审核中</span>}
        </h3>
      )}
      <div className={`post-content ${longContent && !expanded ? 'clamped' : ''}`}>{post.content}</div>
      {longContent && (
        <button type="button" className="post-expand" onClick={() => setExpanded((v) => !v)}>
          {expanded ? '收起' : '展开全文'}
        </button>
      )}
      {post.tags?.length > 0 && (
        <div className="post-tags">
          {post.tags.map((tag) => (
            <Link key={tag} to={`/community?tag=${encodeURIComponent(tag)}`} className="post-tag">
              #{tag}
            </Link>
          ))}
        </div>
      )}

      <div className="post-actions">
        <button type="button" className={`post-action like ${liked ? 'active' : ''}`} onClick={toggleLike}>
          <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
          <span>{likeCount || '赞'}</span>
        </button>
        <button type="button" className={`post-action ${commentOpen ? 'active' : ''}`} onClick={toggleComments}>
          <MessageCircle size={17} />
          <span>{commentCount || '评论'}</span>
        </button>
      </div>

      {commentOpen && (
        <div className="comment-panel">
          {loadingComments ? (
            <div className="loading-inline">
              <Loader2 size={16} className="spin" /> 加载评论…
            </div>
          ) : comments.length === 0 ? (
            <p className="comment-empty">还没有评论，来说第一句吧。</p>
          ) : (
            <div className="comment-list">
              {comments.map((c) => (
                <div key={c.id} className="comment-item">
                  <Link to={`/u/${c.author?.id}`}>
                    <Avatar user={c.author} size={30} />
                  </Link>
                  <div className="comment-body">
                    <div className="comment-meta">
                      <Link to={`/u/${c.author?.id}`}>{c.author?.name || '成员'}</Link>
                      <span>{timeAgo(c.created_at, lang)}</span>
                    </div>
                    <p>{c.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <form className="comment-form" onSubmit={submitComment}>
            <Avatar user={user} size={30} />
            <input
              className="input"
              placeholder={user ? '写下你的评论…' : '登录后参与评论'}
              value={commentText}
              maxLength={500}
              onChange={(e) => setCommentText(e.target.value)}
              onFocus={() => {
                if (!user) navigate(`/login?next=${encodeURIComponent('/community')}`);
              }}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={sending || !commentText.trim()}>
              {sending ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
              发送
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
