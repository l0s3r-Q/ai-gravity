const TOKEN_KEY = 'ag_mp_token';
const USER_KEY = 'ag_mp_user';

function getToken() {
  try {
    return wx.getStorageSync(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

function getUser() {
  try {
    return wx.getStorageSync(USER_KEY) || null;
  } catch (e) {
    return null;
  }
}

function clearAuth() {
  try {
    wx.removeStorageSync(TOKEN_KEY);
    wx.removeStorageSync(USER_KEY);
  } catch (e) {
    /* ignore */
  }
}

function setAuth(token, user) {
  try {
    wx.setStorageSync(TOKEN_KEY, token || '');
    wx.setStorageSync(USER_KEY, user || null);
  } catch (e) {
    /* ignore */
  }
}

function request(path, options = {}) {
  const { method = 'GET', data, skipAuth = false } = options;
  const app = getApp();
  const baseUrl = (app && app.globalData && app.globalData.baseUrl) || 'http://localhost:8787';
  const token = getToken();
  const header = {
    'Content-Type': 'application/json',
    'X-Client': 'miniprogram',
  };
  if (token && !skipAuth) header.Authorization = `Bearer ${token}`;

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl}/api${path}`,
      method,
      data: data || {},
      header,
      success(res) {
        const body = res.data;
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
          return;
        }
        if (res.statusCode === 401) {
          clearAuth();
          if (app && app.globalData) {
            app.globalData.token = '';
            app.globalData.user = null;
          }
        }
        const message = (body && body.error && body.error.message) || `请求失败（${res.statusCode}）`;
        reject(new Error(message));
      },
      fail() {
        reject(new Error('无法连接服务器，请确认后端已启动且 baseUrl 配置正确'));
      },
    });
  });
}

module.exports = {
  request,
  getToken,
  getUser,
  setAuth,
  clearAuth,
};
