import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  Loader2,
  Minus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import PlanCard from '../components/PlanCard.jsx';
import PaymentModal from '../components/PaymentModal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import { formatDate, formatMoney } from '../lib/format.js';

const ZH = {
  kicker: 'MEMBERSHIP · DIGITAL CARD',
  title: '会员体系',
  lead: '免费探索，或成为 Pro / Founder。会员身份在网站与微信小程序实时同步，享会员价活动、AI Token 礼包、优先资源匹配与闭门圈层。',
  currentTitle: '你当前的会员身份',
  currentFree: '探索会员 · 免费',
  expires: '有效期至',
  renew: '续费 / 升级',
  plansKicker: 'PLANS & PRICING',
  plansTitle: '选择适合你的会员方案',
  plansLead: '按年付费更划算。所有付费方案均包含 Pro 核心权益；Founder 额外开放闭门私董会与 1v1 资源对接。',
  allPlans: '全部方案',
  freeNote: '免费「探索会员」注册即享：浏览社区、发布动态、连接成员、报名免费活动与积分任务。',
  cardTitle: '你的电子会员卡',
  cardSample: '注册后即获得独立会员编号与电子会员卡；升级 Pro / Founder 后自动更新等级标识。',
  cardSince: '加入时间',
  compareKicker: 'COMPARE',
  compareTitle: '权益对比',
  compareLead: '一张表看清每个等级能获得什么。',
  compareFeature: '权益',
  included: '包含',
  notIncluded: '—',
  tableRows: [
    { label: '浏览社区、人脉与活动', levels: [0, 1, 2] },
    { label: '发布动态、评论与连接成员', levels: [0, 1, 2] },
    { label: '报名免费线下活动', levels: [0, 1, 2] },
    { label: '每日签到与积分任务', levels: [0, 1, 2] },
    { label: '付费活动会员价（最高省 40%）', levels: [1, 2] },
    { label: 'AI Token 与工具权益礼包', levels: [1, 2] },
    { label: '电子会员卡与专属徽章', levels: [1, 2] },
    { label: '社区置顶曝光与资源匹配优先推荐', levels: [1, 2] },
    { label: '会员专属闭门活动与优先席位', levels: [1, 2] },
    { label: 'Founder 闭门私董会（每季度）', levels: [2] },
    { label: '1v1 融资 / 产业资源对接', levels: [2] },
    { label: '品牌联合曝光与年度共创晚宴', levels: [2] },
  ],
  faqKicker: 'FAQ',
  faqTitle: '关于会员的常见问题',
  faq: [
    ['会员有效期怎么计算？', '会员从支付成功时开始计算，按月卡 30 天、年卡 365 天递增。同一方案续费会直接延长当前有效期；切换到其他方案会立即生效，原方案剩余天数不折现。'],
    ['如何开通、续费或升级？', '在本页面选择方案并完成支付即可。支付成功后权益实时到账，会员编号保持不变，电子会员卡会自动更新等级与有效期。'],
    ['积分和 AI Token 权益怎么获得？', '签到、完善资料、发布动态、报名及签到活动都能获得积分；在「个人中心 → 积分与 AI 权益」可用积分兑换 Token 包、AI 工具体验券或 1v1 诊断服务。Pro / Founder 还享有额外权益礼包。'],
    ['可以开发票或退款吗？', '可以。支付成功后可在个人中心查看订单，联系运营申请开票。演示环境中的退款由管理后台标记处理；接入真实微信支付后按商户退款流程执行。'],
    ['网站和小程序的会员权益互通吗？', '互通。网站、微信小程序与管理后台共用同一套用户、会员、订单与积分数据库，会员编号、有效期、票券和积分实时同步。'],
  ],
  paidSuccess: '会员开通成功',
  paidSuccessSub: '权益已实时生效，可在个人中心查看电子会员卡与 AI 权益。',
  goMe: '去个人中心',
  demoNote: '演示环境使用模拟支付；配置微信支付商户参数（WECHAT_PAY_ENABLED=true）后自动切换为微信 Native / JSAPI 支付。',
};

