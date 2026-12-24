import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import CoverArt from '../components/CoverArt.jsx';
import EventCard from '../components/EventCard.jsx';
import Avatar from '../components/Avatar.jsx';
import PaymentModal from '../components/PaymentModal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import { formatDate, formatDateTime, formatMoney, formatTime, ticketStatusLabel } from '../lib/format.js';

const ZH = {
  back: '返回活动列表',
  about: '关于这场活动',
  agenda: '活动议程',
  speakers: '分享嘉宾',
  notes: '报名与入场须知',
  note1: '报名成功后自动生成二维码电子票，可在「我的活动与票券」随时查看。',
  note2: '现场请出示电子票二维码，由工作人员扫码核销后入场。',
  note3: 'Pro / Founder 会员自动享受会员价，无需额外领券。',
  note4: '活动开始前 48 小时可联系运营取消报名；演示环境退款由管理后台标记处理。',
  priceTitle: '报名信息',
  free: '免费活动',
  memberPrice: 'Pro 会员价',
  memberPriceOn: '会员价已生效',
  upgradeHint: '升级 Pro 立省',
  register: '立即报名',
  registering: '正在创建订单…',
  loginToRegister: '登录后报名',
  promoPlaceholder: '输入优惠码（选填）',
  apply: '应用',
  promoApplied: '优惠码已应用',
  discount: '优惠',
  total: '应付金额',
  registeredTitle: '你已报名这场活动',
  viewTicket: '查看电子票',
  endedTitle: '活动已结束',
  endedDesc: '这场活动已经结束，去看看即将开始的活动吧。',
  fullTitle: '名额已满',
  fullDesc: '这场活动已满员，可以关注下一场。',
  seats: '报名进度',
  seatsLeft: '剩余席位',
  secure: '安全报名 · 电子票实时同步到小程序与网站',
  paymentTitle: '活动报名支付',
  paymentNote: '报名成功，电子票已生成并发送到「我的活动与票券」。',
  similar: '你可能也感兴趣',
  statusDraft: '草稿预览',
  typeFree: '免费票',
  typeMember: '会员票',
  typeStandard: '标准票',
  starts: '活动时间',
};

