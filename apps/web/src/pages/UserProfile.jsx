import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarDays,
  Check,
  ExternalLink,
  Globe2,
  Loader2,
  MapPin,
  MessageCircle,
  Sparkles,
  UserPen,
  Users,
} from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import ConnectButton from '../components/ConnectButton.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { formatDate } from '../lib/format.js';

const ZH = {
  back: '返回人脉广场',
  edit: '编辑我的主页',
  about: '关于我',
  identity: '身份标签',
  needs: '正在寻找',
  skills: '技能与关键词',
  projects: '项目经历',
  contact: '联系与合作',
  email: '邮箱',
  phone: '手机',
  website: '个人网站',
  notPublic: '对方暂未公开联系方式，可以先发起一个连接，带上你的来意。',
  connectTitle: '建立连接',
  connectDesc: '连接后可以在人脉列表中随时找到彼此。',
  memberSince: '加入于',
  memberNo: '会员编号',
  statsConnections: '人脉连接',
  statsPosts: '社区动态',
  statsEvents: '参与活动',
  tierLabel: '会员等级',
  noBio: '这位成员还没有填写个人简介。',
  noProjects: '还没有公开的项目经历。',
  error: '用户不存在或已停用',
};

const EN = {
  back: 'Back to network',
  edit: 'Edit my profile',
  about: 'About',
  identity: 'Identity',
  needs: 'Looking for',
  skills: 'Skills & keywords',
  projects: 'Projects',
  contact: 'Contact',
  email: 'Email',
  phone: 'Phone',
  website: 'Website',
  notPublic: 'Contact details are private. Send a connection request with a short note to introduce yourself.',
  connectTitle: 'Connect',
  connectDesc: 'Once connected, you’ll find each other in your network.',
  memberSince: 'Joined',
  memberNo: 'Member No.',
  statsConnections: 'Connections',
  statsPosts: 'Posts',
  statsEvents: 'Events',
  tierLabel: 'Membership',
  noBio: 'This member hasn’t added a bio yet.',
  noProjects: 'No public projects yet.',
  error: 'Member not found or inactive',
};

