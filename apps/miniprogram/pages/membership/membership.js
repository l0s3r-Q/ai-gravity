const { request } = require('../../utils/api');
const { formatMoney, formatDate } = require('../../utils/format');

function periodText(days) {
  if (days >= 360) return '/年';
  if (days >= 28) return '/月';
  return days > 0 ? `/${days}天` : '';
}

Page({
  data: {
    loading: true,
    plans: [],
    selectedId: null,
    selectedPlan: null,
    promoCode: '',
    promo: null,
    promoLoading: false,
    finalText: '',
    processing: false,
    user: null,
    currentPlan: null,
    membership: null,
    expiryText: '',
    memberNo: '',
    isPaid: false,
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
    const user = app.globalData.user || null;
    try {
      const requests = [request('/membership/plans')];
      if (app.isLoggedIn()) requests.push(request('/membership/me'));
      const [plansRes, meRes] = await Promise.all(requests);
      const plans = (plansRes.plans || [])
        .filter((p) => p.level > 0)
        .map((p) => ({
          ...p,
          priceText: formatMoney(p.price_cents),
          originalText: p.original_price_cents > p.price_cents ? formatMoney(p.original_price_cents) : '',
          period: periodText(p.duration_days),
          benefits: (p.benefits || []).map((b) => b.zh).filter(Boolean),
        }));
      let currentPlan = null;
      let membership = null;
      let memberNo = user ? user.member_no : '';
      if (meRes) {
        currentPlan = meRes.membership.plan;
        membership = meRes.membership.membership;
        memberNo = (meRes.card && meRes.card.member_no) || memberNo;
      }
      const selectedId = this.data.selectedId || (plans.length ? plans[0].id : null);
      const selectedPlan = plans.find((p) => p.id === selectedId) || plans[0] || null;
      this.setData({
        plans,
        user,
        currentPlan,
        membership,
        memberNo,
        isPaid: Boolean(meRes && meRes.membership.is_paid),
        expiryText: membership && membership.expires_at ? formatDate(membership.expires_at) : '永久有效',
        selectedId: selectedPlan ? selectedPlan.id : null,
        selectedPlan,
        finalText: selectedPlan ? selectedPlan.priceText : '',
        loading: false,
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  async handleLogin() {
    try {
      const user = await getApp().ensureLogin();
      this.setData({ user });
      this.load();
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
    }
  },

  selectPlan(e) {
    const id = Number(e.currentTarget.dataset.id);
    const plan = this.data.plans.find((p) => p.id === id);
    if (!plan) return;
    this.setData({
      selectedId: id,
      selectedPlan: plan,
      promo: null,
      promoCode: '',
      finalText: plan.priceText,
    });
  },

  onPromoInput(e) {
    const plan = this.data.selectedPlan;
    this.setData({ promoCode: e.detail.value, promo: null, finalText: plan ? plan.priceText : '' });
  },

  async applyPromo() {
    const { promoCode, selectedPlan } = this.data;
    if (!promoCode.trim() || !selectedPlan) return;
    try {
      await getApp().ensureLogin();
    } catch (e) {
      wx.showToast({ title: e.message || '请先登录', icon: 'none' });
      return;
    }
    this.setData({ promoLoading: true });
    try {
      const res = await request('/membership/promos/validate', {
        method: 'POST',
        data: { code: promoCode.trim(), amount_cents: selectedPlan.price_cents, scope: 'membership' },
      });
      this.setData({ promo: res, finalText: formatMoney(res.final_cents) });
      wx.showToast({ title: `立减 ${formatMoney(res.discount_cents)}`, icon: 'success' });
    } catch (e) {
      this.setData({ promo: null, finalText: selectedPlan.priceText });
      wx.showToast({ title: e.message || '优惠码无效', icon: 'none' });
    } finally {
      this.setData({ promoLoading: false });
    }
  },

  async checkout() {
    const plan = this.data.selectedPlan;
    if (!plan || this.data.processing) return;
    const app = getApp();
    this.setData({ processing: true });
    try {
      if (!app.isLoggedIn()) await app.ensureLogin();
      const res = await request('/membership/orders', {
        method: 'POST',
        data: { plan_id: plan.id, promo_code: this.data.promoCode.trim(), client: 'miniprogram' },
      });
      await this.pay(res.order, res.payment, plan);
    } catch (e) {
      wx.showToast({ title: e.message || '下单失败', icon: 'none' });
    } finally {
      this.setData({ processing: false });
    }
  },

  pay(order, payment, plan) {
    return new Promise((resolve) => {
      const afterPaid = () => {
        wx.showToast({ title: '会员已生效', icon: 'success' });
        this.load();
        getApp().refreshMe().catch(() => {});
        resolve();
      };
      if (payment.mode === 'mock') {
        wx.showModal({
          title: '演示支付',
          content: `模拟支付 ${formatMoney(order.amount_cents)} 开通「${plan.name}」？`,
          confirmText: '模拟支付',
          success: (modalRes) => {
            if (!modalRes.confirm) {
              resolve();
              return;
            }
            request(`/orders/${order.id}/mock-pay`, { method: 'POST', data: {} })
              .then(afterPaid)
              .catch((e) => {
                wx.showToast({ title: e.message, icon: 'none' });
                resolve();
              });
          },
        });
        return;
      }
      if (payment.pay_params) {
        wx.requestPayment({
          ...payment.pay_params,
          success: afterPaid,
          fail: () => {
            wx.showToast({ title: '支付未完成，可在订单中继续支付', icon: 'none' });
            resolve();
          },
        });
        return;
      }
      wx.showToast({ title: '支付参数异常，请稍后重试', icon: 'none' });
      resolve();
    });
  },
});
