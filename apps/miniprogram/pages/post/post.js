const { request } = require('../../utils/api');
const { timeAgo } = require('../../utils/format');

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
    error: '',
    post: null,
    comments: [],
    commentText: '',
    sending: false,
    liking: false,
    user: null,
  },

  onLoad(options) {
    this.postId = options.id;
    this.loadPost();
    this.loadComments();
  },

  onShow() {
    const app = getApp();
    this.setData({ user: app.globalData.user || null });
  },

  loadPost() {
    this.setData({ loading: true, error: '' });
    return request(`/posts/${this.postId}`)
      .then((res) => {
        const p = res.post;
        this.setData({
          loading: false,
          post: {
            ...p,
            typeLabel: TYPE_LABEL[p.type] || p.type,
            timeAgo: timeAgo(p.created_at),
            authorName: (p.author && p.author.name) || '社区成员',
            authorInitial: ((p.author && p.author.name) || '成').slice(0, 1),
            authorSub: [p.author && p.author.headline, timeAgo(p.created_at)].filter(Boolean).join(' · '),
            tierName: p.author && p.author.tier && p.author.tier.level > 0 ? p.author.tier.name : '',
            liked: Boolean(p.liked_by_me),
          },
        });
      })
      .catch((e) => this.setData({ loading: false, error: e.message || '动态不存在' }));
  },

  loadComments() {
    return request(`/posts/${this.postId}/comments`)
      .then((res) => {
        const comments = (res.comments || []).map((c) => ({
          ...c,
          authorName: (c.author && c.author.name) || '成员',
          authorInitial: ((c.author && c.author.name) || '成').slice(0, 1),
          timeAgo: timeAgo(c.created_at),
        }));
        this.setData({ comments });
      })
      .catch(() => {});
  },

  async toggleLike() {
    if (this.data.liking) return;
    this.setData({ liking: true });
    try {
      await getApp().ensureLogin();
      const res = await request(`/posts/${this.postId}/like`, { method: 'POST', data: {} });
      this.setData({
        'post.liked': res.liked,
        'post.like_count': res.like_count,
      });
    } catch (e) {
      wx.showToast({ title: e.message || '操作失败', icon: 'none' });
    } finally {
      this.setData({ liking: false });
    }
  },

  onCommentInput(e) {
    this.setData({ commentText: e.detail.value });
  },

  async submitComment() {
    const content = this.data.commentText.trim();
    if (!content) return;
    if (this.data.sending) return;
    this.setData({ sending: true });
    try {
      await getApp().ensureLogin();
      const res = await request(`/posts/${this.postId}/comments`, { method: 'POST', data: { content } });
      const c = res.comment;
      const mapped = {
        ...c,
        authorName: (c.author && c.author.name) || '成员',
        authorInitial: ((c.author && c.author.name) || '成').slice(0, 1),
        timeAgo: '刚刚',
      };
      this.setData({
        comments: [...this.data.comments, mapped],
        commentText: '',
        'post.comment_count': (this.data.post.comment_count || 0) + 1,
      });
      wx.showToast({ title: '评论已发布', icon: 'success' });
    } catch (e) {
      wx.showToast({ title: e.message || '评论失败', icon: 'none' });
    } finally {
      this.setData({ sending: false });
    }
  },
});
