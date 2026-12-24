import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Edit3,
  FolderKanban,
  Loader2,
  MessageSquare,
  Plus,
  Trash2,
} from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import {
  AdminEmpty,
  AdminHeader,
  AdminPager,
  AdminSearch,
  ExportButton,
  Field,
  Panel,
  StatusBadge,
  Toggle,
  toCents,
  yuan,
} from '../../components/admin/AdminUI.jsx';
import { ServiceIcon } from '../../lib/icons.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDate, formatDateTime, formatMoney } from '../../lib/format.js';

const LEAD_STATUS = {
  new: { label: '新需求', tone: 'warn' },
  contacted: { label: '已联系', tone: 'blue' },
  qualified: { label: '意向明确', tone: 'lime' },
  won: { label: '已成交', tone: 'success' },
  lost: { label: '已流失', tone: 'danger' },
};

const ICONS = ['compass', 'megaphone', 'cpu', 'handshake', 'sparkles', 'rocket', 'globe', 'code', 'brain', 'layers', 'shield'];
const COVERS = ['aurora', 'lime', 'coral', 'blue', 'ink'];

function linesToText(arr = []) {
  return arr.join('\n');
}
function textToLines(text) {
  return String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}
function metricsToText(metrics = []) {
  return metrics.map((m) => `${m.value || ''}|${m.label || ''}`).join('\n');
}
function textToMetrics(text) {
  return String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const p = line.split('|').map((s) => s.trim());
    return { value: p[0] || '', label: p[1] || '' };
  }).filter((m) => m.value || m.label);
}