const EN = {
  kicker: 'MEMBERSHIP · DIGITAL CARD',
  title: 'Membership',
  lead: 'Start free, or become Pro / Founder. Your member identity syncs live across web and WeChat Mini Program — with member event pricing, AI token packs, priority matching and private circles.',
  currentTitle: 'Your current membership',
  currentFree: 'Explorer · Free',
  expires: 'Valid until',
  renew: 'Renew / Upgrade',
  plansKicker: 'PLANS & PRICING',
  plansTitle: 'Choose your membership',
  plansLead: 'Annual plans save more. Every paid plan includes core Pro benefits; Founder adds quarterly board sessions and 1:1 resource matching.',
  allPlans: 'All plans',
  freeNote: 'Free Explorer membership includes browsing the community, posting, connecting, free events and points tasks from day one.',
  cardTitle: 'Your digital member card',
  cardSample: 'You receive a unique member number and digital card on sign-up. Upgrading to Pro / Founder updates your tier automatically.',
  cardSince: 'Member since',
  compareKicker: 'COMPARE',
  compareTitle: 'Compare benefits',
  compareLead: 'One table to see what each tier unlocks.',
  compareFeature: 'Benefit',
  included: 'Included',
  notIncluded: '—',
  tableRows: [
    { label: 'Browse community, network & events', levels: [0, 1, 2] },
    { label: 'Post, comment & connect with members', levels: [0, 1, 2] },
    { label: 'Register for free offline events', levels: [0, 1, 2] },
    { label: 'Daily check-in & points tasks', levels: [0, 1, 2] },
    { label: 'Member pricing on paid events (up to 40% off)', levels: [1, 2] },
    { label: 'AI token & tool benefit packs', levels: [1, 2] },
    { label: 'Digital member card & tier badge', levels: [1, 2] },
    { label: 'Featured exposure & priority matching', levels: [1, 2] },
    { label: 'Members-only salons & priority seats', levels: [1, 2] },
    { label: 'Quarterly Founder board sessions', levels: [2] },
    { label: '1:1 fundraising & industry matching', levels: [2] },
    { label: 'Co-branded exposure & annual dinner', levels: [2] },
  ],
  faqKicker: 'FAQ',
  faqTitle: 'Membership FAQs',
  faq: [
    ['How is membership duration calculated?', 'Membership starts at payment. Monthly is 30 days and annual is 365 days. Renewing the same plan extends the current expiry; switching plans takes effect immediately and remaining days on the old plan are not prorated.'],
    ['How do I join, renew or upgrade?', 'Pick a plan on this page and complete payment. Benefits activate instantly, your member number stays the same, and your digital card updates its tier and expiry.'],
    ['How do points and AI token benefits work?', 'Check-ins, profile completion, posts and events earn points. Redeem them in My Space → Points & AI Benefits for token packs, AI tool passes or 1:1 diagnosis. Pro / Founder members also receive extra packs.'],
    ['Can I get an invoice or refund?', 'Yes. Orders are visible in My Space and invoices can be requested via ops. Demo refunds are marked in admin; with real WeChat Pay, merchant refund flows apply.'],
    ['Are benefits shared between web and Mini Program?', 'Yes. Web, Mini Program and admin share one user, membership, order and points database. Member number, expiry, tickets and points sync in real time.'],
  ],
  paidSuccess: 'Membership activated',
  paidSuccessSub: 'Your benefits are live. View your digital card and AI perks in My Space.',
  goMe: 'Open My Space',
  demoNote: 'Demo mode uses simulated payment. Set WECHAT_PAY_ENABLED=true with merchant credentials to switch to WeChat Native / JSAPI Pay.',
};

