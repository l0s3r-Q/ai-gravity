import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import CoverArt from '../components/CoverArt.jsx';
import { ServiceIcon } from '../lib/icons.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useI18n } from '../lib/i18n.jsx';
import { useToast } from '../lib/toast.jsx';
import { formatMoney } from '../lib/format.js';

const ZH = {
  kicker: 'BUSINESS SERVICES · CASES',
  title: '商业服务',
  lead: '从战略诊断到技术落地，从品牌增长到融资对接。我们把社区里验证过的方法与资源，开放给正在把 AI 做成事业的团队。',
  servicesKicker: 'WHAT WE DO',
  servicesTitle: '四个切入场景，解决真实增长问题',
  servicesLead: '不是泛泛的咨询报告，而是和你的团队一起把方案推进到可验证的结果。',
  deliverables: '交付内容',
  startingAt: '起',
  consultBtn: '咨询这项服务',
  featured: '推荐',
  casesKicker: 'SELECTED CASES',
  casesTitle: '合作案例与真实结果',
  casesLead: '每个案例都来自真实项目，数据由合作团队提供并在脱敏后展示。',
  processKicker: 'HOW WE WORK',
  processTitle: '从第一次沟通，到联合交付',
  process: [
    { n: '01', t: '需求沟通', d: '30 分钟诊断电话，明确目标、现状与关键约束，判断是否适合合作。' },
    { n: '02', t: '方案匹配', d: '根据问题匹配顾问 / 交付团队，输出范围、周期、报价与里程碑。' },
    { n: '03', t: '联合交付', d: '与你的团队一起推进，按阶段复盘，确保方案真正落到业务结果。' },
  ],
  formKicker: 'LET’S TALK',
  formTitle: '告诉我们，你正在解决什么问题',
  formLead: '留下需求，我们的顾问会在 1 个工作日内联系你。也可以直接添加微信，备注「商业合作」。',
  contactEmail: '合作邮箱',
  contactWechat: '运营微信',
  contactWechatValue: 'AIGravity_Club（备注：商业合作）',
  contactAddress: '办公地点',
  contactAddressValue: '深圳市南山区 · 引力空间',
  contactHours: '响应时间',
  contactHoursValue: '工作日 10:00 – 19:00，通常 1 个工作日内回复',
  name: '称呼',
  namePh: '怎么称呼你',
  company: '公司 / 团队',
  companyPh: '公司或项目名称（选填）',
  phone: '手机号',
  phonePh: '方便电话沟通的号码',
  email: '邮箱',
  emailPh: 'name@company.com',
  service: '意向服务',
  servicePh: '请选择（选填）',
  budget: '预算范围',
  budgetPh: '请选择（选填）',
  timeline: '启动时间',
  timelinePh: '请选择（选填）',
  preferred: '期望沟通时间',
  preferredPh: '例如：工作日下午、周三晚上',
  message: '需求描述',
  messagePh: '简单说说你的业务、目前遇到的问题，以及希望达成的目标…',
  submit: '提交需求',
  submitting: '正在提交…',
  contactHint: '手机号或邮箱至少填写一项，方便我们联系你。',
  successTitle: '需求已收到',
  successDesc: '我们会在 1 个工作日内与你联系。也可以先添加运营微信，备注「商业合作」加速沟通。',
  successAgain: '再提交一个需求',
  trust: '你的信息仅用于本次需求沟通，我们会严格保密。',
};

