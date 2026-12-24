import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Heart,
  MapPin,
  MessageCircle,
  Orbit,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import Avatar from '../components/Avatar.jsx';
import EventCard from '../components/EventCard.jsx';
import PlanCard from '../components/PlanCard.jsx';
import Logo from '../components/Logo.jsx';
import { ServiceIcon } from '../lib/icons.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { formatCompact, formatMoney, timeAgo } from '../lib/format.js';

const ZH = {
  heroKicker: 'AI BUILDERS · MEMBERSHIP COMMUNITY',
  heroTitle1: '让 AI 创造者',
  heroTitle2: '在同一个引力场相遇',
  heroSub: 'AI 引力场是面向 AI 创业者、开发者与 AI 兴趣人群的会员制社群。这里有人脉、有资源、有工具权益，也有线下真实发生的连接。',
  heroCta1: '加入 AI 引力场',
  heroCta2: '查看会员权益',
  heroNote: '免费加入 · 随时升级 Pro / Founder',
  heroProof: '已有来自创业者、开发者、投资人与高校的成员在这里',
  cardMemberLabel: 'PRO CONNECTOR',
  cardMemberName: '林知远',
  cardMemberNo: 'AG2026000002',
  cardMemberMeta: 'MEMBER SINCE 2026 · VALID THRU 2027',
  cardPointsLabel: '今日签到',
  cardPointsValue: '+5',
  cardPointsSub: '连续参与社区，积分可兑 AI 权益',
  cardTokenLabel: 'AI TOKEN 已到账',
  cardTokenValue: '1,000,000',
  cardTokenSub: '通用大模型 Token 包',
  marquee: ['AI 创业者', '独立开发者', '产品经理', '投资人', '出海操盘手', '高校研究者', '内容创作者', '设计师', 'Agent Builder', '一人公司'],
  valueKicker: 'WHY GRAVITY',
  valueTitle: '不只是社群，而是一套持续发生的连接系统',
  valueLead: '我们参考 LinkedIn 的资源连接属性与会员制社区的运营方式，把「认识谁」「拿到什么资源」「如何使用 AI」放在同一个地方。',
  bento1Title: '高浓度的人脉与资源匹配',
  bento1Desc: '按身份与需求标签匹配，直接找到合伙人、投资人与出海资源。每一次连接都有明确的上下文，而不是躺在通讯录里的一个头像。',
  bento1Chips: ['找技术合伙人', '找商业合伙人', '找投资', '出海资源对接'],
  bento1Foot: '身份 × 需求 双向匹配',
  bento2Title: '会员制闭门活动',
  bento2Desc: '小型闭门夜、实战工作坊与 Builder Brunch。不是听完就走的分享，而是能继续聊下去的现场。',
  bento2Foot: '查看近期活动',
  bento3Title: 'AI Token 与工具权益',
  bento3Big: '5M',
  bento3Sub: 'Token 包可兑额度',
  bento3Desc: '签到、发帖、报名活动获得积分，兑换通用大模型 Token、AI 编程助手、图像算力与 1v1 诊断。',
  bento4Title: '商业服务，让想法更快落地',
  bento4Desc: '从 AI 战略诊断、品牌增长到技术架构与融资对接，连接经过验证的服务团队与产业资源。',
  bento4Cta: '探索商业服务',
  bento5Title: '一张会员卡，打通线上与线下',
  bento5Desc: '独立会员编号与电子会员卡，权益在网站与小程序实时同步。走到每一场线下活动，扫码签到即可入场。',
  bento5List: ['独立会员编号', '活动会员价', '闭门活动优先席位', 'Token 礼包与积分', '小程序与网站互通'],
  liveKicker: 'LIVE IN THE COMMUNITY',
  liveTitle: '社区里正在发生什么',
  liveLead: '真实的问题、真实的资源、真实的人。点进去，参与对话。',
  liveAll: '进入社区',
  eventsTitle: '下一场，线下见',
  eventsAll: '全部活动',
  eventsPromoTitle: 'Pro 会员享专属票价',
  eventsPromoDesc: '最高省 40%，并享受优先席位与闭门活动邀请。',
  eventsPromoCta: '了解会员权益',
  memberKicker: 'MEMBERSHIP',
  memberTitle: '选择你的引力轨道',
  memberLead: '免费探索，或成为 Pro / Founder，解锁会员价活动、AI Token 礼包、资源匹配优先推荐与专属闭门圈层。',
  memberAll: '查看完整权益对比',
  memberNote: '支持微信支付 · 演示环境可用模拟支付体验完整开通流程',
  servicesKicker: 'BUSINESS SERVICES',
  servicesTitle: '当想法需要更快落地',
  servicesLead: '社区里的创业者与开发者，也可以直接连接我们的商业服务团队：战略诊断、品牌增长、技术落地与融资对接。',
  servicesAll: '查看服务与合作案例',
  servicesCta: '预约一次需求沟通',
  servicesTrust: '已服务跨境电商、先进制造、法律科技与开发者工具团队',
  finalTitle: '把下一次重要的连接，交给 AI 引力场。',
  finalSub: '现在加入，发布你的需求，认识正在做事的同频伙伴。',
  finalCta: '立即加入社区',
  finalCta2: '预约合作咨询',
  liveEmpty: '社区内容加载中…',
  hours: '小时',
  posts: '条动态',
  likes: '赞',
};

