function pad(n) {
  return String(n).padStart(2, '0');
}

function formatMoney(cents) {
  const value = Number(cents || 0) / 100;
  if (Number.isInteger(value)) return `¥${value}`;
  return `¥${value.toFixed(2)}`;
}

function formatDate(iso, withTime) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const date = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  if (!withTime) return date;
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dateParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '--', month: '---', weekday: '' };
  return {
    day: pad(d.getDate()),
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()],
  };
}

function timeAgo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Math.max(0, Date.now() - d.getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return formatDate(iso);
}

function isPast(iso) {
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
}

function parseTags(tags) {
  if (Array.isArray(tags)) return tags;
  return [];
}

module.exports = {
  formatMoney,
  formatDate,
  dateParts,
  timeAgo,
  isPast,
  parseTags,
};
