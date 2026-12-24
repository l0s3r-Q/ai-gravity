import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CreditCard,
  FileText,
  Gift,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Sparkles,
  Tag,
  Users,
  X,
  Briefcase,
} from 'lucide-react';
import Logo from '../Logo.jsx';
import Avatar from '../Avatar.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { useI18n } from '../../lib/i18n.jsx';

const NAV = [
  { to: '/admin', end: true, label: '数据概览', icon: LayoutDashboard },
  { to: '/admin/users', label: '用户管理', icon: Users },
  { to: '/admin/orders', label: '订单与支付', icon: CreditCard },
  { to: '/admin/content', label: '内容审核', icon: FileText },
  { to: '/admin/events', label: '活动管理', icon: CalendarDays },
  { to: '/admin/points', label: '积分与权益', icon: Gift },
  { to: '/admin/services', label: '商业服务', icon: Briefcase },
  { to: '/admin/marketing', label: '会员与营销', icon: Tag },
  { to: '/admin/settings', label: '系统设置', icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { lang } = useI18n();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${open ? 'open' : ''}`}>
        <div className="admin-brand">
          <Link to="/admin">
            <Logo />
          </Link>
          <span className="admin-console-tag">ADMIN CONSOLE</span>
        </div>
        <nav className="admin-nav">
          <span className="admin-nav-label">运营工作台</span>
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `admin-nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="admin-sidebar-foot">
          <Link to="/" className="admin-back-link">
            <ArrowUpRight size={15} /> 返回前台网站
          </Link>
          <div className="admin-user-box">
            <Avatar user={user} size={34} />
            <div>
              <b>{user?.name}</b>
              <span>管理员</span>
            </div>
            <button
              type="button"
              className="admin-logout-btn"
              onClick={() => {
                logout();
                window.location.href = '/';
              }}
              title="退出登录"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="admin-sidebar-backdrop" onClick={() => setOpen(false)} />}

      <div className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="admin-menu-btn" onClick={() => setOpen((v) => !v)} aria-label="菜单">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="admin-topbar-title">
            <BarChart3 size={16} />
            <span>AI 引力场 · 运营管理后台</span>
          </div>
          <div className="admin-topbar-right">
            <span className="admin-topbar-date">
              {new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}
            </span>
            <Link to="/" className="btn btn-outline btn-sm">
              <Megaphone size={14} /> 查看前台
            </Link>
            <Avatar user={user} size={32} />
          </div>
        </header>
        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
