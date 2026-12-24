const { request } = require('../../utils/api');
const { formatDate, formatMoney } = require('../../utils/format');

const STATUS_TEXT = { registered: '待签到', checked_in: '已签到', cancelled: '已取消' };
const TYPE_TEXT = { free: '免费票', member: '会员票', standard: '标准票' };

Page({
  data: {
    loading: true,
    error: '',
    ticket: null,
  },

  onLoad(options) {
    this.ticketId = options.id;
    this.load();
  },

  load() {
    this.setData({ loading: true, error: '' });
    request(`/tickets/${this.ticketId}`)
      .then((res) => {
        const t = res.ticket;
        this.setData({
          loading: false,
          ticket: {
            ...t,
            statusText: STATUS_TEXT[t.status] || t.status,
            typeText: TYPE_TEXT[t.ticket_type] || t.ticket_type,
            dateText: `${formatDate(t.start_at, true)} – ${formatDate(t.end_at, true).slice(11)}`,
            checkedText: t.checked_in_at ? formatDate(t.checked_in_at, true) : '',
            priceText: t.price_cents > 0 ? formatMoney(t.price_cents) : '免费',
            attendeeName: t.user_name || t.attendee_name || '—',
          },
        });
      })
      .catch((e) => {
        this.setData({ loading: false, error: e.message || '票券不存在' });
      });
  },

  copyToken() {
    if (!this.data.ticket) return;
    wx.setClipboardData({
      data: this.data.ticket.qr_payload || this.data.ticket.qr_token,
      success: () => wx.showToast({ title: '票券内容已复制', icon: 'success' }),
    });
  },

  goEvents() {
    wx.switchTab({ url: '/pages/events/events' });
  },
});