export default function Membership() {
  const { user, refreshUser } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const C = lang === 'en' ? EN : ZH;

  const [plans, setPlans] = useState([]);
  const [memberInfo, setMemberInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [payState, setPayState] = useState(null);
  const [successInfo, setSuccessInfo] = useState(null);

  const loadMemberInfo = useCallback(async () => {
    if (!user) {
      setMemberInfo(null);
      return;
    }
    try {
      const data = await api.get('/membership/me');
      setMemberInfo(data);
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.allSettled([api.get('/membership/plans'), user ? api.get('/membership/me') : Promise.resolve(null)]).then(
      ([pl, me]) => {
        if (!alive) return;
        const loadedPlans = pl.status === 'fulfilled' ? (pl.value.plans || []).filter((p) => Number(p.level) > 0) : [];
        setPlans(loadedPlans);
        if (me.status === 'fulfilled' && me.value) setMemberInfo(me.value);
        const requestedId = Number(searchParams.get('plan'));
        if (requestedId) {
          const found = loadedPlans.find((p) => Number(p.id) === requestedId);
          if (found) setSelectedPlan(found);
        }
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const currentPlan = memberInfo?.membership?.plan || null;
  const currentMembership = memberInfo?.membership?.membership || null;

  const selectPlan = (plan) => {
    setSelectedPlan(plan);
    setPromo(null);
    setPromoInput('');
    setCheckoutError('');
    const next = new URLSearchParams(searchParams);
    next.set('plan', String(plan.id));
    setSearchParams(next, { replace: true });
    setTimeout(() => document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
  };

  const applyPromo = async () => {
    if (!selectedPlan) return;
    const code = promoInput.trim();
    if (!code) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/membership?plan=${selectedPlan.id}`)}`);
      return;
    }
    setPromoLoading(true);
    try {
      const data = await api.post('/membership/promos/validate', {
        code,
        amount_cents: selectedPlan.price_cents,
        scope: 'membership',
      });
      setPromo(data);
      if (data.valid) toast.success(`优惠码已应用，立减 ${formatMoney(data.discount_cents)}`);
    } catch (e) {
      setPromo(null);
      toast.error(e.message);
    } finally {
      setPromoLoading(false);
    }
  };

  const finalPrice = promo?.valid ? promo.final_cents : selectedPlan?.price_cents || 0;
  const isSamePlan = currentPlan && selectedPlan && Number(currentPlan.id) === Number(selectedPlan.id) && currentMembership;

  const startCheckout = async () => {
    if (!selectedPlan) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/membership?plan=${selectedPlan.id}`)}`);
      return;
    }
    setSubmitting(true);
    setCheckoutError('');
    try {
      const data = await api.post('/membership/orders', {
        plan_id: selectedPlan.id,
        promo_code: promoInput.trim(),
        client: 'web',
      });
      setPayState({ open: true, payment: data.payment, order: data.order, plan: data.plan });
    } catch (e) {
      setCheckoutError(e.message);
      toast.error(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaid = async (result) => {
    const paidPlan = payState?.plan || selectedPlan;
    setPayState(null);
    try {
      await refreshUser();
    } catch {
      /* ignore */
    }
    loadMemberInfo();
    const expiry = result?.membership?.expires_at;
    setSuccessInfo({
      planName: paidPlan ? pick(paidPlan, 'name') : '',
      expiresAt: expiry,
    });
    toast.success(`${C.paidSuccess}${expiry ? ` · ${C.expires} ${formatDate(expiry, lang)}` : ''}`);
  };

  const ctaLabel = useMemo(() => {
    if (!selectedPlan) return lang === 'en' ? 'Select a plan' : '选择方案';
    if (!user) return lang === 'en' ? 'Sign in to checkout' : '登录后开通';
    if (isSamePlan) return lang === 'en' ? 'Renew this plan' : '续费本方案';
    if (currentPlan && Number(currentPlan.level) > 0) return lang === 'en' ? 'Switch to this plan' : '切换至该方案';
    return lang === 'en' ? 'Activate membership' : '立即开通会员';
  }, [selectedPlan, user, isSamePlan, currentPlan, lang]);

  const tierName = currentPlan ? pick(currentPlan, 'name') : '';
  const isPaid = Boolean(memberInfo?.membership?.is_paid);

  const comparePlans = useMemo(() => {
    const explorer = { id: 'explorer', name: lang === 'en' ? 'Explorer' : '探索会员', level: 0, code: 'explorer' };
    const pro = plans.find((p) => p.code === 'pro_annual') || plans.find((p) => p.code === 'pro_monthly') || { name: 'Pro', level: 1 };
    const founder = plans.find((p) => p.code === 'founder_annual') || { name: 'Founder', level: 2 };
    return [explorer, pro, founder];
  }, [plans, lang]);

  return (
    <div className="membership-page">
      <section className="page-hero page-hero-paper">
        <div className="container page-hero-inner">
          <div>
            <span className="kicker">{C.kicker}</span>
            <h1 className="page-title">{C.title}</h1>
            <p className="page-lead">{C.lead}</p>
          </div>
          <div className="membership-hero-card">
            <div className={`member-pass ${isPaid ? 'member-pass-paid' : ''}`} style={{ '--pass-accent': currentPlan?.accent || '#C9FF3D' }}>
              <div className="member-pass-noise" />
              <div className="member-pass-top">
                <span className="member-pass-brand">AI GRAVITY</span>
                <span className="member-pass-tier">
                  <Sparkles size={12} /> {tierName || C.currentFree}
                </span>
              </div>
              <div className="member-pass-chip">
                <span />
                <span />
                <span />
              </div>
              <div className="member-pass-name">{user?.name || (lang === 'en' ? 'Your Name' : '你的名字')}</div>
              <div className="member-pass-no">{user?.member_no || 'AG2026000000'}</div>
              <div className="member-pass-bottom">
                <div>
                  <span>{C.cardSince}</span>
                  <b>{user?.created_at ? formatDate(user.created_at, lang, { year: 'numeric', month: '2-digit', day: '2-digit' }) : '2026'}</b>
                </div>
                <div>
                  <span>{C.expires}</span>
                  <b>
                    {isPaid && currentMembership?.expires_at
                      ? formatDate(currentMembership.expires_at, lang, { year: 'numeric', month: '2-digit', day: '2-digit' })
                      : lang === 'en'
                        ? 'Forever'
                        : '永久有效'}
                  </b>
                </div>
                <div className="member-pass-orb" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {successInfo && (
        <div className="container">
          <div className="success-banner">
            <span className="success-banner-icon">
              <Check size={18} />
            </span>
            <div>
              <b>
                {C.paidSuccess} · {successInfo.planName}
              </b>
              <span>
                {C.paidSuccessSub}
                {successInfo.expiresAt ? ` ${C.expires} ${formatDate(successInfo.expiresAt, lang)}` : ''}
              </span>
            </div>
            <Link to="/me" className="btn btn-primary btn-sm">
              {C.goMe} <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      )}

      {user && currentPlan && (
        <section className="current-plan-strip">
          <div className="container current-plan-inner">
            <div>
              <span className="kicker">{C.currentTitle}</span>
              <div className="current-plan-line">
                <h2>{tierName}</h2>
                <span className={`tier-pill ${isPaid ? '' : 'tier-pill-muted'}`} style={{ '--tier': currentPlan.accent || '#C9FF3D' }}>
                  {isPaid ? `${lang === 'en' ? 'Valid until' : '有效期至'} ${formatDate(currentMembership.expires_at, lang)}` : lang === 'en' ? 'Free forever' : '永久免费'}
                </span>
              </div>
            </div>
            <div className="current-plan-stats">
              <span>
                <b>{user.points}</b> {t('common.points')}
              </span>
              <span>
                <b>{Number(user.ai_tokens || 0).toLocaleString()}</b> {t('common.tokens')}
              </span>
              <Link to="/me?tab=benefits" className="btn btn-outline btn-sm">
                {lang === 'en' ? 'My benefits' : '我的权益'} <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="section section-pt-sm" id="plans">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.plansKicker}</span>
              <h2 className="h2">{C.plansTitle}</h2>
            </div>
            <p className="lead section-lead">{C.plansLead}</p>
          </div>

          {loading ? (
            <div className="page-loader">
              <Loader2 size={24} className="spin" />
            </div>
          ) : (
            <>
              <div className="plan-grid">
                {plans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    selected={selectedPlan?.id === plan.id}
                    current={currentPlan?.id === plan.id && isPaid}
                    onSelect={selectPlan}
                    ctaLabel={selectedPlan?.id === plan.id ? (lang === 'en' ? 'Selected' : '已选择') : undefined}
                    compact
                  />
                ))}
              </div>
              <p className="free-plan-note">
                <Sparkles size={15} /> {C.freeNote}
              </p>

              {selectedPlan && (
                <div className="checkout-card" id="checkout">
                  <div className="checkout-left">
                    <span className="kicker">{lang === 'en' ? 'CHECKOUT' : '确认方案'}</span>
                    <h3>{pick(selectedPlan, 'name')}</h3>
                    <p>{pick(selectedPlan, 'tagline')}</p>
                    <div className="checkout-meta">
                      <span>
                        {lang === 'en' ? 'Duration' : '有效期'}：{selectedPlan.duration_days} {lang === 'en' ? 'days' : '天'}
                      </span>
                      <span>
                        {lang === 'en' ? 'Billing' : '本次应付'}：<b>{formatMoney(finalPrice)}</b>
                        {promo?.valid && promo.discount_cents > 0 && (
                          <s>{formatMoney(selectedPlan.price_cents)}</s>
                        )}
                      </span>
                    </div>
                    {isSamePlan && (
                      <p className="checkout-note">
                        <ShieldCheck size={14} /> {lang === 'en' ? 'Renewing the same plan extends your current expiry.' : '续费同一方案将在当前有效期基础上直接顺延。'}
                      </p>
                    )}
                    {!isSamePlan && currentPlan && Number(currentPlan.level) > 0 && (
                      <p className="checkout-note checkout-note-warn">
                        <ShieldCheck size={14} /> {lang === 'en' ? 'Switching plans takes effect immediately; unused days on the current plan are not prorated.' : '切换方案将立即生效，当前方案剩余天数不折现。'}
                      </p>
                    )}
                  </div>
                  <div className="checkout-right">
                    {user ? (
                      <div className="promo-box">
                        <div className="promo-box-row">
                          <input
                            className="input"
                            placeholder={lang === 'en' ? 'Promo code (try GRAVITY20)' : '输入优惠码（试试 GRAVITY20）'}
                            value={promoInput}
                            onChange={(e) => {
                              setPromoInput(e.target.value);
                              setPromo(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') applyPromo();
                            }}
                          />
                          <button type="button" className="btn btn-outline btn-sm" onClick={applyPromo} disabled={promoLoading || !promoInput.trim()}>
                            {promoLoading ? <Loader2 size={14} className="spin" /> : lang === 'en' ? 'Apply' : '应用'}
                          </button>
                        </div>
                        {promo?.valid && (
                          <span className="promo-ok">
                            <Check size={14} /> {C.promoApplied || (lang === 'en' ? 'Promo applied' : '优惠码已应用')} −{formatMoney(promo.discount_cents)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="checkout-login-hint">{lang === 'en' ? 'Sign in first to use promo codes and complete checkout.' : '登录后可使用优惠码并完成开通。'}</p>
                    )}
                    {checkoutError && <div className="form-error">{checkoutError}</div>}
                    <div className="checkout-total">
                      <span>{lang === 'en' ? 'Total due today' : '本次应付'}</span>
                      <b>{formatMoney(finalPrice)}</b>
                    </div>
                    <button type="button" className="btn btn-primary btn-lg btn-block" onClick={startCheckout} disabled={submitting}>
                      {submitting ? <Loader2 size={17} className="spin" /> : <CreditCard size={17} />}
                      {submitting ? t('common.processing') : ctaLabel}
                    </button>
                    <p className="checkout-secure">
                      <ShieldCheck size={14} /> {lang === 'en' ? 'Secure checkout · WeChat Pay ready · Instant activation' : '安全支付 · 支持微信支付 · 权益实时到账'}
                    </p>
                  </div>
                </div>
              )}
              <p className="demo-payment-note">{C.demoNote}</p>
            </>
          )}
        </div>
      </section>

      <section className="section section-soft">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.compareKicker}</span>
              <h2 className="h2">{C.compareTitle}</h2>
            </div>
            <p className="lead section-lead">{C.compareLead}</p>
          </div>
          <div className="compare-table-wrap">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>{C.compareFeature}</th>
                  {comparePlans.map((p) => (
                    <th key={p.id || p.code}>
                      <span className="compare-tier" style={{ '--tier': p.accent || (p.level === 2 ? '#4D5DFF' : p.level === 1 ? '#C9FF3D' : '#8B8F9A') }}>
                        {pick(p, 'name')}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {C.tableRows.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    {comparePlans.map((p) => (
                      <td key={p.id || p.code} className="compare-cell">
                        {row.levels.includes(Number(p.level || 0)) ? (
                          <span className="compare-yes">
                            <Check size={15} />
                          </span>
                        ) : (
                          <span className="compare-no">
                            <Minus size={14} />
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <div className="section-head section-head-center">
            <div>
              <span className="kicker">{C.faqKicker}</span>
              <h2 className="h2">{C.faqTitle}</h2>
            </div>
          </div>
          <div className="faq-list">
            {C.faq.map(([q, a]) => (
              <details key={q} className="faq-item">
                <summary>
                  <span>{q}</span>
                  <ChevronDown size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <PaymentModal
        open={Boolean(payState?.open)}
        payment={payState?.payment}
        order={payState?.order}
        title={lang === 'en' ? 'Membership checkout' : '会员开通支付'}
        paidNote={lang === 'en' ? 'Payment received. Your membership is now active.' : '支付成功，会员权益已实时生效。'}
        onClose={() => setPayState(null)}
        onPaid={handlePaid}
      />
    </div>
  );
}
