import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Loader2,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import CoverArt from '../components/CoverArt.jsx';
import EventCard from '../components/EventCard.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { dateParts, formatMoney, formatTime } from '../lib/format.js';

const ZH = {
  kicker: 'EVENTS · OFFLINE CONNECTIONS',
  title: '线下活动',
  lead: '闭门夜、实战工作坊、Builder Brunch 与年度大会。真正有价值的连接，往往发生在活动结束之后还愿意多聊十分钟的时候。',
  all: '全部',
  upcoming: '即将开始',
  past: '往期活动',
  allCategories: '全部类型',
  featured: 'NEXT UP',
  viewDetail: '查看详情并报名',
  seatsLeft: '剩余席位',
  loading: '正在加载活动…',
  empty: '这个分类下暂时没有活动，看看其他活动吧。',
  memberBannerTitle: 'Pro 会员享活动专属票价',
  memberBannerDesc: '最高立省 40%，并享优先席位与闭门活动邀请。',
  memberBannerCta: '查看会员权益',
  upcomingCount: '场即将开始',
  cities: '座城市',
  registered: '人已报名',
};

const EN = {
  kicker: 'EVENTS · OFFLINE CONNECTIONS',
  title: 'Offline events',
  lead: 'Salons, hands-on workshops, Builder Brunches and our annual summit. The best connections often happen ten minutes after the official ending.',
  all: 'All',
  upcoming: 'Upcoming',
  past: 'Past',
  allCategories: 'All types',
  featured: 'NEXT UP',
  viewDetail: 'View details & register',
  seatsLeft: 'seats left',
  loading: 'Loading events…',
  empty: 'No events in this category yet. Try another one.',
  memberBannerTitle: 'Member pricing on every ticket',
  memberBannerDesc: 'Save up to 40%, plus priority seats and salon invitations.',
  memberBannerCta: 'Explore membership',
  upcomingCount: 'upcoming',
  cities: 'cities',
  registered: 'registered',
};

export default function Events() {
  const { user } = useAuth();
  const { lang, t, pick } = useI18n();
  const C = lang === 'en' ? EN : ZH;
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeTab, setTimeTab] = useState('upcoming');
  const [category, setCategory] = useState('');

  useEffect(() => {
    let alive = true;
    api
      .get('/events')
      .then((data) => alive && setEvents(data.events || []))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const now = Date.now();
  const upcomingEvents = events.filter((e) => new Date(e.end_at).getTime() >= now);
  const pastEvents = events.filter((e) => new Date(e.end_at).getTime() < now);
  const categories = useMemo(() => [...new Set(events.map((e) => e.category).filter(Boolean))], [events]);
  const cities = useMemo(() => [...new Set(events.map((e) => e.city).filter(Boolean))], [events]);

  const featured = upcomingEvents[0] || null;

  let list = timeTab === 'upcoming' ? upcomingEvents : timeTab === 'past' ? pastEvents : events;
  if (category) list = list.filter((e) => e.category === category);
  if (featured && timeTab === 'upcoming' && featured.id === list[0]?.id) {
    list = list.slice(1);
  }

  const d = featured ? dateParts(featured.start_at) : null;

  return (
    <div className="events-page">
      <section className="page-hero page-hero-paper">
        <div className="container page-hero-inner">
          <div>
            <span className="kicker">{C.kicker}</span>
            <h1 className="page-title">{C.title}</h1>
            <p className="page-lead">{C.lead}</p>
          </div>
          <div className="page-hero-side">
            <div className="hero-stat-pill">
              <span>UPCOMING</span>
              <b>{upcomingEvents.length}</b>
            </div>
            <div className="hero-stat-pill">
              <span>CITIES</span>
              <b>{cities.length}</b>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-pt-sm">
        <div className="container">
          {loading ? (
            <div className="page-loader">
              <Loader2 size={24} className="spin" />
              <span>{C.loading}</span>
            </div>
          ) : (
            <>
              {featured && (
                <Link to={`/events/${featured.id}`} className="featured-event">
                  <CoverArt style={featured.cover_style} category={featured.category} className="featured-cover">
                    <div className="featured-date">
                      <span>{d.month} {d.year}</span>
                      <b>{d.day}</b>
                      <small>{d.weekday}</small>
                    </div>
                    <span className="featured-kicker">
                      <Sparkles size={13} /> {C.featured}
                    </span>
                  </CoverArt>
                  <div className="featured-body">
                    <div className="featured-meta">
                      <span>
                        <Clock3 size={15} /> {formatTime(featured.start_at, lang)} – {formatTime(featured.end_at, lang)}
                      </span>
                      <span>
                        <MapPin size={15} /> {featured.city} · {featured.venue}
                      </span>
                    </div>
                    <h2>{pick(featured, 'title')}</h2>
                    <p>{pick(featured, 'summary')}</p>
                    <div className="featured-info-row">
                      <div className="featured-price">
                        {featured.price_cents === 0 ? (
                          <span className="price-free">{t('common.free')}</span>
                        ) : (
                          <>
                            <b>{formatMoney(user ? featured.my_price_cents : featured.price_cents)}</b>
                            {featured.price_cents > featured.member_price_cents &&
                              (user && featured.is_paid_member ? (
                                <s className="featured-original">{formatMoney(featured.price_cents)}</s>
                              ) : (
                                <span>Pro {formatMoney(featured.member_price_cents)}</span>
                              ))}
                          </>
                        )}
                      </div>
                      <div className="featured-capacity">
                        <Users size={15} />
                        <span>
                          {featured.registered_count}/{featured.capacity} {C.registered}
                        </span>
                      </div>
                      <span className="btn btn-primary">
                        {C.viewDetail} <ArrowUpRight size={16} />
                      </span>
                    </div>
                  </div>
                </Link>
              )}

              <div className="member-banner">
                <div className="member-banner-icon">
                  <Sparkles size={20} />
                </div>
                <div>
                  <b>{C.memberBannerTitle}</b>
                  <span>{C.memberBannerDesc}</span>
                </div>
                <Link to="/membership" className="btn btn-lime btn-sm">
                  {C.memberBannerCta} <ArrowRight size={15} />
                </Link>
              </div>

              <div className="events-toolbar">
                <div className="tabs-scroll">
                  {[
                    { key: 'upcoming', label: C.upcoming },
                    { key: 'past', label: C.past },
                    { key: 'all', label: C.all },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`tab-pill ${timeTab === tab.key ? 'active' : ''}`}
                      onClick={() => setTimeTab(tab.key)}
                    >
                      {tab.label}
                      <span className="tab-num">
                        {tab.key === 'upcoming' ? upcomingEvents.length : tab.key === 'past' ? pastEvents.length : events.length}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="categories-scroll">
                  <button
                    type="button"
                    className={`chip ${category === '' ? 'active' : ''}`}
                    onClick={() => setCategory('')}
                  >
                    {C.allCategories}
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`chip ${category === c ? 'active' : ''}`}
                      onClick={() => setCategory(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {list.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">
                    <CalendarDays size={26} />
                  </span>
                  <h3>{C.empty}</h3>
                </div>
              ) : (
                <div className="event-grid">
                  {list.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
