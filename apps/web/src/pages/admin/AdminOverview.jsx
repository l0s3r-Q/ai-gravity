import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Crown,
  FileText,
  Gift,
  Loader2,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { AdminHeader, ExportButton, Panel, StatusBadge } from '../../components/admin/AdminUI.jsx';
import Avatar from '../../components/Avatar.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { formatCompact, formatDateTime, formatMoney, formatNumber, orderStatusLabel } from '../../lib/format.js';

function StatCard({ icon: Icon, label, value, sub, tone = 'default' }) {
  return (
    <div className={`admin-stat-card ${tone !== 'default' ? `tone-${tone}` : ''}`}>
      <div className="admin-stat-top">
        <span className="admin-stat-icon">
          <Icon size={19} />
        </span>
        <span className="admin-stat-label">{label}</span>
      </div>
      <div className="admin-stat-value">{value}</div>
      <div className="admin-stat-sub">{sub}</div>
    </div>
  );
}

function TrendChart({ series }) {
  const maxReg = Math.max(1, ...series.map((s) => s.registrations));
  const maxRev = Math.max(1, ...series.map((s) => s.revenue_cents));
  return (
    <div className="trend-chart">
      <div className="trend-legend">
        <span>
          <i className="legend-dot reg" /> 新增注册
        </span>
        <span>
          <i className="legend-dot rev" /> 收入（元）
        </span>
      </div>
      <div className="trend-bars">
        {series.map((d, i) => (
          <div key={d.date} className="trend-col">
            <div className="trend-bar-group">
              <span
                className="trend-bar reg"
                style={{ height: `${Math.max(3, (d.registrations / maxReg) * 100)}%` }}
                title={`${d.date} 新增注册 ${d.registrations} 人`}
              />
              <span
                className="trend-bar rev"
                style={{ height: `${Math.max(3, (d.revenue_cents / maxRev) * 100)}%` }}
                title={`${d.date} 收入 ${formatMoney(d.revenue_cents)}`}
              />
            </div>
            <span className="trend-label">{i % 2 === 0 ? d.label : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function shortDateTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function AdminOverview() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api
      .get('/admin/stats')
      .then((data) => alive && setStats(data))
      .catch((e) => alive && toast.error(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading || !stats) {
    return (
      <div className="page-loader">
        <Loader2 size={24} className="spin" />
        <span>正在加载运营数据…</span>
      </div>
    );
  }

  const o = stats.overview;
  const totalPaid = stats.plan_distribution.reduce((sum, p) => sum + p.count, 0) || 1;
  const maxTag = Math.max(1, ...stats.top_tags.map((t) => t.count));

  return (
    <div className="admin-page">
      <AdminHeader
        kicker="OVERVIEW"
        title="数据概览"
        desc="用户增长、会员付费、活动与内容运营的核心指标，数据实时来自 SQLite。"
        actions={
          <>
            <ExportButton path="/admin/export/users" label="导出用户" fallbackName="users.csv" />
            <ExportButton path="/admin/export/orders" label="导出订单" fallbackName="orders.csv" />
            <Link to="/admin/events" className="btn btn-primary btn-sm">
              <CalendarDays size={15} /> 活动管理
            </Link>
          </>
        }
      />

      <div className="admin-stat-grid">
        <StatCard
          icon={Users}
          label="总用户"
          value={formatNumber(o.total_users)}
          sub={`近 7 天 +${o.new_users_7d} · 近 30 天 +${o.new_users_30d} · 7 日活跃 ${o.active_users_7d}`}
        />
        <StatCard
          icon={Crown}
          label="付费会员"
          value={formatNumber(o.paid_members)}
          sub={`付费转化率 ${(o.conversion_rate * 100).toFixed(1)}% · 有效付费身份`}
          tone="lime"
        />
        <StatCard
          icon={Wallet}
          label="累计收入"
          value={formatMoney(o.revenue_total_cents)}
          sub={`近 30 天 ${formatMoney(o.revenue_30d_cents)} · 已支付 ${o.paid_orders} 单 · 客单价 ${formatMoney(o.avg_order_cents)}`}
        />
        <StatCard
          icon={CalendarDays}
          label="活动报名"
          value={formatNumber(o.registrations)}
          sub={`已签到 ${o.checkins} 人（${(o.checkin_rate * 100).toFixed(1)}%）· 即将开始 ${o.upcoming_events} 场`}
        />
        <StatCard
          icon={FileText}
          label="待审核内容"
          value={formatNumber(o.pending_posts)}
          sub={`已发布 ${o.published_posts} 条动态 · 待处理 ${o.pending_orders} 笔待支付订单`}
          tone={o.pending_posts > 0 ? 'warn' : 'default'}
        />
        <StatCard
          icon={MessageSquare}
          label="新咨询需求"
          value={formatNumber(o.new_leads)}
          sub={`累计 ${o.total_leads} 条商业合作咨询`}
          tone={o.new_leads > 0 ? 'blue' : 'default'}
        />
        <StatCard
          icon={Sparkles}
          label="积分发放"
          value={formatNumber(o.points_issued)}
          sub={`已核销 ${formatNumber(o.points_redeemed)} 积分`}
        />
        <StatCard
          icon={Zap}
          label="AI Tokens 持有量"
          value={formatCompact(o.tokens_issued)}
          sub="用户账户内 Token 余额总和"
        />
      </div>

      <div className="admin-grid-2">
        <Panel
          title="近 14 天增长趋势"
          desc="注册用户与已支付订单收入"
          actions={
            <span className="admin-panel-note">
              <TrendingUp size={14} /> 实时数据
            </span>
          }
        >
          <TrendChart series={stats.series} />
        </Panel>

        <Panel title="会员方案分布" desc="当前有效的付费会员方案">
          {stats.plan_distribution.length === 0 ? (
            <div className="admin-empty">暂无付费会员</div>
          ) : (
            <div className="plan-dist-list">
              {stats.plan_distribution.map((p) => (
                <div key={p.code} className="plan-dist-row">
                  <div className="plan-dist-head">
                    <span className="plan-dist-name">
                      <i style={{ background: p.accent || '#C9FF3D' }} />
                      {p.name}
                    </span>
                    <span>
                      <b>{p.count}</b> 人 · {((p.count / totalPaid) * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="plan-dist-bar">
                    <span style={{ width: `${(p.count / totalPaid) * 100}%`, background: p.accent || '#C9FF3D' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="admin-mini-callout">
            <Crown size={16} />
            <div>
              <b>付费会员 {o.paid_members} 人</b>
              <span>总用户 {o.total_users} 人，当前付费转化率 {(o.conversion_rate * 100).toFixed(1)}%</span>
            </div>
            <Link to="/admin/users?paid=1" className="side-link">
              查看 <ArrowRight size={13} />
            </Link>
          </div>
        </Panel>
      </div>

      <div className="admin-grid-2">
        <Panel title="成员身份标签分布" desc="按成员填写的身份标签统计（Top 8）">
          {stats.top_tags.length === 0 ? (
            <div className="admin-empty">暂无标签数据</div>
          ) : (
            <div className="tag-stat-list">
              {stats.top_tags.map((t) => (
                <div key={t.tag} className="tag-stat-row">
                  <span className="tag-stat-label">{t.tag}</span>
                  <div className="tag-stat-bar">
                    <span style={{ width: `${(t.count / maxTag) * 100}%` }} />
                  </div>
                  <b>{t.count}</b>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="最近订单"
          desc="最新创建的会员与活动订单"
          actions={
            <Link to="/admin/orders" className="admin-panel-link">
              全部订单 <ArrowRight size={14} />
            </Link>
          }
        >
          <div className="admin-recent-orders">
            {stats.recent_orders.map((o) => (
              <div key={o.id} className="admin-recent-order">
                <div className="admin-recent-order-main">
                  <b>{o.title}</b>
                  <span>
                    {o.user_name} · {o.order_no}
                  </span>
                </div>
                <div className="admin-recent-order-right">
                  <strong>{formatMoney(o.amount_cents)}</strong>
                  <StatusBadge tone={o.status === 'paid' ? 'success' : o.status === 'pending' ? 'warn' : 'default'}>
                    {orderStatusLabel(o.status)}
                  </StatusBadge>
                </div>
              </div>
            ))}
            {stats.recent_orders.length === 0 && <div className="admin-empty">暂无订单</div>}
          </div>
        </Panel>
      </div>

      <div className="admin-grid-3">
        <Panel
          title="最新咨询需求"
          desc="来自商业服务表单"
          actions={
            <Link to="/admin/services?tab=leads" className="admin-panel-link">
              去跟进 <ArrowRight size={14} />
            </Link>
          }
        >
          <div className="admin-lead-list">
            {stats.recent_leads.map((l) => (
              <div key={l.id} className="admin-lead-item">
                <div>
                  <b>
                    {l.name}
                    {l.company ? ` · ${l.company}` : ''}
                  </b>
                  <span>{l.service_title || '未选择服务'} · {l.message?.slice(0, 42)}{l.message?.length > 42 ? '…' : ''}</span>
                </div>
                <StatusBadge
                  tone={l.status === 'new' ? 'warn' : l.status === 'won' ? 'success' : l.status === 'lost' ? 'danger' : 'blue'}
                >
                  {{ new: '新需求', contacted: '已联系', qualified: '意向明确', won: '已成交', lost: '已流失' }[l.status] || l.status}
                </StatusBadge>
              </div>
            ))}
            {stats.recent_leads.length === 0 && <div className="admin-empty">暂无咨询需求</div>}
          </div>
        </Panel>

        <Panel title="新加入成员" desc="最近注册的用户" actions={<Link to="/admin/users" className="admin-panel-link">用户管理 <ArrowRight size={14} /></Link>}>
          <div className="admin-user-list">
            {stats.recent_users.map((u) => (
              <div key={u.id} className="admin-user-item">
                <Avatar user={u} size={36} />
                <div>
                  <b>{u.name}</b>
                  <span>{u.email || u.phone || u.member_no}</span>
                </div>
                <span className="admin-user-time">{shortDateTime(u.created_at)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="运营快捷入口" desc="常用管理操作">
          <div className="admin-quick-grid">
            <Link to="/admin/content" className="admin-quick">
              <FileText size={18} />
              <div>
                <b>内容审核</b>
                <span>{o.pending_posts} 条待处理</span>
              </div>
            </Link>
            <Link to="/admin/events" className="admin-quick">
              <CalendarDays size={18} />
              <div>
                <b>活动管理</b>
                <span>{o.upcoming_events} 场即将开始</span>
              </div>
            </Link>
            <Link to="/admin/points" className="admin-quick">
              <Gift size={18} />
              <div>
                <b>积分与权益</b>
                <span>规则 / 商品 / 兑换</span>
              </div>
            </Link>
            <Link to="/admin/marketing" className="admin-quick">
              <Sparkles size={18} />
              <div>
                <b>会员与营销</b>
                <span>方案价格 / 优惠码</span>
              </div>
            </Link>
            <Link to="/admin/services" className="admin-quick">
              <MessageSquare size={18} />
              <div>
                <b>商业服务</b>
                <span>服务 / 案例 / 需求</span>
              </div>
            </Link>
            <Link to="/admin/settings" className="admin-quick">
              <CheckCircle2 size={18} />
              <div>
                <b>系统设置</b>
                <span>站点 / AI 供应商</span>
              </div>
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
