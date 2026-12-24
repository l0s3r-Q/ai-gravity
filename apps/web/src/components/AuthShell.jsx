import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import Logo from './Logo.jsx';
import { useI18n } from '../lib/i18n.jsx';

const COPY = {
  zh: {
    kicker: 'AI BUILDERS · MEMBERSHIP COMMUNITY',
    title: '认识同频的人，\n把 AI 想法做成事业。',
    sub: 'AI 引力场连接 AI 创业者、开发者与兴趣人群。人脉、资源、AI 工具权益与线下活动，都在同一个引力场里。',
    points: ['高浓度 AI 创业者与开发者网络', 'Pro / Founder 会员专属闭门活动', '积分兑换 AI Token 与工具权益', '网站与微信小程序实时同步'],
    back: '返回首页',
    signup: '还没有账号？',
    login: '已有账号？',
  },
  en: {
    kicker: 'AI BUILDERS · MEMBERSHIP COMMUNITY',
    title: 'Meet your people.\nTurn AI ideas into companies.',
    sub: 'AI GRAVITY connects AI founders, developers and enthusiasts — people, resources, AI tool perks and offline events in one orbit.',
    points: ['A high-signal network of AI founders & developers', 'Members-only Pro / Founder salons', 'Redeem points for AI tokens & tool perks', 'Synced live across web and Mini Program'],
    back: 'Back to home',
    signup: 'New to AI GRAVITY?',
    login: 'Already a member?',
  },
};

export default function AuthShell({ children, mode = 'login' }) {
  const { lang, toggleLang } = useI18n();
  const C = COPY[lang];
  return (
    <div className="auth-page">
      <aside className="auth-visual">
        <div className="auth-visual-grid" />
        <div className="auth-visual-glow" />
        <div className="auth-visual-top">
          <Link to="/" aria-label="AI GRAVITY">
            <Logo />
          </Link>
          <button type="button" className="lang-btn" onClick={toggleLang}>
            {lang === 'zh' ? 'EN' : '中文'}
          </button>
        </div>
        <div className="auth-visual-content">
          <span className="hero-kicker">
            <i className="pulse-dot" /> {C.kicker}
          </span>
          <h1>
            {C.title.split('\n').map((line, i) => (
              <span key={i} className={i === C.title.split('\n').length - 1 ? 'accent' : ''}>
                {line}
              </span>
            ))}
          </h1>
          <p>{C.sub}</p>
          <ul className="auth-points">
            {C.points.map((item) => (
              <li key={item}>
                <span>
                  <Check size={13} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="auth-visual-orbit" aria-hidden="true">
          <span className="auth-orbit-ring ring-a" />
          <span className="auth-orbit-ring ring-b" />
          <span className="auth-orbit-core">
            <Sparkles size={22} />
          </span>
        </div>
        <div className="auth-visual-foot">
          <span>AI GRAVITY COMMUNITY</span>
          <span>Shenzhen · Southeast Asia · Remote</span>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-main-top">
          <Link to="/" className="auth-back">
            <ArrowLeft size={15} /> {C.back}
          </Link>
        </div>
        <div className="auth-card">{children}</div>
        <p className="auth-copyright">© {new Date().getFullYear()} AI GRAVITY · {lang === 'en' ? 'Where AI builders find their orbit.' : '让每一位 AI 创造者彼此相连。'}</p>
      </main>
    </div>
  );
}