const EN = {
  kicker: 'BUSINESS SERVICES · CASES',
  title: 'Business services',
  lead: 'From strategy and architecture to brand growth and fundraising — we open up the methods and resources proven inside our community to AI teams ready to scale.',
  servicesKicker: 'WHAT WE DO',
  servicesTitle: 'Four entry points for real growth problems',
  servicesLead: 'Not generic slide decks — we work alongside your team until the plan reaches measurable outcomes.',
  deliverables: 'Deliverables',
  startingAt: 'from',
  consultBtn: 'Discuss this service',
  featured: 'Featured',
  casesKicker: 'SELECTED CASES',
  casesTitle: 'Case studies & real outcomes',
  casesLead: 'Every case comes from a real engagement. Metrics are provided by the team and shared after anonymization.',
  processKicker: 'HOW WE WORK',
  processTitle: 'From first call to joint delivery',
  process: [
    { n: '01', t: 'Discovery', d: 'A 30-minute call to clarify goals, current state and constraints, and decide whether we are a fit.' },
    { n: '02', t: 'Scoping', d: 'We match the right advisors and delivery team, then agree on scope, timeline, pricing and milestones.' },
    { n: '03', t: 'Joint delivery', d: 'We build with your team, review at each milestone and make sure the work lands in the business.' },
  ],
  formKicker: 'LET’S TALK',
  formTitle: 'Tell us what you’re solving',
  formLead: 'Leave your needs and an advisor will reply within one business day. You can also add our WeChat with the note “Business”.',
  contactEmail: 'Partnership email',
  contactWechat: 'WeChat',
  contactWechatValue: 'AIGravity_Club (note: Business)',
  contactAddress: 'Office',
  contactAddressValue: 'Nanshan, Shenzhen · Gravity Space',
  contactHours: 'Response time',
  contactHoursValue: 'Weekdays 10:00 – 19:00 · usually within 1 business day',
  name: 'Name',
  namePh: 'How should we address you?',
  company: 'Company / team',
  companyPh: 'Company or project name (optional)',
  phone: 'Phone',
  phonePh: 'Best number to reach you',
  email: 'Email',
  emailPh: 'name@company.com',
  service: 'Service of interest',
  servicePh: 'Select (optional)',
  budget: 'Budget',
  budgetPh: 'Select (optional)',
  timeline: 'Timeline',
  timelinePh: 'Select (optional)',
  preferred: 'Preferred time',
  preferredPh: 'e.g. weekday afternoons, Wednesday evening',
  message: 'Your needs',
  messagePh: 'Tell us about your business, the problem you’re facing and the outcome you want…',
  submit: 'Submit',
  submitting: 'Submitting…',
  contactHint: 'Please provide a phone number or email so we can reach you.',
  successTitle: 'Request received',
  successDesc: 'We’ll get back to you within one business day. You can also add our WeChat with the note “Business” for faster follow-up.',
  successAgain: 'Submit another request',
  trust: 'Your information is used only for this inquiry and kept strictly confidential.',
};

