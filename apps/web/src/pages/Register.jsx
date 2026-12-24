import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mail,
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
  title: '加入 AI 引力场',
  sub: '免费注册成为探索会员，认识同频的 AI 创业者、开发者与投资人。完善资料还能领取 50 积分。',
  tabEmail: '邮箱注册',
  tabPhone: '手机号注册',
  name: '昵称',
  namePh: '大家怎么称呼你',
  email: '邮箱',
  emailPh: 'name@example.com',
  phone: '手机号',
  phonePh: '11 位手机号',
  code: '验证码',
  codePh: '6 位验证码',
  sendCode: '获取验证码',
  sending: '发送中…',
  resend: '重新获取',
  devCode: '开发模式验证码',
  autofilled: '已自动填入',
  password: '设置密码',
  passwordPh: '至少 8 位，建议包含字母和数字',
  confirm: '确认密码',
  confirmPh: '再次输入密码',
  agree: '注册即表示你同意遵守社区公约，并同意我们按隐私政策保护你的信息。',
  submit: '创建账号',
  submitting: '正在创建…',
  wechat: '微信快捷注册',
  wechatNote: '开发模式使用演示微信身份；配置微信 AppID 后自动切换真实授权登录。',
  haveAccount: '已经有账号了？',
  login: '直接登录',
  success: '注册成功，欢迎加入 AI 引力场！',
  errName: '昵称至少 2 个字符',
  errEmail: '请输入正确的邮箱地址',
  errPhone: '请输入正确的 11 位手机号',
  errPassword: '密码至少 8 位',
  errConfirm: '两次输入的密码不一致',
  errAgree: '请先勾选同意社区公约与隐私政策',
  errOtp: '请输入验证码',
};

const EN = {
  title: 'Join AI GRAVITY',
  sub: 'Create a free Explorer account and meet AI founders, developers and investors in your orbit. Complete your profile to earn 50 points.',
  tabEmail: 'Email',
  tabPhone: 'Phone',
  name: 'Display name',
  namePh: 'How should people call you?',
  email: 'Email',
  emailPh: 'name@example.com',
  phone: 'Phone',
  phonePh: '11-digit phone number',
  code: 'Code',
  codePh: '6-digit code',
  sendCode: 'Send code',
  sending: 'Sending…',
  resend: 'Resend',
  devCode: 'Dev code',
  autofilled: 'autofilled',
  password: 'Password',
  passwordPh: 'At least 8 characters',
  confirm: 'Confirm password',
  confirmPh: 'Re-enter your password',
  agree: 'By signing up you agree to the community guidelines and our privacy policy.',
  submit: 'Create account',
  submitting: 'Creating…',
  wechat: 'Continue with WeChat',
  wechatNote: 'Dev mode uses a demo WeChat identity; real OAuth activates when WeChat credentials are configured.',
  haveAccount: 'Already have an account?',
  login: 'Sign in',
  success: 'Welcome to AI GRAVITY!',
  errName: 'Name must be at least 2 characters.',
  errEmail: 'Enter a valid email address.',
  errPhone: 'Enter a valid phone number.',
  errPassword: 'Password must be at least 8 characters.',
  errConfirm: 'Passwords do not match.',
  errAgree: 'Please agree to the guidelines and privacy policy.',
  errOtp: 'Enter the verification code.',
};