const EN = {
  heroKicker: 'AI BUILDERS · MEMBERSHIP COMMUNITY',
  heroTitle1: 'Where AI builders',
  heroTitle2: 'find their orbit.',
  heroSub: 'AI GRAVITY is a membership community for AI founders, developers and enthusiasts. People, resources, AI tool perks — and real connections that happen offline.',
  heroCta1: 'Join AI GRAVITY',
  heroCta2: 'Explore membership',
  heroNote: 'Free to join · Upgrade to Pro / Founder anytime',
  heroProof: 'Founders, developers, investors and researchers are already here',
  cardMemberLabel: 'PRO CONNECTOR',
  cardMemberName: 'Zhiyuan Lin',
  cardMemberNo: 'AG2026000002',
  cardMemberMeta: 'MEMBER SINCE 2026 · VALID THRU 2027',
  cardPointsLabel: 'Daily check-in',
  cardPointsValue: '+5',
  cardPointsSub: 'Show up, earn points, redeem AI perks',
  cardTokenLabel: 'AI TOKEN RECEIVED',
  cardTokenValue: '1,000,000',
  cardTokenSub: 'Universal LLM token pack',
  marquee: ['AI Founders', 'Indie Developers', 'Product Managers', 'Investors', 'Go-Global', 'Researchers', 'Creators', 'Designers', 'Agent Builders', 'Solo Founders'],
  valueKicker: 'WHY GRAVITY',
  valueTitle: 'Not just a community — a system where connections keep compounding',
  valueLead: 'Inspired by LinkedIn’s connection graph and membership-driven communities, we bring together who you know, what resources you can access, and how you build with AI.',
  bento1Title: 'High-signal people & resource matching',
  bento1Desc: 'Match by identity and need tags to find co-founders, investors and go-global resources. Every connection starts with context, not a random contact in your list.',
  bento1Chips: ['Find a tech co-founder', 'Find a business co-founder', 'Meet investors', 'Go-global resources'],
  bento1Foot: 'Two-way matching by identity × need',
  bento2Title: 'Members-only offline events',
  bento2Desc: 'Small salons, hands-on workshops and Builder Brunches. Not talks you leave immediately, but rooms where conversations continue.',
  bento2Foot: 'See upcoming events',
  bento3Title: 'AI tokens & tool perks',
  bento3Big: '5M',
  bento3Sub: 'Token pack redemption',
  bento3Desc: 'Earn points from check-ins, posts and events. Redeem for LLM tokens, AI coding passes, image credits and 1:1 diagnosis.',
  bento4Title: 'Business services that accelerate the build',
  bento4Desc: 'From AI strategy and brand growth to architecture and fundraising, connect with vetted teams and industry resources.',
  bento4Cta: 'Explore services',
  bento5Title: 'One member card. Online and offline.',
  bento5Desc: 'A unique member number and digital card, synced live across web and WeChat Mini Program. Scan to check in at every event.',
  bento5List: ['Unique member number', 'Member event pricing', 'Priority seats at salons', 'Token packs & points', 'Web + Mini Program sync'],
  liveKicker: 'LIVE IN THE COMMUNITY',
  liveTitle: 'What’s happening right now',
  liveLead: 'Real questions, real resources, real people. Jump in and join the conversation.',
  liveAll: 'Enter community',
  eventsTitle: 'See you offline',
  eventsAll: 'All events',
  eventsPromoTitle: 'Member pricing on tickets',
  eventsPromoDesc: 'Save up to 40% and get priority seats plus salon invitations.',
  eventsPromoCta: 'Explore membership',
  memberKicker: 'MEMBERSHIP',
  memberTitle: 'Choose your orbit',
  memberLead: 'Start free, or become Pro / Founder to unlock member pricing, AI token packs, priority matching and members-only circles.',
  memberAll: 'Compare all benefits',
  memberNote: 'WeChat Pay ready · Demo payment available to experience the full flow',
  servicesKicker: 'BUSINESS SERVICES',
  servicesTitle: 'When the idea needs to ship faster',
  servicesLead: 'Connect with our business team: AI strategy, brand growth, technical delivery and fundraising.',
  servicesAll: 'Services & case studies',
  servicesCta: 'Book a discovery call',
  servicesTrust: 'Trusted by teams in cross-border commerce, manufacturing, legal tech and dev tools',
  finalTitle: 'Give your next important connection to AI GRAVITY.',
  finalSub: 'Join now, share what you’re building, and meet the people who are building too.',
  finalCta: 'Join the community',
  finalCta2: 'Talk to our team',
  liveEmpty: 'Loading community…',
  hours: 'h',
  posts: 'posts',
  likes: 'likes',
};

