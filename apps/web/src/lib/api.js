const TOKEN_KEY = 'ag_token';

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function clearToken() {
  setToken('');
}

async function parseError(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* not json */
  }
  return new ApiError(
    data?.error?.message || `请求失败（${response.status}）`,
    response.status,
    data?.error?.code || 'ERROR',
    data?.error?.details,
  );
}

async function request(path, { method = 'GET', body, headers = {}, formData = false } = {}) {
  const token = getToken();
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined && !formData) finalHeaders['Content-Type'] = 'application/json';
  if (!finalHeaders['X-Client'] && typeof window !== 'undefined' && window.__AG_CLIENT__) {
    finalHeaders['X-Client'] = window.__AG_CLIENT__;
  }
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: finalHeaders,
      body: formData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('无法连接服务器，请确认后端服务已启动', 0, 'NETWORK_ERROR');
  }
  if (!response.ok) {
    const error = await parseError(response);
    if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/otp')) {
      window.dispatchEvent(new CustomEvent('ag:unauthorized'));
    }
    throw error;
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return response.json();
  return response;
}

export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body = {}, options) => request(path, { ...options, method: 'POST', body }),
  patch: (path, body = {}, options) => request(path, { ...options, method: 'PATCH', body }),
  put: (path, body = {}, options) => request(path, { ...options, method: 'PUT', body }),
  del: (path, options) => request(path, { ...options, method: 'DELETE' }),
  upload: (path, file, options) => {
    const fd = new FormData();
    fd.append('file', file);
    return request(path, { ...options, method: 'POST', body: fd, formData: true });
  },
  async download(path, fallbackName = 'export.csv') {
    const token = getToken();
    const response = await fetch(`/api${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw await parseError(response);
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

export function assetUrl(url) {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  return url;
}
