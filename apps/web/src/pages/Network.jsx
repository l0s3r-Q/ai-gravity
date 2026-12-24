import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock3,
  Filter,
  Loader2,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import MemberCard from '../components/MemberCard.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import { timeAgo } from '../lib/format.js';

const ZH = {
  kicker: 'NETWORK · RESOURCE MATCHING',
  title: '人脉与资源匹配',
  lead: '按身份和需求找到对的人：技术合伙人、商业伙伴、投资人与出海资源。先看看彼此在做什么，再发起一个有上下文的连接。',
  tabDiscover: '发现成员',
  tabConnections: '我的连接',
  searchPlaceholder: '搜索姓名、方向、公司或技能…',
  allIdentities: '全部身份',
  allNeeds: '全部需求',
  allCities: '全部城市',
  reset: '重置筛选',
  results: '位成员',
  loading: '正在寻找同频的人…',
  loadMore: '加载更多成员',
  noMore: '已经看到全部成员',
  empty: '还没有符合条件的成员，试试放宽筛选条件。',
  loginForConnections: '登录后查看你的连接申请与人脉列表。',
  login: '去登录',
  incoming: '收到的申请',
  outgoing: '我发出的',
  accepted: '已建立连接',
  noIncoming: '暂时没有新的连接申请',
  noOutgoing: '还没有发出的申请',
  noAccepted: '还没有建立连接，去「发现成员」认识第一位伙伴吧',
  accept: '接受',
  reject: '忽略',
  cancel: '撤回',
  viewProfile: '查看主页',
  pending: '等待对方通过',
  connectedOn: '成为好友',
  discover: '发现成员',
  myConnections: '我的连接',
};

const EN = {
  kicker: 'NETWORK · RESOURCE MATCHING',
  title: 'People & resource matching',
  lead: 'Find the right people by identity and need — technical co-founders, business partners, investors and go-global resources. See what they build before you connect.',
  tabDiscover: 'Discover',
  tabConnections: 'My connections',
  searchPlaceholder: 'Search name, focus, company or skill…',
  allIdentities: 'All identities',
  allNeeds: 'All needs',
  allCities: 'All cities',
  reset: 'Reset filters',
  results: 'members',
  loading: 'Finding your people…',
  loadMore: 'Load more members',
  noMore: 'You’ve seen everyone',
  empty: 'No members match these filters. Try widening your search.',
  loginForConnections: 'Sign in to see your connection requests and network.',
  login: 'Sign in',
  incoming: 'Incoming',
  outgoing: 'Sent',
  accepted: 'Connected',
  noIncoming: 'No new requests',
  noOutgoing: 'No requests sent yet',
  noAccepted: 'No connections yet. Head to Discover and meet your first collaborator.',
  accept: 'Accept',
  reject: 'Ignore',
  cancel: 'Cancel',
  viewProfile: 'View profile',
  pending: 'Waiting for reply',
  connectedOn: 'Connected',
  discover: 'Discover',
  myConnections: 'My connections',
};

