import React, { createContext, useContext, useEffect, useState } from 'react';

const I18nContext = createContext(null);

const DICT = {
  zh: {
    'brand.name': 'AI 引力场',
    'brand.en': 'AI GRAVITY',
    'nav.home': '首页',
    'nav.community': '社区',
    'nav.network': '人脉',
    'nav.events': '活动',
    'nav.services': '商业服务',
    'nav.membership': '会员',
    'nav.admin': '管理后台',
    'nav.me': '个人中心',
    'nav.login': '登录',
    'nav.join': '加入社区',
    'nav.logout': '退出登录',
    'common.loading': '加载中…',
    'common.save': '保存',
    'common.cancel': '取消',
    'common.confirm': '确认',
    'common.close': '关闭',
    'common.submit': '提交',
    'common.more': '了解更多',
    'common.viewAll': '查看全部',
    'common.back': '返回',
    'common.next': '下一步',
    'common.search': '搜索',
    'common.all': '全部',
    'common.free': '免费',
    'common.yes': '是',
    'common.no': '否',
    'common.copy': '复制',
    'common.copied': '已复制',
    'common.edit': '编辑',
    'common.delete': '删除',
    'common.empty': '这里暂时还没有内容',
    'common.error': '出错了，请稍后再试',
    'common.processing': '处理中…',
    'common.points': '积分',
    'common.tokens': 'AI Tokens',
    'common.memberPrice': '会员价',
    'common.loginRequired': '请先登录后继续',
    'footer.tagline': '让每一位 AI 创造者彼此相连。',
    'footer.explore': '探索',
    'footer.community': '社区',
    'footer.contact': '联系我们',
    'footer.rights': '保留所有权利',
    'footer.note': 'AI 引力场 · 为 AI 创业者、开发者与爱好者而生的会员制社群',
    'lang.switch': 'EN',
    'payment.mock': '演示支付模式',
    'payment.title': '确认支付',
    'payment.payNow': '模拟支付',
    'payment.success': '支付成功',
    'payment.wechatScan': '请使用微信扫码支付',
    'payment.orderNo': '订单号',
    'payment.amount': '实付金额',
    'payment.processing': '正在确认支付结果…',
    'payment.iPaid': '我已完成支付',
    'post.type.update': '动态',
    'post.type.resource': '资源对接',
    'post.type.cofounder': '找合伙人',
    'post.type.question': '提问',
    'post.type.recruit': '招聘',
    'tier.explorer': '探索会员',
    'tier.pro': 'Pro 连接者',
    'tier.founder': 'Founder 共创者',
    'conn.none': '建立连接',
    'conn.pending_out': '申请已发送',
    'conn.pending_in': '通过申请',
    'conn.accepted': '已连接',
    'conn.rejected': '重新申请',
  },
  en: {
    'brand.name': 'AI GRAVITY',
    'brand.en': 'AI GRAVITY',
    'nav.home': 'Home',
    'nav.community': 'Community',
    'nav.network': 'Network',
    'nav.events': 'Events',
    'nav.services': 'Services',
    'nav.membership': 'Membership',
    'nav.admin': 'Admin',
    'nav.me': 'My Space',
    'nav.login': 'Sign in',
    'nav.join': 'Join community',
    'nav.logout': 'Sign out',
    'common.loading': 'Loading…',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.confirm': 'Confirm',
    'common.close': 'Close',
    'common.submit': 'Submit',
    'common.more': 'Learn more',
    'common.viewAll': 'View all',
    'common.back': 'Back',
    'common.next': 'Next',
    'common.search': 'Search',
    'common.all': 'All',
    'common.free': 'Free',
    'common.yes': 'Yes',
    'common.no': 'No',
    'common.copy': 'Copy',
    'common.copied': 'Copied',
    'common.edit': 'Edit',
    'common.delete': 'Delete',
    'common.empty': 'Nothing here yet',
    'common.error': 'Something went wrong. Please try again.',
    'common.processing': 'Processing…',
    'common.points': 'Points',
    'common.tokens': 'AI Tokens',
    'common.memberPrice': 'Member price',
    'common.loginRequired': 'Please sign in to continue',
    'footer.tagline': 'Where AI builders find their orbit.',
    'footer.explore': 'Explore',
    'footer.community': 'Community',
    'footer.contact': 'Contact',
    'footer.rights': 'All rights reserved',
    'footer.note': 'AI GRAVITY · A membership community for AI founders, developers and enthusiasts',
    'lang.switch': '中文',
    'payment.mock': 'Demo payment mode',
    'payment.title': 'Confirm payment',
    'payment.payNow': 'Simulate payment',
    'payment.success': 'Payment successful',
    'payment.wechatScan': 'Scan with WeChat to pay',
    'payment.orderNo': 'Order No.',
    'payment.amount': 'Amount due',
    'payment.processing': 'Confirming payment…',
    'payment.iPaid': 'I have paid',
    'post.type.update': 'Update',
    'post.type.resource': 'Resource',
    'post.type.cofounder': 'Co-founder',
    'post.type.question': 'Question',
    'post.type.recruit': 'Hiring',
    'tier.explorer': 'Explorer',
    'tier.pro': 'Pro Connector',
    'tier.founder': 'Founder Circle',
    'conn.none': 'Connect',
    'conn.pending_out': 'Request sent',
    'conn.pending_in': 'Accept request',
    'conn.accepted': 'Connected',
    'conn.rejected': 'Connect again',
  },
};

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      return localStorage.getItem('ag_lang') || 'zh';
    } catch {
      return 'zh';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    try {
      localStorage.setItem('ag_lang', lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  const setLang = (next) => setLangState(next === 'en' ? 'en' : 'zh');
  const toggleLang = () => setLangState((prev) => (prev === 'zh' ? 'en' : 'zh'));
  const t = (key, fallback) => DICT[lang]?.[key] ?? DICT.zh[key] ?? fallback ?? key;
  const pick = (obj, field, fallback = '') => {
    if (!obj) return fallback;
    if (lang === 'en') return obj[`${field}_en`] || obj[field] || fallback;
    return obj[field] || fallback;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t, pick }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
