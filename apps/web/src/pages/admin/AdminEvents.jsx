import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  QrCode,
  Trash2,
  Users,
} from 'lucide-react';
import CoverArt from '../../components/CoverArt.jsx';
import Avatar from '../../components/Avatar.jsx';
import Modal from '../../components/Modal.jsx';
import {
  AdminEmpty,
  AdminHeader,
  ExportButton,
  Field,
  Panel,
  StatusBadge,
  isoToLocalInput,
  localInputToIso,
  toCents,
  yuan,
  pad,
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDateTime, formatMoney, formatTime, ticketStatusLabel } from '../../lib/format.js';

function dateToLocalInput(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function agendaToText(agenda = []) {
  return agenda.map((a) => [a.time || '', a.title || '', a.speaker || ''].join('|')).join('\n');
}

function parseAgenda(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const p = line.split('|').map((s) => s.trim());
      if (p.length === 1) return { time: '', title: p[0], speaker: '' };
      return { time: p[0] || '', title: p[1] || '', speaker: p[2] || '' };
    })
    .filter((item) => item.title || item.time);
}

function speakersToText(speakers = []) {
  return speakers.map((s) => [s.name || '', s.role || '', s.bio || ''].join('|')).join('\n');
}

function parseSpeakers(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const p = line.split('|').map((s) => s.trim());
      return { name: p[0] || '', role: p[1] || '', bio: p[2] || '', avatar: '' };
    })
    .filter((s) => s.name);
}

const EVENT_STATUS = {
  draft: { label: '草稿', tone: 'muted' },
  published: { label: '已发布', tone: 'success' },
  ended: { label: '已结束', tone: 'default' },
  cancelled: { label: '已取消', tone: 'danger' },
};

const TICKET_TYPE = { free: '免费票', member: '会员票', standard: '标准票' };

