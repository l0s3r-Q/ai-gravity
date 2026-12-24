const { request } = require('../../utils/api');

const TYPES = [
  { value: 'update', label: '动态' },
  { value: 'resource', label: '资源对接' },
  { value: 'cofounder', label: '找合伙人' },
  { value: 'question', label: '提问' },
  { value: 'recruit', label: '招聘' },
];

Page({
  data: {
    types: TYPES,
    form: {
      type: 'update',
      title: '',
      content: '',
      tags: '',
    },
    submitting: false,
  },

  onType(e) {
    this.setData({ 'form.type': e.currentTarget.dataset.value });
  },

  onTitle(e) {
    this.setData({ 'form.title': e.detail.value });
  },

  onContent(e) {
    this.setData({ 'form.content': e.detail.value });
  },

  onTags(e) {
    this.setData({ 'form.tags': e.detail.value });
  },

  async submit() {
    const { form } = this.data;
    if (form.content.trim().length < 2) {
      wx.showToast({ title: '内容至少写 2 个字', icon: 'none' });
      return;
    }
    if (this.data.submitting) return;
    this.setData({ submitting: true });
    try {
      await getApp().ensureLogin();
      const tags = form.tags
        .split(/[,，\s#]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6);
      const res = await request('/posts', {
        method: 'POST',
        data: { type: form.type, title: form.title.trim(), content: form.content.trim(), tags },
      });
      wx.showToast({
        title: res.pending_review ? '已提交，等待审核' : `发布成功${res.points_awarded ? ' +' + res.points_awarded + ' 积分' : ''}`,
        icon: 'success',
      });
      setTimeout(() => wx.navigateBack(), 800);
    } catch (e) {
      wx.showToast({ title: e.message || '发布失败', icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  },
});
