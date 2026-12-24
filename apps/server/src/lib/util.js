import crypto from 'node:crypto';

export class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const route = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export const asyncRoute = route;

export function randomDigits(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += crypto.randomInt(0, 10);
  }
  return out;
}

export function randomToken(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

function compactDate(date = new Date()) {
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

export function orderNo(prefix = 'ORD') {
  return `${prefix}${compactDate()}${randomDigits(8)}`;
}

export function ticketNo() {
  return `TKT${compactDate()}${randomDigits(6)}`;
}

export function redemptionNo() {
  return `RDM${compactDate()}${randomDigits(6)}`;
}

export function voucherCode(prefix = 'AG') {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const chunk = (n) =>
    Array.from({ length: n }, () => alphabet[crypto.randomInt(0, alphabet.length)]).join('');
  return `${prefix}-${chunk(4)}-${chunk(4)}-${chunk(4)}`;
}

export function shortId(length = 12) {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

export function maskEmail(email) {
  if (!email) return '';
  const [name, domain] = String(email).split('@');
  if (!domain) return '***';
  return `${name.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone) {
  if (!phone) return '';
  const value = String(phone);
  if (value.length < 7) return '***';
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}

export function maskSecret(secret) {
  if (!secret) return '';
  const value = String(secret);
  if (value.length <= 8) return '********';
  return `${value.slice(0, 4)}********${value.slice(-4)}`;
}

export function pagination(req, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(req.query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function csvEscape(value) {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(rows, columns) {
  const header = columns.map((col) => csvEscape(col.label)).join(',');
  const lines = rows.map((row) => columns.map((col) => csvEscape(row[col.key])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}

export function safeInt(value, fallback = 0) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}
