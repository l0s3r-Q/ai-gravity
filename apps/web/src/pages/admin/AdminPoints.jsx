import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Gift,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import {
  AdminEmpty,
  AdminHeader,
  AdminPager,
  ExportButton,
  Field,
  Panel,
  StatusBadge,
  Toggle,
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDateTime, formatNumber } from '../../lib/format.js';

const FREQ_LABEL = { daily: '每日一次', once: '仅一次', unlimited: '不限次数' };
const KIND_LABEL = { token: 'Token 包', credit: '算力包', coupon: '体验券', service: '服务' };
const FULFILL_LABEL = { auto: '自动发放', manual: '人工发放' };
const REDEEM_TONE = { fulfilled: 'success', pending: 'warn', cancelled: 'danger', processing: 'blue' };
const REDEEM_LABEL = { fulfilled: '已发放', pending: '待发放', cancelled: '已取消', processing: '发放中' };

export default function AdminPoints() {
  const toast = useToast();
  const [tab, setTab] = useState('benefits');
  const [rules, setRules] = useState([]);
  const [benefits, setBenefits] = useState([]);
  const [redemptions, setRedemptions] = useState({ items: [], total: 0, has_more: false });
  const [redStatus, setRedStatus] = useState('');
  const [redPage, setRedPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [redLoading, setRedLoading] = useState(false);

  const [ruleModal, setRuleModal] = useState(null);
  const [ruleForm, setRuleForm] = useState(null);
  const [benefitModal, setBenefitModal] = useState(null); // {id|null}
  const [benefitForm, setBenefitForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadBase = useCallback(async () => {
    setLoading(true);
    try {
      const [r, b] = await Promise.all([api.get('/admin/points/rules'), api.get('/admin/points/benefits')]);
      setRules(r.rules || []);
      setBenefits(b.benefits || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadRedemptions = useCallback(async () => {
    setRedLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(redPage));
    params.set('limit', '15');
    if (redStatus) params.set('status', redStatus);
    try {
      const data = await api.get(`/admin/points/redemptions?${params.toString()}`);
      setRedemptions(data);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRedLoading(false);
    }
  }, [redPage, redStatus, toast]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  useEffect(() => {
    loadRedemptions();
  }, [loadRedemptions]);

  /* rules */
  const openRule = (rule) => {
    setRuleModal(rule);
    setRuleForm({
      name: rule.name,
      points: String(rule.points),
      frequency: rule.frequency,
      description: rule.description || '',
      active: Boolean(rule.active),
      sort: String(rule.sort || 0),
    });
  };

  const saveRule = async () => {
    if (!ruleForm.name.trim()) return toast.error('请填写规则名称');
    setSaving(true);
    try {
      await api.patch(`/admin/points/rules/${ruleModal.id}`, {
        name: ruleForm.name.trim(),
        points: Number(ruleForm.points) || 0,
        frequency: ruleForm.frequency,
        description: ruleForm.description.trim(),
        active: ruleForm.active ? 1 : 0,
        sort: Number(ruleForm.sort) || 0,
      });
      toast.success('积分规则已更新');
      setRuleModal(null);
      loadBase();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  /* benefits */
  const openBenefit = (benefit) => {
    if (benefit) {
      setBenefitModal({ id: benefit.id });
      setBenefitForm({
        title: benefit.title,
        title_en: benefit.title_en || '',
        provider: benefit.provider || '',
        description: benefit.description || '',
        cost_points: String(benefit.cost_points),
        token_amount: String(benefit.token_amount || 0),
        kind: benefit.kind || 'token',
        stock: String(benefit.stock),
        active: Boolean(benefit.active),
        sort: String(benefit.sort || 0),
        icon: benefit.icon || 'cpu',
        fulfillment: benefit.fulfillment || 'auto',
      });
    } else {
      setBenefitModal({ id: null });
      setBenefitForm({
        title: '',
        title_en: '',
        provider: 'AI Gravity',
        description: '',
        cost_points: '100',
        token_amount: '0',
        kind: 'token',
        stock: '100',
        active: true,
        sort: '0',
        icon: 'cpu',
        fulfillment: 'auto',
      });
    }
  };

  const saveBenefit = async () => {
    if (benefitForm.title.trim().length < 2) return toast.error('请填写权益名称（至少 2 个字符）');
    setSaving(true);
    try {
      const payload = {
        title: benefitForm.title.trim(),
        title_en: benefitForm.title_en.trim(),
        provider: benefitForm.provider.trim(),
        description: benefitForm.description.trim(),
        cost_points: Number(benefitForm.cost_points) || 0,
        token_amount: Number(benefitForm.token_amount) || 0,
        kind: benefitForm.kind,
        stock: Number(benefitForm.stock) || 0,
        active: benefitForm.active ? 1 : 0,
        sort: Number(benefitForm.sort) || 0,
        icon: benefitForm.icon,
        fulfillment: benefitForm.fulfillment,
      };
      if (benefitModal.id) await api.patch(`/admin/points/benefits/${benefitModal.id}`, payload);
      else await api.post('/admin/points/benefits', payload);
      toast.success(benefitModal.id ? '权益已更新' : '权益已创建');
      setBenefitModal(null);
      loadBase();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeBenefit = async (benefit) => {
    if (!window.confirm(`确定删除权益「${benefit.title}」吗？如已有兑换记录会改为下架处理。`)) return;
    setBusyId(benefit.id);
    try {
      const res = await api.del(`/admin/points/benefits/${benefit.id}`);
      toast.success(res.soft_deleted ? '该权益已有兑换记录，已改为下架' : '权益已删除');
      loadBase();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  /* redemptions */
  const updateRedemption = async (r, status) => {
    const text =
      status === 'fulfilled'
        ? '确认已为该用户发放权益？若为 Token 包会自动增加 AI Tokens 余额。'
        : '确认取消该兑换并退还积分？若已发放 Token 包会同步扣回 AI Tokens。';
    if (!window.confirm(text)) return;
    setBusyId(r.id);
    try {
      await api.patch(`/admin/points/redemptions/${r.id}`, { status });
      toast.success(status === 'fulfilled' ? '已标记为已发放' : '已取消并退还积分');
      loadRedemptions();
      loadBase();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="POINTS & AI BENEFITS"
        title="积分与权益"
        desc="配置积分任务规则、AI 权益商品与兑换记录。Token 权益通过预留的 AI Provider 接口发放，mock 模式签发本地权益码。"
        actions={<ExportButton path="/admin/export/points" label="导出积分流水" fallbackName="points-ledger.csv" />}
      />

      <div className="admin-subtabs">
        {[
          ['benefits', '权益商品', Gift],
          ['rules', '积分规则', Zap],
          ['redemptions', '兑换记录', CheckCircle2],
        ].map(([key, label, Icon]) => (
          <button key={key} type="button" className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'benefits' && (
        <Panel
          title="AI 权益商品"
          desc="用户使用积分兑换；Token 包支持自动发放，其余类型进入人工发放队列。"
          actions={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openBenefit(null)}>
              <Plus size={15} /> 新增权益
            </button>
          }
          padded={false}
        >
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>权益</th>
                  <th>类型 / 发放方式</th>
                  <th>所需积分</th>
                  <th>Token 数量</th>
                  <th>库存</th>
                  <th>状态</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={7} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                {!loading && benefits.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <b className="admin-cell-main">{b.title}</b>
                      <span className="admin-cell-sub">{b.title_en || '—'}</span>
                      <span className="admin-cell-sub">{b.provider}</span>
                    </td>
                    <td>
                      <StatusBadge tone={b.kind === 'token' ? 'lime' : b.kind === 'service' ? 'blue' : 'default'}>
                        {KIND_LABEL[b.kind] || b.kind}
                      </StatusBadge>
                      <span className="admin-cell-sub">{FULFILL_LABEL[b.fulfillment] || b.fulfillment}</span>
                    </td>
                    <td><b>{formatNumber(b.cost_points)}</b></td>
                    <td>{b.token_amount > 0 ? formatNumber(b.token_amount) : '—'}</td>
                    <td>
                      <b>{b.stock}</b>
                    </td>
                    <td>
                      <StatusBadge tone={b.active ? 'success' : 'muted'}>{b.active ? '上架' : '下架'}</StatusBadge>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <button type="button" className="admin-op-btn" onClick={() => openBenefit(b)}>
                          <Edit3 size={14} /> 编辑
                        </button>
                        <button type="button" className="admin-op-btn danger" onClick={() => removeBenefit(b)} disabled={busyId === b.id}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && benefits.length === 0 && (
                  <tr><td colSpan={7} className="admin-empty-cell"><AdminEmpty>还没有权益商品</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'rules' && (
        <Panel title="积分任务规则" desc="调整任务奖励积分与发放频率，保存后前端实时生效。">
          <div className="rule-admin-grid">
            {rules.map((r) => (
              <div key={r.id} className="rule-admin-card">
                <div className="rule-admin-head">
                  <div>
                    <b>{r.name}</b>
                    <code>{r.code}</code>
                  </div>
                  <StatusBadge tone={r.active ? 'success' : 'muted'}>{r.active ? '启用' : '停用'}</StatusBadge>
                </div>
                <div className="rule-admin-points">
                  +{r.points} <span>积分</span>
                </div>
                <p>{r.description || '—'}</p>
                <div className="rule-admin-foot">
                  <span>{FREQ_LABEL[r.frequency] || r.frequency} · 排序 {r.sort}</span>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openRule(r)}>
                    <Edit3 size={14} /> 编辑
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === 'redemptions' && (
        <Panel padded={false}>
          <div className="admin-toolbar">
            <div className="admin-filter-group">
              <select
                className="input admin-select"
                value={redStatus}
                onChange={(e) => {
                  setRedStatus(e.target.value);
                  setRedPage(1);
                }}
              >
                <option value="">全部状态</option>
                <option value="pending">待发放</option>
                <option value="fulfilled">已发放</option>
                <option value="cancelled">已取消</option>
              </select>
              <span className="admin-count-tag">共 {redemptions.total} 条</span>
            </div>
          </div>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th>兑换权益</th>
                  <th>消耗积分</th>
                  <th>状态</th>
                  <th>权益码 / 发放结果</th>
                  <th>时间</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {redLoading && <tr><td colSpan={7} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                {!redLoading && redemptions.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b className="admin-cell-main">{r.user_name}</b>
                      <span className="admin-cell-sub">{r.member_no}</span>
                    </td>
                    <td>
                      <b className="admin-cell-main">{r.benefit_title}</b>
                      <span className="admin-cell-sub">
                        {KIND_LABEL[r.benefit_kind]} · {r.token_amount > 0 ? `${formatNumber(r.token_amount)} Tokens` : FULFILL_LABEL[r.benefit_fulfillment]}
                      </span>
                    </td>
                    <td><b>{formatNumber(r.cost_points)}</b></td>
                    <td>
                      <StatusBadge tone={REDEEM_TONE[r.status] || 'default'}>{REDEEM_LABEL[r.status] || r.status}</StatusBadge>
                    </td>
                    <td>
                      {r.voucher_code && <code className="admin-mono">{r.voucher_code}</code>}
                      {r.payload?.provider_error && <span className="admin-cell-sub admin-error-text">{r.payload.provider_error}</span>}
                    </td>
                    <td><span className="admin-cell-sub">{formatDateTime(r.created_at)}</span></td>
                    <td>
                      <div className="admin-row-actions">
                        {r.status === 'pending' && (
                          <button type="button" className="admin-op-btn" onClick={() => updateRedemption(r, 'fulfilled')} disabled={busyId === r.id}>
                            <CheckCircle2 size={14} /> 标记发放
                          </button>
                        )}
                        {(r.status === 'pending' || r.status === 'fulfilled') && (
                          <button type="button" className="admin-op-btn danger" onClick={() => updateRedemption(r, 'cancelled')} disabled={busyId === r.id}>
                            <RotateCcw size={14} /> 取消退款
                          </button>
                        )}
                        {r.status === 'cancelled' && <span className="muted">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!redLoading && redemptions.items.length === 0 && (
                  <tr><td colSpan={7} className="admin-empty-cell"><AdminEmpty>暂无兑换记录</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
          <AdminPager page={redPage} hasMore={redemptions.has_more} total={redemptions.total} onPage={setRedPage} loading={redLoading} />
        </Panel>
      )}

      {/* rule modal */}
      <Modal
        open={Boolean(ruleModal)}
        onClose={() => !saving && setRuleModal(null)}
        title="编辑积分规则"
        subtitle={ruleModal ? `规则编码：${ruleModal.code}` : ''}
        size="sm"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setRuleModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={saveRule} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Edit3 size={15} />} 保存规则
            </button>
          </div>
        }
      >
        {ruleForm && (
          <>
            <Field label="规则名称">
              <input className="input" value={ruleForm.name} onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} />
            </Field>
            <div className="form-grid">
              <Field label="奖励积分">
                <input className="input" type="number" min="0" value={ruleForm.points} onChange={(e) => setRuleForm((f) => ({ ...f, points: e.target.value }))} />
              </Field>
              <Field label="发放频率">
                <select className="input" value={ruleForm.frequency} onChange={(e) => setRuleForm((f) => ({ ...f, frequency: e.target.value }))}>
                  <option value="daily">每日一次</option>
                  <option value="once">仅一次</option>
                  <option value="unlimited">不限次数</option>
                </select>
              </Field>
            </div>
            <Field label="规则说明">
              <textarea className="textarea" rows={2} value={ruleForm.description} onChange={(e) => setRuleForm((f) => ({ ...f, description: e.target.value }))} maxLength={300} />
            </Field>
            <div className="form-grid">
              <Field label="排序（越小越靠前）">
                <input className="input" type="number" min="0" value={ruleForm.sort} onChange={(e) => setRuleForm((f) => ({ ...f, sort: e.target.value }))} />
              </Field>
              <div className="field">
                <span>启用状态</span>
                <Toggle checked={ruleForm.active} onChange={(v) => setRuleForm((f) => ({ ...f, active: v }))} label={ruleForm.active ? '已启用' : '已停用'} />
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* benefit modal */}
      <Modal
        open={Boolean(benefitModal)}
        onClose={() => !saving && setBenefitModal(null)}
        title={benefitModal?.id ? '编辑权益商品' : '新增权益商品'}
        subtitle="Token 包会自动发放到用户 AI Tokens 余额；人工发放类型可在兑换记录中标记完成。"
        size="lg"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setBenefitModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={saveBenefit} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Gift size={15} />} 保存权益
            </button>
          </div>
        }
      >
        {benefitForm && (
          <div className="form-grid">
            <Field label="权益名称 *">
              <input className="input" value={benefitForm.title} onChange={(e) => setBenefitForm((f) => ({ ...f, title: e.target.value }))} maxLength={80} />
            </Field>
            <Field label="英文名称">
              <input className="input" value={benefitForm.title_en} onChange={(e) => setBenefitForm((f) => ({ ...f, title_en: e.target.value }))} maxLength={120} />
            </Field>
            <Field label="供应商 / 品牌">
              <input className="input" value={benefitForm.provider} onChange={(e) => setBenefitForm((f) => ({ ...f, provider: e.target.value }))} maxLength={60} />
            </Field>
            <Field label="图标">
              <select className="input" value={benefitForm.icon} onChange={(e) => setBenefitForm((f) => ({ ...f, icon: e.target.value }))}>
                {['cpu', 'zap', 'image', 'terminal', 'compass', 'gift', 'palette', 'sparkles'].map((i) => (
                  <option key={i} value={i}>{i}</option>
                ))}
              </select>
            </Field>
            <Field label="权益类型">
              <select className="input" value={benefitForm.kind} onChange={(e) => setBenefitForm((f) => ({ ...f, kind: e.target.value }))}>
                {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="发放方式">
              <select className="input" value={benefitForm.fulfillment} onChange={(e) => setBenefitForm((f) => ({ ...f, fulfillment: e.target.value }))}>
                <option value="auto">自动发放（Token 包）</option>
                <option value="manual">人工发放</option>
              </select>
            </Field>
            <Field label="所需积分">
              <input className="input" type="number" min="0" value={benefitForm.cost_points} onChange={(e) => setBenefitForm((f) => ({ ...f, cost_points: e.target.value }))} />
            </Field>
            <Field label="Token 数量" hint="选择 Token 类型并自动发放时，会累加到用户 AI Tokens 余额">
              <input className="input" type="number" min="0" value={benefitForm.token_amount} onChange={(e) => setBenefitForm((f) => ({ ...f, token_amount: e.target.value }))} />
            </Field>
            <Field label="库存数量">
              <input className="input" type="number" min="0" value={benefitForm.stock} onChange={(e) => setBenefitForm((f) => ({ ...f, stock: e.target.value }))} />
            </Field>
            <Field label="排序">
              <input className="input" type="number" min="0" value={benefitForm.sort} onChange={(e) => setBenefitForm((f) => ({ ...f, sort: e.target.value }))} />
            </Field>
            <Field label="权益说明" full>
              <textarea className="textarea" rows={3} value={benefitForm.description} onChange={(e) => setBenefitForm((f) => ({ ...f, description: e.target.value }))} maxLength={500} />
            </Field>
            <div className="field field-full">
              <span>上架状态</span>
              <Toggle checked={benefitForm.active} onChange={(v) => setBenefitForm((f) => ({ ...f, active: v }))} label={benefitForm.active ? '上架中' : '已下架'} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