export default function AdminServices() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialTab = ['services', 'cases', 'leads'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'services';
  const [tab, setTab] = useState(initialTab);
  const [services, setServices] = useState([]);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [serviceModal, setServiceModal] = useState(null);
  const [serviceForm, setServiceForm] = useState(null);
  const [caseModal, setCaseModal] = useState(null);
  const [caseForm, setCaseForm] = useState(null);

  const [leadsData, setLeadsData] = useState({ items: [], total: 0, has_more: false, counts: {} });
  const [leadStatus, setLeadStatus] = useState('');
  const [leadQ, setLeadQ] = useState('');
  const [leadQDebounced, setLeadQDebounced] = useState('');
  const [leadPage, setLeadPage] = useState(1);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadModal, setLeadModal] = useState(null);
  const [leadForm, setLeadForm] = useState({ status: 'new', notes: '' });

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/admin/services');
      setServices(data.services || []);
      setCases(data.cases || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadLeads = useCallback(async () => {
    setLeadsLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(leadPage));
    params.set('limit', '15');
    if (leadStatus) params.set('status', leadStatus);
    if (leadQDebounced) params.set('q', leadQDebounced);
    try {
      const data = await api.get(`/admin/leads?${params.toString()}`);
      setLeadsData(data);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLeadsLoading(false);
    }
  }, [leadPage, leadStatus, leadQDebounced, toast]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLeadQDebounced(leadQ.trim());
      setLeadPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [leadQ]);

  /* ------------------------------ service modals ----------------------------- */
  const openService = (s) => {
    if (s) {
      setServiceModal({ id: s.id });
      setServiceForm({
        title: s.title,
        title_en: s.title_en || '',
        category: s.category || '',
        summary: s.summary || '',
        summary_en: s.summary_en || '',
        description: s.description || '',
        deliverablesText: linesToText(s.deliverables || []),
        price_from: yuan(s.price_from_cents),
        icon: s.icon || 'sparkles',
        featured: Boolean(s.featured),
        active: Boolean(s.active),
        sort: String(s.sort || 0),
      });
    } else {
      setServiceModal({ id: null });
      setServiceForm({
        title: '',
        title_en: '',
        category: '',
        summary: '',
        summary_en: '',
        description: '',
        deliverablesText: '',
        price_from: '0',
        icon: 'sparkles',
        featured: false,
        active: true,
        sort: String((services.length + 1) * 10),
      });
    }
  };

  const saveService = async () => {
    if (serviceForm.title.trim().length < 2) return toast.error('请填写服务名称');
    setSaving(true);
    try {
      const payload = {
        title: serviceForm.title.trim(),
        title_en: serviceForm.title_en.trim(),
        category: serviceForm.category.trim(),
        summary: serviceForm.summary.trim(),
        summary_en: serviceForm.summary_en.trim(),
        description: serviceForm.description.trim(),
        deliverables: textToLines(serviceForm.deliverablesText),
        price_from_cents: toCents(serviceForm.price_from),
        icon: serviceForm.icon,
        featured: serviceForm.featured ? 1 : 0,
        active: serviceForm.active ? 1 : 0,
        sort: Number(serviceForm.sort) || 0,
      };
      if (serviceModal.id) await api.patch(`/admin/services/${serviceModal.id}`, payload);
      else await api.post('/admin/services', payload);
      toast.success(serviceModal.id ? '服务已更新' : '服务已创建');
      setServiceModal(null);
      loadServices();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeService = async (s) => {
    if (!window.confirm(`确定删除服务「${s.title}」吗？如已有咨询需求会改为下架处理。`)) return;
    setBusyId(s.id);
    try {
      const res = await api.del(`/admin/services/${s.id}`);
      toast.success(res.soft_deleted ? '已有咨询记录，服务已下架' : '服务已删除');
      loadServices();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  /* -------------------------------- case modals ------------------------------- */
  const openCase = (c) => {
    if (c) {
      setCaseModal({ id: c.id });
      setCaseForm({
        title: c.title,
        client: c.client || '',
        industry: c.industry || '',
        service_id: c.service_id ? String(c.service_id) : '',
        summary: c.summary || '',
        metricsText: metricsToText(c.metrics || []),
        tagsText: (c.tags || []).join(', '),
        cover_style: c.cover_style || 'lime',
        active: Boolean(c.active),
        sort: String(c.sort || 0),
      });
    } else {
      setCaseModal({ id: null });
      setCaseForm({
        title: '',
        client: '',
        industry: '',
        service_id: '',
        summary: '',
        metricsText: '',
        tagsText: '',
        cover_style: 'lime',
        active: true,
        sort: String((cases.length + 1) * 10),
      });
    }
  };

  const saveCase = async () => {
    if (caseForm.title.trim().length < 2) return toast.error('请填写案例标题');
    setSaving(true);
    try {
      const payload = {
        title: caseForm.title.trim(),
        client: caseForm.client.trim(),
        industry: caseForm.industry.trim(),
        service_id: caseForm.service_id ? Number(caseForm.service_id) : null,
        summary: caseForm.summary.trim(),
        metrics: textToMetrics(caseForm.metricsText),
        tags: caseForm.tagsText.split(/[,，]/).map((s) => s.trim()).filter(Boolean).slice(0, 10),
        cover_style: caseForm.cover_style,
        active: caseForm.active ? 1 : 0,
        sort: Number(caseForm.sort) || 0,
      };
      if (caseModal.id) await api.patch(`/admin/cases/${caseModal.id}`, payload);
      else await api.post('/admin/cases', payload);
      toast.success(caseModal.id ? '案例已更新' : '案例已创建');
      setCaseModal(null);
      loadServices();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeCase = async (c) => {
    if (!window.confirm(`确定删除案例「${c.title}」吗？`)) return;
    setBusyId(c.id);
    try {
      await api.del(`/admin/cases/${c.id}`);
      toast.success('案例已删除');
      loadServices();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  /* ---------------------------------- leads ---------------------------------- */
  const openLead = (lead) => {
    setLeadModal(lead);
    setLeadForm({ status: lead.status, notes: lead.notes || '' });
  };

  const saveLead = async () => {
    setSaving(true);
    try {
      await api.patch(`/admin/leads/${leadModal.id}`, { status: leadForm.status, notes: leadForm.notes.trim() });
      toast.success('跟进状态已更新');
      setLeadModal(null);
      loadLeads();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="BUSINESS SERVICES"
        title="商业服务"
        desc="维护官网展示的服务内容与合作案例，跟进用户提交的咨询需求并留存联系方式。"
        actions={
          <>
            <ExportButton path="/admin/export/leads" label="导出咨询需求" fallbackName="leads.csv" />
            {tab === 'services' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openService(null)}>
                <Plus size={15} /> 新增服务
              </button>
            )}
            {tab === 'cases' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openCase(null)}>
                <Plus size={15} /> 新增案例
              </button>
            )}
          </>
        }
      />

      <div className="admin-subtabs">
        <button type="button" className={tab === 'services' ? 'active' : ''} onClick={() => setTab('services')}>
          <Briefcase size={16} /> 服务项目 <span>{services.length}</span>
        </button>
        <button type="button" className={tab === 'cases' ? 'active' : ''} onClick={() => setTab('cases')}>
          <FolderKanban size={16} /> 合作案例 <span>{cases.length}</span>
        </button>
        <button type="button" className={tab === 'leads' ? 'active' : ''} onClick={() => setTab('leads')}>
          <MessageSquare size={16} /> 咨询需求
          {leadsData.counts?.new > 0 && <span className="admin-subtab-count">{leadsData.counts.new}</span>}
        </button>
      </div>

      {tab === 'services' && (
        <Panel padded={false}>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>服务</th>
                  <th>价格</th>
                  <th>交付内容</th>
                  <th>推荐</th>
                  <th>状态</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={6} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                {!loading && services.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="admin-service-cell">
                        <span className="admin-service-icon">
                          <ServiceIcon name={s.icon} size={19} />
                        </span>
                        <div>
                          <b className="admin-cell-main">{s.title}</b>
                          <span className="admin-cell-sub">{s.category || '未分类'} · {s.title_en || '—'}</span>
                          <span className="admin-cell-sub">{s.summary}</span>
                        </div>
                      </div>
                    </td>
                    <td><b>{s.price_from_cents > 0 ? `${formatMoney(s.price_from_cents)} 起` : '按需报价'}</b></td>
                    <td>
                      <span className="admin-cell-sub">{(s.deliverables || []).length} 项交付</span>
                      <span className="admin-cell-sub">{(s.deliverables || []).slice(0, 2).join(' / ')}{(s.deliverables || []).length > 2 ? '…' : ''}</span>
                    </td>
                    <td>{s.featured ? <StatusBadge tone="lime">首页推荐</StatusBadge> : <span className="muted">—</span>}</td>
                    <td><StatusBadge tone={s.active ? 'success' : 'muted'}>{s.active ? '展示中' : '已下架'}</StatusBadge></td>
                    <td>
                      <div className="admin-row-actions">
                        <button type="button" className="admin-op-btn" onClick={() => openService(s)}>
                          <Edit3 size={14} /> 编辑
                        </button>
                        <button type="button" className="admin-op-btn danger" onClick={() => removeService(s)} disabled={busyId === s.id}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && services.length === 0 && (
                  <tr><td colSpan={6} className="admin-empty-cell"><AdminEmpty>还没有服务项目</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'cases' && (
        <Panel padded={false}>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>案例</th>
                  <th>核心指标</th>
                  <th>标签</th>
                  <th>状态</th>
                  <th className="th-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={5} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                {!loading && cases.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <b className="admin-cell-main">{c.title}</b>
                      <span className="admin-cell-sub">{c.client} · {c.industry} · 封面 {c.cover_style}</span>
                      <span className="admin-cell-sub">{c.summary}</span>
                    </td>
                    <td>
                      <div className="admin-metrics-cell">
                        {(c.metrics || []).map((m, i) => (
                          <span key={i}>
                            <b>{m.value}</b> {m.label}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="admin-tags-cell">
                        {(c.tags || []).map((t) => <span key={t} className="tag">{t}</span>)}
                      </div>
                    </td>
                    <td><StatusBadge tone={c.active ? 'success' : 'muted'}>{c.active ? '展示中' : '已下架'}</StatusBadge></td>
                    <td>
                      <div className="admin-row-actions">
                        <button type="button" className="admin-op-btn" onClick={() => openCase(c)}>
                          <Edit3 size={14} /> 编辑
                        </button>
                        <button type="button" className="admin-op-btn danger" onClick={() => removeCase(c)} disabled={busyId === c.id}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && cases.length === 0 && (
                  <tr><td colSpan={5} className="admin-empty-cell"><AdminEmpty>还没有合作案例</AdminEmpty></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'leads' && (
        <>
          <div className="admin-filter-chips">
            {[['', '全部', leadsData.total], ['new', '新需求', leadsData.counts?.new], ['contacted', '已联系', leadsData.counts?.contacted], ['qualified', '意向明确', leadsData.counts?.qualified], ['won', '已成交', leadsData.counts?.won], ['lost', '已流失', leadsData.counts?.lost]].map(([value, label, count]) => (
              <button
                key={value || 'all'}
                type="button"
                className={`chip ${leadStatus === value ? 'active' : ''}`}
                onClick={() => {
                  setLeadStatus(value);
                  setLeadPage(1);
                }}
              >
                {label} {count !== undefined && <span>{count}</span>}
              </button>
            ))}
          </div>
          <Panel padded={false}>
            <div className="admin-toolbar">
              <AdminSearch value={leadQ} onChange={setLeadQ} placeholder="搜索称呼、公司、手机、邮箱或需求内容…" onEnter={() => setLeadQDebounced(leadQ.trim())} />
              <span className="admin-count-tag">共 {leadsData.total} 条需求</span>
            </div>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>联系人</th>
                    <th>意向服务</th>
                    <th>预算 / 时间</th>
                    <th>需求描述</th>
                    <th>状态</th>
                    <th>提交时间</th>
                    <th className="th-actions">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {leadsLoading && <tr><td colSpan={7} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>}
                  {!leadsLoading && leadsData.items.map((l) => {
                    const st = LEAD_STATUS[l.status] || { label: l.status, tone: 'default' };
                    return (
                      <tr key={l.id}>
                        <td>
                          <b className="admin-cell-main">{l.name}</b>
                          <span className="admin-cell-sub">{l.company || '个人 / 未填写公司'}</span>
                          <span className="admin-cell-sub">{l.phone || '—'} · {l.email || '—'}</span>
                        </td>
                        <td><span className="admin-cell-main">{l.service_title || '未选择'}</span></td>
                        <td>
                          <span className="admin-cell-sub">{l.budget || '预算待沟通'}</span>
                          <span className="admin-cell-sub">{l.timeline || '时间待沟通'}</span>
                        </td>
                        <td className="admin-comment-cell">
                          <div className="admin-lead-message">{l.message}</div>
                          {l.preferred_time && <span className="admin-cell-sub">期望沟通：{l.preferred_time}</span>}
                          {l.notes && <span className="admin-cell-sub">备注：{l.notes}</span>}
                        </td>
                        <td><StatusBadge tone={st.tone}>{st.label}</StatusBadge></td>
                        <td><span className="admin-cell-sub">{formatDateTime(l.created_at)}</span></td>
                        <td>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => openLead(l)}>
                            <Edit3 size={14} /> 跟进
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!leadsLoading && leadsData.items.length === 0 && (
                    <tr><td colSpan={7} className="admin-empty-cell"><AdminEmpty>暂无咨询需求</AdminEmpty></td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <AdminPager page={leadPage} hasMore={leadsData.has_more} total={leadsData.total} onPage={setLeadPage} loading={leadsLoading} />
          </Panel>
        </>
      )}

      {/* service modal */}
      <Modal
        open={Boolean(serviceModal)}
        onClose={() => !saving && setServiceModal(null)}
        title={serviceModal?.id ? '编辑服务项目' : '新增服务项目'}
        subtitle="展示在前台「商业服务」页面；交付内容每行填写一条。"
        size="xl"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setServiceModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={saveService} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Briefcase size={15} />} 保存服务
            </button>
          </div>
        }
      >
        {serviceForm && (
          <div className="form-grid">
            <Field label="服务名称 *">
              <input className="input" value={serviceForm.title} onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))} maxLength={80} />
            </Field>
            <Field label="英文名称">
              <input className="input" value={serviceForm.title_en} onChange={(e) => setServiceForm((f) => ({ ...f, title_en: e.target.value }))} maxLength={120} />
            </Field>
            <Field label="分类标签">
              <input className="input" value={serviceForm.category} onChange={(e) => setServiceForm((f) => ({ ...f, category: e.target.value }))} maxLength={40} placeholder="例如：战略咨询" />
            </Field>
            <Field label="图标">
              <select className="input" value={serviceForm.icon} onChange={(e) => setServiceForm((f) => ({ ...f, icon: e.target.value }))}>
                {ICONS.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
            </Field>
            <Field label="一句话摘要" full>
              <input className="input" value={serviceForm.summary} onChange={(e) => setServiceForm((f) => ({ ...f, summary: e.target.value }))} maxLength={300} />
            </Field>
            <Field label="英文摘要" full>
              <input className="input" value={serviceForm.summary_en} onChange={(e) => setServiceForm((f) => ({ ...f, summary_en: e.target.value }))} maxLength={400} />
            </Field>
            <Field label="详细介绍" full>
              <textarea className="textarea" rows={3} value={serviceForm.description} onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))} maxLength={4000} />
            </Field>
            <Field label="交付内容（每行一条）" full>
              <textarea className="textarea mono-input" rows={4} value={serviceForm.deliverablesText} onChange={(e) => setServiceForm((f) => ({ ...f, deliverablesText: e.target.value }))} />
            </Field>
            <Field label="起价（元）" hint="填 0 表示按需报价">
              <input className="input" type="number" min="0" step="0.01" value={serviceForm.price_from} onChange={(e) => setServiceForm((f) => ({ ...f, price_from: e.target.value }))} />
            </Field>
            <Field label="排序">
              <input className="input" type="number" min="0" value={serviceForm.sort} onChange={(e) => setServiceForm((f) => ({ ...f, sort: e.target.value }))} />
            </Field>
            <div className="field">
              <span>首页推荐</span>
              <Toggle checked={serviceForm.featured} onChange={(v) => setServiceForm((f) => ({ ...f, featured: v }))} label={serviceForm.featured ? '推荐展示' : '普通展示'} />
            </div>
            <div className="field">
              <span>上架状态</span>
              <Toggle checked={serviceForm.active} onChange={(v) => setServiceForm((f) => ({ ...f, active: v }))} label={serviceForm.active ? '展示中' : '已下架'} />
            </div>
          </div>
        )}
      </Modal>

      {/* case modal */}
      <Modal
        open={Boolean(caseModal)}
        onClose={() => !saving && setCaseModal(null)}
        title={caseModal?.id ? '编辑合作案例' : '新增合作案例'}
        subtitle="指标每行一条，格式：数值|说明（例如 1,200+|6 周注册卖家）。"
        size="xl"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setCaseModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={saveCase} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <FolderKanban size={15} />} 保存案例
            </button>
          </div>
        }
      >
        {caseForm && (
          <div className="form-grid">
            <Field label="案例标题 *">
              <input className="input" value={caseForm.title} onChange={(e) => setCaseForm((f) => ({ ...f, title: e.target.value }))} maxLength={100} />
            </Field>
            <Field label="客户 / 团队">
              <input className="input" value={caseForm.client} onChange={(e) => setCaseForm((f) => ({ ...f, client: e.target.value }))} maxLength={80} />
            </Field>
            <Field label="行业">
              <input className="input" value={caseForm.industry} onChange={(e) => setCaseForm((f) => ({ ...f, industry: e.target.value }))} maxLength={60} />
            </Field>
            <Field label="关联服务">
              <select className="input" value={caseForm.service_id} onChange={(e) => setCaseForm((f) => ({ ...f, service_id: e.target.value }))}>
                <option value="">不关联</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </Field>
            <Field label="案例摘要" full>
              <textarea className="textarea" rows={3} value={caseForm.summary} onChange={(e) => setCaseForm((f) => ({ ...f, summary: e.target.value }))} maxLength={600} />
            </Field>
            <Field label="核心指标（每行：数值|说明）" full>
              <textarea className="textarea mono-input" rows={3} value={caseForm.metricsText} onChange={(e) => setCaseForm((f) => ({ ...f, metricsText: e.target.value }))} placeholder={'1,200+|6 周注册卖家\n8.4%|首月付费转化'} />
            </Field>
            <Field label="标签（逗号分隔）">
              <input className="input" value={caseForm.tagsText} onChange={(e) => setCaseForm((f) => ({ ...f, tagsText: e.target.value }))} placeholder="品牌定位, 冷启动, SaaS" />
            </Field>
            <Field label="封面风格">
              <select className="input" value={caseForm.cover_style} onChange={(e) => setCaseForm((f) => ({ ...f, cover_style: e.target.value }))}>
                {COVERS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="排序">
              <input className="input" type="number" min="0" value={caseForm.sort} onChange={(e) => setCaseForm((f) => ({ ...f, sort: e.target.value }))} />
            </Field>
            <div className="field">
              <span>展示状态</span>
              <Toggle checked={caseForm.active} onChange={(v) => setCaseForm((f) => ({ ...f, active: v }))} label={caseForm.active ? '展示中' : '已下架'} />
            </div>
          </div>
        )}
      </Modal>

      {/* lead modal */}
      <Modal
        open={Boolean(leadModal)}
        onClose={() => !saving && setLeadModal(null)}
        title="跟进咨询需求"
        subtitle={leadModal ? `${leadModal.name} · ${leadModal.company || '个人'} · ${leadModal.phone || leadModal.email || ''}` : ''}
        size="lg"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setLeadModal(null)} disabled={saving}>取消</button>
            <button type="button" className="btn btn-primary" onClick={saveLead} disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Edit3 size={15} />} 保存跟进
            </button>
          </div>
        }
      >
        {leadModal && (
          <>
            <div className="lead-detail-box">
              <div>
                <span>意向服务</span>
                <b>{leadModal.service_title || '未选择'}</b>
              </div>
              <div>
                <span>预算 / 时间</span>
                <b>{leadModal.budget || '待沟通'} · {leadModal.timeline || '待沟通'}</b>
              </div>
              <div>
                <span>期望沟通时间</span>
                <b>{leadModal.preferred_time || '未填写'}</b>
              </div>
              <div>
                <span>提交时间</span>
                <b>{formatDate(leadModal.created_at)} {formatDateTime(leadModal.created_at).slice(-8)}</b>
              </div>
            </div>
            <div className="lead-message-box">{leadModal.message}</div>
            <div className="form-grid">
              <Field label="跟进状态">
                <select className="input" value={leadForm.status} onChange={(e) => setLeadForm((f) => ({ ...f, status: e.target.value }))}>
                  {Object.entries(LEAD_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </Field>
              <Field label="下次跟进提醒（仅备注）">
                <input className="input" value={leadForm.notes} onChange={(e) => setLeadForm((f) => ({ ...f, notes: e.target.value }))} maxLength={2000} placeholder="记录沟通结果与下一步计划…" />
              </Field>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
