import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Crown,
  Gift,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  QrCode,
  Receipt,
  Save,
  Shield,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  UserCheck,
  UserRound,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import Modal from '../components/Modal.jsx';
import PaymentModal from '../components/PaymentModal.jsx';
import { BenefitIcon } from '../lib/icons.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  orderStatusLabel,
  ticketStatusLabel,
  timeAgo,
} from '../lib/format.js';

const TABS = [
  { key: 'overview', label: '概览', icon: LayoutGrid },
  { key: 'profile', label: '编辑资料', icon: UserRound },
  { key: 'benefits', label: '积分与 AI 权益', icon: Sparkles },
  { key: 'events', label: '我的活动', icon: Ticket },
  { key: 'network', label: '人脉', icon: Users },
  { key: 'orders', label: '订单', icon: Receipt },
];

const REDEMPTION_STATUS = { fulfilled: '已发放', pending: '待发放', cancelled: '已取消', processing: '发放中' };
const ORDER_TYPE = { membership: '会员订阅', event: '活动票务' };
const TICKET_TYPE = { free: '免费票', member: '会员票', standard: '标准票' };

export default function Me() {
  const { user, setUser, refreshUser } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'overview';
  const setTab = (key) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'overview') next.delete('tab');
    else next.set('tab', key);
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [points, setPoints] = useState(null);
  const [memberInfo, setMemberInfo] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [connections, setConnections] = useState({ incoming: [], outgoing: [], accepted: [] });
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ identity_tags: [], need_tags: [], skills: [], cities: [] });
  const [loading, setLoading] = useState(true);
  const [connTab, setConnTab] = useState('incoming');
  const [historyTab, setHistoryTab] = useState('redemptions');

  const [profileForm, setProfileForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwSaving, setPwSaving] = useState(false);

  const [redeemTarget, setRedeemTarget] = useState(null);
  const [redeemResult, setRedeemResult] = useState(null);
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [payState, setPayState] = useState(null);
  const [actionLoading, setActionLoading] = useState('');

  const loadPoints = useCallback(async () => {
    const data = await api.get('/points/overview');
    setPoints(data);
  }, []);
  const loadMemberInfo = useCallback(async () => {
    const data = await api.get('/membership/me');
    setMemberInfo(data);
  }, []);
  const loadTickets = useCallback(async () => {
    const data = await api.get('/tickets');
    setTickets(data.tickets || []);
  }, []);
  const loadConnections = useCallback(async () => {
    const data = await api.get('/connections');
    setConnections(data);
  }, []);
  const loadOrders = useCallback(async () => {
    const data = await api.get('/orders');
    setOrders(data.orders || []);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadPoints(), loadMemberInfo(), loadTickets(), loadConnections(), loadOrders()]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [loadPoints, loadMemberInfo, loadTickets, loadConnections, loadOrders, toast]);

  useEffect(() => {
    loadAll();
    api
      .get('/meta')
      .then((data) => setMeta(data.options || {}))
      .catch(() => {});
  }, [loadAll]);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      name: user.name || '',
      avatar: user.avatar || '',
      headline: user.headline || '',
      occupation: user.occupation || '',
      company: user.company || '',
      location: user.location || '',
      bio: user.bio || '',
      website: user.website || '',
      identity_tags: user.identity_tags || [],
      need_tags: user.need_tags || [],
      skills: user.skills || [],
      privacy: {
        show_phone: false,
        show_email: false,
        show_location: true,
        allow_connect: true,
        show_projects: true,
        ...(user.privacy || {}),
      },
      projects: (user.projects || []).map((p) => ({
        title: p.title || '',
        role: p.role || '',
        description: p.description || '',
        link: p.link || '',
        start_date: p.start_date || '',
        end_date: p.end_date || '',
      })),
    });
  }, [user]);

  const tier = memberInfo?.membership?.plan || user?.tier || null;
  const membership = memberInfo?.membership?.membership || null;
  const isPaid = Boolean(memberInfo?.membership?.is_paid);
  const pendingIncoming = connections.incoming?.length || 0;

  /* ------------------------------- profile -------------------------------- */
  const updateProfile = (key, value) => setProfileForm((f) => ({ ...f, [key]: value }));
  const toggleTag = (field, tag) =>
    setProfileForm((f) => {
      const list = f[field] || [];
      return { ...f, [field]: list.includes(tag) ? list.filter((x) => x !== tag) : [...list, tag] };
    });
  const togglePrivacy = (key) =>
    setProfileForm((f) => ({ ...f, privacy: { ...f.privacy, [key]: !f.privacy[key] } }));
  const updateProject = (idx, key, value) =>
    setProfileForm((f) => ({ ...f, projects: f.projects.map((p, i) => (i === idx ? { ...p, [key]: value } : p)) }));
  const addProject = () =>
    setProfileForm((f) => ({
      ...f,
      projects: [...f.projects, { title: '', role: '', description: '', link: '', start_date: '', end_date: '' }],
    }));
  const removeProject = (idx) => setProfileForm((f) => ({ ...f, projects: f.projects.filter((_, i) => i !== idx) }));

  const onAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const data = await api.upload('/uploads/avatar', file);
      updateProfile('avatar', data.url);
      toast.success('头像已上传，点击保存后生效');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm) return;
    if (profileForm.name.trim().length < 2) {
      toast.error('昵称至少 2 个字符');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...profileForm,
        name: profileForm.name.trim(),
        projects: profileForm.projects.filter((p) => p.title.trim()),
      };
      const data = await api.patch('/auth/me', payload);
      setUser(data.user);
      toast.success('个人资料已保存');
      loadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (!pwForm.current || pwForm.next.length < 8) {
      toast.error('请填写当前密码，新密码至少 8 位');
      return;
    }
    if (pwForm.next !== pwForm.confirm) {
      toast.error('两次输入的新密码不一致');
      return;
    }
    setPwSaving(true);
    try {
      await api.post('/auth/me/password', { current_password: pwForm.current, new_password: pwForm.next });
      toast.success('密码已更新');
      setPwForm({ current: '', next: '', confirm: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  /* -------------------------------- points -------------------------------- */
  const checkin = async () => {
    setActionLoading('checkin');
    try {
      const data = await api.post('/points/checkin', {});
      toast.success(data.message || (data.awarded ? '签到成功' : '今天已签到'));
      await Promise.allSettled([loadPoints(), refreshUser()]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setActionLoading('');
    }
  };

  const claim = async (code) => {
    setActionLoading(`claim-${code}`);
    try {
      const data = await api.post(`/points/claim/${code}`, {});
      toast.success(data.message || '领取成功');
      await Promise.allSettled([loadPoints(), refreshUser()]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setActionLoading('');
    }
  };

  const confirmRedeem = async () => {
    if (!redeemTarget) return;
    setRedeemLoading(true);
    try {
      const data = await api.post('/points/redeem', { benefit_id: redeemTarget.id });
      setRedeemResult(data);
      setRedeemTarget(null);
      if (data.overview) setPoints(data.overview);
      toast.success(data.message || '兑换成功');
      refreshUser().catch(() => {});
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRedeemLoading(false);
    }
  };

  const copyText = async (text, label = '内容') => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label}已复制`);
    } catch {
      toast.error('复制失败，请手动选择复制');
    }
  };

  /* ------------------------------ connections ----------------------------- */
  const connAction = async (conn, action) => {
    try {
      if (action === 'accept' || action === 'reject') {
        await api.patch(`/connections/${conn.id}`, { action });
        toast.success(action === 'accept' ? '已接受连接申请' : '已忽略申请');
      } else {
        await api.del(`/connections/${conn.id}`);
        toast.success('已撤回连接申请');
      }
      await Promise.allSettled([loadConnections(), refreshUser()]);
    } catch (e) {
      toast.error(e.message);
    }
  };

  /* -------------------------------- orders -------------------------------- */
  const payOrder = async (orderId) => {
    try {
      const data = await api.post(`/orders/${orderId}/pay`, { client: 'web' });
      setPayState({ open: true, payment: data.payment, order: data.order });
    } catch (e) {
      toast.error(e.message);
    }
  };

  const cancelOrder = async (orderId) => {
    if (!window.confirm('确定取消这笔待支付订单吗？')) return;
    try {
      await api.post(`/orders/${orderId}/cancel`, {});
      toast.success('订单已取消');
      loadOrders();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const handlePaid = async (result) => {
    setPayState(null);
    toast.success('支付成功');
    await Promise.allSettled([refreshUser(), loadOrders(), loadMemberInfo(), loadPoints(), loadTickets()]);
    if (result?.type === 'membership' || result?.membership) {
      setTab('overview');
    }
  };

  /* --------------------------------- render -------------------------------- */
  if (loading && !points) {
    return (
      <div className="page-loader page-loader-tall">
        <Loader2 size={26} className="spin" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  const planName = tier ? pick(tier, 'name') || tier.name : '探索会员';
  const weeklyRule = points?.rules?.find((r) => r.code === 'daily_checkin');
  const profileRule = points?.rules?.find((r) => r.code === 'complete_profile');
  const upcomingTickets = tickets.filter((tk) => tk.status === 'registered' && new Date(tk.end_at).getTime() >= Date.now());
  const workspaceName = user?.company || user?.occupation || user?.headline || '';

  return (
    <div className="me-page">
      <section className="page-hero page-hero-paper me-hero">
        <div className="container me-hero-inner">
          <div className="me-hero-profile">
            <Avatar user={user} size={84} />
            <div>
              <span className="kicker">MY SPACE</span>
              <div className="me-hero-name-row">
                <h1>{user.name}</h1>
                {tier && (
                  <span className="tier-pill" style={{ '--tier': tier.accent || '#C9FF3D' }}>
                    <Sparkles size={12} /> {planName}
                  </span>
                )}
                {user.role === 'admin' && (
                  <span className="tier-pill tier-pill-admin">
                    <Shield size={12} /> ADMIN
                  </span>
                )}
              </div>
              <p className="me-hero-headline">{user.headline || '还没有填写一句话介绍，点击「编辑资料」完善你的个人主页。'}</p>
              <div className="me-hero-meta">
                <span>编号 <b>{user.member_no}</b></span>
                {user.location && (
                  <span>
                    <MapPin size={13} /> {user.location}
                  </span>
                )}
                {workspaceName && <span>{workspaceName}</span>}
              </div>
            </div>
          </div>
          <div className="me-hero-side">
            <div className="me-stat">
              <span>积分</span>
              <b>{formatNumber(points?.points ?? user.points)}</b>
            </div>
            <div className="me-stat">
              <span>AI Tokens</span>
              <b>{formatNumber(points?.ai_tokens ?? user.ai_tokens)}</b>
            </div>
            <div className="me-stat">
              <span>人脉连接</span>
              <b>{connections.accepted?.length || 0}</b>
            </div>
          </div>
        </div>
      </section>

      <div className="me-tabs-bar">
        <div className="container">
          <div className="me-tabs">
            {TABS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`me-tab ${tab === item.key ? 'active' : ''}`}
                  onClick={() => setTab(item.key)}
                >
                  <Icon size={16} /> {item.label}
                  {item.key === 'network' && pendingIncoming > 0 && <span className="tab-count">{pendingIncoming}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <section className="section section-pt-sm">
        <div className="container">
          {/* ------------------------------- OVERVIEW ------------------------------ */}
          {tab === 'overview' && (
            <div className="me-tab-panel">
              <div className="me-overview-top">
                <div className={`member-pass me-pass ${isPaid ? 'member-pass-paid' : ''}`} style={{ '--pass-accent': tier?.accent || '#C9FF3D' }} data-active={tab === 'overview' ? '1' : '0'}>
                  <div className="member-pass-noise" />
                  <div className="member-pass-top">
                    <span className="member-pass-brand">AI GRAVITY</span>
                    <span className="member-pass-tier">
                      <Sparkles size={12} /> {planName}
                    </span>
                  </div>
                  <div className="member-pass-chip">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="member-pass-name">{user.name}</div>
                  <div className="member-pass-no">{user.member_no}</div>
                  <div className="member-pass-bottom">
                    <div>
                      <span>加入时间</span>
                      <b>{formatDate(user.created_at, lang, { year: 'numeric', month: '2-digit', day: '2-digit' })}</b>
                    </div>
                    <div>
                      <span>有效期至</span>
                      <b>
                        {isPaid && membership?.expires_at
                          ? formatDate(membership.expires_at, lang, { year: 'numeric', month: '2-digit', day: '2-digit' })
                          : '永久有效'}
                      </b>
                    </div>
                    <div className="member-pass-orb" />
                  </div>
                </div>

                <div className="me-card me-quick-card">
                  <div className="me-card-head">
                    <h3>
                      <Sparkles size={17} /> 积分与 AI 权益
                    </h3>
                    <button type="button" className="side-link" onClick={() => setTab('benefits')}>
                      查看全部 <ArrowRight size={13} />
                    </button>
                  </div>
                  <div className="me-quick-stats">
                    <div>
                      <span>可用积分</span>
                      <b>{formatNumber(points?.points ?? 0)}</b>
                    </div>
                    <div>
                      <span>AI Tokens</span>
                      <b>{formatNumber(points?.ai_tokens ?? 0)}</b>
                    </div>
                  </div>
                  <div className="me-quick-actions">
                    {weeklyRule && !weeklyRule.claimed ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={checkin} disabled={actionLoading === 'checkin'}>
                        {actionLoading === 'checkin' ? <Loader2 size={14} className="spin" /> : <CalendarDays size={15} />}
                        每日签到 +{weeklyRule.points}
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline btn-sm" disabled>
                        <Check size={15} /> 今日已签到
                      </button>
                    )}
                    <Link to="/membership" className="btn btn-outline btn-sm">
                      <Crown size={15} /> {isPaid ? '续费 / 升级' : '升级会员'}
                    </Link>
                  </div>
                  {upcomingTickets[0] && (
                    <div className="me-next-ticket">
                      <span className="me-next-flag">
                        <Ticket size={14} /> 下一场活动
                      </span>
                      <b>{upcomingTickets[0].event_title}</b>
                      <span>
                        <Clock3 size={13} /> {formatDateTime(upcomingTickets[0].start_at, lang)} · {upcomingTickets[0].city}
                      </span>
                      <Link to={`/tickets/${upcomingTickets[0].id}`} className="btn btn-outline btn-sm">
                        <QrCode size={14} /> 查看电子票
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              <div className="me-overview-grid">
                <div className="me-card">
                  <div className="me-card-head">
                    <h3>
                      <UserRound size={17} /> 个人主页完成度
                    </h3>
                    <button type="button" className="side-link" onClick={() => setTab('profile')}>
                      编辑资料 <ArrowRight size={13} />
                    </button>
                  </div>
                  {user.profile_completed ? (
                    <div className="profile-status done">
                      <span className="profile-status-icon">
                        <BadgeCheck size={20} />
                      </span>
                      <div>
                        <b>个人主页已完善</b>
                        <p>职业、简介与身份标签都已填写，更容易被同频的人与人脉推荐发现。</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="profile-status">
                        <span className="profile-status-icon">
                          <Sparkles size={20} />
                        </span>
                        <div>
                          <b>完善资料，领取 50 积分</b>
                          <p>补全昵称、一句话介绍、职业 / 公司、简介（至少 8 个字）以及至少 1 个身份标签。</p>
                        </div>
                      </div>
                      <ul className="profile-checklist">
                        <li className={user.name ? 'ok' : ''}>
                          <Check size={14} /> 昵称
                        </li>
                        <li className={user.headline ? 'ok' : ''}>
                          <Check size={14} /> 一句话介绍
                        </li>
                        <li className={user.occupation || user.company ? 'ok' : ''}>
                          <Check size={14} /> 职业 / 公司
                        </li>
                        <li className={(user.bio || '').length >= 8 ? 'ok' : ''}>
                          <Check size={14} /> 简介
                        </li>
                        <li className={(user.identity_tags || []).length > 0 ? 'ok' : ''}>
                          <Check size={14} /> 身份标签
                        </li>
                      </ul>
                    </>
                  )}
                  <div className="me-card-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setTab('profile')}>
                      <UserRound size={15} /> {user.profile_completed ? '继续完善资料' : '去完善资料'}
                    </button>
                    {user.profile_completed && profileRule && !profileRule.claimed && (
                      <button type="button" className="btn btn-lime btn-sm" onClick={() => claim('complete_profile')} disabled={actionLoading === 'claim-complete_profile'}>
                        {actionLoading === 'claim-complete_profile' ? <Loader2 size={14} className="spin" /> : <Gift size={15} />}
                        领取 {profileRule.points} 积分
                      </button>
                    )}
                  </div>
                </div>

                <div className="me-card">
                  <div className="me-card-head">
                    <h3>
                      <UserCheck size={17} /> 待处理的连接申请
                    </h3>
                    <button type="button" className="side-link" onClick={() => setTab('network')}>
                      全部人脉 <ArrowRight size={13} />
                    </button>
                  </div>
                  {connections.incoming?.length === 0 ? (
                    <p className="muted me-empty-text">暂时没有新的连接申请。去人脉页认识更多同频的成员吧。</p>
                  ) : (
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
                            <button type="button" className="icon-btn accept" onClick={() => connAction(item, 'accept')} title="接受">
                              <Check size={15} />
                            </button>
                            <button type="button" className="icon-btn" onClick={() => connAction(item, 'reject')} title="忽略">
                              <X size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <Link to="/network" className="btn btn-outline btn-sm btn-block me-network-btn">
                    <Users size={15} /> 去人脉广场
                  </Link>
                </div>

                <div className="me-card me-span-2">
                  <div className="me-card-head">
                    <h3>
                      <Receipt size={17} /> 最近订单
                    </h3>
                    <button type="button" className="side-link" onClick={() => setTab('orders')}>
                      全部订单 <ArrowRight size={13} />
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="muted me-empty-text">还没有订单。升级会员、报名付费活动后会出现在这里。</p>
                  ) : (
                    <div className="mini-order-list">
                      {orders.slice(0, 4).map((o) => (
                        <div key={o.id} className="mini-order">
                          <div>
                            <b>{o.title}</b>
                            <span>
                              {o.order_no} · {formatDateTime(o.created_at, lang)}
                            </span>
                          </div>
                          <div className="mini-order-right">
                            <strong>{formatMoney(o.amount_cents)}</strong>
                            <span className={`status-pill status-${o.status}`}>{orderStatusLabel(o.status, lang)}</span>
                          </div>
                          {o.status === 'pending' && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => payOrder(o.id)}>
                              去支付
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------- PROFILE ------------------------------- */}
          {tab === 'profile' && profileForm && (
            <div className="me-tab-panel">
              <form className="profile-edit-grid" onSubmit={saveProfile}>
                <div className="me-card profile-main-card">
                  <div className="me-card-head">
                    <h3>
                      <UserRound size={17} /> 个人资料
                    </h3>
                    <span className="hint">公开主页会展示以下信息，隐私设置可随时调整</span>
                  </div>

                  <div className="avatar-upload-row">
                    <Avatar src={profileForm.avatar} name={profileForm.name || user.name} size={78} />
                    <div>
                      <div className="avatar-upload-actions">
                        <label className="btn btn-outline btn-sm upload-label">
                          {uploading ? <Loader2 size={14} className="spin" /> : <Upload size={15} />}
                          {uploading ? '上传中…' : '上传头像'}
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={onAvatarFile} hidden />
                        </label>
                        {profileForm.avatar && (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateProfile('avatar', '')}>
                            移除头像
                          </button>
                        )}
                      </div>
                      <p className="hint">支持 JPG / PNG / WebP / GIF，建议正方形图片，不超过 2MB。</p>
                    </div>
                  </div>

                  <div className="form-grid">
                    <label className="field">
                      <span>昵称 *</span>
                      <input className="input" value={profileForm.name} onChange={(e) => updateProfile('name', e.target.value)} maxLength={30} />
                    </label>
                    <label className="field">
                      <span>一句话介绍</span>
                      <input
                        className="input"
                        value={profileForm.headline}
                        onChange={(e) => updateProfile('headline', e.target.value)}
                        maxLength={120}
                        placeholder="例如：用 Agent 重做跨境电商的选品与客服"
                      />
                    </label>
                    <label className="field">
                      <span>职业 / 职位</span>
                      <input className="input" value={profileForm.occupation} onChange={(e) => updateProfile('occupation', e.target.value)} maxLength={60} placeholder="例如：创始人 / 全栈开发者" />
                    </label>
                    <label className="field">
                      <span>公司 / 项目</span>
                      <input className="input" value={profileForm.company} onChange={(e) => updateProfile('company', e.target.value)} maxLength={80} placeholder="例如：Orbit Labs" />
                    </label>
                    <label className="field">
                      <span>所在城市</span>
                      <input className="input" list="city-options" value={profileForm.location} onChange={(e) => updateProfile('location', e.target.value)} maxLength={60} placeholder="选择或输入城市" />
                      <datalist id="city-options">
                        {(meta.cities || []).map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </label>
                    <label className="field">
                      <span>个人网站 / 作品集</span>
                      <input className="input" value={profileForm.website} onChange={(e) => updateProfile('website', e.target.value)} maxLength={200} placeholder="https://" />
                    </label>
                  </div>

                  <label className="field">
                    <span>个人简介</span>
                    <textarea
                      className="textarea"
                      rows={4}
                      maxLength={800}
                      value={profileForm.bio}
                      onChange={(e) => updateProfile('bio', e.target.value)}
                      placeholder="介绍一下你正在做的事、擅长什么，以及希望认识什么样的人…（至少 8 个字）"
                    />
                    <small className="char-count">{profileForm.bio.length}/800</small>
                  </label>

                  <div className="field">
                    <span>身份标签（最多 12 个）</span>
                    <div className="chip-row">
                      {(meta.identity_tags || []).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`chip ${profileForm.identity_tags.includes(tag) ? 'active' : ''}`}
                          onClick={() => toggleTag('identity_tags', tag)}
                        >
                          {profileForm.identity_tags.includes(tag) ? <Check size={13} /> : <Plus size={13} />} {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <span>需求标签（最多 12 个）</span>
                    <div className="chip-row">
                      {(meta.need_tags || []).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`chip chip-need ${profileForm.need_tags.includes(tag) ? 'active' : ''}`}
                          onClick={() => toggleTag('need_tags', tag)}
                        >
                          {profileForm.need_tags.includes(tag) ? <Check size={13} /> : <Plus size={13} />} {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <span>技能 / 关键词</span>
                    <div className="chip-row">
                      {(meta.skills || []).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`chip chip-soft ${profileForm.skills.includes(tag) ? 'active' : ''}`}
                          onClick={() => toggleTag('skills', tag)}
                        >
                          {profileForm.skills.includes(tag) ? <Check size={13} /> : <Plus size={13} />} {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="profile-side">
                  <div className="me-card">
                    <div className="me-card-head">
                      <h3>
                        <Lock size={17} /> 隐私设置
                      </h3>
                    </div>
                    <div className="switch-list">
                      {[
                        ['show_phone', '公开手机号', '在个人主页向其他成员展示手机号'],
                        ['show_email', '公开邮箱', '在个人主页向其他成员展示邮箱'],
                        ['show_location', '公开所在城市', '展示所在城市，方便同城线下交流'],
                        ['allow_connect', '允许连接申请', '其他成员可以向你的主页发起连接申请'],
                        ['show_projects', '公开项目经历', '在个人主页展示你的项目经历'],
                      ].map(([key, label, desc]) => (
                        <label key={key} className="switch-row">
                          <div>
                            <b>{label}</b>
                            <span>{desc}</span>
                          </div>
                          <input type="checkbox" checked={Boolean(profileForm.privacy[key])} onChange={() => togglePrivacy(key)} />
                          <i className="switch-ui" />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="me-card">
                    <div className="me-card-head">
                      <h3>
                        <Shield size={17} /> 账号安全
                      </h3>
                    </div>
                    <div className="account-info">
                      <div>
                        <span>登录邮箱</span>
                        <b>{user.email || '未绑定'}</b>
                      </div>
                      <div>
                        <span>绑定手机</span>
                        <b>{user.phone || '未绑定'}</b>
                      </div>
                      <div>
                        <span>微信授权</span>
                        <b>{user.wechat_linked ? '已绑定' : '未绑定'}</b>
                      </div>
                    </div>
                    <div className="form-grid pw-grid">
                      <label className="field">
                        <span>当前密码</span>
                        <input className="input" type="password" value={pwForm.current} onChange={(e) => setPwForm((p) => ({ ...p, current: e.target.value }))} autoComplete="current-password" />
                      </label>
                      <label className="field">
                        <span>新密码</span>
                        <input className="input" type="password" value={pwForm.next} onChange={(e) => setPwForm((p) => ({ ...p, next: e.target.value }))} autoComplete="new-password" />
                      </label>
                      <label className="field">
                        <span>确认新密码</span>
                        <input className="input" type="password" value={pwForm.confirm} onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))} autoComplete="new-password" />
                      </label>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={changePassword} disabled={pwSaving}>
                      {pwSaving ? <Loader2 size={14} className="spin" /> : <Lock size={14} />} 更新密码
                    </button>
                  </div>
                </div>

                <div className="me-card me-span-2">
                  <div className="me-card-head">
                    <h3>
                      <BadgeCheck size={17} /> 项目经历
                    </h3>
                    <button type="button" className="btn btn-outline btn-sm" onClick={addProject}>
                      <Plus size={15} /> 添加项目
                    </button>
                  </div>
                  {profileForm.projects.length === 0 ? (
                    <p className="muted me-empty-text">还没有项目经历。添加你正在做或做过的项目，让潜在合伙人与投资人更了解你。</p>
                  ) : (
                    <div className="project-edit-list">
                      {profileForm.projects.map((p, idx) => (
                        <div key={idx} className="project-edit-item">
                          <div className="project-edit-head">
                            <span>项目 {idx + 1}</span>
                            <button type="button" className="icon-btn danger" onClick={() => removeProject(idx)} title="删除项目">
                              <Trash2 size={15} />
                            </button>
                          </div>
                          <div className="form-grid">
                            <label className="field">
                              <span>项目名称 *</span>
                              <input className="input" value={p.title} onChange={(e) => updateProject(idx, 'title', e.target.value)} maxLength={80} placeholder="例如：Orbit Copilot" />
                            </label>
                            <label className="field">
                              <span>担任角色</span>
                              <input className="input" value={p.role} onChange={(e) => updateProject(idx, 'role', e.target.value)} maxLength={60} placeholder="例如：创始人 / 产品负责人" />
                            </label>
                            <label className="field">
                              <span>开始时间</span>
                              <input className="input" value={p.start_date} onChange={(e) => updateProject(idx, 'start_date', e.target.value)} maxLength={20} placeholder="2025-03" />
                            </label>
                            <label className="field">
                              <span>结束时间</span>
                              <input className="input" value={p.end_date} onChange={(e) => updateProject(idx, 'end_date', e.target.value)} maxLength={20} placeholder="至今" />
                            </label>
                          </div>
                          <label className="field">
                            <span>项目链接</span>
                            <input className="input" value={p.link} onChange={(e) => updateProject(idx, 'link', e.target.value)} maxLength={300} placeholder="https://" />
                          </label>
                          <label className="field">
                            <span>项目描述</span>
                            <textarea className="textarea" rows={2} value={p.description} onChange={(e) => updateProject(idx, 'description', e.target.value)} maxLength={600} placeholder="这个项目解决了什么问题？你负责了什么？取得了什么结果？" />
                          </label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="profile-save-bar">
                  <span className="hint">保存后，公开主页与人脉推荐会实时更新。</span>
                  <div>
                    <Link to={`/u/${user.id}`} className="btn btn-outline">
                      预览公开主页
                    </Link>
                    <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
                      {saving ? <Loader2 size={17} className="spin" /> : <Save size={17} />}
                      {saving ? '正在保存…' : '保存资料'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* ------------------------------- BENEFITS ------------------------------ */}
          {tab === 'benefits' && points && (
            <div className="me-tab-panel">
              <div className="benefit-stats">
                <div className="benefit-stat-card lime">
                  <span>可用积分</span>
                  <b>{formatNumber(points.points)}</b>
                  <small>签到 / 发帖 / 活动都能获得积分</small>
                </div>
                <div className="benefit-stat-card dark">
                  <span>AI Tokens 余额</span>
                  <b>{formatNumber(points.ai_tokens)}</b>
                  <small>兑换 Token 包后自动累加到账户</small>
                </div>
                <div className="benefit-stat-card">
                  <span>兑换次数</span>
                  <b>{points.redemptions.length}</b>
                  <small>最近 30 条兑换记录</small>
                </div>
                <button type="button" className="benefit-checkin-card" onClick={checkin} disabled={actionLoading === 'checkin' || weeklyRule?.claimed}>
                  <span className="benefit-checkin-icon">
                    {weeklyRule?.claimed ? <Check size={20} /> : <CalendarDays size={20} />}
                  </span>
                  <div>
                    <b>{weeklyRule?.claimed ? '今日已签到' : `每日签到 +${weeklyRule?.points || 5}`}</b>
                    <span>{weeklyRule?.claimed ? '明天再来继续积累积分' : '点击领取今日积分'}</span>
                  </div>
                  {actionLoading === 'checkin' && <Loader2 size={16} className="spin" />}
                </button>
              </div>

              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Zap size={17} /> 积分任务
                  </h3>
                  <span className="hint">积分规则由运营后台配置，实时生效</span>
                </div>
                <div className="rule-grid">
                  {points.rules.map((rule) => {
                    const isCheckin = rule.code === 'daily_checkin';
                    const isProfile = rule.code === 'complete_profile';
                    return (
                      <div key={rule.code} className={`rule-card ${rule.claimed ? 'is-claimed' : ''}`}>
                        <div className="rule-top">
                          <span className="rule-icon">
                            {isCheckin ? <CalendarDays size={18} /> : isProfile ? <UserRound size={18} /> : <Zap size={18} />}
                          </span>
                          <span className="rule-points">+{rule.points} 积分</span>
                        </div>
                        <h4>{rule.name}</h4>
                        <p>{rule.description}</p>
                        {isCheckin ? (
                          rule.claimed ? (
                            <button type="button" className="btn btn-outline btn-sm btn-block" disabled>
                              <Check size={14} /> 今日已签到
                            </button>
                          ) : (
                            <button type="button" className="btn btn-primary btn-sm btn-block" onClick={checkin} disabled={actionLoading === 'checkin'}>
                              {actionLoading === 'checkin' ? <Loader2 size={14} className="spin" /> : <CalendarDays size={14} />} 立即签到
                            </button>
                          )
                        ) : isProfile ? (
                          rule.claimed ? (
                            <button type="button" className="btn btn-outline btn-sm btn-block" disabled>
                              <Check size={14} /> 已领取
                            </button>
                          ) : user.profile_completed ? (
                            <button type="button" className="btn btn-lime btn-sm btn-block" onClick={() => claim('complete_profile')} disabled={actionLoading === 'claim-complete_profile'}>
                              {actionLoading === 'claim-complete_profile' ? <Loader2 size={14} className="spin" /> : <Gift size={14} />} 领取奖励
                            </button>
                          ) : (
                            <button type="button" className="btn btn-outline btn-sm btn-block" onClick={() => setTab('profile')}>
                              去完善资料 <ArrowRight size={14} />
                            </button>
                          )
                        ) : (
                          <span className="rule-auto">{rule.frequency === 'daily' ? '每日首次完成自动到账' : '完成对应行为自动到账'}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Gift size={17} /> AI 权益兑换
                  </h3>
                  <span className="hint">积分兑换 · 供应商接口已预留</span>
                </div>
                <div className="benefit-grid">
                  {points.benefits.map((b) => {
                    const disabled = b.stock <= 0 || points.points < b.cost_points;
                    const kindLabel = { token: 'Token 包', credit: '算力包', coupon: '体验券', service: '服务' }[b.kind] || b.kind;
                    return (
                      <article key={b.id} className="benefit-card">
                        <div className="benefit-card-top">
                          <span className="benefit-icon">
                            <BenefitIcon name={b.icon} size={21} />
                          </span>
                          <span className="benefit-kind">{kindLabel}</span>
                        </div>
                        <h4>{lang === 'en' ? b.title_en || b.title : b.title}</h4>
                        <span className="benefit-provider">{b.provider}</span>
                        <p>{b.description}</p>
                        {b.token_amount > 0 && <span className="benefit-token-note">+{formatNumber(b.token_amount)} Tokens</span>}
                        <div className="benefit-card-foot">
                          <div className="benefit-cost">
                            <b>{formatNumber(b.cost_points)}</b>
                            <span>积分</span>
                          </div>
                          <span className="benefit-stock">剩余 {b.stock}</span>
                        </div>
                        <button
                          type="button"
                          className={`btn btn-sm btn-block ${disabled ? 'btn-outline' : 'btn-primary'}`}
                          disabled={disabled}
                          onClick={() => {
                            setRedeemResult(null);
                            setRedeemTarget(b);
                          }}
                        >
                          {b.stock <= 0 ? '已兑完' : points.points < b.cost_points ? `还差 ${formatNumber(b.cost_points - points.points)} 积分` : '立即兑换'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>

              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Wallet size={17} /> 记录
                  </h3>
                  <div className="mini-tabs">
                    <button type="button" className={historyTab === 'redemptions' ? 'active' : ''} onClick={() => setHistoryTab('redemptions')}>
                      兑换记录
                    </button>
                    <button type="button" className={historyTab === 'ledger' ? 'active' : ''} onClick={() => setHistoryTab('ledger')}>
                      积分明细
                    </button>
                  </div>
                </div>
                {historyTab === 'redemptions' ? (
                  points.redemptions.length === 0 ? (
                    <p className="muted me-empty-text">还没有兑换记录。攒够积分后去上方兑换心仪的 AI 权益吧。</p>
                  ) : (
                    <div className="history-list">
                      {points.redemptions.map((r) => (
                        <div key={r.id} className="history-row">
                          <div className="history-icon">
                            <Gift size={17} />
                          </div>
                          <div className="history-main">
                            <b>{r.benefit_title}</b>
                            <span>
                              {formatDateTime(r.created_at, lang)} · 消耗 {r.cost_points} 积分 · 编号 {r.redemption_no}
                            </span>
                          </div>
                          <div className="history-right">
                            {r.voucher_code && (
                              <button type="button" className="voucher-code" onClick={() => copyText(r.voucher_code, '权益码')} title="点击复制">
                                {r.voucher_code} <Copy size={12} />
                              </button>
                            )}
                            <span className={`status-pill redeem-${r.status}`}>{REDEMPTION_STATUS[r.status] || r.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : points.ledger.length === 0 ? (
                  <p className="muted me-empty-text">还没有积分记录。</p>
                ) : (
                  <div className="history-list">
                    {points.ledger.map((l) => (
                      <div key={l.id} className="history-row">
                        <div className={`history-icon ${l.amount > 0 ? 'plus' : 'minus'}`}>{l.amount > 0 ? '+' : '−'}</div>
                        <div className="history-main">
                          <b>{l.description || l.rule_code || '积分变动'}</b>
                          <span>{formatDateTime(l.created_at, lang)} · 变动后余额 {l.balance_after}</span>
                        </div>
                        <div className="history-right">
                          <strong className={l.amount > 0 ? 'plus-text' : 'minus-text'}>
                            {l.amount > 0 ? '+' : ''}
                            {l.amount}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* -------------------------------- EVENTS ------------------------------- */}
          {tab === 'events' && (
            <div className="me-tab-panel">
              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Ticket size={17} /> 我的活动与电子票
                  </h3>
                  <Link to="/events" className="side-link">
                    发现更多活动 <ArrowRight size={13} />
                  </Link>
                </div>
                {tickets.length === 0 ? (
                  <div className="empty-state empty-compact">
                    <span className="empty-icon">
                      <Ticket size={24} />
                    </span>
                    <h3>还没有报名任何活动</h3>
                    <Link to="/events" className="btn btn-primary btn-sm">
                      去看看近期活动 <ArrowRight size={14} />
                    </Link>
                  </div>
                ) : (
                  <div className="ticket-list">
                    {tickets.map((tk) => {
                      const isPast = new Date(tk.end_at).getTime() < Date.now();
                      return (
                        <div key={tk.id} className={`ticket-row ${tk.status === 'checked_in' ? 'checked' : tk.status === 'cancelled' ? 'cancelled' : ''}`}>
                          <div className="ticket-row-date">
                            <b>{new Date(tk.start_at).getDate()}</b>
                            <span>{new Date(tk.start_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-CN', { month: 'short' })}</span>
                          </div>
                          <div className="ticket-row-main">
                            <div className="ticket-row-title">
                              <b>{tk.event_title}</b>
                              <span className={`status-pill ticket-${tk.status}`}>{ticketStatusLabel(tk.status, lang)}</span>
                            </div>
                            <span className="ticket-row-meta">
                              <Clock3 size={13} /> {formatDateTime(tk.start_at, lang)}
                            </span>
                            <span className="ticket-row-meta">
                              <MapPin size={13} /> {tk.city} · {tk.venue}
                            </span>
                            <span className="ticket-row-meta">
                              票号 {tk.ticket_no} · {TICKET_TYPE[tk.ticket_type] || tk.ticket_type} · {tk.price_cents > 0 ? formatMoney(tk.price_cents) : '免费'}
                            </span>
                          </div>
                          <div className="ticket-row-actions">
                            {tk.status !== 'cancelled' ? (
                              <Link to={`/tickets/${tk.id}`} className="btn btn-primary btn-sm">
                                <QrCode size={15} /> 查看电子票
                              </Link>
                            ) : (
                              <Link to={`/events/${tk.event_id}`} className="btn btn-outline btn-sm">
                                查看活动
                              </Link>
                            )}
                            {isPast && tk.status === 'registered' && (
                              <span className="ticket-row-note">活动已结束，未签到</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ------------------------------- NETWORK ------------------------------- */}
          {tab === 'network' && (
            <div className="me-tab-panel">
              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Users size={17} /> 我的人脉
                  </h3>
                  <Link to="/network" className="side-link">
                    去人脉广场 <ArrowRight size={13} />
                  </Link>
                </div>
                <div className="conn-tabs">
                  {[
                    ['incoming', '收到的申请', connections.incoming?.length || 0],
                    ['outgoing', '我发出的', connections.outgoing?.length || 0],
                    ['accepted', '已建立连接', connections.accepted?.length || 0],
                  ].map(([key, label, count]) => (
                    <button key={key} type="button" className={`conn-tab ${connTab === key ? 'active' : ''}`} onClick={() => setConnTab(key)}>
                      {label} <span>{count}</span>
                    </button>
                  ))}
                </div>
                {connections[connTab]?.length === 0 ? (
                  <div className="empty-state empty-compact">
                    <span className="empty-icon">
                      <Users size={24} />
                    </span>
                    <h3>{connTab === 'incoming' ? '暂时没有新的连接申请' : connTab === 'outgoing' ? '还没有发出的申请' : '还没有建立连接'}</h3>
                    <Link to="/network" className="btn btn-primary btn-sm">
                      去发现成员 <ArrowRight size={14} />
                    </Link>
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
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => connAction(conn, 'accept')}>
                                  <Check size={15} /> 接受
                                </button>
                                <button type="button" className="btn btn-outline btn-sm" onClick={() => connAction(conn, 'reject')}>
                                  忽略
                                </button>
                              </>
                            )}
                            {connTab === 'outgoing' && (
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => connAction(conn, 'cancel')}>
                                撤回
                              </button>
                            )}
                            {connTab === 'accepted' && (
                              <Link to={`/u/${m.id}`} className="btn btn-outline btn-sm">
                                查看主页 <ArrowRight size={14} />
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* -------------------------------- ORDERS ------------------------------- */}
          {tab === 'orders' && (
            <div className="me-tab-panel">
              <div className="me-card">
                <div className="me-card-head">
                  <h3>
                    <Receipt size={17} /> 我的订单
                  </h3>
                  <span className="hint">会员、活动票务订单统一在这里管理</span>
                </div>
                {orders.length === 0 ? (
                  <div className="empty-state empty-compact">
                    <span className="empty-icon">
                      <Receipt size={24} />
                    </span>
                    <h3>还没有订单</h3>
                    <Link to="/membership" className="btn btn-primary btn-sm">
                      了解会员方案 <ArrowRight size={14} />
                    </Link>
                  </div>
                ) : (
                  <div className="order-list">
                    {orders.map((o) => (
                      <div key={o.id} className="order-row">
                        <div className="order-row-main">
                          <div className="order-row-title">
                            <b>{o.title}</b>
                            <span className={`status-pill status-${o.status}`}>{orderStatusLabel(o.status, lang)}</span>
                          </div>
                          <span className="order-row-meta">
                            {ORDER_TYPE[o.type] || o.type} · 订单号 {o.order_no} · {formatDateTime(o.created_at, lang)}
                          </span>
                          {o.promo_code && (
                            <span className="order-row-meta">
                              优惠码 {o.promo_code} · 优惠 {formatMoney(o.discount_cents)}
                            </span>
                          )}
                          {o.paid_at && (
                            <span className="order-row-meta">
                              支付时间 {formatDateTime(o.paid_at, lang)} · 渠道 {o.pay_channel === 'wechat' ? '微信支付' : '演示支付'}
                            </span>
                          )}
                        </div>
                        <div className="order-row-right">
                          <div className="order-amount">
                            <b>{formatMoney(o.amount_cents)}</b>
                            {o.discount_cents > 0 && <s>{formatMoney(o.original_amount_cents)}</s>}
                          </div>
                          {o.status === 'pending' && (
                            <div className="order-actions">
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => payOrder(o.id)}>
                                <CreditCard size={14} /> 去支付
                              </button>
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => cancelOrder(o.id)}>
                                取消
                              </button>
                            </div>
                          )}
                          {o.status === 'paid' && o.type === 'event' && (
                            <Link to="/me?tab=events" className="btn btn-outline btn-sm">
                              <Ticket size={14} /> 查看票券
                            </Link>
                          )}
                          {o.status === 'paid' && o.type === 'membership' && (
                            <Link to="/membership#plans" className="btn btn-outline btn-sm">
                              <Crown size={14} /> 续费 / 升级
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* --------------------------- redeem confirmation -------------------------- */}
      <Modal
        open={Boolean(redeemTarget || redeemResult)}
        onClose={() => {
          if (redeemLoading) return;
          setRedeemTarget(null);
          setRedeemResult(null);
        }}
        title={redeemResult ? '兑换结果' : '确认兑换'}
        size="sm"
      >
        {redeemResult ? (
          <div className="redeem-result">
            <span className={`redeem-result-icon ${redeemResult.status === 'fulfilled' ? 'ok' : 'pending'}`}>
              {redeemResult.status === 'fulfilled' ? <CheckCircle2 size={28} /> : <Clock3 size={28} />}
            </span>
            <h4>{redeemResult.message}</h4>
            <p className="redeem-result-item">{redeemResult.benefit?.title}</p>
            {redeemResult.voucher_code && (
              <button type="button" className="voucher-code voucher-code-lg" onClick={() => copyText(redeemResult.voucher_code, '权益码')}>
                {redeemResult.voucher_code} <Copy size={14} />
              </button>
            )}
            {redeemResult.status === 'pending' && (
              <p className="hint">你的兑换已进入待发放队列，运营同学会在 1 个工作日内联系你并完成发放，可在兑换记录中查看状态。</p>
            )}
            {redeemResult.status === 'fulfilled' && (
              <p className="hint">
                权益已发放到你的账户，Token 余额已实时更新。
                {redeemResult.payload?.token && <><br />Token / Key：<code>{redeemResult.payload.token}</code></>}
              </p>
            )}
            <button type="button" className="btn btn-primary btn-block" onClick={() => { setRedeemResult(null); loadPoints(); }}>
              完成
            </button>
          </div>
        ) : redeemTarget ? (
          <div className="redeem-confirm">
            <div className="redeem-item-box">
              <span className="benefit-icon">
                <BenefitIcon name={redeemTarget.icon} size={22} />
              </span>
              <div>
                <b>{lang === 'en' ? redeemTarget.title_en || redeemTarget.title : redeemTarget.title}</b>
                <span>{redeemTarget.provider}</span>
                <p>{redeemTarget.description}</p>
              </div>
            </div>
            <div className="redeem-total">
              <span>消耗积分</span>
              <b>{redeemTarget.cost_points}</b>
            </div>
            <div className="redeem-total">
              <span>兑换后余额</span>
              <b>{points.points - redeemTarget.cost_points}</b>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setRedeemTarget(null)} disabled={redeemLoading}>
                再想想
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmRedeem} disabled={redeemLoading}>
                {redeemLoading ? <Loader2 size={16} className="spin" /> : <Gift size={16} />}
                {redeemLoading ? '兑换中…' : '确认兑换'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <PaymentModal
        open={Boolean(payState?.open)}
        payment={payState?.payment}
        order={payState?.order}
        onClose={() => setPayState(null)}
        onPaid={handlePaid}
      />
    </div>
  );
}