export default function Home() {
  const { lang, t, pick } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const C = lang === 'en' ? EN : ZH;
  const [data, setData] = useState({
    events: [],
    posts: [],
    members: [],
    plans: [],
    services: [],
    cases: [],
    totalMembers: 0,
  });

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api.get('/events'),
      api.get('/posts?limit=3&sort=hot'),
      api.get('/members?limit=6'),
      api.get('/membership/plans'),
      api.get('/services'),
    ]).then((results) => {
      if (!alive) return;
      const [ev, po, me, pl, sv] = results;
      setData({
        events: ev.status === 'fulfilled' ? ev.value.events || [] : [],
        posts: po.status === 'fulfilled' ? po.value.items || [] : [],
        members: me.status === 'fulfilled' ? me.value.items || [] : [],
        totalMembers: me.status === 'fulfilled' ? me.value.total || 0 : 0,
        plans: pl.status === 'fulfilled' ? (pl.value.plans || []).filter((p) => p.level > 0) : [],
        services: sv.status === 'fulfilled' ? sv.value.services || [] : [],
        cases: sv.status === 'fulfilled' ? sv.value.cases || [] : [],
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  const upcoming = data.events.filter((e) => new Date(e.end_at).getTime() >= Date.now());
  const nextEvents = (upcoming.length ? upcoming : data.events).slice(0, 2);
  const showcaseMembers = data.members.slice(0, 5);
  const paidPlans = data.plans.slice(0, 3);
  const memberCardName = user?.name || C.cardMemberName;
  const memberCardNo = user?.member_no || C.cardMemberNo;
  const memberTier = (user ? pick(user.tier || {}, 'name') : '') || (lang === 'en' ? 'Pro Connector' : 'Pro 连接者');

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="home">
      {/* ------------------------------- HERO ------------------------------- */}
      <section className="hero">
        <div className="hero-glow hero-glow-1" />
        <div className="hero-glow hero-glow-2" />
        <div className="hero-grid-bg" />
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="hero-kicker">
              <i className="pulse-dot" /> {C.heroKicker}
            </span>
            <h1 className="hero-title">
              <span>{C.heroTitle1}</span>
              <span className="hero-title-accent">{C.heroTitle2}</span>
            </h1>
            <p className="hero-sub">{C.heroSub}</p>
            <div className="hero-actions">
              <Link to={user ? '/community' : '/register'} className="btn btn-lime btn-lg">
                {C.heroCta1} <ArrowUpRight size={18} />
              </Link>
              <Link to="/membership" className="btn btn-dark-outline btn-lg">
                {C.heroCta2} <ArrowRight size={18} />
              </Link>
            </div>
            <p className="hero-note">
              <ShieldCheck size={15} /> {C.heroNote}
            </p>
            <div className="hero-proof">
              <div className="avatar-stack">
                {showcaseMembers.map((m) => (
                  <Avatar key={m.id} user={m} size={36} />
                ))}
                <span className="avatar-stack-more">+{Math.max(data.totalMembers, 9)}</span>
              </div>
              <p>{C.heroProof}</p>
            </div>
          </div>

          <div className="orbit-stage" aria-hidden="true">
            <div className="orbit-glow" />
            <div className="orbit-ring orbit-ring-1">
              <span className="orbit-dot orbit-dot-lime" />
            </div>
            <div className="orbit-ring orbit-ring-2">
              <span className="orbit-dot orbit-dot-blue" />
            </div>
            <div className="orbit-ring orbit-ring-3">
              <span className="orbit-dot orbit-dot-white" />
            </div>
            <div className="orbit-core">
              <Logo compact />
            </div>

            <div className="float-card float-member">
              <div className="float-card-top">
                <span className="float-label">{C.cardMemberLabel}</span>
                <Sparkles size={14} />
              </div>
              <div className="float-member-name">{memberCardName}</div>
              <div className="float-member-no">{memberCardNo}</div>
              <div className="float-card-bottom">
                <span>{memberTier}</span>
                <span>{C.cardMemberMeta}</span>
              </div>
            </div>

            <div className="float-card float-token">
              <div className="float-card-top">
                <span className="float-label">{C.cardTokenLabel}</span>
                <Zap size={14} />
              </div>
              <div className="float-token-value">{C.cardTokenValue}</div>
              <div className="float-card-sub">{C.cardTokenSub}</div>
            </div>

            <div className="float-card float-points">
              <div className="float-points-row">
                <span className="float-points-badge">
                  <Check size={16} />
                </span>
                <div>
                  <div className="float-label">{C.cardPointsLabel}</div>
                  <div className="float-points-value">{C.cardPointsValue}</div>
                </div>
              </div>
              <div className="float-card-sub">{C.cardPointsSub}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ MARQUEE ----------------------------- */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...C.marquee, ...C.marquee].map((item, i) => (
            <span key={`${item}-${i}`} className="marquee-item">
              {item} <i>✦</i>
            </span>
          ))}
        </div>
      </div>

      {/* ------------------------------- VALUE ------------------------------ */}
      <section className="section home-value">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.valueKicker}</span>
              <h2 className="h2">{C.valueTitle}</h2>
            </div>
            <p className="lead section-lead">{C.valueLead}</p>
          </div>

          <div className="bento">
            <article className="bento-card bento-dark bento-5">
              <div className="bento-icon">
                <Users size={20} />
              </div>
              <h3>{C.bento1Title}</h3>
              <p>{C.bento1Desc}</p>
              <div className="bento-chips">
                {C.bento1Chips.map((chip) => (
                  <span key={chip}>{chip}</span>
                ))}
              </div>
              <div className="bento-people">
                <div className="avatar-stack">
                  {showcaseMembers.slice(0, 4).map((m) => (
                    <Avatar key={m.id} user={m} size={34} />
                  ))}
                </div>
                <span>{C.bento1Foot}</span>
              </div>
              <div className="bento-orb" />
            </article>

            <article className="bento-card bento-white bento-4">
              <div className="bento-icon bento-icon-blue">
                <CalendarDays size={20} />
              </div>
              <h3>{C.bento2Title}</h3>
              <p>{C.bento2Desc}</p>
              <div className="bento-mini-events">
                {nextEvents.slice(0, 2).map((e) => (
                  <div key={e.id} className="bento-mini-event">
                    <span className="bento-mini-date">
                      {new Date(e.start_at).getDate()}
                      <small>{new Date(e.start_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-CN', { month: 'short' })}</small>
                    </span>
                    <div>
                      <b>{pick(e, 'title')}</b>
                      <span>{e.city} · {e.category}</span>
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/events" className="text-link">
                {C.bento2Foot} <ArrowRight size={15} />
              </Link>
            </article>

            <article className="bento-card bento-lime bento-3">
              <div className="bento-icon bento-icon-ink">
                <Zap size={20} />
              </div>
              <h3>{C.bento3Title}</h3>
              <div className="bento-big">
                {C.bento3Big}
                <span>{C.bento3Sub}</span>
              </div>
              <p>{C.bento3Desc}</p>
            </article>

            <article className="bento-card bento-white bento-7 bento-services">
              <div className="bento-services-copy">
                <div className="bento-icon bento-icon-lime">
                  <Orbit size={20} />
                </div>
                <h3>{C.bento4Title}</h3>
                <p>{C.bento4Desc}</p>
                <Link to="/services" className="text-link">
                  {C.bento4Cta} <ArrowRight size={15} />
                </Link>
              </div>
              <div className="bento-service-list">
                {data.services.slice(0, 4).map((s, i) => (
                  <Link to="/services" key={s.id} className="bento-service-row">
                    <span className="bento-service-icon">
                      <ServiceIcon name={s.icon} size={17} />
                    </span>
                    <div>
                      <b>{pick(s, 'title')}</b>
                      <span>{pick(s, 'summary')}</span>
                    </div>
                    <i>0{i + 1}</i>
                  </Link>
                ))}
              </div>
            </article>

            <article className="bento-card bento-ink bento-5">
              <div className="bento-member-card">
                <div className="bento-mc-top">
                  <Logo compact />
                  <span>{memberTier}</span>
                </div>
                <div className="bento-mc-name">{memberCardName}</div>
                <div className="bento-mc-no">{memberCardNo}</div>
                <div className="bento-mc-bottom">
                  <span>AI GRAVITY COMMUNITY</span>
                  <Sparkles size={16} />
                </div>
              </div>
              <div className="bento-card-copy">
                <h3>{C.bento5Title}</h3>
                <p>{C.bento5Desc}</p>
                <ul className="bento-check-list">
                  {C.bento5List.map((item) => (
                    <li key={item}>
                      <Check size={14} /> {item}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* --------------------------- LIVE & EVENTS -------------------------- */}
      <section className="section home-live">
        <div className="container">
          <div className="home-live-grid">
            <div className="home-feed">
              <div className="section-head section-head-compact">
                <div>
                  <span className="kicker">{C.liveKicker}</span>
                  <h2 className="h2">{C.liveTitle}</h2>
                </div>
                <Link to="/community" className="text-link">
                  {C.liveAll} <ArrowRight size={15} />
                </Link>
              </div>
              <p className="lead home-live-lead">{C.liveLead}</p>
              <div className="home-post-list">
                {data.posts.length === 0 && <p className="muted">{C.liveEmpty}</p>}
                {data.posts.map((p) => (
                  <Link to={`/community#post-${p.id}`} key={p.id} className="home-post">
                    <div className="home-post-head">
                      <Avatar user={p.author} size={38} />
                      <div>
                        <b>{p.author?.name}</b>
                        <span>{[p.author?.occupation, timeAgo(p.created_at, lang)].filter(Boolean).join(' · ')}</span>
                      </div>
                      <span className={`post-type post-type-${p.type}`}>{t(`post.type.${p.type}`)}</span>
                    </div>
                    {p.title && <h3>{p.title}</h3>}
                    <p className="home-post-content">{p.content}</p>
                    <div className="home-post-foot">
                      <div className="home-post-tags">
                        {(p.tags || []).slice(0, 3).map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                      <div className="home-post-stats">
                        <span>
                          <Heart size={14} /> {p.like_count}
                        </span>
                        <span>
                          <MessageCircle size={14} /> {p.comment_count}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <aside className="home-events">
              <div className="section-head section-head-compact">
                <div>
                  <span className="kicker">OFFLINE · {C.eventsTitle}</span>
                  <h2 className="h2">{C.eventsTitle}</h2>
                </div>
                <Link to="/events" className="text-link">
                  {C.eventsAll} <ArrowRight size={15} />
                </Link>
              </div>
              <div className="home-event-list">
                {nextEvents.map((e) => (
                  <EventCard key={e.id} event={e} compact />
                ))}
              </div>
              <div className="home-event-promo">
                <div>
                  <span className="promo-kicker">
                    <Sparkles size={13} /> PRO MEMBER PERK
                  </span>
                  <h3>{C.eventsPromoTitle}</h3>
                  <p>{C.eventsPromoDesc}</p>
                </div>
                <Link to="/membership" className="btn btn-lime btn-sm">
                  {C.eventsPromoCta} <ArrowUpRight size={15} />
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ----------------------------- MEMBERSHIP --------------------------- */}
      <section className="section section-dark home-membership" id="membership">
        <div className="home-membership-glow" />
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker kicker-light">{C.memberKicker}</span>
              <h2 className="h2">{C.memberTitle}</h2>
            </div>
            <p className="lead section-lead home-lead-light">{C.memberLead}</p>
          </div>
          <div className="home-plan-grid">
            {paidPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                dark
                compact
                onSelect={(p) => navigate(`/membership?plan=${p.id}`)}
                ctaLabel={plan.code === 'founder_annual' ? (lang === 'en' ? 'Apply for Founder' : '加入 Founder 圈层') : (lang === 'en' ? 'Become Pro' : '成为 Pro 会员')}
              />
            ))}
          </div>
          <div className="home-membership-foot">
            <Link to="/membership" className="text-link text-link-light">
              {C.memberAll} <ArrowRight size={15} />
            </Link>
            <span>{C.memberNote}</span>
          </div>
        </div>
      </section>

      {/* ------------------------------ SERVICES ---------------------------- */}
      <section className="section home-services">
        <div className="container">
          <div className="home-services-grid">
            <div className="home-services-copy">
              <span className="kicker">{C.servicesKicker}</span>
              <h2 className="h2">{C.servicesTitle}</h2>
              <p className="lead">{C.servicesLead}</p>
              <div className="home-services-actions">
                <Link to="/services" className="btn btn-primary btn-lg">
                  {C.servicesAll} <ArrowRight size={17} />
                </Link>
                <Link to="/services#consult" className="btn btn-outline btn-lg">
                  {C.servicesCta}
                </Link>
              </div>
              <p className="home-services-trust">
                <ShieldCheck size={15} /> {C.servicesTrust}
              </p>
            </div>
            <div className="home-service-cards">
              {data.services.map((s) => (
                <Link to="/services" key={s.id} className="home-service-card">
                  <span className="home-service-icon">
                    <ServiceIcon name={s.icon} size={20} />
                  </span>
                  <div>
                    <span className="home-service-cat">{s.category}</span>
                    <h3>{pick(s, 'title')}</h3>
                    <p>{pick(s, 'summary')}</p>
                    <span className="home-service-price">
                      {s.price_from_cents > 0 ? `${formatMoney(s.price_from_cents)} 起` : '按需报价'}
                    </span>
                  </div>
                  <ArrowUpRight size={18} className="home-service-arrow" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ FINAL CTA --------------------------- */}
      <section className="home-final">
        <div className="home-final-rings" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="container home-final-inner">
          <div>
            <span className="kicker kicker-ink">JOIN THE GRAVITY</span>
            <h2>{C.finalTitle}</h2>
            <p>{C.finalSub}</p>
          </div>
          <div className="home-final-actions">
            <Link to={user ? '/community' : '/register'} className="btn btn-primary btn-lg">
              {C.finalCta} <ArrowUpRight size={18} />
            </Link>
            <Link to="/services#consult" className="btn btn-outline-ink btn-lg">
              {C.finalCta2}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
