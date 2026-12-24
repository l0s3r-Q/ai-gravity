import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import CoverArt from './CoverArt.jsx';
import { dateParts, formatMoney, formatTime } from '../lib/format.js';
import { useI18n } from '../lib/i18n.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function EventCard({ event, compact = false }) {
  const { t, pick, lang } = useI18n();
  const { user } = useAuth();
  const d = dateParts(event.start_at);
  const isPast = new Date(event.end_at).getTime() < Date.now();
  const price = event.price_cents === 0 ? 0 : user ? event.my_price_cents : event.price_cents;
  const hasMemberDiscount = event.price_cents > 0 && event.member_price_cents < event.price_cents;
  const capacity = Number(event.capacity || 0);
  const registered = Number(event.registered_count || 0);
  const fill = capacity ? Math.min(100, Math.round((registered / capacity) * 100)) : 0;

  return (
    <Link to={`/events/${event.id}`} className={`event-card ${compact ? 'event-card-compact' : ''}`}>
      <CoverArt style={event.cover_style} className="event-cover">
        <div className="event-date-block">
          <span>{d.month}</span>
          <b>{d.day}</b>
        </div>
        {isPast ? (
          <span className="event-flag event-flag-muted">已结束</span>
        ) : event.my_registration_status === 'registered' ? (
          <span className="event-flag">已报名</span>
        ) : event.remaining <= 10 && event.remaining > 0 ? (
          <span className="event-flag">仅剩 {event.remaining} 席</span>
        ) : null}
      </CoverArt>
      <div className="event-body">
        <div className="event-meta">
          <span>
            <CalendarDays size={14} /> {d.month} {d.day} · {formatTime(event.start_at, lang)}
          </span>
          <span>
            <MapPin size={14} /> {event.city}
          </span>
        </div>
        <h3>{pick(event, 'title')}</h3>
        {!compact && <p className="event-summary">{pick(event, 'summary')}</p>}
        <div className="event-foot">
          <div className="event-price-wrap">
            {price === 0 ? (
              <span className="event-price free">{t('common.free')}</span>
            ) : (
              <>
                <span className="event-price">{formatMoney(price)}</span>
                {user && event.is_paid_member && hasMemberDiscount && (
                  <s className="event-price-original">{formatMoney(event.price_cents)}</s>
                )}
                {!event.is_paid_member && hasMemberDiscount && (
                  <span className="event-member-price">Pro {formatMoney(event.member_price_cents)}</span>
                )}
              </>
            )}
          </div>
          <div className="event-capacity">
            <Users size={14} />
            <span>
              {registered}/{capacity}
            </span>
          </div>
        </div>
        {!compact && !isPast && (
          <div className="event-progress" title={`${fill}%`}>
            <span style={{ width: `${fill}%` }} />
          </div>
        )}
      </div>
    </Link>
  );
}
