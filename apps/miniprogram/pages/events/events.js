const { request } = require('../../utils/api');
const { formatMoney, formatDate, dateParts } = require('../../utils/format');

Page({
  data: {
    loading: true,
    all: [],
    list: [],
    tab: 'upcoming',
    upcomingCount: 0,
    pastCount: 0,
  },

  onLoad() {
    this.load();
  },

  onShow() {
    if (!this.data.loading) this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  load() {
    this.setData({ loading: true });
    return request('/events')
      .then((res) => {
        const now = Date.now();
        const all = (res.events || []).map((e) => {
          const past = new Date(e.end_at).getTime() < now;
          return {
            ...e,
            date: dateParts(e.start_at),
            past,
            priceText: e.price_cents === 0 ? '免费' : formatMoney(e.price_cents),
            memberPriceText:
              e.price_cents > 0 && e.member_price_cents < e.price_cents ? `Pro ${formatMoney(e.member_price_cents)}` : '',
            timeText: formatDate(e.start_at, true).slice(5),
          };
        });
        const upcoming = all.filter((e) => !e.past);
        const past = all.filter((e) => e.past);
        this.setData({
          all,
          upcomingCount: upcoming.length,
          pastCount: past.length,
          loading: false,
        });
        this.applyTab(this.data.tab, all);
      })
      .catch((e) => {
        this.setData({ loading: false });
        wx.showToast({ title: e.message, icon: 'none' });
      });
  },

  applyTab(tab, all) {
    const source = all || this.data.all;
    const list = tab === 'upcoming' ? source.filter((e) => !e.past) : source.filter((e) => e.past);
    this.setData({ tab, list });
  },

  onTab(e) {
    this.applyTab(e.currentTarget.dataset.value);
  },

  goMembership() {
    wx.switchTab({ url: '/pages/membership/membership' });
  },

  goDetail(e) {
    wx.navigateTo({ url: `/pages/event-detail/event-detail?id=${e.currentTarget.dataset.id}` });
  },
});
