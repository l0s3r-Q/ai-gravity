import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  TestTube2,
} from 'lucide-react';
import {
  AdminHeader,
  Field,
  Panel,
  StatusBadge,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';

export default function AdminSettings() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [payment, setPayment] = useState(null);
  const [site, setSite] = useState(null);
  const [moderation, setModeration] = useState(false);
  const [ai, setAi] = useState(null);
  const [aiKeyMeta, setAiKeyMeta] = useState({ has_api_key: false, api_key_masked: '' });

  const applySettings = (data) => {
    setSite(data.site || {});
    setModeration(Boolean(data.moderation_posts_require_review));
    setPayment(data.payment || null);
    setAi({
      mode: data.ai_provider?.mode || 'mock',
      base_url: data.ai_provider?.base_url || '',
      token_endpoint: data.ai_provider?.token_endpoint || '',
      model: data.ai_provider?.model || '',
      note: data.ai_provider?.note || '',
      api_key: '',
      clear_api_key: false,
    });
    setAiKeyMeta({
      has_api_key: Boolean(data.ai_provider?.has_api_key),
      api_key_masked: data.ai_provider?.api_key_masked || '',
    });
  };

  useEffect(() => {
    let alive = true;
    api
      .get('/admin/settings')
      .then((data) => {
        if (alive) applySettings(data);
      })
      .catch((e) => toast.error(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const data = await api.put('/admin/settings', {
        site,
        moderation_posts_require_review: moderation,
        ai_provider: ai,
      });
      applySettings(data);
      toast.success('设置已保存并立即生效');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const testAi = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const data = await api.post('/admin/ai/test', {});
      setTestResult(data);
      toast[data.ok ? 'success' : 'info'](data.message);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  if (loading || !site || !ai) {
    return (
      <div className="page-loader">
        <Loader2 size={24} className="spin" />
        <span>正在加载设置…</span>
      </div>
    );
  }

  const setSiteField = (key, value) => setSite((s) => ({ ...s, [key]: value }));
  const setAiField = (key, value) => setAi((s) => ({ ...s, [key]: value }));

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="SETTINGS"
        title="系统设置"
        desc="站点品牌、内容审核策略、AI Token 供应商接口与支付状态。涉及密钥的配置保存在服务端，仅展示掩码。"
        actions={
          <>
            <button type="button" className="btn btn-outline btn-sm" onClick={testAi} disabled={testing}>
              {testing ? <Loader2 size={15} className="spin" /> : <TestTube2 size={15} />} 测试 AI 接口配置
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />} {saving ? '保存中…' : '保存设置'}
            </button>
          </>
        }
      />

      <div className="admin-grid-2">
        <Panel title="站点信息" desc="展示在前台导航、页脚与元数据中">
          <div className="form-grid">
            <Field label="中文品牌名">
              <input className="input" value={site.brand || ''} onChange={(e) => setSiteField('brand', e.target.value)} maxLength={40} />
            </Field>
            <Field label="英文品牌名">
              <input className="input" value={site.brand_en || ''} onChange={(e) => setSiteField('brand_en', e.target.value)} maxLength={40} />
            </Field>
            <Field label="中文标语" className="field-span-2">
              <input className="input" value={site.tagline || ''} onChange={(e) => setSiteField('tagline', e.target.value)} maxLength={120} />
            </Field>
            <Field label="英文标语" className="field-span-2">
              <input className="input" value={site.tagline_en || ''} onChange={(e) => setSiteField('tagline_en', e.target.value)} maxLength={160} />
            </Field>
            <Field label="联系邮箱">
              <input className="input" value={site.contact_email || ''} onChange={(e) => setSiteField('contact_email', e.target.value)} maxLength={120} />
            </Field>
            <Field label="运营微信号">
              <input className="input" value={site.wechat_id || ''} onChange={(e) => setSiteField('wechat_id', e.target.value)} maxLength={60} />
            </Field>
          </div>
        </Panel>

        <div className="admin-settings-side">
          <Panel title="内容审核策略" desc="控制社区动态是否需要运营审核后展示">
            <Toggle
              checked={moderation}
              onChange={setModeration}
              label={moderation ? '发布动态需审核' : '发布动态直接展示'}
            />
            <p className="admin-setting-note">
              {moderation
                ? '开启后，用户发布的新动态进入「待审核」队列并仅自己可见；在内容审核中通过后公开展示，并发放发布积分。'
                : '关闭时，用户发布动态立即公开展示；运营仍可在内容审核中拒绝或删除不当内容。'}
            </p>
          </Panel>

          <Panel
            title={
              <span className="panel-title-line">
                <CreditCard size={17} /> 支付状态
              </span>
            }
            desc="微信支付 v3 参数通过服务端环境变量配置"
          >
            {payment && (
              <div className="payment-status-grid">
                <div>
                  <span>支付模式</span>
                  <StatusBadge tone={payment.mode === 'wechat' ? 'success' : 'warn'}>
                    {payment.mode === 'wechat' ? '微信支付 v3' : '演示支付（Mock）'}
                  </StatusBadge>
                </div>
                <div>
                  <span>微信支付开关</span>
                  <b>{payment.wechat_enabled ? '已启用' : '未启用'}</b>
                </div>
                <div>
                  <span>AppID</span>
                  <b className="admin-mono">{payment.app_id || '—'}</b>
                </div>
                <div>
                  <span>商户号</span>
                  <b className="admin-mono">{payment.mch_id || '—'}</b>
                </div>
                <div>
                  <span>回调地址</span>
                  <b className="admin-mono admin-wrap-text">{payment.notify_url || '—'}</b>
                </div>
                <div>
                  <span>允许模拟支付</span>
                  <b>{payment.mock_allowed ? '是（仅开发环境建议）' : '否'}</b>
                </div>
              </div>
            )}
            <p className="admin-setting-note">
              启用真实支付需在服务端 <code>.env</code> 配置 <code>WECHAT_PAY_ENABLED=true</code>、商户号、证书序列号、商户私钥路径、API v3 Key 与回调地址，并配置平台证书用于回调验签。Native 扫码（Web）与 JSAPI（小程序）接口均已实现。
            </p>
          </Panel>
        </div>
      </div>

      <Panel
        title={
          <span className="panel-title-line">
            <Sparkles size={17} /> AI Token 供应商接口（预留）
          </span>
        }
        desc="积分兑换 Token 权益时，由服务端调用此处配置的供应商接口签发；mock 模式签发本地演示权益码。"
        actions={
          <StatusBadge tone={ai.mode === 'mock' ? 'blue' : 'lime'}>
            {{ mock: 'Mock 演示模式', 'openai-compatible': 'OpenAI Compatible', custom: '自定义供应商' }[ai.mode] || ai.mode}
          </StatusBadge>
        }
      >
        <div className="form-grid">
          <Field label="接入模式">
            <select className="input" value={ai.mode} onChange={(e) => setAiField('mode', e.target.value)}>
              <option value="mock">mock · 本地演示签发（无需外部服务）</option>
              <option value="openai-compatible">openai-compatible · OpenAI 兼容接口</option>
              <option value="custom">custom · 自定义供应商 HTTP 接口</option>
            </select>
          </Field>
          <Field label="默认模型">
            <input className="input" value={ai.model} onChange={(e) => setAiField('model', e.target.value)} maxLength={100} placeholder="gpt-4o-mini" />
          </Field>
          <Field label="供应商 Base URL" hint="例如 https://api.example.com">
            <input className="input mono-input" value={ai.base_url} onChange={(e) => setAiField('base_url', e.target.value)} maxLength={300} placeholder="https://api.example.com" />
          </Field>
          <Field label="签发接口路径 / 完整地址" hint="兑换时 POST JSON：benefit_id、token_amount、user_id、member_no、idempotency_key">
            <input className="input mono-input" value={ai.token_endpoint} onChange={(e) => setAiField('token_endpoint', e.target.value)} maxLength={300} placeholder="/v1/tokens/issue" />
          </Field>
          <Field
            label="API Key / 供应商密钥"
            hint={
              aiKeyMeta.has_api_key
                ? `已配置：${aiKeyMeta.api_key_masked}。留空表示保持不变；填写新值将覆盖。`
                : '尚未配置。留空表示不修改。'
            }
          >
            <input
              className="input mono-input"
              type="password"
              autoComplete="new-password"
              value={ai.api_key}
              onChange={(e) => setAiField('api_key', e.target.value)}
              placeholder={aiKeyMeta.has_api_key ? '••••••••（留空保持不变）' : '输入供应商 API Key'}
            />
          </Field>
          <Field label="接口说明 / 备注">
            <input className="input" value={ai.note} onChange={(e) => setAiField('note', e.target.value)} maxLength={500} />
          </Field>
          {aiKeyMeta.has_api_key && (
            <div className="field field-full">
              <span>密钥管理</span>
              <Toggle
                checked={Boolean(ai.clear_api_key)}
                onChange={(v) => setAiField('clear_api_key', v)}
                label={ai.clear_api_key ? '保存时将清除已配置的 API Key' : '保留已配置的 API Key'}
              />
            </div>
          )}
        </div>

        <div className="ai-extension-note">
          <ShieldCheck size={17} />
          <div>
            <b>如何接入新的 Token 供应商？</b>
            <p>
              后端适配层位于 <code>apps/server/src/services/aiProvider.js</code>。默认流程：POST 配置的签发地址，返回 <code>{'{ token, token_amount, expires_at }'}</code> 后自动写入兑换记录与用户 AI Tokens 余额；失败会自动进入「待发放」队列，可在积分与权益 → 兑换记录中人工处理。如需特殊签名或协议，在适配层增加一个 adapter 即可。
            </p>
          </div>
        </div>

        {testResult && (
          <div className={`ai-test-result ${testResult.ok ? 'ok' : 'warn'}`}>
            <CheckCircle2 size={17} />
            <div>
              <b>{{ mock: 'Mock 模式已就绪', 'openai-compatible': 'OpenAI Compatible 配置', custom: '自定义供应商配置' }[testResult.mode] || testResult.mode}</b>
              <span>{testResult.message}</span>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
