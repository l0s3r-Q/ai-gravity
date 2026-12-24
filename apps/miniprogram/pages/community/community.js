const { request } = require('../../utils/api');
const { timeAgo } = require('../../utils/format');

const TYPE_LABEL = {
  update: '动态',
  resource: '资源对接',
  cofounder: '找合伙人',
  question: '提问',
  recruit: '招聘',
};

const TYPES = [
  { value: 'all', label: '全部' },
  { value: 'update', label: '动态' },
  { value: 'resource', label: '资源对接' },
  { value: 'cofounder', label: '找合伙人' },
  { value: 'question', label: '提问' },
  { value: 'recruit', label: '招聘' },
];

Page({
  data: {
    loading: true,
    posts: [],
    types: TYPES,
    activeType: 'all',
    sort: 'latest',
    user: null,
  },

  onLoad() {
    this.load();
  },

  onShow() {
    const app = getApp();
    const user = app.globalData.user || null;
    const wasLogged = this.data.user;
    this.setData({ user });
    if (!wasLogged && user) this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  load() {
    this.setData({ loading: true });
    const { activeType, sort } = this.data;
    const query = [`limit=20`, `page=1`];
    if (activeType !== 'all') query.push(`type=${activeType}`);
    if (sort === 'hot') query.push('sort=hot');
    return request(`/posts?${query.join('&')}`)
      .then((res) => {
        const posts = (res.items || []).map((p) => ({
          ...p,
          typeLabel: TYPE_LABEL[p.type] || p.type,
          timeAgo: timeAgo(p.created_at),
          authorName: (p.author && p.author.name) || '社区成员',
          authorInitial: ((p.author && p.author.name) || '成').slice(0, 1),
          tierName: p.author && p.author.tier && p.author.tier.level > 0 ? p.author.tier.name : '',
        }));
        this.setData({ posts, loading: false });
      })
      .catch((e) => {
        this.setData({ loading: false });
        wx.showToast({ title: e.message, icon: 'none' });
      });
  },

  onType(e) {
    this.setData({ activeType: e.currentTarget.dataset.value }, () => this.load());
  },

  onSort(e) {
    this.setData({ sort: e.currentTarget.dataset.value }, () => this.load());
  },

  goPost(e) {
    wx.navigateTo({ url: `/pages/post/post?id=${e.currentTarget.dataset.id}` });
  },

  async goCreate() {
    const app = getApp();
    try {
      if (!app.isLoggedIn()) await app.ensureLogin();
      wx.navigateTo({ url: '/pages/post-create/post-create' });
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
    }
  },
});