const EN = {
  back: 'Back to events',
  about: 'About this event',
  agenda: 'Agenda',
  speakers: 'Speakers',
  notes: 'Registration & entry notes',
  note1: 'A QR e-ticket is generated after registration and saved in My Space → Events & Tickets.',
  note2: 'Show the QR code at the venue for check-in.',
  note3: 'Pro / Founder members automatically get member pricing — no extra code needed.',
  note4: 'Cancellations up to 48h before the event can be requested via ops; demo refunds are marked in admin.',
  priceTitle: 'Registration',
  free: 'Free event',
  memberPrice: 'Pro member price',
  memberPriceOn: 'Member price applied',
  upgradeHint: 'Upgrade to Pro and save',
  register: 'Register now',
  registering: 'Creating order…',
  loginToRegister: 'Sign in to register',
  promoPlaceholder: 'Promo code (optional)',
  apply: 'Apply',
  promoApplied: 'Promo applied',
  discount: 'Discount',
  total: 'Total',
  registeredTitle: 'You’re registered',
  viewTicket: 'View e-ticket',
  endedTitle: 'This event has ended',
  endedDesc: 'Check out the upcoming events instead.',
  fullTitle: 'Sold out',
  fullDesc: 'This event is full. Keep an eye on the next one.',
  seats: 'Seats filled',
  seatsLeft: 'seats left',
  secure: 'Secure registration · e-tickets sync across web and Mini Program',
  paymentTitle: 'Event registration payment',
  paymentNote: 'Registration confirmed. Your e-ticket is ready in My Space → Events & Tickets.',
  similar: 'You may also like',
  statusDraft: 'Draft preview',
  typeFree: 'Free ticket',
  typeMember: 'Member ticket',
  typeStandard: 'Standard ticket',
  starts: 'Time',
};

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const C = lang === 'en' ? EN : ZH;

  const [event, setEvent] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [payState, setPayState] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get(`/events/${id}`);
      setEvent(data.event);
      setSimilar(data.similar || []);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    setPromo(null);
    setPromoInput('');
    load();
  }, [load, user?.id]);

  const isPast = event ? new Date(event.end_at).getTime() < Date.now() : false;
  const basePrice = event ? Number(event.my_price_cents ?? event.price_cents) : 0;
  const finalPrice = promo ? promo.final_cents : basePrice;
  const isFree = basePrice === 0;
  const fill = event ? Math.min(100, Math.round((event.registered_count / event.capacity) * 100)) : 0;

  const applyPromo = async () => {
    const code = promoInput.trim();
    if (!code) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/events/${id}`)}`);
      return;
    }
    setPromoLoading(true);
    try {
      const data = await api.post('/membership/promos/validate', { code, amount_cents: basePrice, scope: 'event' });
      setPromo(data);
      if (data.valid) toast.success(`优惠码已应用，立减 ${formatMoney(data.discount_cents)}`);
    } catch (e) {
      toast.error(e.message);
      setPromo(null);
    } finally {
      setPromoLoading(false);
    }
  };

  const register = async () => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/events/${id}`)}`);
      return;
    }
    setRegistering(true);
    try {
      const code = promo?.valid ? promoInput.trim() : promoInput.trim();
      const data = await api.post(`/events/${id}/register`, { promo_code: code, client: 'web', answers: {} });
      if (data.already_registered) {
        toast.info(data.message || '你已经报名过了');
        navigate(`/tickets/${data.registration.id}`);
        return;
      }
      if (data.free) {
        toast.success(`报名成功！${data.points_awarded ? `获得 ${data.points_awarded} 积分` : '电子票已生成'}`);
        refreshUser().catch(() => {});
        navigate(`/tickets/${data.registration.id}`);
        return;
      }
      setPayState({ open: true, payment: data.payment, order: data.order });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRegistering(false);
    }
  };

  const handlePaid = (result) => {
    setPayState(null);
    refreshUser().catch(() => {});
    if (result?.registration?.id) {
      navigate(`/tickets/${result.registration.id}`);
    } else {
      toast.success('支付成功');
      load();
    }
  };

  const paragraphs = useMemo(() => {
    if (!event) return [];
    return String(event.description || '').split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  }, [event]);

  if (loading) {
    return (
      <div className="page-loader page-loader-tall">
        <Loader2 size={26} className="spin" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  if (error || !event) {
    return (
      <section className="section">
        <div className="container narrow">
          <div className="empty-state">
            <span className="empty-icon">
              <CalendarDays size={26} />
            </span>
            <h2>{error || '活动不存在'}</h2>
            <Link to="/events" className="btn btn-primary">
              <ArrowLeft size={16} /> {C.back}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const ticketTypeLabel = { free: C.typeFree, member: C.typeMember, standard: C.typeStandard }[event.my_ticket_type] || C.typeStandard;

  return (
    <div className="event-detail-page">
      <div className="container">
        <Link to="/events" className="back-link">
          <ArrowLeft size={16} /> {C.back}
        </Link>

        <CoverArt style={event.cover_style} category={event.category} className="event-detail-cover">
          <div className="event-detail-cover-content">
            {event.status !== 'published' && <span className="event-flag event-flag-draft">{C.statusDraft}</span>}
            {isPast ? <span className="event-flag event-flag-muted">{lang === 'en' ? 'Ended' : '已结束'}</span> : null}
            <div className="event-detail-date">
              <CalendarDays size={16} />
              {formatDate(event.start_at, lang, { weekday: 'long' })} · {formatTime(event.start_at, lang)} – {formatTime(event.end_at, lang)}
            </div>
            <h1>{pick(event, 'title')}</h1>
            <p>{pick(event, 'summary')}</p>
            <div className="event-detail-meta">
              <span>
                <MapPin size={16} /> {event.city} · {event.venue}
              </span>
              <span>
                <Users size={16} /> {event.registered_count}/{event.capacity} {lang === 'en' ? 'registered' : '人已报名'}
              </span>
            </div>
          </div>
        </CoverArt>

        <div className="event-detail-grid">
          <div className="event-detail-main">
            <section className="detail-block">
              <h2>{C.about}</h2>
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {event.address && (
                <div className="address-box">
                  <MapPin size={18} />
                  <div>
                    <b>{event.venue}</b>
                    <span>{event.address}</span>
                  </div>
                </div>
              )}
            </section>

            {event.agenda?.length > 0 && (
              <section className="detail-block">
                <h2>{C.agenda}</h2>
                <ol className="agenda-list">
                  {event.agenda.map((item, i) => (
                    <li key={`${item.time}-${i}`}>
                      <span className="agenda-time">{item.time}</span>
                      <span className="agenda-dot" />
                      <div className="agenda-content">
                        <b>{item.title}</b>
                        {item.speaker && <span>{item.speaker}</span>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {event.speakers?.length > 0 && (
              <section className="detail-block">
                <h2>{C.speakers}</h2>
                <div className="speaker-grid">
                  {event.speakers.map((sp, i) => (
                    <div key={`${sp.name}-${i}`} className="speaker-card">
                      <Avatar name={sp.name} src={sp.avatar} size={56} />
                      <div>
                        <b>{sp.name}</b>
                        <span>{sp.role}</span>
                        {sp.bio && <p>{sp.bio}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="detail-block detail-notes">
              <h2>{C.notes}</h2>
              <ul className="check-list">
                <li><Check size={15} /> {C.note1}</li>
                <li><Check size={15} /> {C.note2}</li>
                <li><Check size={15} /> {C.note3}</li>
                <li><Check size={15} /> {C.note4}</li>
              </ul>
            </section>
          </div>

          <aside className="event-ticket-panel">
            <div className="ticket-panel-card">
              <div className="tp-head">
                <span className="kicker">{C.priceTitle}</span>
                {event.is_paid_member && !isFree && (
                  <span className="tp-member-badge">
                    <Sparkles size={12} /> {C.memberPriceOn}
                  </span>
                )}
              </div>
              <div className="tp-price-row">
                {isFree ? (
                  <span className="tp-price">{C.free}</span>
                ) : (
                  <>
                    <span className="tp-price">{formatMoney(finalPrice)}</span>
                    {(promo?.discount_cents > 0 || (event.is_paid_member && event.price_cents > event.member_price_cents)) && (
                      <s className="tp-original">{formatMoney(promo ? basePrice : event.price_cents)}</s>
                    )}
                  </>
                )}
              </div>
              {promo?.discount_cents > 0 && (
                <p className="tp-discount">
                  {C.discount} −{formatMoney(promo.discount_cents)} · {C.promoApplied}
                </p>
              )}

              {isPast ? (
                <div className="tp-state">
                  <span className="tp-state-icon">
                    <Clock3 size={20} />
                  </span>
                  <b>{C.endedTitle}</b>
                  <p>{C.endedDesc}</p>
                </div>
              ) : event.is_registered ? (
                <div className="tp-state tp-state-success">
                  <span className="tp-state-icon">
                    <Ticket size={20} />
                  </span>
                  <b>{C.registeredTitle}</b>
                  <p>
                    {ticketStatusLabel(event.my_registration_status, lang)} · {ticketTypeLabel}
                  </p>
                  <Link to={`/tickets/${event.my_registration_id}`} className="btn btn-primary btn-block">
                    <QrCode size={16} /> {C.viewTicket}
                  </Link>
                </div>
              ) : event.remaining <= 0 ? (
                <div className="tp-state">
                  <span className="tp-state-icon">
                    <Users size={20} />
                  </span>
                  <b>{C.fullTitle}</b>
                  <p>{C.fullDesc}</p>
                </div>
              ) : (
                <>
                  {!isFree && (
                    <>
                      <div className="tp-promo">
                        <input
                          className="input"
                          placeholder={C.promoPlaceholder}
                          value={promoInput}
                          onChange={(e) => {
                            setPromoInput(e.target.value);
                            setPromo(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') applyPromo();
                          }}
                        />
                        <button type="button" className="btn btn-outline btn-sm" onClick={applyPromo} disabled={promoLoading || !promoInput.trim()}>
                          {promoLoading ? <Loader2 size={14} className="spin" /> : C.apply}
                        </button>
                      </div>
                      {!event.is_paid_member && event.member_price_cents < event.price_cents && (
                        <p className="tp-upgrade-hint">
                          <Sparkles size={14} /> {C.upgradeHint} {formatMoney(event.price_cents - event.member_price_cents)}
                          <Link to="/membership"> →</Link>
                        </p>
                      )}
                    </>
                  )}

                  {!isFree && promo?.discount_cents > 0 && (
                    <div className="tp-total">
                      <span>{C.total}</span>
                      <b>{formatMoney(finalPrice)}</b>
                    </div>
                  )}
                  <button type="button" className="btn btn-lime btn-lg btn-block" onClick={register} disabled={registering}>
                    {registering ? <Loader2 size={17} className="spin" /> : <Ticket size={17} />}
                    {registering ? C.registering : user ? `${C.register}${isFree ? '' : ` · ${formatMoney(finalPrice)}`}` : C.loginToRegister}
                  </button>
                  <p className="tp-secure">
                    <ShieldCheck size={14} /> {C.secure}
                  </p>
                </>
              )}

              <div className="tp-capacity">
                <div className="tp-capacity-head">
                  <span>{C.seats}</span>
                  <span>
                    {event.registered_count}/{event.capacity}
                  </span>
                </div>
                <div className="event-progress">
                  <span style={{ width: `${fill}%` }} />
                </div>
                {!isPast && event.remaining > 0 && (
                  <small>
                    {C.seatsLeft} · <b>{event.remaining}</b>
                  </small>
                )}
              </div>
            </div>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="event-similar">
            <div className="section-head section-head-compact">
              <h2 className="h2">{C.similar}</h2>
              <Link to="/events" className="text-link">
                {t('common.viewAll')} <ArrowRight size={15} />
              </Link>
            </div>
            <div className="event-grid">
              {similar.map((e) => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
          </section>
        )}
      </div>

      <PaymentModal
        open={Boolean(payState?.open)}
        payment={payState?.payment}
        order={payState?.order}
        title={C.paymentTitle}
        paidNote={C.paymentNote}
        onClose={() => setPayState(null)}
        onPaid={handlePaid}
      />
    </div>
  );
}
