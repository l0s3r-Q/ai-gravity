import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, LockKeyhole } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { Link } from 'react-router-dom';

export default function ProtectedRoute({ adminOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-loader">
        <Loader2 size={26} className="spin" />
        <span>正在确认身份…</span>
      </div>
    );
  }
  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return (
      <section className="section">
        <div className="container narrow">
          <div className="empty-state">
            <span className="empty-icon">
              <LockKeyhole size={26} />
            </span>
            <h2>需要管理员权限</h2>
            <p>当前账号没有访问管理后台的权限。如需开通，请联系社区管理员。</p>
            <Link to="/" className="btn btn-primary">
              返回首页
            </Link>
          </div>
        </div>
      </section>
    );
  }
  return <Outlet />;
}
