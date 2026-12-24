import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Sparkles,
  Ticket,
  UserRound,
  X,
} from 'lucide-react';
import Logo from './Logo.jsx';
import Avatar from './Avatar.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';

const NAV = [
  { to: '/', key: 'nav.home' },
  { to: '/community', key: 'nav.community' },
  { to: '/network', key: 'nav.network' },
  { to: '/events', key: 'nav.events' },
  { to: '/services', key: 'nav.services' },
  { to: '/membership', key: 'nav.membership' },
];

function TierBadge({ tier, t }) {
  if (!tier) return null;
  const level = Number(tier.level || 0);
  if (level <= 0) return null;
  const key = tier.code?.startsWith('founder') ? 'tier.founder' : 'tier.pro';
  return (
    <span className="nav-tier" style={{ background: tier.accent || '#C9FF3D' }}>
      <Sparkles size={11} /> {t(key)}
    </span>
  );
}

export function Header() {
  const { user, logout } = useAuth();
  const { t, lang, toggleLang } = useI18n();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const isActive = (to) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    setMobileOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <Link to="/" className="nav-brand" aria-label="AI GRAVITY 首页">
          <Logo />
        </Link>
        <nav className="nav-links" aria-label="主导航">
          {NAV.map((item) => (
            <Link key={item.to} to={item.to} className={`nav-link ${isActive(item.to) ? 'active' : ''}`}>
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="nav-actions">
          <button type="button" className="lang-btn" onClick={toggleLang} title="切换语言 / Switch language">
            {t('lang.switch')}
          </button>
          {user ? (
            <div className="nav-user" ref={menuRef}>
              <button type="button" className="nav-user-btn" onClick={() => setMenuOpen((v) => !v)}>
                <Avatar user={user} size={32} />
                <span className="nav-user-name">{user.name}</span>
                <ChevronDown size={14} className={menuOpen ? 'rot' : ''} />
              </button>
              {menuOpen && (
                <div className="nav-dropdown">
                  <div className="nav-dropdown-head">
                    <Avatar user={user} size={42} />
                    <div>
                      <b>{user.name}</b>
                      <span>{user.member_no}</span>
                      <TierBadge tier={user.tier} t={t} />
                    </div>
                  </div>
                  <Link to="/me" className="dropdown-item">
                    <UserRound size={16} /> {t('nav.me')}
                  </Link>
                  <Link to="/me?tab=benefits" className="dropdown-item">
                    <Sparkles size={16} /> 积分与 AI 权益
                  </Link>
                  <Link to="/me?tab=events" className="dropdown-item">
                    <Ticket size={16} /> 我的活动与票券
                  </Link>
                  {user.role === 'admin' && (
                    <Link to="/admin" className="dropdown-item admin-item">
                      <LayoutDashboard size={16} /> {t('nav.admin')}
                    </Link>
                  )}
                  <button type="button" className="dropdown-item danger" onClick={handleLogout}>
                    <LogOut size={16} /> {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="nav-auth">
              <Link to="/login" className="nav-login">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn btn-lime btn-sm nav-join">
                {t('nav.join')} <ArrowUpRight size={15} />
              </Link>
            </div>
          )}
          <button type="button" className="menu-btn" onClick={() => setMobileOpen((v) => !v)} aria-label="打开菜单">
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="mobile-menu">
          <nav className="mobile-links">
            {NAV.map((item) => (
              <Link key={item.to} to={item.to} className={`mobile-link ${isActive(item.to) ? 'active' : ''}`}>
                {t(item.key)}
                <ArrowUpRight size={16} />
              </Link>
            ))}
          </nav>
          {user ? (
            <div className="mobile-user">
              <div className="mobile-user-info">
                <Avatar user={user} size={44} />
                <div>
                  <b>{user.name}</b>
                  <span>{user.email || user.phone || user.member_no}</span>
                </div>
              </div>
              <div className="mobile-actions">
                <Link to="/me" className="btn btn-dark-outline btn-sm">
                  <UserRound size={15} /> {t('nav.me')}
                </Link>
                {user.role === 'admin' && (
                  <Link to="/admin" className="btn btn-dark-outline btn-sm">
                    <Shield size={15} /> {t('nav.admin')}
                  </Link>
                )}
                <button type="button" className="btn btn-lime btn-sm" onClick={handleLogout}>
                  <LogOut size={15} /> {t('nav.logout')}
                </button>
              </div>
            </div>
          ) : (
            <div className="mobile-actions">
              <Link to="/login" className="btn btn-dark-outline">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn btn-lime">
                {t('nav.join')}
              </Link>
            </div>
          )}
          <button type="button" className="mobile-lang" onClick={toggleLang}>
            {lang === 'zh' ? 'Switch to English' : '切换到中文'}
          </button>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Logo />
            <p className="footer-tagline">{t('footer.tagline')}</p>
            <p className="footer-desc">
              AI 引力场是面向 AI 创业者、开发者与 AI 兴趣人群的会员制社群。我们连接人脉、资源、AI 工具权益与线下活动，让每一次相遇都产生真实的复利。
            </p>
            <Link to="/register" className="btn btn-lime btn-sm footer-cta">
              加入社区 <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="footer-cols">
            <div>
              <h4>{t('footer.explore')}</h4>
              <Link to="/community">社区动态</Link>
              <Link to="/network">人脉与资源匹配</Link>
              <Link to="/events">线下活动</Link>
              <Link to="/membership">会员体系</Link>
            </div>
            <div>
              <h4>会员权益</h4>
              <Link to="/membership#plans">方案与价格</Link>
              <Link to="/me?tab=benefits">积分与 AI Token</Link>
              <Link to="/services">商业服务</Link>
              <Link to="/services#consult">合作咨询</Link>
            </div>
            <div>
              <h4>{t('footer.contact')}</h4>
              <a href="mailto:hello@aigravity.cn">hello@aigravity.cn</a>
              <span>微信公众号：AIGravity_Club</span>
              <span>深圳 · 南山</span>
              <span>工作日 10:00 – 19:00</span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {year} AI GRAVITY · {t('footer.rights')}</span>
          <span>网站 · 微信小程序 · 管理后台共用一套账号与数据</span>
        </div>
        <div className="footer-watermark" aria-hidden="true">
          GRAVITY
        </div>
      </div>
    </footer>
  );
}

export default function Layout() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) return;
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [location.pathname, location.hash]);

  return (
    <div className="site-shell">
      <Header />
      <main className="site-main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
