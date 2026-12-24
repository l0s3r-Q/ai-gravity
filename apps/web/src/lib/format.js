export function formatMoney(cents, { compact = false } = {}) {
  const value = Number(cents || 0) / 100;
  if (compact && value >= 10000) return `¥${(value / 10000).toFixed(value % 10000 === 0 ? 0 : 1)}万`;
  if (Number.isInteger(value)) return `¥${value.toLocaleString('zh-CN')}`;
  return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

export function formatCompact(value) {
  const n = Number(value || 0);
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿`;
  if (n >= 10000) return `${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)}万`;
  return n.toLocaleString('zh-CN');
}

export function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value, lang = 'zh', opts = {}) {
  const d = parseDate(value);
  if (!d) return '—';
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', ...opts });
}

export function formatMonthDay(value, lang = 'zh') {
  const d = parseDate(value);
  if (!d) return '—';
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  return d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export function formatTime(value, lang = 'zh') {
  const d = parseDate(value);
  if (!d) return '';
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatDateTime(value, lang = 'zh') {
  const d = parseDate(value);
  if (!d) return '—';
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  return d.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function dateParts(value) {
  const d = parseDate(value);
  if (!d) return { day: '--', month: '---', weekday: '', year: '' };
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    weekday: d.toLocaleDateString('zh-CN', { weekday: 'short' }),
    year: String(d.getFullYear()),
  };
}

export function timeAgo(value, lang = 'zh') {
  const d = parseDate(value);
  if (!d) return '';
  const diff = Math.max(0, Date.now() - d.getTime());
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (mins < 1) return lang === 'en' ? 'just now' : '刚刚';
  if (mins < 60) return lang === 'en' ? `${mins}m ago` : `${mins} 分钟前`;
  if (hours < 24) return lang === 'en' ? `${hours}h ago` : `${hours} 小时前`;
  if (days < 30) return lang === 'en' ? `${days}d ago` : `${days} 天前`;
  return formatDate(value, lang);
}

export function daysUntil(value) {
  const d = parseDate(value);
  if (!d) return 0;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export function assetUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  return url;
}

export function orderStatusLabel(status, lang = 'zh') {
  const map = {
    pending: { zh: '待支付', en: 'Pending' },
    paid: { zh: '已支付', en: 'Paid' },
    cancelled: { zh: '已取消', en: 'Cancelled' },
    refunded: { zh: '已退款', en: 'Refunded' },
  };
  return map[status]?.[lang] || status;
}

export function ticketStatusLabel(status, lang = 'zh') {
  const map = {
    registered: { zh: '待签到', en: 'Not checked in' },
    checked_in: { zh: '已签到', en: 'Checked in' },
    cancelled: { zh: '已取消', en: 'Cancelled' },
  };
  return map[status]?.[lang] || status;
}
