const { request } = require('../../utils/api');

const CONN_LABEL = {
  none: '建立连接',
  pending_out: '申请已发送',
  pending_in: '通过申请',
  accepted: '已连接',
  rejected: '重新申请',
  self: '我的主页',
};

Page({
  data: {
    loading: true,
    members: [],
    total: 0,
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
    return request('/members?limit=30')
      .then((res) => {
        const members = (res.items || []).map((m) => {
          const st = (m.connection_status && m.connection_status.status) || 'none';
          return {
            ...m,
            initial: (m.name || '成').slice(0, 1),
            tierLabel: m.tier && m.tier.level > 0 ? m.tier.name : '',
            connStatus: st,
            connLabel: CONN_LABEL[st] || '建立连接',
          };
        });
        this.setData({ members, total: res.total || members.length, loading: false });
      })
      .catch((e) => {
        this.setData({ loading: false });
        wx.showToast({ title: e.message, icon: 'none' });
      });
  },

  async connect(e) {
    const index = e.currentTarget.dataset.index;
    const member = this.data.members[index];
    if (!member) return;
    if (member.connStatus === 'accepted' || member.connStatus === 'pending_out') return;
    try {
      await getApp().ensureLogin();
      const res = await request('/connections', {
        method: 'POST',
        data: { user_id: member.id, message: '' },
      });
      wx.showToast({ title: res.message || '申请已发送', icon: 'success' });
      this.load();
    } catch (err) {
      wx.showToast({ title: err.message || '操作失败', icon: 'none' });
    }
  },
});
