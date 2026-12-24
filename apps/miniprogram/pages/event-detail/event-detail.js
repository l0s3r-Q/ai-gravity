const { request } = require('../../utils/api');
const { formatMoney, formatDate } = require('../../utils/format');

function hhmm(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

Page({
  data: {
    loading: true,
    error: '',
    event: null,
    promoCode: '',
    promo: null,
    promoLoading: false,
    priceText: '',
    originalText: '',
    registering: false,
    user: null,
  },

  onLoad(options) {
    this.eventId = options.id;
    this.load();
  },

  onShow() {
    const app = getApp();
    this.setData({ user: app.globalData.user || null });
  },

  load() {
    this.setData({ loading: true, error: '' });
    return request(`/events/${this.eventId}`)
      .then((res) => {
        const e = res.event;
        const isPast = new Date(e.end_at).getTime() < Date.now();
        const myPrice = e.my_price_cents !== undefined ? e.my_price_cents : e.price_cents;
        const mapped = {
          ...e,
          isPast,
          agenda: e.agenda || [],
          speakers: e.speakers || [],
          dateText: `${formatDate(e.start_at, true)} – ${hhmm(e.end_at)}`,
          endTime: hhmm(e.end_at),
          upgradeSaveText:
            e.member_price_cents < e.price_cents ? formatMoney(e.price_cents - e.member_price_cents) : '',
          progressPct: e.capacity ? Math.min(100, Math.round((e.registered_count / e.capacity) * 100)) : 0,
        };
        this.setData({
          event: mapped,
          priceText: myPrice === 0 ? '免费' : formatMoney(myPrice),
          originalText:
            e.price_cents > 0 && e.is_paid_member && e.price_cents > e.member_price_cents ? formatMoney(e.price_cents) : '',
          loading: false,
        });
      })
      .catch((err) => {
        this.setData({ loading: false, error: err.message || '活动不存在' });
      });
  },

  onPromoInput(e) {
    const event = this.data.event;
    const myPrice = event.my_price_cents !== undefined ? event.my_price_cents : event.price_cents;
    this.setData({
      promoCode: e.detail.value,
      promo: null,
      priceText: myPrice === 0 ? '免费' : formatMoney(myPrice),
      originalText:
        event.is_paid_member && event.price_cents > event.member_price_cents ? formatMoney(event.price_cents) : '',
    });
  },

  async applyPromo() {
    const { promoCode, event } = this.data;
    if (!promoCode.trim()) return;
    try {
      await getApp().ensureLogin();
    } catch (e) {
      wx.showToast({ title: e.message || '请先登录', icon: 'none' });
      return;
    }
    this.setData({ promoLoading: true });
    try {
      const myPrice = event.my_price_cents !== undefined ? event.my_price_cents : event.price_cents;
      const res = await request('/membership/promos/validate', {
        method: 'POST',
        data: { code: promoCode.trim(), amount_cents: myPrice, scope: 'event' },
      });
      this.setData({
        promo: res,
        priceText: formatMoney(res.final_cents),
        originalText: myPrice > 0 ? formatMoney(myPrice) : '',
      });
      wx.showToast({ title: `立减 ${formatMoney(res.discount_cents)}`, icon: 'success' });
    } catch (e) {
      this.setData({ promo: null });
      wx.showToast({ title: e.message || '优惠码无效', icon: 'none' });
    } finally {
      this.setData({ promoLoading: false });
    }
  },

  async register() {
    if (this.data.registering) return;
    const app = getApp();
    this.setData({ registering: true });
    try {
      if (!app.isLoggedIn()) await app.ensureLogin();
      this.setData({ user: app.globalData.user || null });
      const res = await request(`/events/${this.eventId}/register`, {
        method: 'POST',
        data: { promo_code: this.data.promoCode.trim(), client: 'miniprogram', answers: {} },
      });
      if (res.already_registered) {
        wx.showToast({ title: '你已报名过这场活动', icon: 'none' });
        wx.navigateTo({ url: `/pages/ticket/ticket?id=${res.registration.id}` });
        return;
      }
      if (res.free) {
        wx.showToast({ title: '报名成功', icon: 'success' });
        wx.navigateTo({ url: `/pages/ticket/ticket?id=${res.registration.id}` });
        return;
      }
      await this.payOrder(res.order, res.payment);
    } catch (e) {
      wx.showToast({ title: e.message || '报名失败', icon: 'none' });
    } finally {
      this.setData({ registering: false });
    }
  },

  payOrder(order, payment) {
    return new Promise((resolve) => {
      if (payment.mode === 'mock') {
        wx.showModal({
          title: '演示支付',
          content: `模拟支付 ${formatMoney(order.amount_cents)} 完成活动报名？`,
          confirmText: '模拟支付',
          success: (modalRes) => {
            if (!modalRes.confirm) {
              resolve();
              return;
            }
            request(`/orders/${order.id}/mock-pay`, { method: 'POST', data: {} })
              .then((data) => {
                wx.showToast({ title: '报名成功', icon: 'success' });
                const regId = data.registration && data.registration.id;
                if (regId) wx.navigateTo({ url: `/pages/ticket/ticket?id=${regId}` });
                resolve();
              })
              .catch((e) => {
                wx.showToast({ title: e.message, icon: 'none' });
                resolve();
              });
          },
        });
        return;
      }
      // 真实微信支付（JSAPI）
      if (payment.pay_params) {
        wx.requestPayment({
          ...payment.pay_params,
          success: () => {
            wx.showToast({ title: '支付成功', icon: 'success' });
            setTimeout(() => this.load(), 1200);
            resolve();
          },
          fail: () => {
            wx.showToast({ title: '支付未完成，可在「我的」订单中继续支付', icon: 'none' });
            resolve();
          },
        });
        return;
      }
      wx.showToast({ title: '支付参数异常，请稍后重试', icon: 'none' });
      resolve();
    });
  },

  goTicket() {
    const id = this.data.event && this.data.event.my_registration_id;
    if (id) wx.navigateTo({ url: `/pages/ticket/ticket?id=${id}` });
  },

  goMembership() {
    wx.switchTab({ url: '/pages/membership/membership' });
  },

  previewImage() {
    // 暂无活动海报图，保留占位
  },
});