export default function AdminEvents() {
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const [regEvent, setRegEvent] = useState(null);
  const [regs, setRegs] = useState([]);
  const [regLoading, setRegLoading] = useState(false);
  const [checkinCode, setCheckinCode] = useState('');
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinResult, setCheckinResult] = useState(null);
  const [manualId, setManualId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/admin/events');
      setEvents(data.events || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const emptyForm = () => {
    const start = new Date(Date.now() + 14 * 86400000);
    start.setHours(19, 0, 0, 0);
    const end = new Date(start.getTime() + 2.5 * 3600000);
    return {
      title: '',
      title_en: '',
      category: 'Meetup',
      city: '深圳',
      venue: '',
      address: '',
      cover_style: 'aurora',
      start_at: dateToLocalInput(start),
      end_at: dateToLocalInput(end),
      capacity: '40',
      price: '0',
      member_price: '0',
      summary: '',
      description: '',
      agendaText: '',
      speakersText: '',
      status: 'draft',
    };
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEdit = (event) => {
    setEditingId(event.id);
    setForm({
      title: event.title || '',
      title_en: event.title_en || '',
      category: event.category || 'Meetup',
      city: event.city || '',
      venue: event.venue || '',
      address: event.address || '',
      cover_style: event.cover_style || 'aurora',
      start_at: isoToLocalInput(event.start_at),
      end_at: isoToLocalInput(event.end_at),
      capacity: String(event.capacity || 0),
      price: yuan(event.price_cents),
      member_price: yuan(event.member_price_cents),
      summary: event.summary || '',
      description: event.description || '',
      agendaText: agendaToText(event.agenda || []),
      speakersText: speakersToText(event.speakers || []),
      status: event.status || 'draft',
    });
    setFormOpen(true);
  };

  const updateForm = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const saveEvent = async () => {
    if (!form.title.trim()) return toast.error('请填写活动标题');
    if (!form.start_at || !form.end_at) return toast.error('请填写开始与结束时间');
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        title_en: form.title_en.trim(),
        category: form.category.trim() || 'Meetup',
        city: form.city.trim(),
        venue: form.venue.trim(),
        address: form.address.trim(),
        cover_style: form.cover_style,
        start_at: localInputToIso(form.start_at),
        end_at: localInputToIso(form.end_at),
        capacity: Number(form.capacity) || 1,
        price_cents: toCents(form.price),
        member_price_cents: toCents(form.member_price),
        summary: form.summary.trim(),
        description: form.description.trim(),
        agenda: parseAgenda(form.agendaText),
        speakers: parseSpeakers(form.speakersText),
        status: form.status,
      };
      if (editingId) await api.patch(`/admin/events/${editingId}`, payload);
      else await api.post('/admin/events', payload);
      toast.success(editingId ? '活动已更新' : '活动已创建');
      setFormOpen(false);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeEvent = async (event) => {
    if (!window.confirm(`确定删除活动「${event.title}」吗？如已有报名会被系统阻止，建议改为「已取消」。`)) return;
    try {
      await api.del(`/admin/events/${event.id}`);
      toast.success('活动已删除');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const loadRegs = useCallback(async (eventId) => {
    setRegLoading(true);
    try {
      const data = await api.get(`/admin/events/${eventId}/registrations`);
      setRegs(data.registrations || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRegLoading(false);
    }
  }, [toast]);

  const openRegs = (event) => {
    setRegEvent(event);
    setRegs([]);
    setCheckinCode('');
    setCheckinResult(null);
    setManualId(null);
    loadRegs(event.id);
  };

  const handleCheckinResult = (data, eventId) => {
    if (data.already_checked_in) {
      toast.info('这张票已经签到过了');
    } else {
      toast.success(`核销成功${data.points_awarded ? `，用户获得 ${data.points_awarded} 积分` : ''}`);
    }
    setCheckinResult(data);
    setCheckinCode('');
    loadRegs(eventId);
    load();
  };

  const submitCheckin = async () => {
    if (!checkinCode.trim()) return toast.error('请输入或扫描票券二维码内容');
    setCheckinLoading(true);
    try {
      const data = await api.post(`/admin/events/${regEvent.id}/checkin`, { qr_payload: checkinCode.trim() });
      handleCheckinResult(data, regEvent.id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setCheckinLoading(false);
    }
  };

  const manualCheckin = async (reg) => {
    setManualId(reg.id);
    try {
      const data = await api.post(`/admin/events/${regEvent.id}/checkin`, { registration_id: reg.id });
      handleCheckinResult(data, regEvent.id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setManualId(null);
    }
  };

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="EVENTS"
        title="活动管理"
        desc="发布线下活动、设置价格与席位、查看报名名单，并在现场通过二维码或手动核销签到。"
        actions={
          <>
            <ExportButton path="/admin/export/registrations" label="导出报名" fallbackName="registrations.csv" />
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              <Plus size={15} /> 新建活动
            </button>
          </>
        }
      />

      <Panel padded={false}>
        <div className="table-wrap">
          <table className="admin-table admin-table-events">
            <thead>
              <tr>
                <th>活动</th>
                <th>时间</th>
                <th>票价</th>
                <th>报名</th>
                <th>状态</th>
                <th className="th-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>
              )}
              {!loading &&
                events.map((e) => {
                  const st = EVENT_STATUS[e.status] || { label: e.status, tone: 'default' };
                  const fill = e.capacity ? Math.min(100, Math.round((e.registered_count / e.capacity) * 100)) : 0;
                  return (
                    <tr key={e.id}>
                      <td>
                        <div className="admin-event-cell">
                          <CoverArt style={e.cover_style} className="admin-event-thumb">
                            <span className="admin-event-thumb-date">{new Date(e.start_at).getDate()}</span>
                          </CoverArt>
                          <div>
                            <b className="admin-cell-main">{e.title}</b>
                            <span className="admin-cell-sub">
                              {e.category} · {e.city}
                              {e.venue ? ` · ${e.venue}` : ''}
                            </span>
                            <span className="admin-cell-sub">{e.title_en || '—'}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <b className="admin-cell-main">{formatDateTime(e.start_at).slice(5, 16)}</b>
                        <span className="admin-cell-sub">至 {formatTime(e.end_at)}</span>
                      </td>
                      <td>
                        <b className="admin-cell-main">{e.price_cents === 0 ? '免费' : formatMoney(e.price_cents)}</b>
                        <span className="admin-cell-sub">
                          {e.member_price_cents > 0 && e.member_price_cents < e.price_cents ? `会员 ${formatMoney(e.member_price_cents)}` : '无会员价'}
                        </span>
                      </td>
                      <td>
                        <b className="admin-cell-main">{e.registered_count}/{e.capacity}</b>
                        <span className="admin-cell-sub">签到 {e.checked_in_count} 人</span>
                        <div className="admin-mini-progress">
                          <span style={{ width: `${fill}%` }} />
                        </div>
                      </td>
                      <td>
                        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button type="button" className="admin-op-btn" onClick={() => openEdit(e)}>
                            <Edit3 size={14} /> 编辑
                          </button>
                          <button type="button" className="admin-op-btn" onClick={() => openRegs(e)}>
                            <QrCode size={14} /> 报名 / 签到
                          </button>
                          <button type="button" className="admin-op-btn danger" onClick={() => removeEvent(e)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              {!loading && events.length === 0 && (
                <tr><td colSpan={6} className="admin-empty-cell"><AdminEmpty>还没有活动，点击「新建活动」开始发布。</AdminEmpty></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* event create/edit modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingId ? '编辑活动' : '新建活动'}
        subtitle="价格单位为人民币元；同时填写标准价与会员价，会员价需低于标准价才生效。"
        size="xl"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)} disabled={saving}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={saveEvent} disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <CalendarDays size={16} />}
              {saving ? '正在保存…' : editingId ? '保存修改' : '创建活动'}
            </button>
          </div>
        }
      >
        {form && (
          <div className="event-form">
            <div className="form-grid">
              <Field label="活动标题 *">
                <input className="input" value={form.title} onChange={(e) => updateForm('title', e.target.value)} maxLength={120} />
              </Field>
              <Field label="英文标题">
                <input className="input" value={form.title_en} onChange={(e) => updateForm('title_en', e.target.value)} maxLength={160} />
              </Field>
              <Field label="活动类型">
                <input className="input" list="event-cat-options" value={form.category} onChange={(e) => updateForm('category', e.target.value)} maxLength={30} />
                <datalist id="event-cat-options">
                  {['Meetup', 'Workshop', 'Summit', 'Demo Day', 'Brunch'].map((c) => <option key={c} value={c} />)}
                </datalist>
              </Field>
              <Field label="状态">
                <select className="input" value={form.status} onChange={(e) => updateForm('status', e.target.value)}>
                  <option value="draft">草稿（不对外展示）</option>
                  <option value="published">已发布（开放报名）</option>
                  <option value="ended">已结束</option>
                  <option value="cancelled">已取消</option>
                </select>
              </Field>
              <Field label="开始时间 *">
                <input className="input" type="datetime-local" value={form.start_at} onChange={(e) => updateForm('start_at', e.target.value)} />
              </Field>
              <Field label="结束时间 *">
                <input className="input" type="datetime-local" value={form.end_at} onChange={(e) => updateForm('end_at', e.target.value)} />
              </Field>
              <Field label="城市">
                <input className="input" value={form.city} onChange={(e) => updateForm('city', e.target.value)} maxLength={40} />
              </Field>
              <Field label="场地名称">
                <input className="input" value={form.venue} onChange={(e) => updateForm('venue', e.target.value)} maxLength={100} />
              </Field>
              <Field label="详细地址" className="field-span-2">
                <input className="input" value={form.address} onChange={(e) => updateForm('address', e.target.value)} maxLength={200} />
              </Field>
              <Field label="封面风格">
                <select className="input" value={form.cover_style} onChange={(e) => updateForm('cover_style', e.target.value)}>
                  <option value="aurora">Aurora · 极光</option>
                  <option value="lime">Lime · 荧光绿</option>
                  <option value="coral">Coral · 珊瑚橙</option>
                  <option value="blue">Blue · 电光蓝</option>
                  <option value="ink">Ink · 深空黑</option>
                </select>
              </Field>
              <Field label="席位上限">
                <input className="input" type="number" min="1" value={form.capacity} onChange={(e) => updateForm('capacity', e.target.value)} />
              </Field>
              <Field label="标准票价（元）" hint="填 0 表示免费活动">
                <input className="input" type="number" min="0" step="0.01" value={form.price} onChange={(e) => updateForm('price', e.target.value)} />
              </Field>
              <Field label="Pro / Founder 会员价（元）" hint="低于标准价时生效；免费活动填 0">
                <input className="input" type="number" min="0" step="0.01" value={form.member_price} onChange={(e) => updateForm('member_price', e.target.value)} />
              </Field>
            </div>
            <Field label="活动摘要">
              <textarea className="textarea" rows={2} maxLength={400} value={form.summary} onChange={(e) => updateForm('summary', e.target.value)} />
            </Field>
            <Field label="活动详情" hint="支持段落换行，空行分段。">
              <textarea className="textarea" rows={5} maxLength={8000} value={form.description} onChange={(e) => updateForm('description', e.target.value)} />
            </Field>
            <div className="form-grid">
              <Field label="活动议程" hint="每行一条：时间|标题|嘉宾（嘉宾可省略）">
                <textarea className="textarea mono-input" rows={5} value={form.agendaText} onChange={(e) => updateForm('agendaText', e.target.value)} placeholder={'19:00|签到与自由交流|\n19:30|主题分享|嘉宾姓名'} />
              </Field>
              <Field label="分享嘉宾" hint="每行一位：姓名|头衔/公司|简介（简介可省略）">
                <textarea className="textarea mono-input" rows={5} value={form.speakersText} onChange={(e) => updateForm('speakersText', e.target.value)} placeholder={'林知远|Orbit Labs 创始人|跨境选品 Agent 创业者'} />
              </Field>
            </div>
          </div>
        )}
      </Modal>

      {/* registrations & check-in modal */}
      <Modal
        open={Boolean(regEvent)}
        onClose={() => setRegEvent(null)}
        title={regEvent ? `报名与签到 · ${regEvent.title}` : ''}
        subtitle={regEvent ? `${formatDateTime(regEvent.start_at)} · ${regEvent.registered_count}/${regEvent.capacity} 人已报名 · 已签到 ${regEvent.checked_in_count} 人` : ''}
        size="xl"
      >
        <div className="checkin-panel">
          <div className="checkin-input-row">
            <div className="checkin-icon">
              <QrCode size={20} />
            </div>
            <div className="checkin-input-wrap">
              <span>扫码 / 输入票券二维码内容核销</span>
              <div className="checkin-input-line">
                <input
                  className="input"
                  placeholder="AGRAVITY:TICKET:xxxxx 或直接粘贴 qr_token"
                  value={checkinCode}
                  onChange={(e) => setCheckinCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitCheckin();
                  }}
                />
                <button type="button" className="btn btn-primary" onClick={submitCheckin} disabled={checkinLoading}>
                  {checkinLoading ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />} 核销签到
                </button>
              </div>
              <small>小程序管理端调用同一接口 <code>POST /api/admin/events/:id/checkin</code>，可配合扫码能力直接核销。</small>
            </div>
          </div>

          {checkinResult && (
            <div className={`checkin-result ${checkinResult.already_checked_in ? 'warn' : 'ok'}`}>
              <CheckCircle2 size={20} />
              <div>
                <b>
                  {checkinResult.already_checked_in ? '已经签到过' : '核销成功'} · {checkinResult.registration?.user_name || '用户'}
                </b>
                <span>
                  票号 {checkinResult.registration?.ticket_no} · {ticketStatusLabel(checkinResult.registration?.status)}
                  {checkinResult.points_awarded ? ` · 获得 ${checkinResult.points_awarded} 积分` : ''}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="table-wrap checkin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>报名人</th>
                <th>票号</th>
                <th>票种 / 实付</th>
                <th>状态</th>
                <th>报名时间</th>
                <th>签到时间</th>
                <th className="th-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {regLoading && (
                <tr><td colSpan={7} className="admin-empty-cell"><Loader2 size={18} className="spin" /> 加载中…</td></tr>
              )}
              {!regLoading &&
                regs.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="admin-user-cell">
                        <Avatar user={{ name: r.user_name, avatar: r.avatar }} size={34} />
                        <div>
                          <b className="admin-cell-main">{r.user_name}</b>
                          <span className="admin-cell-sub">{r.member_no} · {r.phone || r.email || '—'}</span>
                        </div>
                      </div>
                    </td>
                    <td><code className="admin-mono">{r.ticket_no}</code></td>
                    <td>
                      <span className="admin-cell-main">{TICKET_TYPE[r.ticket_type] || r.ticket_type}</span>
                      <span className="admin-cell-sub">{r.price_cents > 0 ? formatMoney(r.price_cents) : '免费'}</span>
                    </td>
                    <td>
                      <StatusBadge tone={r.status === 'checked_in' ? 'success' : r.status === 'cancelled' ? 'danger' : 'warn'}>
                        {ticketStatusLabel(r.status)}
                      </StatusBadge>
                    </td>
                    <td><span className="admin-cell-sub">{formatDateTime(r.created_at)}</span></td>
                    <td><span className="admin-cell-sub">{r.checked_in_at ? formatDateTime(r.checked_in_at) : '—'}</span></td>
                    <td>
                      {r.status === 'registered' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => manualCheckin(r)} disabled={manualId === r.id}>
                          {manualId === r.id ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />} 手动签到
                        </button>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              {!regLoading && regs.length === 0 && (
                <tr><td colSpan={7} className="admin-empty-cell"><AdminEmpty>还没有人报名这场活动</AdminEmpty></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
