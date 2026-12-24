const { request } = require('../../utils/api');
const { formatMoney, formatDate } = require('../../utils/format');

const KIND_LABEL = { token: 'Token 包', credit: '算力包', coupon: '体验券', service: '服务' };
const KIND_ICON = { token: '⚡', credit: '🎨', coupon: '🎟', service: '🧭' };
const TICKET_STATUS = { registered: '待签到', checked_in: '已签到', cancelled: '已取消' };
const TICKET_TYPE = { free: '免费票', member: '会员票', standard: '标准票' };
const ORDER_STATUS = { pending: '待支付', paid: '已支付', cancelled: '已取消', refunded: '已退款' };
const ORDER_TYPE = { membership: '会员订阅', event: '活动票务' };

Page({
  data: {
    loading: true,
    user: null,
    currentPlan: null,
    membership: null,
    isPaid: false,
    expiryText: '',
    memberNo: '',
    points: 0,
    aiTokens: 0,
    rules: [],
    benefits: [],
    tickets: [],
    orders: [],
    actionLoading: '',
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

  async load() {
    const app = getApp();
    this.setData({ loading: true });
    if (!app.isLoggedIn()) {
      this.setData({
        loading: false,
        user: null,
        currentPlan: null,
        membership: null,
        isPaid: false,
        rules: [],
        benefits: [],
        tickets: [],
        orders: [],
      });
      return;
    }
    try {
      const user = await app.refreshMe().catch(() => app.globalData.user);
      const [memberRes, pointsRes, ticketRes, orderRes] = await Promise.all([
        request('/membership/me').catch(() => null),
        request('/points/overview').catch(() => null),
        request('/tickets').catch(() => ({ tickets: [] })),
        request('/orders').catch(() => ({ orders: [] })),
      ]);
      const currentPlan = memberRes ? memberRes.membership.plan : null;
      const membership = memberRes ? memberRes.membership.membership : null;
      const isPaid = Boolean(memberRes && memberRes.membership.is_paid);
      const memberNo = (memberRes && memberRes.card && memberRes.card.member_no) || user.member_no || '';
      const rules = ((pointsRes && pointsRes.rules) || []).map((r) => ({
        ...r,
        desc: r.description,
      }));
      const benefits = ((pointsRes && pointsRes.benefits) || []).map((b) => ({
        ...b,
        kindLabel: KIND_LABEL[b.kind] || b.kind,
        iconText: KIND_ICON[b.kind] || '🎁',
        costText: b.cost_points,
        affordable: pointsRes.points >= b.cost_points,
      }));
      const tickets = ((ticketRes && ticketRes.tickets) || []).slice(0, 5).map((t) => ({
        ...t,
        statusText: TICKET_STATUS[t.status] || t.status,
        typeText: TICKET_TYPE[t.ticket_type] || t.ticket_type,
        dateText: formatDate(t.start_at),
      }));
      const orders = ((orderRes && orderRes.orders) || []).slice(0, 5).map((o) => ({
        ...o,
        statusText: ORDER_STATUS[o.status] || o.status,
        typeText: ORDER_TYPE[o.type] || o.type,
        amountText: formatMoney(o.amount_cents),
        timeText: formatDate(o.created_at),
      }));
      this.setData({
        loading: false,
        user,
        currentPlan,
        membership,
        isPaid,
        memberNo,
        expiryText: isPaid && membership && membership.expires_at ? `有效期至 ${formatDate(membership.expires_at)}` : '永久有效',
        points: (pointsRes && pointsRes.points) || 0,
        aiTokens: (pointsRes && pointsRes.ai_tokens) || 0,
        rules,
        benefits,
        tickets,
        orders,
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  async handleLogin() {
    try {
      await getApp().ensureLogin();
      this.load();
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
    }
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          getApp().logout();
          this.load();
        }
      },
    });
  },

  async checkin() {
    if (this.data.actionLoading) return;
    this.setData({ actionLoading: 'checkin' });
    try {
      const res = await request('/points/checkin', { method: 'POST', data: {} });
      wx.showToast({ title: res.message || '签到成功', icon: res.awarded ? 'success' : 'none' });
      this.load();
    } catch (e) {
      wx.showToast({ title: e.message || '签到失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: '' });
    }
  },

  async claim(e) {
    const code = e.currentTarget.dataset.code;
    if (!code) return;
    this.setData({ actionLoading: code });
    try {
      const res = await request(`/points/claim/${code}`, { method: 'POST', data: {} });
      wx.showToast({ title: res.message || '领取成功', icon: 'success' });
      this.load();
    } catch (err) {
      wx.showToast({ title: err.message || '领取失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: '' });
    }
  },

  goProfileWeb() {
    wx.showModal({
      title: '完善个人资料',
      content: '请打开 AI 引力场网站，在「个人中心 → 编辑资料」补全职业、简介与身份标签，即可领取 50 积分。资料与小程序实时同步。',
      showCancel: false,
    });
  },

  redeem(e) {
    const index = e.currentTarget.dataset.index;
    const b = this.data.benefits[index];
    if (!b) return;
    if (b.stock <= 0) {
      wx.showToast({ title: '该权益已兑完', icon: 'none' });
      return;
    }
    if (this.data.points < b.cost_points) {
      wx.showToast({ title: '积分不足', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '确认兑换',
      content: `使用 ${b.cost_points} 积分兑换「${b.title}」？`,
      confirmText: '确认兑换',
      success: async (res) => {
        if (!res.confirm) return;
        this.setData({ actionLoading: `redeem-${b.id}` });
        try {
          const data = await request('/points/redeem', { method: 'POST', data: { benefit_id: b.id } });
          wx.showModal({
            title: data.status === 'fulfilled' ? '兑换成功' : '兑换已提交',
            content: `${data.message}\n\n权益码：${data.voucher_code || '—'}`,
            showCancel: false,
            confirmText: '好的',
          });
          this.load();
        } catch (err) {
          wx.showToast({ title: err.message || '兑换失败', icon: 'none' });
        } finally {
          this.setData({ actionLoading: '' });
        }
      },
    });
  },

  goTicket(e) {
    wx.navigateTo({ url: `/pages/ticket/ticket?id=${e.currentTarget.dataset.id}` });
  },

  goEvents() {
    wx.switchTab({ url: '/pages/events/events' });
  },

  goNetwork() {
    wx.navigateTo({ url: '/pages/network/network' });
  },

  goMembership() {
    wx.switchTab({ url: '/pages/membership/membership' });
  },

  async payOrder(e) {
    const id = e.currentTarget.dataset.id;
    try {
      const res = await request(`/orders/${id}/pay`, { method: 'POST', data: { client: 'miniprogram' } });
      const payment = res.payment;
      if (payment.mode === 'mock') {
        await request(`/orders/${id}/mock-pay`, { method: 'POST', data: {} });
        wx.showToast({ title: '支付成功', icon: 'success' });
        this.load();
        return;
      }
      if (payment.pay_params) {
        wx.requestPayment({
          ...payment.pay_params,
          success: () => {
            wx.showToast({ title: '支付成功', icon: 'success' });
            setTimeout(() => this.load(), 1200);
          },
          fail: () => wx.showToast({ title: '支付未完成', icon: 'none' }),
        });
      }
    } catch (err) {
      wx.showToast({ title: err.message || '支付失败', icon: 'none' });
    }
  },
});
