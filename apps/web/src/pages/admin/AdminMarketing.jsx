import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  Loader2,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import {
  AdminEmpty,
  AdminHeader,
  Field,
  Panel,
  StatusBadge,
  Toggle,
  isoToLocalInput,
  localInputToIso,
  toCents,
  yuan,
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDate, formatMoney } from '../../lib/format.js';

const SCOPE_LABEL = { all: '全部订单', membership: '仅会员订阅', event: '仅活动票务' };
const LEVEL_LABEL = { 0: '免费（探索会员）', 1: 'Pro 连接者', 2: 'Founder 共创者' };

function benefitsToText(benefits = []) {
  return benefits.map((b) => `${b.zh || ''}|${b.en || ''}`).join('\n');
}

function textToBenefits(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|');
      if (idx === -1) return { zh: line, en: '' };
      return { zh: line.slice(0, idx).trim(), en: line.slice(idx + 1).trim() };
    })
    .filter((b) => b.zh);
}

export default function AdminMarketing() {
  const toast = useToast();
  const [tab, setTab] = useState('plans');
  const [plans, setPlans] = useState([]);
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [planModal, setPlanModal] = useState(null);
  const [planForm, setPlanForm] = useState(null);
  const [promoModal, setPromoModal] = useState(null);
  const [promoForm, setPromoForm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, pr] = await Promise.all([api.get('/admin/plans'), api.get('/admin/promos')]);
      setPlans(p.plans || []);
      setPromos(pr.promos || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  /* ---------------------------------- plans ---------------------------------- */
  const openPlan = (plan) => {
    if (plan) {
      setPlanModal({ id: plan.id });
      setPlanForm({
        code: plan.code,
        name: plan.name,
        name_en: plan.name_en || '',
        tagline: plan.tagline || '',
        tagline_en: plan.tagline_en || '',
        price: yuan(plan.price_cents),
        original_price: yuan(plan.original_price_cents),
        duration_days: String(plan.duration_days || 0),
        level: String(plan.level || 0),
        badge: plan.badge || '',
        accent: plan.accent || '#C9FF3D',
        recommended: Boolean(plan.recommended),
        active: Boolean(plan.active),
        sort: String(plan.sort || 0),
        benefitsText: benefitsToText(plan.benefits || []),
      });
    } else {
      setPlanModal({ id: null });
      setPlanForm({
        code: '',
        name: '',
        name_en: '',
        tagline: '',
        tagline_en: '',
        price: '0',
        original_price: '0',
        duration_days: '365',
        level: '1',
        badge: 'PRO',
        accent: '#C9FF3D',
        recommended: false,
        active: true,
        sort: String((plans.length + 1) * 10),
        benefitsText: '',
      });
    }
  };

  const savePlan = async () => {
    if (!/^[a-z0-9_]+$/.test(planForm.code.trim())) return toast.error('方案编码只能包含小写字母、数字和下划线');
    if (!planForm.name.trim()) return toast.error('请填写方案名称');
    setSaving(true);
    try {
      const payload = {
        code: planForm.code.trim(),
        name: planForm.name.trim(),
        name_en: planForm.name_en.trim(),
        tagline: planForm.tagline.trim(),
        tagline_en: planForm.tagline_en.trim(),
        price_cents: toCents(planForm.price),
        original_price_cents: toCents(planForm.original_price),
        duration_days: Number(planForm.duration_days) || 0,
        level: Number(planForm.level) || 0,
        badge: planForm.badge.trim(),
        accent: planForm.accent,
        benefits: textToBenefits(planForm.benefitsText),
        recommended: planForm.recommended ? 1 : 0,
        active: planForm.active ? 1 : 0,
        sort: Number(planForm.sort) || 0,
      };
      if (planModal.id) await api.patch(`/admin/plans/${planModal.id}`, payload);
      else await api.post('/admin/plans', payload);
      toast.success(planModal.id ? '会员方案已更新' : '会员方案已创建');
      setPlanModal(null);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removePlan = async (plan) => {
    if (!window.confirm(`确定删除会员方案「${plan.name}」吗？如已有会员记录会改为下架处理。`)) return;
    setBusyId(plan.id);
    try {
      const res = await api.del(`/admin/plans/${plan.id}`);
      toast.success(res.soft_deleted ? '已有会员记录，方案已下架' : '方案已删除');
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  /* ---------------------------------- promos ---------------------------------- */
  const openPromo = (promo) => {
    if (promo) {
      setPromoModal({ id: promo.id });
      setPromoForm({
        code: promo.code,
        name: promo.name || '',
        type: promo.type,
        valueInput: promo.type === 'fixed' ? yuan(promo.value) : String(promo.value),
        min_amount: yuan(promo.min_amount_cents),
        scope: promo.scope || 'all',
        max_uses: String(promo.max_uses || 0),
        starts_at: isoToLocalInput(promo.starts_at),
        ends_at: isoToLocalInput(promo.ends_at),
        active: Boolean(promo.active),
      });
    } else {
      setPromoModal({ id: null });
      setPromoForm({
        code: '',
        name: '',
        type: 'percent',
        valueInput: '10',
        min_amount: '0',
        scope: 'all',
        max_uses: '0',
        starts_at: '',
        ends_at: '',
        active: true,
      });
    }
  };

  const savePromo = async () => {
    const code = promoForm.code.trim().toUpperCase();
    if (code.length < 2) return toast.error('请填写优惠码（至少 2 个字符）');
    const numericValue = Number(promoForm.valueInput);
    if (!Number.isFinite(numericValue) || numericValue <= 0) return toast.error('请填写有效的优惠值');
    if (promoForm.type === 'percent' && numericValue > 100) return toast.error('折扣百分比不能超过 100');
    setSaving(true);
    try {
      const payload = {
        code,
        name: promoForm.name.trim(),
        type: promoForm.type,
        value: promoForm.type === 'fixed' ? toCents(promoForm.valueInput) : Math.round(numericValue),
        min_amount_cents: toCents(promoForm.min_amount),
        scope: promoForm.scope,
        max_uses: Number(promoForm.max_uses) || 0,
        starts_at: promoForm.starts_at ? localInputToIso(promoForm.starts_at) : '',
        ends_at: promoForm.ends_at ? localInputToIso(promoForm.ends_at) : '',
        active: promoForm.active ? 1 : 0,
      };
      if (promoModal.id) await api.patch(`/admin/promos/${promoModal.id}`, payload);
      else await api.post('/admin/promos', payload);
      toast.success(promoModal.id ? '优惠码已更新' : '优惠码已创建');
      setPromoModal(null);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removePromo = async (promo) => {
    if (!window.confirm(`确定删除优惠码 ${promo.code} 吗？如已使用会改为停用处理。`)) return;
    setBusyId(promo.id);
    try {
      const res = await api.del(`/admin/promos/${promo.id}`);
      toast.success(res.soft_deleted ? '优惠码已使用过，已停用' : '优惠码已删除');
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="MEMBERSHIP & CAMPAIGNS"
        title="会员与营销"
        desc="自主调整会员方案价格、时长与权益，配置优惠码与活动范围。修改后前台价格与下单金额实时生效。"
        actions={
          tab === 'plans' ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openPlan(null)}>
              <Plus size={15} /> 新增方案
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openPromo(null)}>
              <Plus size={15} /> 新增优惠码
            </button>
          )
        }
      />

      <div className="admin-subtabs">
        <button type="button" className={tab === 'plans' ? 'active' : ''} onClick={() => setTab('plans')}>
          <Sparkles size={16} /> 会员方案 <span>{plans.length}</span>
        </button>
        <button type="button" className={tab === 'promos' ? 'active' : ''} onClick={() => setTab('promos')}>
          <Tag size={16} /> 优惠码 <span>{promos.length}</span>
        </button>
      </div>

      {tab === 'plans' && (
        <div className="admin-plan-grid">
          {loading && <div className="admin-empty"><Loader2 size={18} className="spin" /> 加载中…</div>}
          {!loading && plans.map((plan) => (
            <article key={plan.id} className={`admin-plan-card ${plan.recommended ? 'recommended' : ''}`} style={{ '--tier': plan.accent || '#C9FF3D' }}>
              <div className="admin-plan-head">
                <div>
                  <span className="admin-plan-code">{plan.code}</span>
                  <h3>{plan.name}</h3>
                  <span className="admin-plan-en">{plan.name_en || '—'}</span>
                </div>
                <StatusBadge tone={plan.active ? 'success' : 'muted'}>{plan.active ? '上架' : '下架'}</StatusBadge>
              </div>
              <p className="admin-plan-tagline">{plan.tagline || '—'}</p>
              <div className="admin-plan-price-row">
                <b>{plan.price_cents === 0 ? '免费' : formatMoney(plan.price_cents)}</b>
                <span>/ {plan.duration_days || 0} 天</span>
                {plan.original_price_cents > plan.price_cents && <s>{formatMoney(plan.original_price_cents)}</s>}
              </div>
              <div className="admin-plan-meta">
                <span>等级 L{plan.level} · {LEVEL_LABEL[plan.level] || '自定义'}</span>
                <span>徽章 {plan.badge || '—'} · 排序 {plan.sort}</span>
                {plan.recommended && <StatusBadge tone="lime">最受欢迎</StatusBadge>}
              </div>
              <ul className="admin-plan-benefits">
                {(plan.benefits || []).slice(0, 5).map((b, i) => (
                  <li key={i}>{b.zh}{b.en ? <small>{b.en}</small> : null}</li>
                ))}
                {(plan.benefits || []).length > 5 && <li className="muted">+{(plan.benefits || []).length - 5} 项权益…</li>}
              </ul>
              <div className="admin-plan-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => openPlan(plan)}>
                  <Edit3 size={14} /> 编辑方案
                </button>
                <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => removePlan(plan)} disabled={busyId === plan.id || plan.code === 'explorer'}>
                  <Trash2 size={14} /> {plan.code === 'explorer' ? '默认方案' : '删除'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'promos' && (
        <Panel padded={false}>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>优惠码</th>
                  <th>优惠内容</th>
                  <th>适用范围</th>
                  <th>使用情况</th>
                  <th>有效期</th>
                  <th>状态</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={7} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                {!loading && promos.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <code className="admin-promo-code">{p.code}</code>
                      <span className="admin-cell-sub">{p.name || '—'}</span>
                    </td>
                    <td>
                      <b className="admin-cell-main">
                        {p.type === 'percent' ? `${p.value}% 折扣` : `立减 ${formatMoney(p.value)}`}
                      </b>
                      <span className="admin-cell-sub">门槛 {p.min_amount_cents > 0 ? formatMoney(p.min_amount_cents) : '无门槛'}</span>
                    </td>
                    <td><span className="admin-cell-sub">{SCOPE_LABEL[p.scope] || p.scope}</span></td>
                    <td>
                      <b className="admin-cell-main">{p.used_count} / {p.max_uses > 0 ? p.max_uses : '不限'}</b>
                    </td>
                    <td>
                      <span className="admin-cell-sub">开始 {p.starts_at ? formatDate(p.starts_at) : '立即'}</span>
                      <span className="admin-cell-sub">截止 {p.ends_at ? formatDate(p.ends_at) : '长期'}</span>
                    </td>
                    <td><StatusBadge tone={p.active ? 'success' : 'muted'}>{p.active ? '启用' : '停用'}</StatusBadge></td>
                    <td>
                      <div className="admin-row-actions">
                        <button type="button" className="admin-op-btn" onClick={() => openPromo(p)}>
                          <Edit3 size={14} /> 编辑
                        </button>
                        <button type="button" className="admin-op-btn danger" onClick={() => removePromo(p)} disabled={busyId === p.id}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && promos.length === 0 && (
                  <tr><td colSpan={7} className="admin-empty-cell"><AdminEmpty>还没有优惠码</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* plan modal */}
      <Modal
        open={Boolean(planModal)}
        onClose={() => !saving && setPlanModal(null)}
        title={planModal?.id ? '编辑会员方案' : '新增会员方案'}
        subtitle="权益每行一条，格式：中文权益|English benefit（英文可省略）。"
        size="xl"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPlanModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={savePlan} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} 保存方案
            </button>
          </div>
        }
      >
        {planForm && (
          <div className="form-grid">
            <Field label="方案编码 *" hint="唯一标识，只能小写字母、数字、下划线；免费方案固定为 explorer">
              <input className="input mono-input" value={planForm.code} onChange={(e) => setPlanForm((f) => ({ ...f, code: e.target.value }))} disabled={planForm.code === 'explorer'} maxLength={30} />
            </Field>
            <Field label="会员等级" hint="0 = 免费，1 = Pro，2 = Founder；付费方案价格需大于 0">
              <select className="input" value={planForm.level} onChange={(e) => setPlanForm((f) => ({ ...f, level: e.target.value }))}>
                <option value="0">0 · 免费探索会员</option>
                <option value="1">1 · Pro 连接者</option>
                <option value="2">2 · Founder 共创者</option>
              </select>
            </Field>
            <Field label="方案名称 *">
              <input className="input" value={planForm.name} onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))} maxLength={40} />
            </Field>
            <Field label="英文名称">
              <input className="input" value={planForm.name_en} onChange={(e) => setPlanForm((f) => ({ ...f, name_en: e.target.value }))} maxLength={60} />
            </Field>
            <Field label="方案标语（中文）" className="field-span-2">
              <input className="input" value={planForm.tagline} onChange={(e) => setPlanForm((f) => ({ ...f, tagline: e.target.value }))} maxLength={120} />
            </Field>
            <Field label="方案标语（英文）" className="field-span-2">
              <input className="input" value={planForm.tagline_en} onChange={(e) => setPlanForm((f) => ({ ...f, tagline_en: e.target.value }))} maxLength={160} />
            </Field>
            <Field label="售价（元）">
              <input className="input" type="number" min="0" step="0.01" value={planForm.price} onChange={(e) => setPlanForm((f) => ({ ...f, price: e.target.value }))} />
            </Field>
            <Field label="划线原价（元）">
              <input className="input" type="number" min="0" step="0.01" value={planForm.original_price} onChange={(e) => setPlanForm((f) => ({ ...f, original_price: e.target.value }))} />
            </Field>
            <Field label="有效期（天）">
              <input className="input" type="number" min="0" value={planForm.duration_days} onChange={(e) => setPlanForm((f) => ({ ...f, duration_days: e.target.value }))} />
            </Field>
            <Field label="徽章文案">
              <input className="input" value={planForm.badge} onChange={(e) => setPlanForm((f) => ({ ...f, badge: e.target.value }))} maxLength={30} placeholder="PRO / FOUNDER" />
            </Field>
            <Field label="主题色">
              <div className="color-input-row">
                <input type="color" value={planForm.accent} onChange={(e) => setPlanForm((f) => ({ ...f, accent: e.target.value }))} />
                <input className="input mono-input" value={planForm.accent} onChange={(e) => setPlanForm((f) => ({ ...f, accent: e.target.value }))} maxLength={20} />
              </div>
            </Field>
            <Field label="排序（越小越靠前）">
              <input className="input" type="number" min="0" value={planForm.sort} onChange={(e) => setPlanForm((f) => ({ ...f, sort: e.target.value }))} />
            </Field>
            <Field label="会员权益（每行：中文|English）" full>
              <textarea className="textarea mono-input" rows={6} value={planForm.benefitsText} onChange={(e) => setPlanForm((f) => ({ ...f, benefitsText: e.target.value }))} placeholder={'全部付费活动会员价|Member pricing on all paid events\n每月 AI Token 权益礼包|Monthly AI token benefit pack'} />
            </Field>
            <div className="field">
              <span>推荐标记</span>
              <Toggle checked={planForm.recommended} onChange={(v) => setPlanForm((f) => ({ ...f, recommended: v }))} label={planForm.recommended ? '显示「最受欢迎」' : '普通方案'} />
            </div>
            <div className="field">
              <span>上架状态</span>
              <Toggle checked={planForm.active} onChange={(v) => setPlanForm((f) => ({ ...f, active: v }))} label={planForm.active ? '前台可见' : '已下架'} />
            </div>
          </div>
        )}
      </Modal>

      {/* promo modal */}
      <Modal
        open={Boolean(promoModal)}
        onClose={() => !saving && setPromoModal(null)}
        title={promoModal?.id ? '编辑优惠码' : '新增优惠码'}
        subtitle="折扣百分比填写 1–100；固定金额请填写人民币元。使用次数在订单支付成功时累加。"
        size="lg"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPromoModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={savePromo} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Tag size={15} />} 保存优惠码
            </button>
          </div>
        }
      >
        {promoForm && (
          <div className="form-grid">
            <Field label="优惠码 *">
              <input className="input mono-input" value={promoForm.code} onChange={(e) => setPromoForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} maxLength={30} placeholder="GRAVITY20" />
            </Field>
            <Field label="名称 / 说明">
              <input className="input" value={promoForm.name} onChange={(e) => setPromoForm((f) => ({ ...f, name: e.target.value }))} maxLength={60} placeholder="新朋友 8 折" />
            </Field>
            <Field label="优惠类型">
              <select className="input" value={promoForm.type} onChange={(e) => setPromoForm((f) => ({ ...f, type: e.target.value }))}>
                <option value="percent">百分比折扣（%）</option>
                <option value="fixed">固定金额立减（元）</option>
              </select>
            </Field>
            <Field label={promoForm.type === 'percent' ? '折扣百分比（1–100）' : '立减金额（元）'}>
              <input className="input" type="number" min="0" step={promoForm.type === 'percent' ? '1' : '0.01'} value={promoForm.valueInput} onChange={(e) => setPromoForm((f) => ({ ...f, valueInput: e.target.value }))} />
            </Field>
            <Field label="最低订单金额（元）" hint="填 0 表示无门槛">
              <input className="input" type="number" min="0" step="0.01" value={promoForm.min_amount} onChange={(e) => setPromoForm((f) => ({ ...f, min_amount: e.target.value }))} />
            </Field>
            <Field label="适用范围">
              <select className="input" value={promoForm.scope} onChange={(e) => setPromoForm((f) => ({ ...f, scope: e.target.value }))}>
                <option value="all">全部订单</option>
                <option value="membership">仅会员订阅</option>
                <option value="event">仅活动票务</option>
              </select>
            </Field>
            <Field label="最大使用次数" hint="填 0 表示不限次数">
              <input className="input" type="number" min="0" value={promoForm.max_uses} onChange={(e) => setPromoForm((f) => ({ ...f, max_uses: e.target.value }))} />
            </Field>
            <div className="field">
              <span>启用状态</span>
              <Toggle checked={promoForm.active} onChange={(v) => setPromoForm((f) => ({ ...f, active: v }))} label={promoForm.active ? '启用中' : '已停用'} />
            </div>
            <Field label="生效时间（选填，留空立即生效）">
              <input className="input" type="datetime-local" value={promoForm.starts_at} onChange={(e) => setPromoForm((f) => ({ ...f, starts_at: e.target.value }))} />
            </Field>
            <Field label="失效时间（选填，留空长期有效）">
              <input className="input" type="datetime-local" value={promoForm.ends_at} onChange={(e) => setPromoForm((f) => ({ ...f, ends_at: e.target.value }))} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
