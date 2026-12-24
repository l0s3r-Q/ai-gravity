import { getSetting } from '../lib/settings.js';

/**
 * 第三方 AI 模型 / Token 供应商适配层（预留扩展点）。
 *
 * 当前支持：
 *  - mock: 本地签发演示 Token 权益码，方便完整跑通积分兑换流程
 *  - openai-compatible / custom: 管理员在后台配置 base_url、token_endpoint、api_key 后，
 *    兑换时向 token_endpoint POST JSON，由供应商返回 token / key / expires_at 等字段。
 *
 * 未来接入具体供应商时，只需在这里增加一个 adapter，无需改动积分与订单业务。
 */
export async function issueBenefit({ benefit, user, voucherCode, redemptionId }) {
  const provider = getSetting('ai_provider', {}) || {};
  const mode = provider.mode || process.env.AI_PROVIDER_MODE || 'mock';
  const baseUrl = (provider.base_url || process.env.AI_PROVIDER_BASE_URL || '').replace(/\/$/, '');
  const apiKey = provider.api_key || process.env.AI_PROVIDER_API_KEY || '';
  const tokenEndpoint = provider.token_endpoint || '';

  if (mode === 'mock' || !baseUrl) {
    return {
      provider: 'mock',
      mode,
      voucher_code: voucherCode,
      token_amount: Number(benefit.token_amount || 0),
      model: provider.model || 'gravity-demo',
      issued_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
      note: '演示环境签发，接入真实供应商后由对方返回 Token / API Key',
    };
  }

  if (!tokenEndpoint) {
    throw new Error('AI 供应商未配置 token_endpoint，请管理员在后台补全或切换为 mock 模式');
  }

  const endpoint = tokenEndpoint.startsWith('http') ? tokenEndpoint : `${baseUrl}${tokenEndpoint.startsWith('/') ? '' : '/'}${tokenEndpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        benefit_id: benefit.id,
        benefit_title: benefit.title,
        provider: benefit.provider,
        token_amount: benefit.token_amount,
        user_id: user.id,
        member_no: user.member_no,
        redemption_no: voucherCode,
        idempotency_key: `redeem-${redemptionId}`,
      }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.error || body.message || `供应商返回 ${response.status}`);
    }
    return {
      provider: body.provider || provider.mode || 'custom',
      mode,
      voucher_code: voucherCode,
      token_amount: Number(benefit.token_amount || body.token_amount || 0),
      token: body.token || body.api_key || body.access_token || '',
      expires_at: body.expires_at || null,
      issued_at: new Date().toISOString(),
      raw: body.data || body,
    };
  } finally {
    clearTimeout(timer);
  }
}