export default function Network() {
  const { user, refreshUser } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const C = lang === 'en' ? EN : ZH;
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'connections' ? 'connections' : 'discover';

  const [meta, setMeta] = useState({ identity_tags: [], need_tags: [], cities: [] });
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [identity, setIdentity] = useState('');
  const [need, setNeed] = useState('');
  const [city, setCity] = useState('');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [connections, setConnections] = useState({ incoming: [], outgoing: [], accepted: [] });
  const [connTab, setConnTab] = useState('incoming');
  const [connLoading, setConnLoading] = useState(false);
  const reqRef = useRef(0);

  useEffect(() => {
    api
      .get('/meta')
      .then((data) => setMeta(data.options || {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQ(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchMembers = useCallback(
    async (nextPage, append = false) => {
      const id = ++reqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      const params = new URLSearchParams();
      params.set('page', String(nextPage));
      params.set('limit', '12');
      if (q) params.set('q', q);
      if (identity) params.set('identity', identity);
      if (need) params.set('need', need);
      if (city) params.set('location', city);
      try {
        const data = await api.get(`/members?${params.toString()}`);
        if (id !== reqRef.current) return;
        setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
        setTotal(data.total || 0);
        setHasMore(Boolean(data.has_more));
        setPage(nextPage);
      } catch (e) {
        if (id === reqRef.current) toast.error(e.message);
      } finally {
        if (id === reqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [q, identity, need, city, toast],
  );

  useEffect(() => {
    fetchMembers(1, false);
  }, [fetchMembers, user?.id]);

  const loadConnections = useCallback(async () => {
    if (!user) {
      setConnections({ incoming: [], outgoing: [], accepted: [] });
      return;
    }
    setConnLoading(true);
    try {
      const data = await api.get('/connections');
      setConnections(data);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setConnLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const handleConnectionChange = (memberId, next) => {
    setItems((prev) => prev.map((m) => (m.id === memberId ? { ...m, connection_status: next } : m)));
    loadConnections();
  };

  const handleConnAction = async (conn, action) => {
    try {
      if (action === 'accept' || action === 'reject') {
        await api.patch(`/connections/${conn.id}`, { action });
        toast.success(action === 'accept' ? '已接受连接申请' : '已忽略申请');
      } else if (action === 'cancel') {
        await api.del(`/connections/${conn.id}`);
        toast.success('已撤回连接申请');
      }
      await loadConnections();
      fetchMembers(1, false);
      refreshUser?.().catch(() => {});
    } catch (e) {
      toast.error(e.message);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setQ('');
    setIdentity('');
    setNeed('');
    setCity('');
  };

  const hasFilters = Boolean(q || identity || need || city);
  const incomingCount = connections.incoming.length;

  const connGroups = [
    { key: 'incoming', label: C.incoming, count: connections.incoming.length },
    { key: 'outgoing', label: C.outgoing, count: connections.outgoing.length },
    { key: 'accepted', label: C.accepted, count: connections.accepted.length },
  ];

  return (
    <div className="network-page">
      <section className="page-hero page-hero-paper">
        <div className="container page-hero-inner">
          <div>
            <span className="kicker">{C.kicker}</span>
            <h1 className="page-title">{C.title}</h1>
            <p className="page-lead">{C.lead}</p>
          </div>
          <div className="page-hero-side">
            <div className="hero-stat-pill">
              <span>MEMBERS</span>
              <b>{total}</b>
            </div>
            <div className="hero-stat-pill">
              <span>MY NETWORK</span>
              <b>{connections.accepted.length}</b>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-pt-sm">
        <div className="container">
          <div className="network-tabs">
            <button
              type="button"
              className={`network-tab ${tab === 'discover' ? 'active' : ''}`}
              onClick={() => setSearchParams({})}
            >
              <Users size={17} /> {C.tabDiscover}
            </button>
            <button
              type="button"
              className={`network-tab ${tab === 'connections' ? 'active' : ''}`}
              onClick={() => setSearchParams({ tab: 'connections' })}
            >
              <UserCheck size={17} /> {C.tabConnections}
              {incomingCount > 0 && <span className="tab-count">{incomingCount}</span>}
            </button>
          </div>

          {tab === 'discover' ? (
            <>
              <div className="filter-bar">
                <label className="search-box search-box-lg">
                  <Search size={17} />
                  <input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={C.searchPlaceholder}
                    aria-label={C.searchPlaceholder}
                  />
                  {searchInput && (
                    <button type="button" onClick={() => setSearchInput('')} aria-label="清空">
                      <X size={14} />
                    </button>
                  )}
                </label>
                <div className="filter-selects">
                  <label className="select-wrap">
                    <Filter size={15} />
                    <select value={identity} onChange={(e) => setIdentity(e.target.value)}>
                      <option value="">{C.allIdentities}</option>
                      {(meta.identity_tags || []).map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-wrap">
                    <UserPlus size={15} />
                    <select value={need} onChange={(e) => setNeed(e.target.value)}>
                      <option value="">{C.allNeeds}</option>
                      {(meta.need_tags || []).map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-wrap">
                    <select value={city} onChange={(e) => setCity(e.target.value)}>
                      <option value="">{C.allCities}</option>
                      {(meta.cities || []).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  {hasFilters && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                      <X size={14} /> {C.reset}
                    </button>
                  )}
                </div>
              </div>

              <div className="result-line">
                <span>
                  {C.discover} · <b>{total}</b> {C.results}
                </span>
                {hasFilters && (
                  <div className="filter-chips">
                    {identity && <span className="tag tag-identity">{identity}</span>}
                    {need && <span className="tag tag-need">{need}</span>}
                    {city && <span className="tag">{city}</span>}
                  </div>
                )}
              </div>

              {loading ? (
                <div className="member-grid">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="member-card skeleton-member">
                      <div className="skeleton skeleton-avatar" />
                      <div className="skeleton-lines">
                        <div className="skeleton skeleton-line w50" />
                        <div className="skeleton skeleton-line w80" />
                        <div className="skeleton skeleton-line w60" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">
                    <Users size={26} />
                  </span>
                  <h3>{C.empty}</h3>
                  {hasFilters && (
                    <button type="button" className="btn btn-primary" onClick={resetFilters}>
                      {C.reset}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="member-grid">
                    {items.map((m) => (
                      <MemberCard key={m.id} member={m} onConnectionChange={handleConnectionChange} />
                    ))}
                  </div>
                  <div className="load-more-wrap">
                    {hasMore ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-lg"
                        onClick={() => fetchMembers(page + 1, true)}
                        disabled={loadingMore}
                      >
                        {loadingMore ? <Loader2 size={16} className="spin" /> : null}
                        {loadingMore ? t('common.loading') : C.loadMore}
                      </button>
                    ) : (
                      <p className="list-end">— {C.noMore} —</p>
                    )}
                  </div>
                </>
              )}
            </>
          ) : !user ? (
            <div className="empty-state">
              <span className="empty-icon">
                <UserCheck size={26} />
              </span>
              <h3>{C.loginForConnections}</h3>
              <Link to={`/login?next=${encodeURIComponent('/network?tab=connections')}`} className="btn btn-primary">
                {C.login} <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <div className="connections-panel">
              <div className="conn-tabs">
                {connGroups.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    className={`conn-tab ${connTab === g.key ? 'active' : ''}`}
                    onClick={() => setConnTab(g.key)}
                  >
                    {g.label} <span>{g.count}</span>
                  </button>
                ))}
              </div>
              {connLoading ? (
                <div className="loading-inline">
                  <Loader2 size={18} className="spin" /> {t('common.loading')}
                </div>
              ) : connections[connTab]?.length === 0 ? (
                <div className="empty-state empty-compact">
                  <span className="empty-icon">
                    <Users size={24} />
                  </span>
                  <h3>{C[`no${connTab.charAt(0).toUpperCase()}${connTab.slice(1)}`]}</h3>
                  {connTab === 'accepted' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setSearchParams({})}>
                      {C.discover}
                    </button>
                  )}
                </div>
              ) : (
                <div className="conn-list">
                  {connections[connTab].map((conn) => {
                    const m = conn.user;
                    if (!m) return null;
                    return (
                      <div key={conn.id} className="conn-card">
                        <Link to={`/u/${m.id}`}>
                          <Avatar user={m} size={52} />
                        </Link>
                        <div className="conn-info">
                          <div className="conn-name-row">
                            <Link to={`/u/${m.id}`}>{m.name}</Link>
                            {Number(m.tier?.level || 0) > 0 && (
                              <span className="tier-pill" style={{ '--tier': m.tier?.accent || '#C9FF3D' }}>
                                {pick(m.tier || {}, 'name')}
                              </span>
                            )}
                          </div>
                          <p>{m.headline || [m.occupation, m.company].filter(Boolean).join(' · ')}</p>
                          {conn.message && <blockquote>“{conn.message}”</blockquote>}
                          <span className="conn-time">
                            <Clock3 size={12} /> {timeAgo(conn.created_at, lang)}
                          </span>
                        </div>
                        <div className="conn-actions">
                          {connTab === 'incoming' && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => handleConnAction(conn, 'accept')}>
                                <Check size={15} /> {C.accept}
                              </button>
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => handleConnAction(conn, 'reject')}>
                                {C.reject}
                              </button>
                            </>
                          )}
                          {connTab === 'outgoing' && (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => handleConnAction(conn, 'cancel')}>
                              {C.cancel}
                            </button>
                          )}
                          {connTab === 'accepted' && (
                            <Link to={`/u/${m.id}`} className="btn btn-outline btn-sm">
                              {C.viewProfile} <ArrowRight size={14} />
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
