import QRCode from 'qrcode';
import { all, get, run, nowIso, parseJson, tx } from '../lib/db.js';
import { ApiError, orderNo, randomToken, ticketNo } from '../lib/util.js';
import { getMembershipInfo } from '../lib/auth.js';
import { getPaymentConfig } from '../lib/settings.js';
import { applyPromo } from './membership.js';

export function qrPayload(qrToken) {
  return `AGRAVITY:TICKET:${qrToken}`;
}

export function extractQrToken(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.includes('TICKET:')) return value.split('TICKET:').pop().trim();
  if (value.startsWith('http')) return value.split('/').filter(Boolean).pop() || '';
  return value;
}

function normalizeEvent(row, viewerId = null) {
  if (!row) return null;
  const registeredCount = Number(
    get(
      "SELECT COUNT(*) AS c FROM event_registrations WHERE event_id = ? AND status IN ('registered','checked_in')",
      row.id,
    )?.c || 0,
  );
  const checkedInCount = Number(
    get("SELECT COUNT(*) AS c FROM event_registrations WHERE event_id = ? AND status = 'checked_in'", row.id)?.c || 0,
  );
  const membership = viewerId ? getMembershipInfo(viewerId) : { is_paid: false, level: 0 };
  const isPaidMember = Boolean(membership.is_paid);
  const myPrice = isPaidMember && Number(row.member_price_cents) < Number(row.price_cents)
    ? Number(row.member_price_cents)
    : Number(row.price_cents);
  const myRegistration = viewerId
    ? get('SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?', row.id, viewerId)
    : null;
  let myTicketType = 'standard';
  if (row.price_cents === 0) myTicketType = 'free';
  else if (isPaidMember && Number(row.member_price_cents) < Number(row.price_cents)) myTicketType = 'member';

  return {
    ...row,
    agenda: parseJson(row.agenda, []),
    speakers: parseJson(row.speakers, []),
    registered_count: registeredCount,
    checked_in_count: checkedInCount,
    remaining: Math.max(0, Number(row.capacity) - registeredCount),
    is_paid_member: isPaidMember,
    my_price_cents: myPrice,
    my_ticket_type: myTicketType,
    is_registered: Boolean(myRegistration && ['registered', 'checked_in'].includes(myRegistration.status)),
    my_registration_status: myRegistration?.status || null,
    my_registration_id: myRegistration?.id || null,
  };
}

export function getEvent(eventId, viewerId = null) {
  const row = get('SELECT * FROM events WHERE id = ?', eventId);
  if (!row) throw new ApiError(404, '活动不存在', 'EVENT_NOT_FOUND');
  return normalizeEvent(row, viewerId);
}

export function listEvents({ viewerId = null, includeAll = false, upcomingOnly = false, featured = false } = {}) {
  const where = [];
  const params = [];
  if (!includeAll) {
    where.push("status = 'published'");
  }
  if (upcomingOnly) {
    where.push('end_at >= ?');
    params.push(nowIso());
  }
  const sql = `SELECT * FROM events ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY CASE WHEN start_at >= ? THEN 0 ELSE 1 END, start_at ASC LIMIT 100`;
  params.push(nowIso());
  let rows = all(sql, ...params).map((row) => normalizeEvent(row, viewerId));
  if (featured) rows = rows.slice(0, 3);
  return rows;
}

function ensureCapacity(event, userId) {
  const existing = get('SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?', event.id, userId);
  if (existing && ['registered', 'checked_in'].includes(existing.status)) {
    return existing;
  }
  const count = Number(
    get(
      "SELECT COUNT(*) AS c FROM event_registrations WHERE event_id = ? AND status IN ('registered','checked_in')",
      event.id,
    )?.c || 0,
  );
  if (count >= Number(event.capacity)) throw new ApiError(400, '活动名额已满', 'EVENT_FULL');
  return null;
}

