import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  FileText,
  Loader2,
  MessageSquare,
  Pin,
  PinOff,
  Trash2,
  X,
} from 'lucide-react';
import Avatar from '../../components/Avatar.jsx';
import Modal from '../../components/Modal.jsx';
import { AdminEmpty, AdminHeader, AdminPager, Panel, StatusBadge } from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDateTime, timeAgo } from '../../lib/format.js';

const TYPE_LABEL = { update: '动态', resource: '资源对接', cofounder: '找合伙人', question: '提问', recruit: '招聘' };

export default function AdminContent() {
  const toast = useToast();
  const [tab, setTab] = useState('posts');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [postsData, setPostsData] = useState({ items: [], total: 0, has_more: false, counts: {} });
  const [commentsData, setCommentsData] = useState({ items: [], total: 0, has_more: false });
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '10');
    if (status) params.set('status', status);
    try {
      const res = await api.get(`/admin/posts?${params.toString()}`);
      setPostsData(res);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, toast]);

  const loadComments = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '20');
    try {
      const res = await api.get(`/admin/comments?${params.toString()}`);
      setCommentsData(res);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, toast]);

  useEffect(() => {
    if (tab === 'posts') loadPosts();
    else loadComments();
  }, [tab, loadPosts, loadComments]);

  const updatePost = async (post, payload, successMsg) => {
    setBusyId(post.id);
    try {
      const res = await api.patch(`/admin/posts/${post.id}`, payload);
      toast.success(successMsg + (res.points_awarded ? ` · 作者获得 ${res.points_awarded} 积分` : ''));
      setPage(1);
      if (page === 1) loadPosts();
      else setPage(1);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const deletePost = async (post) => {
    if (!window.confirm(`确定删除「${post.author?.name || '用户'}」发布的这条内容吗？评论与点赞会一并删除，无法恢复。`)) return;
    setBusyId(post.id);
    try {
      await api.del(`/admin/posts/${post.id}`);
      toast.success('内容已删除');
      loadPosts();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (post) => {
    setRejectTarget(post);
    setRejectNote('');
  };

  const submitReject = async () => {
    setRejecting(true);
    try {
      await api.patch(`/admin/posts/${rejectTarget.id}`, { status: 'rejected', review_note: rejectNote.trim() });
      toast.success('已拒绝该内容');
      setRejectTarget(null);
      loadPosts();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRejecting(false);
    }
  };

  const deleteComment = async (c) => {
    if (!window.confirm('确定删除这条评论吗？')) return;
    try {
      await api.del(`/admin/comments/${c.id}`);
      toast.success('评论已删除');
      loadComments();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const counts = postsData.counts || {};
  const statusTabs = [
    ['', '全部', counts.published !== undefined ? (counts.published || 0) + (counts.pending || 0) + (counts.rejected || 0) : ''],
    ['pending', '待审核', counts.pending ?? 0],
    ['published', '已发布', counts.published ?? 0],
    ['rejected', '已拒绝', counts.rejected ?? 0],
  ];

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="MODERATION"
        title="内容审核"
        desc="审核社区动态与评论。可在系统设置中开启「发布需审核」，开启后新动态进入待审核队列，通过后自动发放积分奖励。"
      />

      <div className="admin-subtabs">
        <button type="button" className={tab === 'posts' ? 'active' : ''} onClick={() => { setTab('posts'); setPage(1); }}>
          <FileText size={16} /> 社区动态
          {counts.pending > 0 && <span className="admin-subtab-count">{counts.pending}</span>}
        </button>
        <button type="button" className={tab === 'comments' ? 'active' : ''} onClick={() => { setTab('comments'); setPage(1); }}>
          <MessageSquare size={16} /> 评论管理
        </button>
      </div>

      {tab === 'posts' ? (
        <>
          <div className="admin-filter-chips">
            {statusTabs.map(([value, label, count]) => (
              <button
                key={value || 'all'}
                type="button"
                className={`chip ${status === value ? 'active' : ''}`}
                onClick={() => {
                  setStatus(value);
                  setPage(1);
                }}
              >
                {label} {count !== '' && <span>{count}</span>}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="page-loader"><Loader2 size={22} className="spin" /></div>
          ) : postsData.items.length === 0 ? (
            <Panel><AdminEmpty>暂无内容</AdminEmpty></Panel>
          ) : (
            <div className="admin-post-list">
              {postsData.items.map((post) => (
                <article key={post.id} className={`admin-post-card status-${post.status}`}>
                  <div className="admin-post-head">
                    <Avatar user={post.author} size={40} />
                    <div className="admin-post-author">
                      <b>{post.author?.name || '未知用户'}</b>
                      <span>{post.author?.member_no} · {formatDateTime(post.created_at)} · {timeAgo(post.created_at)}</span>
                    </div>
                    <span className={`post-type post-type-${post.type}`}>{TYPE_LABEL[post.type] || post.type}</span>
                    {post.is_pinned && (
                      <span className="admin-pin-tag">
                        <Pin size={11} /> 置顶
                      </span>
                    )}
                    <StatusBadge tone={post.status === 'published' ? 'success' : post.status === 'pending' ? 'warn' : 'danger'}>
                      {{ published: '已发布', pending: '待审核', rejected: '已拒绝' }[post.status] || post.status}
                    </StatusBadge>
                  </div>
                  {post.title && <h3>{post.title}</h3>}
                  <div className="admin-post-content">{post.content}</div>
                  <div className="admin-post-tags">
                    {(post.tags || []).map((tag) => (
                      <span key={tag} className="tag">#{tag}</span>
                    ))}
                    <span className="admin-post-stats">{post.like_count} 赞 · {post.comment_count} 评论</span>
                  </div>
                  {post.review_note && <div className="admin-review-note">审核备注：{post.review_note}</div>}
                  <div className="admin-post-actions">
                    {post.status !== 'published' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => updatePost(post, { status: 'published', review_note: '' }, '内容已通过并发布')}
                        disabled={busyId === post.id}
                      >
                        <Check size={15} /> 通过并发布
                      </button>
                    )}
                    {post.status !== 'rejected' && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openReject(post)}>
                        <X size={15} /> 拒绝
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => updatePost(post, { is_pinned: post.is_pinned ? 0 : 1 }, post.is_pinned ? '已取消置顶' : '已置顶')}
                      disabled={busyId === post.id}
                    >
                      {post.is_pinned ? <PinOff size={15} /> : <Pin size={15} />} {post.is_pinned ? '取消置顶' : '置顶'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => deletePost(post)} disabled={busyId === post.id}>
                      <Trash2 size={15} /> 删除
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <AdminPager page={page} hasMore={postsData.has_more} total={postsData.total} onPage={setPage} loading={loading} />
        </>
      ) : (
        <Panel padded={false}>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>评论人</th>
                  <th>评论内容</th>
                  <th>所属动态</th>
                  <th>时间</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={5} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>
                )}
                {!loading && commentsData.items.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <b className="admin-cell-main">{c.user_name}</b>
                      <span className="admin-cell-sub">{c.member_no}</span>
                    </td>
                    <td className="admin-comment-cell">{c.content}</td>
                    <td><span className="admin-cell-sub">{c.post_title || '（无标题动态）'}</span></td>
                    <td><span className="admin-cell-sub">{formatDateTime(c.created_at)}</span></td>
                    <td>
                      <button type="button" className="admin-op-btn danger" onClick={() => deleteComment(c)}>
                        <Trash2 size={14} /> 删除
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && commentsData.items.length === 0 && (
                  <tr><td colSpan={5} className="admin-empty-cell"><AdminEmpty>暂无评论</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
          <AdminPager page={page} hasMore={commentsData.has_more} total={commentsData.total} onPage={setPage} loading={loading} />
        </Panel>
      )}

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => !rejecting && setRejectTarget(null)}
        title="拒绝这条内容"
        subtitle={rejectTarget?.title || rejectTarget?.content?.slice(0, 40)}
        size="sm"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setRejectTarget(null)} disabled={rejecting}>
              取消
            </button>
            <button type="button" className="btn btn-danger" onClick={submitReject} disabled={rejecting}>
              {rejecting ? <Loader2 size={15} className="spin" /> : <X size={15} />} 确认拒绝
            </button>
          </div>
        }
      >
        <label className="field">
          <span>审核备注（选填，仅后台可见）</span>
          <textarea
            className="textarea"
            rows={3}
            maxLength={300}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            placeholder="例如：包含广告 / 与社区主题无关 / 信息不完整"
          />
        </label>
      </Modal>
    </div>
  );
}
