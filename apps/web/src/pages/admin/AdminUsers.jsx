import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Crown,
  Loader2,
  Shield,
  ShieldOff,
  Sparkles,
  Wallet,
} from 'lucide-react';
import Avatar from '../../components/Avatar.jsx';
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
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDate, formatMoney, formatNumber } from '../../lib/format.js';

export default function AdminUsers() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [paidOnly, setPaidOnly] = useState(searchParams.get('paid') === '1');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, has_more: false, counts: {} });
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);

  const [pointsTarget, setPointsTarget] = useState(null);
  const [pointsForm, setPointsForm] = useState({ amount: '', description: '' });
  const [pointsSaving, setPointsSaving] = useState(false);

  const [grantTarget, setGrantTarget] = useState(null);
  const [grantForm, setGrantForm] = useState({ plan_id: '', duration_days: '' });
  const [grantSaving, setGrantSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQDebounced(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    api
      .get('/admin/plans')
      .then((res) => setPlans((res.plans || []).filter((p) => Number(p.level) > 0)))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '15');
    if (qDebounced) params.set('q', qDebounced);
    if (status) params.set('status', status);
    if (paidOnly) params.set('paid', '1');
    try {
      const res = await api.get(`/admin/users?${params.toString()}`);
      setData(res);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, qDebounced, status, paidOnly, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (u) => {
    const next = u.status === 'active' ? 'banned' : 'active';
    if (!window.confirm(`确定${next === 'banned' ? '停用' : '恢复'}用户「${u.name}」吗？`)) return;
    try {
      await api.patch(`/admin/users/${u.id}`, { status: next });
      toast.success(next === 'banned' ? '用户已停用' : '用户已恢复');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const changeRole = async (u) => {
    const next = u.role === 'admin' ? 'user' : 'admin';
    if (!window.confirm(`确定将「${u.name}」${next === 'admin' ? '设为管理员' : '移除管理员权限'}吗？`)) return;
    try {
      await api.patch(`/admin/users/${u.id}`, { role: next });
      toast.success('角色已更新');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const openPoints = (u) => {
    setPointsTarget(u);
    setPointsForm({ amount: '', description: '' });
  };

  const submitPoints = async () => {
    const amount = Number(pointsForm.amount);
    if (!Number.isInteger(amount) || amount === 0) {
      toast.error('请输入非 0 的整数积分（正数增加，负数扣减）');
      return;
    }
    setPointsSaving(true);
    try {
      const res = await api.post(`/admin/users/${pointsTarget.id}/points`, {
        amount,
        description: pointsForm.description.trim() || '管理员调整',
      });
      toast.success(`积分已调整，当前余额 ${res.balance}`);
      setPointsTarget(null);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setPointsSaving(false);
    }
  };

  const openGrant = (u) => {
    const first = plans[0];
    setGrantTarget(u);
    setGrantForm({ plan_id: first ? String(first.id) : '', duration_days: first ? String(first.duration_days) : '' });
  };

  const submitGrant = async () => {
    if (!grantForm.plan_id) {
      toast.error('请选择会员方案');
      return;
    }
    setGrantSaving(true);
    try {
      await api.post(`/admin/users/${grantTarget.id}/membership`, {
        plan_id: Number(grantForm.plan_id),
        duration_days: grantForm.duration_days ? Number(grantForm.duration_days) : undefined,
      });
      toast.success('会员权益已授予');
      setGrantTarget(null);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setGrantSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="USERS"
        title="用户管理"
        desc="查看注册成员、会员等级、积分与消费情况，支持授予会员、调整积分与账号状态管理。"
        actions={<ExportButton path="/admin/export/users" label="导出用户 CSV" fallbackName="users.csv" />}
      />

      <Panel padded={false}>
        <div className="admin-toolbar">
          <AdminSearch
            value={q}
            onChange={(v) => {
              setQ(v);
            }}
            placeholder="搜索姓名、邮箱、手机、公司、会员编号…"
            onEnter={() => setQDebounced(q.trim())}
          />
          <div className="admin-filter-group">
            <select
              className="input admin-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部状态（{data.counts?.total ?? 0}）</option>
              <option value="active">正常（{data.counts?.active ?? 0}）</option>
              <option value="banned">已停用（{data.counts?.banned ?? 0}）</option>
            </select>
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={paidOnly}
                onChange={(e) => {
                  setPaidOnly(e.target.checked);
                  setPage(1);
                }}
              />
              仅付费会员
            </label>
            <span className="admin-count-tag">共 {data.total} 人</span>
          </div>
        </div>

        <div className="table-wrap">
          <table className="admin-table admin-table-users">
            <thead>
              <tr>
                <th>用户</th>
                <th>会员等级</th>
                <th>身份 / 需求</th>
                <th>积分 / Token</th>
                <th>消费</th>
                <th>状态</th>
                <th>注册时间</th>
                <th className="th-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="admin-empty-cell">
                    <Loader2 size={18} className="spin" /> 加载中…
                  </td>
                </tr>
              )}
              {!loading &&
                data.items.map((u) => {
                  const membership = u.membership;
                  const isPaid = membership?.is_paid;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-user-cell">
                          <Avatar user={u} size={40} />
                          <div>
                            <b className="admin-cell-main">
                              {u.name}
                              {u.role === 'admin' && (
                                <span className="admin-role-tag">
                                  <Shield size={11} /> ADMIN
                                </span>
                              )}
                            </b>
                            <span className="admin-cell-sub">{u.email || u.phone || '—'}</span>
                            <span className="admin-cell-sub">{u.member_no}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {isPaid ? (
                          <>
                            <span className="admin-tier" style={{ '--tier': membership.plan?.accent || '#C9FF3D' }}>
                              <Sparkles size={11} /> {membership.plan?.name}
                            </span>
                            <span className="admin-cell-sub">
                              至 {formatDate(membership.membership?.expires_at)}
                            </span>
                          </>
                        ) : (
                          <StatusBadge tone="muted">探索会员</StatusBadge>
                        )}
                      </td>
                      <td>
                        <div className="admin-tags-cell">
                          {(u.identity_tags || []).slice(0, 2).map((tag) => (
                            <span key={tag} className="tag tag-identity">
                              {tag}
                            </span>
                          ))}
                          {(u.need_tags || []).slice(0, 1).map((tag) => (
                            <span key={tag} className="tag tag-need">
                              {tag}
                            </span>
                          ))}
                          {!u.identity_tags?.length && !u.need_tags?.length && <span className="muted">—</span>}
                        </div>
                      </td>
                      <td>
                        <b>{formatNumber(u.points)}</b>
                        <span className="admin-cell-sub">Tokens {formatNumber(u.ai_tokens)}</span>
                      </td>
                      <td>
                        <b>{formatMoney(u.spent_cents)}</b>
                        <span className="admin-cell-sub">{u.orders_count} 笔付费订单</span>
                      </td>
                      <td>
                        <StatusBadge tone={u.status === 'active' ? 'success' : 'danger'}>
                          {u.status === 'active' ? '正常' : '已停用'}
                        </StatusBadge>
                      </td>
                      <td>
                        <span className="admin-cell-sub">{formatDate(u.created_at)}</span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button type="button" className="admin-op-btn" onClick={() => openPoints(u)} title="调整积分">
                            <Wallet size={14} /> 积分
                          </button>
                          <button type="button" className="admin-op-btn" onClick={() => openGrant(u)} title="授予会员">
                            <Crown size={14} /> 会员
                          </button>
                          <button type="button" className="admin-op-btn" onClick={() => changeStatus(u)} title={u.status === 'active' ? '停用账号' : '恢复账号'}>
                            {u.status === 'active' ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                          </button>
                          <button type="button" className="admin-op-btn" onClick={() => changeRole(u)} title={u.role === 'admin' ? '移除管理员' : '设为管理员'}>
                            {u.role === 'admin' ? <ShieldOff size={14} /> : <Shield size={14} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              {!loading && data.items.length === 0 && (
                <tr>
                  <td colSpan={8} className="admin-empty-cell">
                    <AdminEmpty>没有找到符合条件的用户</AdminEmpty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <AdminPager page={page} hasMore={data.has_more} total={data.total} onPage={setPage} loading={loading} />
      </Panel>

      <Modal
        open={Boolean(pointsTarget)}
        onClose={() => !pointsSaving && setPointsTarget(null)}
        title="调整用户积分"
        subtitle={pointsTarget ? `${pointsTarget.name} · 当前积分 ${pointsTarget.points}` : ''}
        size="sm"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPointsTarget(null)} disabled={pointsSaving}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={submitPoints} disabled={pointsSaving}>
              {pointsSaving ? <Loader2 size={15} className="spin" /> : <Wallet size={15} />} 确认调整
            </button>
          </div>
        }
      >
        <Field label="积分变动（正数增加，负数扣减）" hint="例：输入 50 增加 50 积分；输入 -20 扣减 20 积分。">
          <input
            className="input"
            type="number"
            value={pointsForm.amount}
            onChange={(e) => setPointsForm((f) => ({ ...f, amount: e.target.value }))}
            placeholder="例如 50 或 -20"
          />
        </Field>
        <Field label="调整说明">
          <input
            className="input"
            value={pointsForm.description}
            onChange={(e) => setPointsForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="例如：活动奖励 / 违规扣减"
            maxLength={100}
          />
        </Field>
      </Modal>

      <Modal
        open={Boolean(grantTarget)}
        onClose={() => !grantSaving && setGrantTarget(null)}
        title="授予会员权益"
        subtitle={grantTarget ? `为 ${grantTarget.name} 手动开通或续期会员` : ''}
        size="sm"
        footer={
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setGrantTarget(null)} disabled={grantSaving}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={submitGrant} disabled={grantSaving}>
              {grantSaving ? <Loader2 size={15} className="spin" /> : <Crown size={15} />} 确认授予
            </button>
          </div>
        }
      >
        <Field label="会员方案">
          <select
            className="input"
            value={grantForm.plan_id}
            onChange={(e) => {
              const plan = plans.find((p) => String(p.id) === e.target.value);
              setGrantForm({ plan_id: e.target.value, duration_days: plan ? String(plan.duration_days) : '' });
            }}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}（{formatMoney(p.price_cents)} / {p.duration_days} 天）
              </option>
            ))}
          </select>
        </Field>
        <Field label="授予天数" hint="同一方案会顺延当前有效期；不同方案会替换当前有效会员身份。">
          <input
            className="input"
            type="number"
            min="1"
            value={grantForm.duration_days}
            onChange={(e) => setGrantForm((f) => ({ ...f, duration_days: e.target.value }))}
          />
        </Field>
      </Modal>
    </div>
  );
}