export default function UserProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const { lang, t, pick } = useI18n();
  const C = lang === 'en' ? EN : ZH;
  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api.get(`/users/${id}`);
      setMember(data.user);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load, user?.id]);

  if (loading) {
    return (
      <div className="page-loader page-loader-tall">
        <Loader2 size={26} className="spin" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  if (error || !member) {
    return (
      <section className="section">
        <div className="container narrow">
          <div className="empty-state">
            <span className="empty-icon">
              <Users size={26} />
            </span>
            <h2>{error || C.error}</h2>
            <Link to="/network" className="btn btn-primary">
              <ArrowLeft size={16} /> {C.back}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const isSelf = user && Number(user.id) === Number(member.id);
  const tier = member.tier || {};
  const isPaid = Number(tier.level || 0) > 0;
  const projects = member.projects || [];
  const hasContact = Boolean(member.email || member.phone || member.website);

  return (
    <div className="profile-page">
      <div className="container">
        <Link to="/network" className="back-link">
          <ArrowLeft size={16} /> {C.back}
        </Link>
      </div>

      <section className="profile-cover">
        <div className="profile-cover-bg" />
        <div className="profile-cover-grid" />
        <div className="container profile-cover-inner">
          <div className="profile-head">
            <Avatar user={member} size={112} className="profile-avatar" />
            <div className="profile-head-info">
              <div className="profile-name-row">
                <h1>{member.name}</h1>
                {isPaid ? (
                  <span className="tier-pill" style={{ '--tier': tier.accent || '#C9FF3D' }}>
                    <Sparkles size={12} /> {pick(tier, 'name') || tier.code}
                  </span>
                ) : (
                  <span className="tier-pill tier-pill-muted">探索会员</span>
                )}
              </div>
              <p className="profile-headline">{member.headline || [member.occupation, member.company].filter(Boolean).join(' · ') || 'AI 引力场成员'}</p>
              <div className="profile-meta">
                {member.location && (
                  <span>
                    <MapPin size={14} /> {member.location}
                  </span>
                )}
                {member.occupation && (
                  <span>
                    <Briefcase size={14} /> {[member.occupation, member.company].filter(Boolean).join(' @ ')}
                  </span>
                )}
                <span>
                  <CalendarDays size={14} /> {C.memberSince} {formatDate(member.created_at, lang, { year: 'numeric', month: 'short' })}
                </span>
              </div>
            </div>
            <div className="profile-head-actions">
              {isSelf ? (
                <Link to="/me?tab=profile" className="btn btn-lime">
                  <UserPen size={16} /> {C.edit}
                </Link>
              ) : (
                <ConnectButton
                  target={member}
                  status={member.connection_status}
                  size="md"
                  onChange={(next) => setMember((m) => ({ ...m, connection_status: next }))}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="section section-pt-sm">
        <div className="container profile-grid">
          <div className="profile-main">
            <div className="me-card">
              <div className="me-card-head">
                <h3>{C.about}</h3>
              </div>
              <p className="profile-bio">{member.bio || C.noBio}</p>
              {member.identity_tags?.length > 0 && (
                <div className="profile-section">
                  <span className="profile-section-label">{C.identity}</span>
                  <div className="tag-cloud">
                    {member.identity_tags.map((tag) => (
                      <span key={tag} className="tag tag-identity">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {member.need_tags?.length > 0 && (
                <div className="profile-section">
                  <span className="profile-section-label">{C.needs}</span>
                  <div className="tag-cloud">
                    {member.need_tags.map((tag) => (
                      <span key={tag} className="tag tag-need">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {member.skills?.length > 0 && (
                <div className="profile-section">
                  <span className="profile-section-label">{C.skills}</span>
                  <div className="tag-cloud">
                    {member.skills.map((tag) => (
                      <span key={tag} className="tag tag-soft">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="me-card">
              <div className="me-card-head">
                <h3>{C.projects}</h3>
                <span className="hint">{projects.length} 个项目</span>
              </div>
              {projects.length === 0 ? (
                <p className="muted me-empty-text">{C.noProjects}</p>
              ) : (
                <div className="profile-projects">
                  {projects.map((p) => (
                    <div key={p.id} className="profile-project">
                      <div className="profile-project-dot" />
                      <div className="profile-project-body">
                        <div className="profile-project-head">
                          <h4>{p.title}</h4>
                          {p.role && <span>{p.role}</span>}
                        </div>
                        <span className="profile-project-time">
                          {[p.start_date, p.end_date || (p.start_date ? '至今' : '')].filter(Boolean).join(' – ')}
                        </span>
                        {p.description && <p>{p.description}</p>}
                        {p.link && (
                          <a href={p.link} target="_blank" rel="noreferrer" className="text-link">
                            {p.link.replace(/^https?:\/\//, '').slice(0, 48)} <ExternalLink size={13} />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="profile-side">
            <div className="me-card profile-stats-card">
              <div className="profile-stat">
                <b>{member.stats?.accepted_connections || 0}</b>
                <span>{C.statsConnections}</span>
              </div>
              <div className="profile-stat">
                <b>{member.stats?.posts || 0}</b>
                <span>{C.statsPosts}</span>
              </div>
              <div className="profile-stat">
                <b>{member.stats?.events || 0}</b>
                <span>{C.statsEvents}</span>
              </div>
            </div>

            <div className="me-card">
              <div className="me-card-head">
                <h3>
                  <MessageCircle size={17} /> {C.contact}
                </h3>
              </div>
              {hasContact ? (
                <div className="contact-info-list">
                  {member.email && (
                    <div>
                      <span>{C.email}</span>
                      <a href={`mailto:${member.email}`}>{member.email}</a>
                    </div>
                  )}
                  {member.phone && (
                    <div>
                      <span>{C.phone}</span>
                      <a href={`tel:${member.phone}`}>{member.phone}</a>
                    </div>
                  )}
                  {member.website && (
                    <div>
                      <span>{C.website}</span>
                      <a href={/^https?:/.test(member.website) ? member.website : `https://${member.website}`} target="_blank" rel="noreferrer">
                        {member.website.replace(/^https?:\/\//, '')} <ExternalLink size={12} />
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <p className="muted profile-contact-note">{C.notPublic}</p>
                  {member.website && (
                    <a href={member.website} target="_blank" rel="noreferrer" className="text-link">
                      <Globe2 size={14} /> {member.website.replace(/^https?:\/\//, '')}
                    </a>
                  )}
                </>
              )}
            </div>

            {!isSelf && (
              <div className="me-card profile-connect-card">
                <h3>
                  <Users size={17} /> {C.connectTitle}
                </h3>
                <p>{C.connectDesc}</p>
                <ConnectButton
                  target={member}
                  status={member.connection_status}
                  size="md"
                  className="btn-block"
                  onChange={(next) => setMember((m) => ({ ...m, connection_status: next }))}
                />
                <div className="profile-member-no">
                  <span>{C.memberNo}</span>
                  <code>{member.member_no}</code>
                </div>
              </div>
            )}

            {isSelf && (
              <div className="me-card profile-connect-card">
                <h3>{C.tierLabel}</h3>
                <p>{pick(tier, 'name') || '探索会员'}</p>
                <Link to="/membership" className="btn btn-outline btn-block">
                  {isPaid ? '续费 / 升级会员' : '升级 Pro 会员'} <ArrowRight size={15} />
                </Link>
                <div className="profile-member-no">
                  <span>{C.memberNo}</span>
                  <code>{member.member_no}</code>
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
