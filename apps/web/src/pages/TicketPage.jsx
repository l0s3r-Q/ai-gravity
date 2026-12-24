import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Loader2,
  MapPin,
  QrCode,
  Ticket,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useI18n } from '../lib/i18n.jsx';
import { formatDate, formatTime, ticketStatusLabel } from '../lib/format.js';

const ZH = {
  back: '返回我的票券',
  backEvents: '浏览更多活动',
  title: '电子票券',
  ticketNo: '票号',
  attendee: '持票人',
  type: '票种',
  status: '状态',
  date: '活动时间',
  venue: '活动地点',
  download: '保存二维码',
  checked: '已签到',
  checkedAt: '签到时间',
  tip: '请在活动签到处出示此二维码，工作人员扫码核销后入场。',
  tipChecked: '已完成现场签到，祝你玩得开心。',
  tipCancelled: '这张票券已取消，无法入场。',
  loading: '正在生成电子票…',
  error: '电子票券不存在或无权查看',
  types: { free: '免费票', member: '会员票', standard: '标准票' },
};

const EN = {
  back: 'Back to my tickets',
  backEvents: 'Browse events',
  title: 'E-Ticket',
  ticketNo: 'Ticket No.',
  attendee: 'Attendee',
  type: 'Ticket type',
  status: 'Status',
  date: 'Time',
  venue: 'Venue',
  download: 'Save QR code',
  checked: 'Checked in',
  checkedAt: 'Checked in at',
  tip: 'Show this QR code at the check-in desk. Staff will scan it to admit you.',
  tipChecked: 'You’re checked in. Enjoy the event!',
  tipCancelled: 'This ticket has been cancelled and cannot be used for entry.',
  loading: 'Generating your e-ticket…',
  error: 'Ticket not found or access denied',
  types: { free: 'Free', member: 'Member', standard: 'Standard' },
};

export default function TicketPage() {
  const { id } = useParams();
  const { lang, t } = useI18n();
  const C = lang === 'en' ? EN : ZH;
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .get(`/tickets/${id}`)
      .then((data) => alive && setTicket(data.ticket))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id]);

  const downloadQr = () => {
    if (!ticket?.qr_data_url) return;
    const a = document.createElement('a');
    a.href = ticket.qr_data_url;
    a.download = `ticket-${ticket.ticket_no}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (loading) {
    return (
      <div className="page-loader page-loader-tall">
        <Loader2 size={26} className="spin" />
        <span>{C.loading}</span>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <section className="section">
        <div className="container narrow">
          <div className="empty-state">
            <span className="empty-icon">
              <Ticket size={26} />
            </span>
            <h2>{error || C.error}</h2>
            <Link to="/me?tab=events" className="btn btn-primary">
              <ArrowLeft size={16} /> {C.back}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const isChecked = ticket.status === 'checked_in';
  const isCancelled = ticket.status === 'cancelled';
  const typeLabel = C.types[ticket.ticket_type] || ticket.ticket_type;

  return (
    <div className="ticket-page">
      <div className="container">
        <div className="ticket-nav">
          <Link to="/me?tab=events" className="back-link">
            <ArrowLeft size={16} /> {C.back}
          </Link>
          <Link to="/events" className="text-link">
            {C.backEvents}
          </Link>
        </div>

        <div className={`eticket ${isChecked ? 'is-checked' : ''} ${isCancelled ? 'is-cancelled' : ''}`}>
          <div className="eticket-main">
            <div className="eticket-top">
              <span className="eticket-brand">
                <Ticket size={16} /> AI GRAVITY · {C.title}
              </span>
              <span className={`eticket-status status-${ticket.status}`}>
                {isChecked ? <CheckCircle2 size={14} /> : isCancelled ? <XCircle size={14} /> : <Clock3 size={14} />}
                {ticketStatusLabel(ticket.status, lang)}
              </span>
            </div>
            <h1>{lang === 'en' ? ticket.event_title_en || ticket.event_title : ticket.event_title}</h1>
            <div className="eticket-info-grid">
              <div>
                <span>
                  <CalendarDays size={14} /> {C.date}
                </span>
                <b>
                  {formatDate(ticket.start_at, lang, { weekday: 'short' })} · {formatTime(ticket.start_at, lang)} – {formatTime(ticket.end_at, lang)}
                </b>
              </div>
              <div>
                <span>
                  <MapPin size={14} /> {C.venue}
                </span>
                <b>
                  {ticket.city} · {ticket.venue}
                </b>
                {ticket.address && <small>{ticket.address}</small>}
              </div>
            </div>
            <div className="eticket-fields">
              <div>
                <span>{C.attendee}</span>
                <b>{ticket.attendee_name || ticket.user_name || '—'}</b>
              </div>
              <div>
                <span>{C.type}</span>
                <b>{typeLabel}</b>
              </div>
              <div>
                <span>{C.ticketNo}</span>
                <b className="mono">{ticket.ticket_no}</b>
              </div>
              {isChecked && ticket.checked_in_at && (
                <div>
                  <span>{C.checkedAt}</span>
                  <b>{formatDate(ticket.checked_in_at, lang)} {formatTime(ticket.checked_in_at, lang)}</b>
                </div>
              )}
            </div>
            <div className={`eticket-tip ${isChecked ? 'tip-success' : isCancelled ? 'tip-danger' : ''}`}>
              {isChecked ? <CheckCircle2 size={17} /> : isCancelled ? <XCircle size={17} /> : <QrCode size={17} />}
              <p>{isChecked ? C.tipChecked : isCancelled ? C.tipCancelled : C.tip}</p>
            </div>
          </div>

          <div className="eticket-stub">
            <div className="eticket-perf" aria-hidden="true" />
            <div className="eticket-qr-wrap">
              {ticket.qr_data_url ? (
                <img src={ticket.qr_data_url} alt="签到二维码" className="eticket-qr" />
              ) : (
                <div className="eticket-qr-fallback">
                  <QrCode size={48} />
                </div>
              )}
              {isChecked && (
                <span className="eticket-stamp">
                  <CheckCircle2 size={18} /> 已签到
                </span>
              )}
              {isCancelled && (
                <span className="eticket-stamp stamp-danger">
                  <XCircle size={18} /> 已取消
                </span>
              )}
            </div>
            <code className="eticket-token">{ticket.qr_payload}</code>
            <button type="button" className="btn btn-primary btn-sm btn-block" onClick={downloadQr}>
              <Download size={15} /> {C.download}
            </button>
            <p className="eticket-small">Web · 微信小程序同步</p>
          </div>
        </div>
      </div>
    </div>
  );
}
