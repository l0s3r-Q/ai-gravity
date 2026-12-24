import { get, run, nowIso, parseJson } from './db.js';

export const DEFAULT_SETTINGS = {
  site: {
    brand: 'AI 引力场',
    brand_en: 'AI GRAVITY',
    tagline: '让每一位 AI 创造者彼此相连',
    tagline_en: 'Where AI builders find their orbit.',
    contact_email: 'hello@aigravity.cn',
    wechat_id: 'AIGravity_Club',
  },
  moderation_posts_require_review: false,
  ai_provider: {
    mode: process.env.AI_PROVIDER_MODE || 'mock',
    base_url: process.env.AI_PROVIDER_BASE_URL || '',
    api_key: process.env.AI_PROVIDER_API_KEY || '',
    model: process.env.AI_PROVIDER_MODEL || 'gpt-4o-mini',
    token_endpoint: '',
    note: '预留第三方 AI 模型 / Token 供应商接口。mock 模式会签发本地演示权益码。',
  },
};

export function getSetting(key, fallback = null) {
  const row = get('SELECT value, updated_at FROM settings WHERE key = ?', key);
  if (!row) {
    if (key in DEFAULT_SETTINGS) return DEFAULT_SETTINGS[key];
    return fallback;
  }
  return parseJson(row.value, fallback);
}

export function setSetting(key, value) {
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    JSON.stringify(value),
    nowIso(),
  );
  return value;
}

export function getPaymentConfig() {
  return {
    wechat_enabled: process.env.WECHAT_PAY_ENABLED === 'true',
    app_id: process.env.WECHAT_APP_ID || '',
    mch_id: process.env.WECHAT_MCH_ID || '',
    serial_no: process.env.WECHAT_MCH_SERIAL_NO || '',
    private_key_path: process.env.WECHAT_MCH_PRIVATE_KEY_PATH || '',
    api_v3_key: process.env.WECHAT_API_V3_KEY || '',
    notify_url: process.env.WECHAT_PAY_NOTIFY_URL || '',
  };
}
