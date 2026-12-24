import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Flame,
  Loader2,
  PenLine,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import PostCard from '../components/PostCard.jsx';
import Avatar from '../components/Avatar.jsx';
import MemberCard from '../components/MemberCard.jsx';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';

const ZH = {
  kicker: 'COMMUNITY · RESOURCE BOARD',
  title: '正在发生的连接',
  lead: '发布你的进展、资源与需求，让对的人看见你。这里不追求热闹，只追求同频。',
  publish: '发布动态',
  loginPrompt: '登录后发布动态、评论互动，并认识正在做事的成员。',
  loginCta: '登录 / 加入社区',
  searchPlaceholder: '搜索动态、资源或关键词…',
  sortLatest: '最新',
  sortHot: '热门',
  all: '全部',
  loading: '加载中…',
  loadMore: '加载更多',
  noMore: '已经到底了',
  empty: '暂时没有找到相关内容，换个筛选条件，或者成为第一个发布的人。',
  incomingTitle: '待处理的连接申请',
  incomingEmpty: '暂无新的连接申请',
  manage: '管理人脉',
  viewAll: '查看全部',
  recommended: '值得认识的成员',
  hotTags: '热门话题',
  composerTitle: '发布一条动态',
  composerSub: '分享一个进展、抛出一个问题，或者直接说出你需要的资源。',
  type: '内容类型',
  titleLabel: '标题（选填）',
  titlePlaceholder: '用一句话说清楚这件事，例如：寻找一位 Agent 全栈合伙人',
  contentLabel: '正文',
  contentPlaceholder: '说说你正在做什么、遇到了什么问题，或者需要什么样的资源 / 伙伴…',
  tagsLabel: '标签（最多 6 个，用逗号分隔）',
  tagsPlaceholder: '例如：寻找合伙人, Agent, 出海',
  submit: '发布',
  pointsTip: '发布动态 +10 积分 / 天',
  reviewTip: '内容发布后可能需要运营审核，通过后会公开展示。',
  typeLabels: { update: '动态', resource: '资源对接', cofounder: '找合伙人', question: '提问', recruit: '招聘' },
};

const EN = {
  kicker: 'COMMUNITY · RESOURCE BOARD',
  title: 'Connections in motion',
  lead: 'Share what you’re building, the resources you need, and let the right people find you.',
  publish: 'New post',
  loginPrompt: 'Sign in to post, comment and connect with builders in the community.',
  loginCta: 'Sign in / Join',
  searchPlaceholder: 'Search posts, resources or keywords…',
  sortLatest: 'Latest',
  sortHot: 'Hot',
  all: 'All',
  loading: 'Loading…',
  loadMore: 'Load more',
  noMore: 'You’re all caught up',
  empty: 'Nothing matches these filters yet. Try another filter, or be the first to post.',
  incomingTitle: 'Connection requests',
  incomingEmpty: 'No new requests',
  manage: 'Manage network',
  viewAll: 'View all',
  recommended: 'People to meet',
  hotTags: 'Trending topics',
  composerTitle: 'Create a post',
  composerSub: 'Share an update, ask a question, or state the resource you need.',
  type: 'Post type',
  titleLabel: 'Title (optional)',
  titlePlaceholder: 'One line that says it clearly — e.g. Looking for an Agent full-stack co-founder',
  contentLabel: 'Content',
  contentPlaceholder: 'What are you building? What problem are you hitting? What resource or partner do you need?',
  tagsLabel: 'Tags (up to 6, comma separated)',
  tagsPlaceholder: 'e.g. co-founder, Agent, go-global',
  submit: 'Publish',
  pointsTip: 'Posting earns +10 points per day',
  reviewTip: 'Posts may be reviewed by the ops team before going public.',
  typeLabels: { update: 'Update', resource: 'Resource', cofounder: 'Co-founder', question: 'Question', recruit: 'Hiring' },
};

const HOT_TAGS = ['寻找技术合伙人', '出海资源对接', 'Agent', 'RAG', 'AI 创业', '产品设计'];

