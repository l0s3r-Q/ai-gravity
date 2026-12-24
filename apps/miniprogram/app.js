const { request, setAuth, getToken, getUser } = require('./utils/api');

App({
  globalData: {
    // 本地联调使用 localhost；真机/上线请改为已备案 HTTPS 域名，并在小程序后台配置 request 合法域名
    baseUrl: 'http://localhost:8787',
    token: '',
    user: null,
    meta: null,
  },

  onLaunch() {
    const token = getToken();
    const user = getUser();
    if (token && user) {
      this.globalData.token = token;
      this.globalData.user = user;
    }
    this.loadMeta();
  },

  loadMeta() {
    request('/meta')
      .then((data) => {
        this.globalData.meta = data;
      })
      .catch(() => {});
  },

  isLoggedIn() {
    return Boolean(getToken());
  },

  /** 微信登录：真实环境走 wx.login + jscode2session；未配置 AppID 时后端自动进入 mock 模式 */
  login() {
    return new Promise((resolve, reject) => {
      wx.login({
        success: (res) => {
          request('/auth/wechat', {
            method: 'POST',
            skipAuth: true,
            data: {
              code: res.code || 'devtools-code',
              mock_openid: 'miniprogram-demo',
            },
          })
            .then((data) => {
              setAuth(data.token, data.user);
              this.globalData.token = data.token;
              this.globalData.user = data.user;
              resolve(data.user);
            })
            .catch(reject);
        },
        fail: () => reject(new Error('微信登录失败，请稍后重试')),
      });
    });
  },

  ensureLogin() {
    const token = getToken();
    if (token) {
      const user = this.globalData.user || getUser();
      if (user) return Promise.resolve(user);
      return this.refreshMe();
    }
    return this.login();
  },

  refreshMe() {
    return request('/auth/me').then((data) => {
      this.globalData.user = data.user;
      setAuth(getToken(), data.user);
      return data.user;
    });
  },

  logout() {
    wx.removeStorageSync('ag_mp_token');
    wx.removeStorageSync('ag_mp_user');
    this.globalData.token = '';
    this.globalData.user = null;
  },
});
