const { request } = require('../../utils/api');
const { formatMoney, formatDate, dateParts, timeAgo } = require('../../utils/format');

const TYPE_LABEL = {
  update: '动态',
  resource: '资源对接',
  cofounder: '找合伙人',
  question: '提问',
  recruit: '招聘',
};

Page({
  data: {
    loading: true,
    events: [],
    posts: [],
    members: [],
    memberTotal: 0,
    user: null,
  },

  onLoad() {
    this.load();
  },

  onShow() {
    const app = getApp();
    this.setData({ user: app.globalData.user || null });
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  load() {
    this.setData({ loading: true });
    return Promise.all([
      request('/events').catch(() => ({ events: [] })),
      request('/posts?limit=3&sort=hot').catch(() => ({ items: [] })),
      request('/members?limit=6').catch(() => ({ items: [], total: 0 })),
    ])
      .then(([evRes, postRes, memberRes]) => {
        const now = Date.now();
        const events = (evRes.events || [])
          .filter((e) => new Date(e.end_at).getTime() >= now)
          .slice(0, 2)
          .map((e) => ({
            ...e,
            date: dateParts(e.start_at),
            priceText: e.price_cents === 0 ? '免费' : formatMoney(e.price_cents),
            memberPriceText:
              e.price_cents > 0 && e.member_price_cents < e.price_cents ? `会员 ${formatMoney(e.member_price_cents)}` : '',
            timeText: formatDate(e.start_at, true).slice(11),
          }));
        const posts = (postRes.items || []).slice(0, 3).map((p) => ({
          ...p,
          typeLabel: TYPE_LABEL[p.type] || p.type,
          timeAgo: timeAgo(p.created_at),
          authorName: (p.author && p.author.name) || '社区成员',
          authorInitial: ((p.author && p.author.name) || '成').slice(0, 1),
          excerpt: p.title ? p.title : p.content.slice(0, 52),
        }));
        const members = (memberRes.items || []).slice(0, 5).map((m) => ({
          ...m,
          initial: (m.name || '成').slice(0, 1),
          tierLabel: m.tier && m.tier.level > 0 ? m.tier.name : '',
        }));
        this.setData({
          events,
          posts,
          members,
          memberTotal: memberRes.total || members.length,
          loading: false,
        });
      })
      .catch(() => this.setData({ loading: false }));
  },

  async handleLogin() {
    try {
      const user = await getApp().ensureLogin();
      this.setData({ user });
      wx.showToast({ title: '登录成功', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
    }
  },

  goEvents() {
    wx.switchTab({ url: '/pages/events/events' });
  },
  goCommunity() {
    wx.switchTab({ url: '/pages/community/community' });
  },
  goMembership() {
    wx.switchTab({ url: '/pages/membership/membership' });
  },
  goMe() {
    wx.switchTab({ url: '/pages/me/me' });
  },
  goNetwork() {
    wx.navigateTo({ url: '/pages/network/network' });
  },
  goEvent(e) {
    wx.navigateTo({ url: `/pages/event-detail/event-detail?id=${e.currentTarget.dataset.id}` });
  },
  goPost(e) {
    wx.navigateTo({ url: `/pages/post/post?id=${e.currentTarget.dataset.id}` });
  },
});