export function createEventOrder(eventId, user, { promo_code = '', answers = {} } = {}) {
  const event = get('SELECT * FROM events WHERE id = ?', eventId);
  if (!event) throw new ApiError(404, '活动不存在');
  if (event.status !== 'published') throw new ApiError(400, '活动暂未开放报名');
  if (event.end_at < nowIso()) throw new ApiError(400, '活动已结束');
  const existing = get('SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?', event.id, user.id);
  if (existing && ['registered', 'checked_in'].includes(existing.status)) {
    return { already_registered: true, registration: existing, event: normalizeEvent(event, user.id) };
  }
  ensureCapacity(event, user.id);

  const membership = getMembershipInfo(user.id);
  const isMemberPrice = membership.is_paid && Number(event.member_price_cents) < Number(event.price_cents);
  const ticketType = event.price_cents === 0 ? 'free' : isMemberPrice ? 'member' : 'standard';
  const basePrice = event.price_cents === 0 ? 0 : isMemberPrice ? Number(event.member_price_cents) : Number(event.price_cents);
  const promoResult = applyPromo(promo_code, basePrice, 'event');
  const finalPrice = promoResult.final_cents;

  if (finalPrice <= 0) {
    const registration = tx(() =>
      createRegistrationWithinTx(event, user.id, {
        ticketType,
        priceCents: 0,
        orderId: null,
        answers,
      }),
    );
    return {
      free: true,
      registration,
      event: normalizeEvent(event, user.id),
      promo_applied: Boolean(promoResult.promo),
      discount_cents: promoResult.discount_cents,
    };
  }

  const no = orderNo('EVT');
  const info = run(
    `INSERT INTO orders (order_no, user_id, type, ref_id, title, original_amount_cents, amount_cents,
                         discount_cents, promo_code, status, pay_channel, meta, created_at)
     VALUES (?, ?, 'event', ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    no,
    user.id,
    event.id,
    `活动票务 · ${event.title}`,
    basePrice,
    finalPrice,
    promoResult.discount_cents,
    promoResult.code,
    getPaymentConfig().wechat_enabled ? 'wechat' : 'mock',
    JSON.stringify({
      event_id: event.id,
      ticket_type: ticketType,
      base_price_cents: basePrice,
      answers: answers || {},
    }),
    nowIso(),
  );
  return {
    free: false,
    order: get('SELECT * FROM orders WHERE id = ?', info.lastInsertRowid),
    promo: promoResult.promo,
    event: normalizeEvent(event, user.id),
  };
}

function createRegistrationWithinTx(event, userId, { ticketType, priceCents, orderId, answers }) {
  const token = randomToken(20);
  const tNo = ticketNo();
  const existing = get('SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?', event.id, userId);
  if (existing) {
    if (['registered', 'checked_in'].includes(existing.status)) return existing;
    run(
      `UPDATE event_registrations SET ticket_no = ?, ticket_type = ?, price_cents = ?, order_id = ?, qr_token = ?,
       status = 'registered', checked_in_at = NULL, checked_in_by = NULL, answers = ?, created_at = ? WHERE id = ?`,
      tNo,
      ticketType,
      priceCents,
      orderId,
      token,
      JSON.stringify(answers || {}),
      nowIso(),
      existing.id,
    );
    return get('SELECT * FROM event_registrations WHERE id = ?', existing.id);
  }
  const info = run(
    `INSERT INTO event_registrations (event_id, user_id, ticket_no, ticket_type, price_cents, order_id, qr_token,
                                      status, answers, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?, ?)`,
    event.id,
    userId,
    tNo,
    ticketType,
    priceCents,
    orderId,
    token,
    JSON.stringify(answers || {}),
    nowIso(),
  );
  return get('SELECT * FROM event_registrations WHERE id = ?', info.lastInsertRowid);
}

export function fulfillEventWithinTx(order) {
  const meta = parseJson(order.meta, {});
  const event = get('SELECT * FROM events WHERE id = ?', meta.event_id || order.ref_id);
  if (!event) throw new ApiError(400, '订单对应的活动不存在');
  ensureCapacity(event, order.user_id);
  const registration = createRegistrationWithinTx(event, order.user_id, {
    ticketType: meta.ticket_type || 'standard',
    priceCents: order.amount_cents,
    orderId: order.id,
    answers: meta.answers || {},
  });
  if (order.promo_code) {
    run('UPDATE promo_codes SET used_count = used_count + 1 WHERE code = ?', order.promo_code);
  }
  return { event, registration };
}

export async function getTicket(registrationId, viewer) {
  const reg = get(
    `SELECT r.*, e.title AS event_title, e.title_en AS event_title_en, e.start_at, e.end_at, e.city, e.venue,
            e.address, e.cover_style, e.status AS event_status,
            u.name AS user_name, u.member_no, u.avatar, u.email, u.phone
     FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN users u ON u.id = r.user_id
     WHERE r.id = ?`,
    registrationId,
  );
  if (!reg) throw new ApiError(404, '票券不存在');
  if (Number(reg.user_id) !== Number(viewer.id) && viewer.role !== 'admin') {
    throw new ApiError(403, '无权查看该票券');
  }
  const qr_data_url = await QRCode.toDataURL(qrPayload(reg.qr_token), {
    margin: 1,
    width: 320,
    color: { dark: '#0A0B0F', light: '#FFFFFF' },
  });
  return { ...reg, qr_data_url, qr_payload: qrPayload(reg.qr_token) };
}

export function listMyRegistrations(userId) {
  return all(
    `SELECT r.*, e.title AS event_title, e.title_en AS event_title_en, e.start_at, e.end_at, e.city, e.venue,
            e.address, e.cover_style, e.status AS event_status
     FROM event_registrations r JOIN events e ON e.id = r.event_id
     WHERE r.user_id = ? ORDER BY r.created_at DESC`,
    userId,
  );
}

export function verifyCheckin(rawPayload, adminUser, expectedEventId = null) {
  const token = extractQrToken(rawPayload);
  if (!token) throw new ApiError(400, '二维码内容为空');
  const reg = get(
    `SELECT r.*, e.title AS event_title, e.start_at, e.end_at, u.name AS user_name, u.member_no, u.avatar
     FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN users u ON u.id = r.user_id
     WHERE r.qr_token = ?`,
    token,
  );
  if (!reg) throw new ApiError(404, '未找到对应票券，二维码无效', 'TICKET_NOT_FOUND');
  if (expectedEventId && Number(reg.event_id) !== Number(expectedEventId)) {
    throw new ApiError(400, '这张票不属于当前活动', 'TICKET_EVENT_MISMATCH');
  }
  if (reg.status === 'cancelled') throw new ApiError(400, '该票券已取消', 'TICKET_CANCELLED');
  if (reg.status === 'checked_in') {
    return { already_checked_in: true, registration: reg };
  }
  run(
    "UPDATE event_registrations SET status = 'checked_in', checked_in_at = ?, checked_in_by = ? WHERE id = ?",
    nowIso(),
    adminUser.id,
    reg.id,
  );
  return {
    already_checked_in: false,
    registration: get(
      `SELECT r.*, e.title AS event_title, e.start_at, e.end_at, u.name AS user_name, u.member_no, u.avatar
       FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN users u ON u.id = r.user_id WHERE r.id = ?`,
      reg.id,
    ),
  };
}
