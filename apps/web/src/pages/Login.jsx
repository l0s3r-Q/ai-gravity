import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import AuthShell from '../components/AuthShell.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';

const ZH = {
  title: '欢迎回来',
  sub: '登录你的 AI 引力场账号，继续连接人脉、活动与 AI 权益。',
  tabPassword: '密码登录',
  tabOtp: '验证码登录',
  account: '邮箱或手机号',
  accountPh: 'name@example.com 或 13800000000',
  password: '密码',
  passwordPh: '输入登录密码',
  forgot: '忘记密码？',
  forgotTip: '演示环境暂未接入短信找回，请联系管理员重置密码。',
  login: '登录',
  loggingIn: '正在登录…',
  phone: '手机号',
  phonePh: '11 位手机号',
  code: '验证码',
  codePh: '6 位验证码',
  sendCode: '获取验证码',
  sending: '发送中…',
  resend: '重新获取',
  otpHint: '未注册的手机号验证后会自动创建账号。',
  devCode: '开发模式验证码',
  autofilled: '已自动填入开发验证码',
  wechat: '微信登录',
  wechatNote: '开发模式使用演示微信身份；配置微信 AppID 后自动切换真实授权登录。',
  noAccount: '还没有账号？',
  register: '免费注册',
  demoTitle: '演示账号',
  demoDesc: '普通成员：demo@aigravity.cn / Demo@123456\n管理员：admin@aigravity.cn / Admin@123456',
  fillDemo: '填入演示账号',
  loginSuccess: '登录成功，欢迎回来',
  errorDefault: '登录失败，请检查账号和密码',
};

const EN = {
  title: 'Welcome back',
  sub: 'Sign in to continue connecting with people, events and AI perks.',
  tabPassword: 'Password',
  tabOtp: 'Verification code',
  account: 'Email or phone',
  accountPh: 'name@example.com or phone number',
  password: 'Password',
  passwordPh: 'Enter your password',
  forgot: 'Forgot password?',
  forgotTip: 'Password recovery is not wired in the demo. Please contact an admin.',
  login: 'Sign in',
  loggingIn: 'Signing in…',
  phone: 'Phone',
  phonePh: '11-digit phone number',
  code: 'Code',
  codePh: '6-digit code',
  sendCode: 'Send code',
  sending: 'Sending…',
  resend: 'Resend',
  otpHint: 'New phone numbers are registered automatically after verification.',
  devCode: 'Dev code',
  autofilled: 'Dev code autofilled',
  wechat: 'Continue with WeChat',
  wechatNote: 'Dev mode uses a demo WeChat identity; real OAuth activates when WeChat credentials are configured.',
  noAccount: 'New to AI GRAVITY?',
  register: 'Create account',
  demoTitle: 'Demo accounts',
  demoDesc: 'Member: demo@aigravity.cn / Demo@123456\nAdmin: admin@aigravity.cn / Admin@123456',
  fillDemo: 'Fill demo account',
  loginSuccess: 'Signed in. Welcome back!',
  errorDefault: 'Sign in failed. Please check your credentials.',
};