export default function Services() {
  const { user } = useAuth();
  const { lang, t, pick } = useI18n();
  const toast = useToast();
  const C = lang === 'en' ? EN : ZH;
  const location = useLocation();
  const formRef = useRef(null);

  const [services, setServices] = useState([]);
  const [cases, setCases] = useState([]);
  const [meta, setMeta] = useState({ budgets: [], timelines: [] });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    service_id: '',
    budget: '',
    timeline: '',
    preferred_time: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api.get('/services'), api.get('/meta')]).then(([sv, mt]) => {
      if (!alive) return;
      if (sv.status === 'fulfilled') {
        setServices(sv.value.services || []);
        setCases(sv.value.cases || []);
      }
      if (mt.status === 'fulfilled') setMeta(mt.value.options || {});
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      name: prev.name || user.name || '',
      email: prev.email || user.email || '',
      phone: prev.phone || user.phone || '',
      company: prev.company || user.company || '',
    }));
  }, [user]);

  useEffect(() => {
    if (loading) return;
    if (location.hash === '#consult') {
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  }, [loading, location.hash]);

  const selectService = (serviceId) => {
    setForm((prev) => ({ ...prev, service_id: String(serviceId) }));
    setSubmitted(null);
    document.getElementById('consult')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) {
      setFormError(lang === 'en' ? 'Please enter your name.' : '请填写称呼');
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError(C.contactHint);
      return;
    }
    if (form.message.trim().length < 5) {
      setFormError(lang === 'en' ? 'Please describe your needs in a bit more detail.' : '请简单描述你的需求（至少 5 个字）');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        company: form.company.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        service_id: form.service_id ? Number(form.service_id) : null,
        budget: form.budget,
        timeline: form.timeline,
        preferred_time: form.preferred_time.trim(),
        message: form.message.trim(),
      };
      const data = await api.post('/leads', payload);
      setSubmitted(data);
      toast.success(data.message || '需求已提交');
    } catch (err) {
      setFormError(err.message);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedService = useMemo(
    () => services.find((s) => String(s.id) === String(form.service_id)),
    [services, form.service_id],
  );

  return (
    <div className="services-page">
      <section className="page-hero page-hero-paper">
        <div className="container page-hero-inner">
          <div>
            <span className="kicker">{C.kicker}</span>
            <h1 className="page-title">{C.title}</h1>
            <p className="page-lead">{C.lead}</p>
            <div className="page-hero-actions">
              <a href="#consult" className="btn btn-primary btn-lg" onClick={(e) => { e.preventDefault(); document.getElementById('consult')?.scrollIntoView({ behavior: 'smooth' }); }}>
                {lang === 'en' ? 'Book a discovery call' : '预约需求沟通'} <ArrowRight size={16} />
              </a>
              <a href="#cases" className="btn btn-outline btn-lg" onClick={(e) => { e.preventDefault(); document.getElementById('cases')?.scrollIntoView({ behavior: 'smooth' }); }}>
                {C.casesTitle}
              </a>
            </div>
          </div>
          <div className="page-hero-side">
            <div className="hero-stat-pill">
              <span>SERVICES</span>
              <b>{services.length || 4}</b>
            </div>
            <div className="hero-stat-pill">
              <span>CASES</span>
              <b>{cases.length || 4}</b>
            </div>
            <div className="hero-stat-pill">
              <span>RESPONSE</span>
              <b>1d</b>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-pt-sm">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.servicesKicker}</span>
              <h2 className="h2">{C.servicesTitle}</h2>
            </div>
            <p className="lead section-lead">{C.servicesLead}</p>
          </div>

          {loading ? (
            <div className="page-loader">
              <Loader2 size={24} className="spin" />
            </div>
          ) : (
            <div className="service-grid">
              {services.map((s) => (
                <article key={s.id} className={`service-card ${s.featured ? 'service-card-featured' : ''}`}>
                  <div className="service-card-head">
                    <span className="service-icon">
                      <ServiceIcon name={s.icon} size={22} />
                    </span>
                    <div>
                      <span className="service-cat">{s.category}</span>
                      {s.featured && (
                        <span className="service-featured">
                          <Sparkles size={11} /> {C.featured}
                        </span>
                      )}
                    </div>
                  </div>
                  <h3>{pick(s, 'title')}</h3>
                  <p className="service-summary">{pick(s, 'summary')}</p>
                  <div className="service-deliverables">
                    <span className="service-label">{C.deliverables}</span>
                    <ul>
                      {(s.deliverables || []).map((d, i) => (
                        <li key={i}>
                          <Check size={14} /> {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="service-foot">
                    <div className="service-price">
                      {s.price_from_cents > 0 ? (
                        <>
                          <span>{C.startingAt}</span>
                          <b>{formatMoney(s.price_from_cents)}</b>
                        </>
                      ) : (
                        <b>{lang === 'en' ? 'Custom quote' : '按需报价'}</b>
                      )}
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => selectService(s.id)}>
                      {C.consultBtn} <ArrowUpRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section-soft" id="cases">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.casesKicker}</span>
              <h2 className="h2">{C.casesTitle}</h2>
            </div>
            <p className="lead section-lead">{C.casesLead}</p>
          </div>
          <div className="case-grid">
            {cases.map((c) => (
              <article key={c.id} className="case-card">
                <CoverArt style={c.cover_style} category={c.industry} className="case-cover" />
                <div className="case-body">
                  <div className="case-metrics">
                    {(c.metrics || []).map((m, i) => (
                      <div key={i} className="case-metric">
                        <b>{m.value}</b>
                        <span>{m.label}</span>
                      </div>
                    ))}
                  </div>
                  <h3>{c.title}</h3>
                  <p>{c.summary}</p>
                  <div className="case-foot">
                    <span className="case-client">{c.client}</span>
                    <div className="case-tags">
                      {(c.tags || []).map((tag) => (
                        <span key={tag} className="tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">{C.processKicker}</span>
              <h2 className="h2">{C.processTitle}</h2>
            </div>
          </div>
          <div className="process-grid">
            {C.process.map((p) => (
              <div key={p.n} className="process-card">
                <span className="process-num">{p.n}</span>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-soft" id="consult" ref={formRef}>
        <div className="container consult-grid">
          <div className="consult-info">
            <span className="kicker">{C.formKicker}</span>
            <h2 className="h2">{C.formTitle}</h2>
            <p className="lead">{C.formLead}</p>
            <div className="contact-list">
              <div className="contact-item">
                <span className="contact-icon">
                  <Mail size={18} />
                </span>
                <div>
                  <span>{C.contactEmail}</span>
                  <a href="mailto:hello@aigravity.cn">hello@aigravity.cn</a>
                </div>
              </div>
              <div className="contact-item">
                <span className="contact-icon">
                  <MessageSquare size={18} />
                </span>
                <div>
                  <span>{C.contactWechat}</span>
                  <b>{C.contactWechatValue}</b>
                </div>
              </div>
              <div className="contact-item">
                <span className="contact-icon">
                  <MapPin size={18} />
                </span>
                <div>
                  <span>{C.contactAddress}</span>
                  <b>{C.contactAddressValue}</b>
                </div>
              </div>
              <div className="contact-item">
                <span className="contact-icon">
                  <Clock3 size={18} />
                </span>
                <div>
                  <span>{C.contactHours}</span>
                  <b>{C.contactHoursValue}</b>
                </div>
              </div>
            </div>
            <div className="consult-trust">
              <ShieldCheck size={16} /> {C.trust}
            </div>
          </div>

          <div className="consult-card">
            {submitted ? (
              <div className="consult-success">
                <span className="consult-success-icon">
                  <CheckCircle2 size={32} />
                </span>
                <h3>{C.successTitle}</h3>
                <p>{C.successDesc}</p>
                <div className="consult-success-meta">
                  <span>需求编号</span>
                  <code>LEAD-{String(submitted.lead_id || '').padStart(5, '0')}</code>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setSubmitted(null);
                    setForm((f) => ({ ...f, service_id: '', message: '', budget: '', timeline: '', preferred_time: '' }));
                  }}
                >
                  {C.successAgain}
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="consult-form">
                {selectedService && (
                  <div className="consult-selected">
                    <span>已选择服务</span>
                    <b>{pick(selectedService, 'title')}</b>
                  </div>
                )}
                <div className="form-grid">
                  <label className="field">
                    <span>{C.name} *</span>
                    <input className="input" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder={C.namePh} maxLength={40} />
                  </label>
                  <label className="field">
                    <span>{C.company}</span>
                    <input className="input" value={form.company} onChange={(e) => update('company', e.target.value)} placeholder={C.companyPh} maxLength={80} />
                  </label>
                  <label className="field">
                    <span>{C.phone}</span>
                    <input className="input" value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder={C.phonePh} maxLength={30} />
                  </label>
                  <label className="field">
                    <span>{C.email}</span>
                    <input className="input" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder={C.emailPh} maxLength={120} />
                  </label>
                  <label className="field">
                    <span>{C.service}</span>
                    <select className="input" value={form.service_id} onChange={(e) => update('service_id', e.target.value)}>
                      <option value="">{C.servicePh}</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {pick(s, 'title')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{C.budget}</span>
                    <select className="input" value={form.budget} onChange={(e) => update('budget', e.target.value)}>
                      <option value="">{C.budgetPh}</option>
                      {(meta.budgets || []).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{C.timeline}</span>
                    <select className="input" value={form.timeline} onChange={(e) => update('timeline', e.target.value)}>
                      <option value="">{C.timelinePh}</option>
                      {(meta.timelines || []).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{C.preferred}</span>
                    <input className="input" value={form.preferred_time} onChange={(e) => update('preferred_time', e.target.value)} placeholder={C.preferredPh} maxLength={80} />
                  </label>
                </div>
                <label className="field">
                  <span>{C.message} *</span>
                  <textarea className="textarea" rows={4} value={form.message} onChange={(e) => update('message', e.target.value)} placeholder={C.messagePh} maxLength={1500} />
                </label>
                {formError && <div className="form-error">{formError}</div>}
                <div className="consult-form-foot">
                  <p>{C.contactHint}</p>
                  <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                    {submitting ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
                    {submitting ? C.submitting : C.submit}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
