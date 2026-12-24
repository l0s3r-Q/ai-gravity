import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RotateCcw, XCircle } from 'lucide-react';
import {
  AdminEmpty,
  AdminHeader,
  AdminPager,
  AdminSearch,
  ExportButton,
  Panel,
  StatusBadge,
} from '../../components/admin/AdminUI.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatDateTime, formatMoney, orderStatusLabel } from '../../lib/format.js';

const TYPE_LABEL = { membership: '会员订阅', event: '活动票务' };

export default function AdminOrders() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, has_more: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQDebounced(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '15');
    if (qDebounced) params.set('q', qDebounced);
    if (status) params.set('status', status);
    if (type) params.set('type', type);
    try {
      const res = await api.get(`/admin/orders?${params.toString()}`);
      setData(res);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, qDebounced, status, type, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (order, action) => {
    const text =
      action === 'cancel'
        ? `确定取消待支付订单 ${order.order_no} 吗？`
        : `确定将订单 ${order.order_no} 标记为已退款吗？\n\n注意：活动票会同步取消；会员订单仅标记退款，会员有效期需手动调整。真实微信退款需在商户平台或调用退款 API 完成。`;
    if (!window.confirm(text)) return;
    try {
      const res = await api.patch(`/admin/orders/${order.id}`, { action });
      toast.success(action === 'cancel' ? '订单已取消' : res.note || '已标记退款');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const statusTone = (s) => (s === 'paid' ? 'success' : s === 'pending' ? 'warn' : s === 'refunded' ? 'blue' : 'muted');

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="ORDERS"
        title="订单与支付"
        desc="统一查看会员订阅与活动票务订单。演示支付可直接完成支付；真实微信支付回调会自动更新订单状态。"
        actions={<ExportButton path="/admin/export/orders" label="导出订单 CSV" fallbackName="orders.csv" />}
      />

      <Panel padded={false}>
        <div className="admin-toolbar">
          <AdminSearch
            value={q}
            onChange={setQ}
            placeholder="搜索订单号、标题、用户姓名或邮箱…"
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
              <option value="">全部状态</option>
              <option value="pending">待支付</option>
              <option value="paid">已支付</option>
              <option value="cancelled">已取消</option>
              <option value="refunded">已退款</option>
            </select>
            <select
              className="input admin-select"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部类型</option>
              <option value="membership">会员订阅</option>
              <option value="event">活动票务</option>
            </select>
            <span className="admin-count-tag">共 {data.total} 笔</span>
          </div>
        </div>

        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>订单信息</th>
                <th>用户</th>
                <th>金额</th>
                <th>状态</th>
                <th>支付渠道</th>
                <th>时间</th>
                <th className="th-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="admin-empty-cell">
                    <Loader2 size={18} className="spin" /> 加载中…
                  </td>
                </tr>
              )}
              {!loading &&
                data.items.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <b className="admin-cell-main">{o.title}</b>
                      <span className="admin-cell-sub">{o.order_no}</span>
                      <span className="admin-cell-sub">
                        {TYPE_LABEL[o.type] || o.type}
                        {o.ref_id ? ` · #${o.ref_id}` : ''}
                      </span>
                    </td>
                    <td>
                      <b className="admin-cell-main">{o.user_name}</b>
                      <span className="admin-cell-sub">{o.user_email || '—'}</span>
                      <span className="admin-cell-sub">{o.member_no}</span>
                    </td>
                    <td>
                      <b>{formatMoney(o.amount_cents)}</b>
                      {o.discount_cents > 0 && (
                        <span className="admin-cell-sub">
                          <s>{formatMoney(o.original_amount_cents)}</s> · 优惠 {formatMoney(o.discount_cents)}
                          {o.promo_code ? ` (${o.promo_code})` : ''}
                        </span>
                      )}
                    </td>
                    <td>
                      <StatusBadge tone={statusTone(o.status)}>{orderStatusLabel(o.status)}</StatusBadge>
                      {o.transaction_id && <span className="admin-cell-sub admin-mono">{o.transaction_id.slice(0, 22)}</span>}
                    </td>
                    <td>
                      <span className="admin-cell-sub">{o.pay_channel === 'wechat' ? '微信支付' : '演示支付'}</span>
                    </td>
                    <td>
                      <span className="admin-cell-sub">创建 {formatDateTime(o.created_at)}</span>
                      {o.paid_at && <span className="admin-cell-sub">支付 {formatDateTime(o.paid_at)}</span>}
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        {o.status === 'pending' && (
                          <button type="button" className="admin-op-btn danger" onClick={() => act(o, 'cancel')}>
                            <XCircle size={14} /> 取消
                          </button>
                        )}
                        {o.status === 'paid' && (
                          <button type="button" className="admin-op-btn" onClick={() => act(o, 'refund')}>
                            <RotateCcw size={14} /> 标记退款
                          </button>
                        )}
                        {(o.status === 'cancelled' || o.status === 'refunded') && <span className="muted">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && data.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="admin-empty-cell">
                    <AdminEmpty>没有找到符合条件的订单</AdminEmpty>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <AdminPager page={page} hasMore={data.has_more} total={data.total} onPage={setPage} loading={loading} />
      </Panel>
    </div>
  );
}