export default function Login() {
  const { login, loginWithToken } = useAuth();
  const { lang, t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const C = lang === 'en' ? EN : ZH;
  const rawNext = searchParams.get('next') || '/me';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/me';

  const [tab, setTab] = useState('password');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [wechatLoading, setWechatLoading] = useState(false);

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState('');
  const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const submitPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (!account.trim() || !password) {
      setError(lang === 'en' ? 'Enter your account and password.' : '请输入账号和密码');
      return;
    }
    setLoading(true);
    try {
      const data = await login(account.trim(), password);
      toast.success(C.loginSuccess);
      navigate(next === '/me' && data.user.role === 'admin' ? '/admin' : next, { replace: true });
    } catch (err) {
      setError(err.message || C.errorDefault);
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async () => {
    setError('');
    if (!/^1[3-9]\d{9}$/.test(phone.trim())) {
      setError(lang === 'en' ? 'Enter a valid phone number.' : '请输入正确的 11 位手机号');
      return;
    }
    setSending(true);
    try {
      const data = await api.post('/auth/otp', { target: phone.trim(), purpose: 'login' });
      toast.success(data.message || '验证码已发送');
      if (data.dev_code) {
        setDevCode(data.dev_code);
        setCode(data.dev_code);
        toast.info(`${C.autofilled}：${data.dev_code}`);
      }
      setCountdown(60);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const submitOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^1[3-9]\d{9}$/.test(phone.trim())) {
      setError(lang === 'en' ? 'Enter a valid phone number.' : '请输入正确的 11 位手机号');
      return;
    }
    if (!code.trim()) {
      setError(lang === 'en' ? 'Enter the verification code.' : '请输入验证码');
      return;
    }
    setLoading(true);
    try {
      const data = await api.post('/auth/otp-login', { phone: phone.trim(), code: code.trim() });
      await loginWithToken(data.token);
      toast.success(C.loginSuccess);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loginWechat = async () => {
    setError('');
    setWechatLoading(true);
    try {
      const data = await api.post('/auth/wechat', { code: 'web-demo-login', mock_openid: 'web-demo' });
      await loginWithToken(data.token);
      toast.success(C.loginSuccess);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setWechatLoading(false);
    }
  };

  const fillDemo = () => {
    setTab('password');
    setAccount('demo@aigravity.cn');
    setPassword('Demo@123456');
    setError('');
  };

  return (
    <AuthShell mode="login">
      <div className="auth-head">
        <span className="kicker">SIGN IN</span>
        <h1>{C.title}</h1>
        <p>{C.sub}</p>
      </div>

      <div className="auth-tabs">
        <button type="button" className={tab === 'password' ? 'active' : ''} onClick={() => { setTab('password'); setError(''); }}>
          <KeyRound size={15} /> {C.tabPassword}
        </button>
        <button type="button" className={tab === 'otp' ? 'active' : ''} onClick={() => { setTab('otp'); setError(''); }}>
          <Smartphone size={15} /> {C.tabOtp}
        </button>
      </div>

      {tab === 'password' ? (
        <form className="auth-form" onSubmit={submitPassword}>
          <label className="field">
            <span>{C.account}</span>
            <input
              className="input"
              autoComplete="username"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder={C.accountPh}
            />
          </label>
          <label className="field">
            <div className="field-head">
              <span>{C.password}</span>
              <button type="button" className="text-btn" onClick={() => toast.info(C.forgotTip)}>
                {C.forgot}
              </button>
            </div>
            <div className="input-password">
              <input
                className="input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={C.passwordPh}
              />
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="显示密码">
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
            {loading ? <Loader2 size={17} className="spin" /> : <ArrowRight size={17} />}
            {loading ? C.loggingIn : C.login}
          </button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={submitOtp}>
          <label className="field">
            <span>{C.phone}</span>
            <input
              className="input"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
              placeholder={C.phonePh}
            />
          </label>
          <label className="field">
            <span>{C.code}</span>
            <div className="otp-row">
              <input
                className="input"
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={C.codePh}
                maxLength={6}
              />
              <button type="button" className="btn btn-outline" onClick={sendCode} disabled={sending || countdown > 0}>
                {sending ? <Loader2 size={15} className="spin" /> : countdown > 0 ? `${C.resend} (${countdown}s)` : C.sendCode}
              </button>
            </div>
          </label>
          {devCode && (
            <div className="dev-code-box">
              <Check size={14} /> {C.devCode}: <code>{devCode}</code> · {C.autofilled}
            </div>
          )}
          <p className="hint">{C.otpHint}</p>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
            {loading ? <Loader2 size={17} className="spin" /> : <ArrowRight size={17} />}
            {loading ? C.loggingIn : C.login}
          </button>
        </form>
      )}

      <div className="auth-divider">
        <span>or</span>
      </div>

      <button type="button" className="btn btn-wechat btn-block" onClick={loginWechat} disabled={wechatLoading}>
        {wechatLoading ? <Loader2 size={17} className="spin" /> : <MessageCircle size={17} />}
        {C.wechat}
      </button>
      <p className="auth-wechat-note">
        <ShieldCheck size={13} /> {C.wechatNote}
      </p>

      <div className="auth-demo">
        <div>
          <b>{C.demoTitle}</b>
          <pre>{C.demoDesc}</pre>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={fillDemo}>
          {C.fillDemo}
        </button>
      </div>

      <p className="auth-switch">
        {C.noAccount}{' '}
        <Link to={`/register${next !== '/me' ? `?next=${encodeURIComponent(next)}` : ''}`}>
          {C.register} <UserPlus size={14} />
        </Link>
      </p>
    </AuthShell>
  );
}