export default function Register() {
  const { register, loginWithToken } = useAuth();
  const { lang } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const C = lang === 'en' ? EN : ZH;
  const rawNext = searchParams.get('next') || '/me';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/me';

  const [tab, setTab] = useState('email');
  const [form, setForm] = useState({ name: '', email: '', phone: '', code: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [devCode, setDevCode] = useState('');
  const [wechatLoading, setWechatLoading] = useState(false);
  const timerRef = useRef(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const sendCode = async () => {
    setError('');
    if (!/^1[3-9]\d{9}$/.test(form.phone.trim())) {
      setError(C.errPhone);
      return;
    }
    setSending(true);
    try {
      const data = await api.post('/auth/otp', { target: form.phone.trim(), purpose: 'register' });
      toast.success(data.message || '验证码已发送');
      if (data.dev_code) {
        setDevCode(data.dev_code);
        update('code', data.dev_code);
        toast.info(`${C.devCode}：${data.dev_code}`);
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

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError(C.errName);
    if (tab === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError(C.errEmail);
    if (tab === 'phone') {
      if (!/^1[3-9]\d{9}$/.test(form.phone.trim())) return setError(C.errPhone);
      if (!form.code.trim()) return setError(C.errOtp);
    }
    if (form.password.length < 8) return setError(C.errPassword);
    if (form.password !== form.confirm) return setError(C.errConfirm);
    if (!agree) return setError(C.errAgree);
    setLoading(true);
    try {
      const payload = {
        name: form.name.trim(),
        password: form.password,
        ...(tab === 'email'
          ? { email: form.email.trim() }
          : { phone: form.phone.trim(), otp_code: form.code.trim() }),
      };
      await register(payload);
      toast.success(C.success);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const registerWechat = async () => {
    setError('');
    setWechatLoading(true);
    try {
      const data = await api.post('/auth/wechat', { code: 'web-demo-register', mock_openid: 'web-demo' });
      await loginWithToken(data.token);
      toast.success(C.success);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setWechatLoading(false);
    }
  };

  const loginLink = `/login${next !== '/me' ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <AuthShell mode="register">
      <div className="auth-head">
        <span className="kicker">JOIN THE ORBIT</span>
        <h1>{C.title}</h1>
        <p>{C.sub}</p>
      </div>

      <div className="auth-tabs">
        <button type="button" className={tab === 'email' ? 'active' : ''} onClick={() => { setTab('email'); setError(''); }}>
          <Mail size={15} /> {C.tabEmail}
        </button>
        <button type="button" className={tab === 'phone' ? 'active' : ''} onClick={() => { setTab('phone'); setError(''); }}>
          <Smartphone size={15} /> {C.tabPhone}
        </button>
      </div>

      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>{C.name}</span>
          <input
            className="input"
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder={C.namePh}
            maxLength={30}
            autoComplete="name"
          />
        </label>

        {tab === 'email' ? (
          <label className="field">
            <span>{C.email}</span>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder={C.emailPh}
              autoComplete="email"
            />
          </label>
        ) : (
          <>
            <label className="field">
              <span>{C.phone}</span>
              <input
                className="input"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder={C.phonePh}
              />
            </label>
            <label className="field">
              <span>{C.code}</span>
              <div className="otp-row">
                <input
                  className="input"
                  inputMode="numeric"
                  value={form.code}
                  onChange={(e) => update('code', e.target.value.replace(/\D/g, '').slice(0, 6))}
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
          </>
        )}

        <label className="field">
          <span>{C.password}</span>
          <div className="input-password">
            <input
              className="input"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
              placeholder={C.passwordPh}
              autoComplete="new-password"
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="显示密码">
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>
        <label className="field">
          <span>{C.confirm}</span>
          <input
            className="input"
            type={showPassword ? 'text' : 'password'}
            value={form.confirm}
            onChange={(e) => update('confirm', e.target.value)}
            placeholder={C.confirmPh}
            autoComplete="new-password"
          />
        </label>

        <label className="check-line">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>{C.agree}</span>
        </label>

        {error && <div className="form-error">{error}</div>}
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={loading}>
          {loading ? <Loader2 size={17} className="spin" /> : <UserPlus size={17} />}
          {loading ? C.submitting : C.submit}
        </button>
      </form>

      <div className="auth-divider">
        <span>or</span>
      </div>

      <button type="button" className="btn btn-wechat btn-block" onClick={registerWechat} disabled={wechatLoading}>
        {wechatLoading ? <Loader2 size={17} className="spin" /> : <MessageCircle size={17} />}
        {C.wechat}
      </button>
      <p className="auth-wechat-note">
        <ShieldCheck size={13} /> {C.wechatNote}
      </p>

      <p className="auth-switch">
        {C.haveAccount}{' '}
        <Link to={loginLink}>
          {C.login} <ArrowRight size={14} />
        </Link>
      </p>
    </AuthShell>
  );
}