export default function Community() {
  const { user } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const C = lang === 'en' ? EN : ZH;
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const type = searchParams.get('type') || 'all';
  const tag = searchParams.get('tag') || '';
  const q = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'latest';

  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchText, setSearchText] = useState(q);
  const [composerOpen, setComposerOpen] = useState(false);
  const [sidebarMembers, setSidebarMembers] = useState([]);
  const [connections, setConnections] = useState({ incoming: [] });
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ type: 'update', title: '', content: '', tags: '' });
  const reqIdRef = useRef(0);

  useEffect(() => {
    setSearchText(q);
  }, [q]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== q) {
        const next = new URLSearchParams(searchParams);
        if (searchText.trim()) next.set('q', searchText.trim());
        else next.delete('q');
        setSearchParams(next, { replace: true });
      }
    }, 380);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const fetchPosts = useCallback(
    async (nextPage, append = false) => {
      const id = ++reqIdRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      const params = new URLSearchParams();
      params.set('page', String(nextPage));
      params.set('limit', '8');
      if (type !== 'all') params.set('type', type);
      if (tag) params.set('tag', tag);
      if (q) params.set('q', q);
      if (sort === 'hot') params.set('sort', 'hot');
      try {
        const data = await api.get(`/posts?${params.toString()}`);
        if (id !== reqIdRef.current) return;
        setPosts((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setTotal(data.total || 0);
        setHasMore(Boolean(data.has_more));
        setPage(nextPage);
      } catch (e) {
        if (id === reqIdRef.current) toast.error(e.message);
      } finally {
        if (id === reqIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [type, tag, q, sort, toast],
  );

  useEffect(() => {
    fetchPosts(1, false);
  }, [fetchPosts]);

  useEffect(() => {
    let alive = true;
    api
      .get('/members?limit=5')
      .then((data) => alive && setSidebarMembers((data.items || []).slice(0, 4)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const loadConnections = useCallback(async () => {
    if (!user) {
      setConnections({ incoming: [] });
      return;
    }
    try {
      const data = await api.get('/connections');
      setConnections(data);
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  useEffect(() => {
    if (!location.hash || loading) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  }, [location.hash, loading, posts.length]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const handleConnectionChange = (memberId, next) => {
    setSidebarMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, connection_status: next } : m)));
  };

  const handleRequest = async (item, action) => {
    try {
      await api.patch(`/connections/${item.id}`, { action });
      toast.success(action === 'accept' ? '已接受连接申请' : '已忽略该申请');
      setConnections((prev) => ({ ...prev, incoming: prev.incoming.filter((c) => c.id !== item.id) }));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const openComposer = () => {
    if (!user) {
      toast.info(t('common.loginRequired'));
      return;
    }
    setForm({ type: type === 'all' ? 'update' : type, title: '', content: '', tags: tag || '' });
    setComposerOpen(true);
  };

  const submitPost = async () => {
    const content = form.content.trim();
    if (content.length < 2) {
      toast.error('内容至少写 2 个字');
      return;
    }
    setSubmitting(true);
    try {
      const tags = form.tags
        .split(/[,，\s#]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6);
      const data = await api.post('/posts', { type: form.type, title: form.title.trim(), content, tags });
      setComposerOpen(false);
      toast.success(data.points_awarded ? `${data.message} · +${data.points_awarded} 积分` : data.message || '发布成功');
      if (data.pending_review) {
        toast.info('内容已进入审核队列，审核通过后会公开展示');
      } else {
        fetchPosts(1, false);
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const tabs = useMemo(
    () => [
      { value: 'all', label: C.all },
      ...['update', 'resource', 'cofounder', 'question', 'recruit'].map((v) => ({
        value: v,
        label: C.typeLabels[v],
      })),
    ],
    [C],
  );

  return (
    <div className="community-page">
      <section className="page-hero page-hero-paper">
        <div className="container page-hero-inner">
          <div>
            <span className="kicker">{C.kicker}</span>
            <h1 className="page-title">{C.title}</h1>
            <p className="page-lead">{C.lead}</p>
          </div>
          <div className="page-hero-side">
            <div className="hero-stat-pill">
              <span>帖子</span>
              <b>{total}</b>
            </div>
            <div className="hero-stat-pill">
              <span>OPPORTUNITIES</span>
              <b>{posts.filter((p) => p.type === 'resource' || p.type === 'cofounder').length}</b>
            </div>
            <button type="button" className="btn btn-primary btn-lg" onClick={openComposer}>
              <PenLine size={17} /> {C.publish}
            </button>
          </div>
        </div>
      </section>

      <section className="section section-pt-sm">
        <div className="container community-layout">
          <div className="community-main">
            {!user && (
              <div className="login-banner">
                <div className="login-banner-icon">
                  <Sparkles size={20} />
                </div>
                <div>
                  <b>{C.loginPrompt}</b>
                  <span>{C.pointsTip}</span>
                </div>
                <Link to="/login?next=/community" className="btn btn-primary btn-sm">
                  {C.loginCta}
                </Link>
              </div>
            )}

            <div className="composer-trigger">
              <Avatar user={user} size={42} />
              <button type="button" className="composer-fake" onClick={openComposer}>
                {user ? `${user.name}，分享一个新进展或资源需求…` : C.loginPrompt}
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={openComposer}>
                <Plus size={16} /> {C.publish}
              </button>
            </div>

            <div className="feed-toolbar">
              <div className="tabs-scroll">
                {tabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    className={`tab-pill ${type === tab.value ? 'active' : ''}`}
                    onClick={() => setFilter('type', tab.value)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="feed-tools">
                <label className="search-box">
                  <Search size={16} />
                  <input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder={C.searchPlaceholder}
                    aria-label={C.searchPlaceholder}
                  />
                  {searchText && (
                    <button type="button" onClick={() => setSearchText('')} aria-label="清空搜索">
                      <X size={14} />
                    </button>
                  )}
                </label>
                <div className="sort-toggle">
                  <button type="button" className={sort !== 'hot' ? 'active' : ''} onClick={() => setFilter('sort', 'latest')}>
                    {C.sortLatest}
                  </button>
                  <button type="button" className={sort === 'hot' ? 'active' : ''} onClick={() => setFilter('sort', 'hot')}>
                    <Flame size={13} /> {C.sortHot}
                  </button>
                </div>
              </div>
            </div>

            {tag && (
              <div className="active-filter">
                <span>
                  话题：<b>#{tag}</b>
                </span>
                <button type="button" onClick={() => setFilter('tag', '')}>
                  <X size={14} /> 清除
                </button>
              </div>
            )}
            {q && (
              <div className="active-filter">
                <span>
                  搜索：<b>“{q}”</b>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setFilter('q', '');
                  }}
                >
                  <X size={14} /> 清除
                </button>
              </div>
            )}

            {loading ? (
              <div className="feed-list">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="post-card skeleton-post">
                    <div className="skeleton skeleton-avatar" />
                    <div className="skeleton-lines">
                      <div className="skeleton skeleton-line w40" />
                      <div className="skeleton skeleton-line w90" />
                      <div className="skeleton skeleton-line w70" />
                    </div>
                  </div>
                ))}
              </div>
            ) : posts.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">
                  <PenLine size={24} />
                </span>
                <h3>{C.empty}</h3>
                <button type="button" className="btn btn-primary" onClick={openComposer}>
                  <Plus size={16} /> {C.publish}
                </button>
              </div>
            ) : (
              <div className="feed-list">
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onDelete={(id) => {
                      setPosts((prev) => prev.filter((p) => p.id !== id));
                      setTotal((n) => Math.max(0, n - 1));
                    }}
                    onChange={(next) => setPosts((prev) => prev.map((p) => (p.id === next.id ? { ...p, ...next } : p)))}
                  />
                ))}
                {hasMore ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-block load-more-btn"
                    onClick={() => fetchPosts(page + 1, true)}
                    disabled={loadingMore}
                  >
                    {loadingMore ? <Loader2 size={16} className="spin" /> : null}
                    {loadingMore ? C.loading : C.loadMore}
                  </button>
                ) : (
                  <p className="list-end">— {C.noMore} —</p>
                )}
              </div>
            )}
          </div>

          <aside className="community-side">
            {user && connections.incoming?.length > 0 && (
              <div className="side-card side-requests">
                <div className="side-card-head">
                  <h3>
                    <UserPlus size={16} /> {C.incomingTitle}
                  </h3>
                  <Link to="/network?tab=connections" className="side-link">
                    {C.manage} <ArrowRight size={13} />
                  </Link>
                </div>
                <div className="request-list">
                  {connections.incoming.slice(0, 3).map((item) => (
                    <div key={item.id} className="request-item">
                      <Link to={`/u/${item.user?.id}`}>
                        <Avatar user={item.user} size={38} />
                      </Link>
                      <div className="request-info">
                        <Link to={`/u/${item.user?.id}`}>{item.user?.name}</Link>
                        <span>{item.message || item.user?.headline || '想与你建立连接'}</span>
                      </div>
                      <div className="request-actions">
                        <button type="button" className="icon-btn accept" onClick={() => handleRequest(item, 'accept')} title="接受">
                          <Check size={15} />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => handleRequest(item, 'reject')} title="忽略">
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="side-card">
              <div className="side-card-head">
                <h3>
                  <Users size={16} /> {C.recommended}
                </h3>
                <Link to="/network" className="side-link">
                  {C.viewAll} <ArrowRight size={13} />
                </Link>
              </div>
              <div className="side-member-list">
                {sidebarMembers.map((m) => (
                  <div key={m.id} className="side-member">
                    <Link to={`/u/${m.id}`}>
                      <Avatar user={m} size={40} />
                    </Link>
                    <div className="side-member-info">
                      <Link to={`/u/${m.id}`}>{m.name}</Link>
                      <span>{m.headline || m.occupation || 'AI 引力场成员'}</span>
                    </div>
                    <Link to={`/u/${m.id}`} className="icon-btn" title="查看主页">
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                ))}
              </div>
              <Link to="/network" className="btn btn-outline btn-sm btn-block">
                {C.manage} <ArrowRight size={14} />
              </Link>
            </div>

            <div className="side-card">
              <div className="side-card-head">
                <h3>
                  <Flame size={16} /> {C.hotTags}
                </h3>
              </div>
              <div className="tag-cloud">
                {HOT_TAGS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`tag tag-click ${tag === item ? 'active' : ''}`}
                    onClick={() => setFilter('tag', tag === item ? '' : item)}
                  >
                    #{item}
                  </button>
                ))}
              </div>
              <div className="side-tip">
                <Sparkles size={15} />
                <p>{C.reviewTip}</p>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <Modal
        open={composerOpen}
        onClose={() => !submitting && setComposerOpen(false)}
        title={C.composerTitle}
        subtitle={C.composerSub}
        size="lg"
        footer={
          <div className="modal-actions">
            <span className="modal-foot-tip">
              <Sparkles size={14} /> {C.pointsTip}
            </span>
            <button type="button" className="btn btn-ghost" onClick={() => setComposerOpen(false)} disabled={submitting}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={submitPost} disabled={submitting}>
              {submitting ? <Loader2 size={16} className="spin" /> : <PenLine size={16} />}
              {submitting ? t('common.processing') : C.submit}
            </button>
          </div>
        }
      >
        <div className="composer-form">
          <div className="field">
            <span>{C.type}</span>
            <div className="chip-row">
              {Object.entries(C.typeLabels).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`chip ${form.type === value ? 'active' : ''}`}
                  onClick={() => setForm((f) => ({ ...f, type: value }))}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>{C.titleLabel}</span>
            <input
              className="input"
              maxLength={100}
              placeholder={C.titlePlaceholder}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </label>
          <label className="field">
            <span>{C.contentLabel}</span>
            <textarea
              className="textarea"
              rows={6}
              maxLength={3000}
              placeholder={C.contentPlaceholder}
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
            />
            <small className="char-count">{form.content.length}/3000</small>
          </label>
          <label className="field">
            <span>{C.tagsLabel}</span>
            <input
              className="input"
              placeholder={C.tagsPlaceholder}
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
