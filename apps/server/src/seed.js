import 'dotenv/config';
import { db, all, get, run, nowIso, tx, parseJson, DB_PATH } from './lib/db.js';
import { hashPassword } from './lib/auth.js';
import { setSetting } from './lib/settings.js';
import { orderNo, randomToken, ticketNo } from './lib/util.js';

const daysAgo = (days, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
const daysAhead = (days) => new Date(Date.now() + days * 86400000).toISOString();

function shanghaiTime(daysFromNow, hour, minute = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  d.setUTCHours(hour - 8, minute, 0, 0);
  return d.toISOString();
}

const TABLES_IN_DELETE_ORDER = [
  'post_likes',
  'comments',
  'posts',
  'connections',
  'event_registrations',
  'events',
  'redemptions',
  'points_ledger',
  'ai_benefits',
  'points_rules',
  'leads',
  'cases',
  'services',
  'memberships',
  'membership_plans',
  'orders',
  'promo_codes',
  'projects',
  'verification_codes',
  'users',
  'settings',
];

export function seedDatabase({ force = false } = {}) {
  const existing = Number(get('SELECT COUNT(*) AS c FROM users')?.c || 0);
  if (existing > 0 && !force) {
    return { skipped: true, reason: 'database already has users' };
  }
  if (force) {
    tx(() => {
      for (const table of TABLES_IN_DELETE_ORDER) {
        run(`DELETE FROM ${table}`);
      }
      run("DELETE FROM sqlite_sequence WHERE name IN ('users','posts','events','orders','services','cases','leads','membership_plans','memberships','ai_benefits','redemptions','points_ledger','points_rules','promo_codes','event_registrations','connections','projects','comments','verification_codes')");
    });
  }

  const defaultPassword = hashPassword('Demo@123456');
  const adminPassword = hashPassword('Admin@123456');
  const userIds = {};
  const planIds = {};
  const eventIds = {};
  const serviceIds = {};

  function insertUser(key, data) {
    const created = data.created_at || daysAgo(1);
    const info = run(
      `INSERT INTO users (email, phone, password_hash, name, avatar, headline, occupation, company, location, bio, website,
        role, status, member_no, identity_tags, need_tags, skills, privacy, points, ai_tokens, profile_completed, created_at, last_active_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      data.email || null,
      data.phone || null,
      data.password || defaultPassword,
      data.name,
      data.avatar || '',
      data.headline || '',
      data.occupation || '',
      data.company || '',
      data.location || '',
      data.bio || '',
      data.website || '',
      data.role || 'user',
      data.status || 'active',
      '',
      JSON.stringify(data.identity_tags || []),
      JSON.stringify(data.need_tags || []),
      JSON.stringify(data.skills || []),
      JSON.stringify({
        show_phone: Boolean(data.show_phone),
        show_email: Boolean(data.show_email),
        show_location: true,
        allow_connect: data.allow_connect !== false,
        show_projects: true,
      }),
      data.points || 0,
      data.ai_tokens || 0,
      data.profile_completed ? 1 : 0,
      created,
      data.last_active_at || daysAgo(0, 1),
    );
    const id = info.lastInsertRowid;
    const year = new Date(created).getFullYear();
    run('UPDATE users SET member_no = ? WHERE id = ?', `AG${year}${String(id).padStart(6, '0')}`, id);
    userIds[key] = id;
    return id;
  }

  const users = [
    {
      key: 'admin',
      data: {
        email: 'admin@aigravity.cn',
        password: adminPassword,
        name: 'Gravity Admin',
        headline: 'AI 引力场 · 运营与增长负责人',
        occupation: '社区运营',
        company: 'AI 引力场',
        location: '深圳',
        bio: '负责 AI 引力场的内容、会员与线下活动运营。',
        role: 'admin',
        identity_tags: ['AI 创业者', '内容创作者'],
        need_tags: ['线下活动合作'],
        created_at: daysAgo(40),
        profile_completed: true,
      },
    },
    {
      key: 'demo',
      data: {
        email: 'demo@aigravity.cn',
        name: '林知远',
        headline: '用 Agent 重做跨境电商的选品与客服',
        occupation: '创始人 / CEO',
        company: 'Orbit Labs',
        location: '深圳',
        bio: '连续创业者，正在做一款面向跨境卖家的 AI 选品与客服 Agent。相信小团队 + AI 可以撬动大市场，正在寻找技术与出海路上同频的伙伴。',
        website: 'https://orbitlabs.example.com',
        identity_tags: ['AI 创业者', '产品经理'],
        need_tags: ['寻找技术合伙人', '出海资源对接', '寻找项目投资'],
        skills: ['LLM 应用', 'Agent', '增长', '出海'],
        points: 185,
        ai_tokens: 1200000,
        created_at: daysAgo(32),
        last_active_at: daysAgo(0, 0.2),
        profile_completed: true,
      },
    },
    {
      key: 'zhou',
      data: {
        email: 'zhou@example.com',
        name: '周予安',
        headline: 'Agent + RAG 全栈开发者，寻找有意思的产品',
        occupation: '独立开发者',
        company: '独立开发',
        location: '杭州',
        bio: '7 年全栈经验，近两年专注 Agent 与 RAG 工程化。做过开发者工具、客服机器人和知识库产品，喜欢从 0 到 1 把想法跑起来。',
        identity_tags: ['开发者', 'AI 创业者'],
        need_tags: ['寻找商业合伙人', 'AI 技术交流'],
        skills: ['LLM 应用', 'Agent', 'RAG', 'Python', 'React'],
        points: 430,
        ai_tokens: 5000000,
        created_at: daysAgo(28),
        profile_completed: true,
      },
    },
    {
      key: 'su',
      data: {
        email: 'su@example.com',
        name: '苏念',
        headline: '早期投资人 @ 潮汐资本，关注 AI Agent 与企业服务',
        occupation: '投资总监',
        company: '潮汐资本',
        location: '上海',
        bio: '看 AI 应用层与 Agent 方向，从种子到 A 轮。偏爱有真实付费场景、团队懂行业的创业者，欢迎带着数据和思考来聊。',
        identity_tags: ['投资人'],
        need_tags: ['AI 技术交流', '线下活动合作'],
        skills: ['融资', '增长'],
        points: 260,
        created_at: daysAgo(26),
        profile_completed: true,
      },
    },
    {
      key: 'chen',
      data: {
        email: 'chen@example.com',
        name: '陈一鸣',
        headline: '企业知识库产品经理，正在探索 AI Workflow',
        occupation: '高级产品经理',
        company: '云启智能',
        location: '北京',
        bio: '负责企业知识库与协作产品，最近在研究和落地 AI Workflow。想认识更多一线做 Agent 落地的朋友。',
        identity_tags: ['产品经理'],
        need_tags: ['AI 技术交流', '产品内测共创'],
        skills: ['产品设计', 'LLM 应用'],
        points: 60,
        created_at: daysAgo(22),
        profile_completed: true,
      },
    },
    {
      key: 'maya',
      data: {
        email: 'maya@example.com',
        name: 'Maya Chen',
        headline: 'Go-to-market for AI products in Southeast Asia',
        occupation: '出海业务负责人',
        company: 'Nimbus AI',
        location: '新加坡',
        bio: '在新加坡做 AI 产品的东南亚 GTM，熟悉本地渠道、支付与合规。喜欢把中国团队的 AI 产品带到 SEA，也帮本地企业找到合适的 AI 方案。',
        identity_tags: ['出海业务负责人', 'AI 创业者'],
        need_tags: ['出海资源对接', '寻找商业合伙人'],
        skills: ['出海', '增长', '品牌'],
        points: 380,
        ai_tokens: 5000000,
        created_at: daysAgo(20),
        profile_completed: true,
      },
    },
    {
      key: 'he',
      data: {
        email: 'he@example.com',
        name: '何嘉木',
        headline: '计算机系大三，做 AI 应用也做开源',
        occupation: '高校学生 / 研究者',
        company: '中山大学',
        location: '广州',
        bio: '对 Agent 与多模态应用很感兴趣，做过几个校园项目，也在维护一个小型开源工具。希望认识创业团队，找一份能真正做事的实习。',
        identity_tags: ['高校学生', '研究者'],
        need_tags: ['寻找技术合伙人', 'AI 技术交流', '招聘与求职'],
        skills: ['Python', 'RAG', 'LLM 应用'],
        points: 95,
        created_at: daysAgo(17),
        profile_completed: true,
      },
    },
    {
      key: 'gu',
      data: {
        email: 'gu@example.com',
        name: '顾清',
        headline: '设计师，想把 AI 工具做得更有审美',
        occupation: '产品设计师',
        company: '自由职业',
        location: '深圳',
        bio: '品牌与产品设计背景，服务过多个 SaaS 与消费品牌。正在做一款面向独立开发者的 AI 视觉工具，需要一位技术合伙人一起把原型跑通。',
        identity_tags: ['设计师'],
        need_tags: ['寻找技术合伙人', '线下活动合作'],
        skills: ['产品设计', '品牌'],
        points: 140,
        created_at: daysAgo(15),
        profile_completed: true,
      },
    },
    {
      key: 'zhao',
      data: {
        email: 'zhao@example.com',
        name: '赵屿',
        headline: '制造业数字化负责人，正在找可落地的 AI 方案',
        occupation: '数字化负责人',
        company: '恒屿制造',
        location: '上海',
        bio: '在传统制造业负责数字化与供应链系统，正在评估 AI 在质检、排产和客服上的落地机会。希望接触有行业经验的团队。',
        identity_tags: ['企业数字化负责人'],
        need_tags: ['企业 AI 转型咨询', 'AI 技术交流'],
        skills: ['供应链', '增长'],
        points: 35,
        created_at: daysAgo(11),
        profile_completed: true,
      },
    },
    {
      key: 'che',
      data: {
        email: 'che@example.com',
        name: '阿澈',
        headline: 'AI 内容创作者，记录一线 Builder 的真实故事',
        occupation: '内容创作者',
        company: '个人 IP',
        location: '成都',
        bio: '做了三年科技内容，现在专注访谈 AI 创业者与开发者。正在策划一档《Builder 现场》系列，欢迎推荐或自荐。',
        identity_tags: ['内容创作者'],
        need_tags: ['线下活动合作', '产品内测共创'],
        skills: ['品牌', '增长'],
        points: 120,
        created_at: daysAgo(8),
        profile_completed: true,
      },
    },
    {
      key: 'shen',
      data: {
        email: 'shen@example.com',
        name: '沈星',
        headline: '后端工程师，周末做独立产品',
        occupation: '高级后端工程师',
        company: '某互联网公司',
        location: '北京',
        bio: '做分布式系统和高并发后端，周末在尝试独立产品。想认识做产品与增长的朋友，一起做点小东西。',
        identity_tags: ['开发者'],
        need_tags: ['寻找商业合伙人', 'AI 技术交流'],
        skills: ['Python', 'RAG', 'LLM 应用'],
        points: 55,
        created_at: daysAgo(5),
        profile_completed: true,
      },
    },
  ];
  for (const u of users) insertUser(u.key, u.data);

  /* ------------------------------- membership plans ------------------------------ */
  const plansData = [
    {
      code: 'explorer',
      name: '探索会员',
      name_en: 'Explorer',
      tagline: '先走进来，感受 AI 创造者的引力场',
      tagline_en: 'Step into the orbit of AI builders.',
      price_cents: 0,
      original_price_cents: 0,
      duration_days: 0,
      level: 0,
      badge: 'EXPLORER',
      accent: '#8B8F9A',
      recommended: 0,
      active: 1,
      sort: 1,
      benefits: [
        { zh: '浏览社区动态、人脉与活动', en: 'Browse community feed, members and events' },
        { zh: '发布动态、评论与连接成员', en: 'Post updates, comment and connect with members' },
        { zh: '报名免费线下活动', en: 'Register for free offline events' },
        { zh: '每日签到与积分任务', en: 'Daily check-in and points tasks' },
        { zh: '基础 AI 权益兑换资格', en: 'Access to basic AI benefit redemptions' },
      ],
    },
    {
      code: 'pro_monthly',
      name: 'Pro 连接者 · 月卡',
      name_en: 'Pro Connector · Monthly',
      tagline: '认识对的人，拿到对的资源',
      tagline_en: 'Meet the right people. Get the right resources.',
      price_cents: 9900,
      original_price_cents: 11800,
      duration_days: 30,
      level: 1,
      badge: 'PRO',
      accent: '#C8FF3D',
      recommended: 0,
      active: 1,
      sort: 2,
      benefits: [
        { zh: '全部付费活动会员价（最高省 40%）', en: 'Member pricing on all paid events (up to 40% off)' },
        { zh: '每月 100 万 AI Token 权益礼包', en: '1M AI tokens benefit pack every month' },
        { zh: 'Pro 会员专属徽章与电子会员卡', en: 'Pro badge and digital membership card' },
        { zh: '社区置顶曝光与资源匹配优先推荐', en: 'Priority listing and featured resource matching' },
        { zh: '线下活动优先席位', en: 'Priority seating at offline events' },
        { zh: '专属会员活动与闭门交流', en: 'Invite-only member meetups' },
      ],
    },
    {
      code: 'pro_annual',
      name: 'Pro 连接者 · 年卡',
      name_en: 'Pro Connector · Annual',
      tagline: '长期主义者的年度连接计划',
      tagline_en: 'An annual plan for builders who play the long game.',
      price_cents: 79900,
      original_price_cents: 118800,
      duration_days: 365,
      level: 1,
      badge: 'PRO',
      accent: '#C8FF3D',
      recommended: 1,
      active: 1,
      sort: 3,
      benefits: [
        { zh: '包含 Pro 月卡全部权益', en: 'Everything in Pro Monthly' },
        { zh: '相当于 ¥66/月，比月卡省 ¥389', en: 'Only ¥66/month — save ¥389 a year' },
        { zh: '全年 12 场会员专属闭门夜', en: '12 members-only salons throughout the year' },
        { zh: '年度 AI 工具 Token 礼包（价值 ¥800）', en: 'Annual AI tool token pack (worth ¥800)' },
        { zh: '2 次 1v1 资源对接顾问服务', en: 'Two 1:1 resource matching sessions' },
        { zh: '优先获得活动演讲 / 展示机会', en: 'Priority for demo and speaking slots' },
      ],
    },
    {
      code: 'founder_annual',
      name: 'Founder 共创者 · 年卡',
      name_en: 'Founder Circle · Annual',
      tagline: '给正在把 AI 做成事业的你',
      tagline_en: 'For founders turning AI into a real business.',
      price_cents: 199900,
      original_price_cents: 358800,
      duration_days: 365,
      level: 2,
      badge: 'FOUNDER',
      accent: '#4D5DFF',
      recommended: 0,
      active: 1,
      sort: 4,
      benefits: [
        { zh: '包含 Pro 年卡全部权益', en: 'Everything in Pro Annual' },
        { zh: 'Founder 闭门私董会（每季度 1 次）', en: 'Quarterly Founder-only board sessions' },
        { zh: '1v1 融资 / 产业资源对接（每季度 1 次）', en: 'Quarterly 1:1 fundraising & BD matching' },
        { zh: '每季度 AI 工具 Token 礼包', en: 'Quarterly AI tool token pack' },
        { zh: '品牌联合曝光与案例共创', en: 'Co-branded exposure and case study' },
        { zh: '活动合作、演讲嘉宾优先推荐', en: 'Priority for event partnerships and speaking' },
        { zh: 'Founder 专属社群与年度共创晚宴', en: 'Founder-only circle and annual dinner' },
      ],
    },
  ];
  for (const p of plansData) {
    const info = run(
      `INSERT INTO membership_plans (code, name, name_en, tagline, tagline_en, price_cents, original_price_cents, duration_days, level, badge, accent, benefits, recommended, active, sort, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p.code,
      p.name,
      p.name_en,
      p.tagline,
      p.tagline_en,
      p.price_cents,
      p.original_price_cents,
      p.duration_days,
      p.level,
      p.badge,
      p.accent,
      JSON.stringify(p.benefits),
      p.recommended,
      p.active,
      p.sort,
      daysAgo(45),
    );
    planIds[p.code] = info.lastInsertRowid;
  }

  /* ----------------------------------- projects ---------------------------------- */
  const projects = [
    [userIds.demo, 'Orbit Copilot · 跨境选品 Agent', '创始人 / 产品', '面向 Amazon / TikTok Shop 卖家的 AI 选品助手，自动抓取评论洞察、生成选品报告并给出备货建议。', 'https://orbitlabs.example.com', '2025-03', '至今'],
    [userIds.demo, '跨境客服 Copilot', '产品负责人', '多语言客服 Agent，覆盖售前咨询、物流查询与售后工单，已服务 30+ 卖家团队。', '', '2024-08', '2025-02'],
    [userIds.zhou, 'EvalFlow · RAG 评估流水线', '作者', '开源 RAG 评估工具，支持自动生成测试集、召回率 / 忠实度评估与回归对比。', 'https://github.com/example/evalflow', '2025-06', '至今'],
    [userIds.zhou, 'Knot · 个人知识库 Agent', '独立开发者', '把笔记、网页和播客变成可对话的第二大脑，支持引用溯源。', '', '2025-01', '2025-09'],
    [userIds.maya, 'SEA AI GTM Playbook', '发起人', '整理东南亚六国 AI 产品的渠道、支付、合规与本地化增长案例库。', '', '2025-09', '至今'],
    [userIds.gu, 'Muse · AI 品牌视觉工具', '设计合伙人', '为独立开发者与一人公司提供从 Logo、配色到落地页的一站式 AI 品牌视觉生成。', '', '2025-11', '至今'],
  ];
  for (const p of projects) {
    run(
      'INSERT INTO projects (user_id, title, role, description, link, start_date, end_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ...p,
      daysAgo(20),
    );
  }

  /* ---------------------------------- memberships --------------------------------- */
  const membershipSeeds = [
    ['demo', 'pro_annual', daysAgo(65), daysAhead(300), 1],
    ['zhou', 'founder_annual', daysAgo(48), daysAhead(317), 2],
    ['maya', 'founder_annual', daysAgo(35), daysAhead(330), 2],
    ['su', 'pro_annual', daysAgo(24), daysAhead(341), 1],
    ['gu', 'pro_monthly', daysAgo(9), daysAhead(21), 1],
    ['che', 'pro_monthly', daysAgo(4), daysAhead(26), 1],
  ];
  const orderSeeds = [
    ['demo', 'membership', 'pro_annual', '会员订阅 · Pro 连接者 · 年卡', 79900, daysAgo(65)],
    ['zhou', 'membership', 'founder_annual', '会员订阅 · Founder 共创者 · 年卡', 199900, daysAgo(48)],
    ['maya', 'membership', 'founder_annual', '会员订阅 · Founder 共创者 · 年卡', 199900, daysAgo(35)],
    ['su', 'membership', 'pro_annual', '会员订阅 · Pro 连接者 · 年卡', 79900, daysAgo(24)],
    ['gu', 'membership', 'pro_monthly', '会员订阅 · Pro 连接者 · 月卡', 9900, daysAgo(9)],
    ['che', 'membership', 'pro_monthly', '会员订阅 · Pro 连接者 · 月卡', 9900, daysAgo(4)],
  ];
  for (const m of membershipSeeds) {
    const plan = get('SELECT * FROM membership_plans WHERE code = ?', m[1]);
    const orderInfo = run(
      `INSERT INTO orders (order_no, user_id, type, ref_id, title, original_amount_cents, amount_cents, discount_cents, promo_code, status, pay_channel, transaction_id, paid_at, meta, created_at)
       VALUES (?, ?, 'membership', ?, ?, ?, ?, 0, '', 'paid', 'mock', ?, ?, ?, ?)`,
      orderNo('MEM'),
      userIds[m[0]],
      plan.id,
      `会员订阅 · ${plan.name}`,
      plan.price_cents,
      plan.price_cents,
      `SEED-${randomToken(4)}`,
      m[2],
      JSON.stringify({ plan_id: plan.id, plan_code: plan.code, duration_days: plan.duration_days }),
      m[2],
    );
    run(
      `INSERT INTO memberships (user_id, plan_id, plan_code, status, start_at, expires_at, auto_renew, order_id, created_at)
       VALUES (?, ?, ?, 'active', ?, ?, 1, ?, ?)`,
      userIds[m[0]],
      plan.id,
      plan.code,
      m[2],
      m[3],
      orderInfo.lastInsertRowid,
      m[2],
    );
  }

  /* --------------------------------- points rules -------------------------------- */
  const rules = [
    ['daily_checkin', '每日签到', 5, 'daily', '每天签到一次，连续参与社区不中断', 1],
    ['complete_profile', '完善个人资料', 50, 'once', '补全职业、简介与身份标签，让大家更了解你', 2],
    ['publish_post', '发布社区动态', 10, 'daily', '每天发布一条有价值的动态或资源需求', 3],
    ['join_event', '报名线下活动', 20, 'unlimited', '每报名一场活动可获得一次积分奖励', 4],
    ['event_checkin', '现场签到', 15, 'unlimited', '到达活动现场并完成二维码核销', 5],
  ];
  for (const r of rules) {
    run(
      'INSERT INTO points_rules (code, name, points, frequency, description, active, sort, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      ...r,
      daysAgo(45),
    );
  }

  const benefits = [
    ['通用大模型 Token 包 · 100 万 Token', 'Universal LLM Token Pack · 1M', 'OpenAI-Compatible', '适用于主流 OpenAI 兼容接口的通用 Token 包，兑换后自动发放到账户。', 200, 1000000, 'token', 200, 'cpu', 'auto', 1],
    ['通用大模型 Token 包 · 500 万 Token', 'Universal LLM Token Pack · 5M', 'OpenAI-Compatible', '更高额度的 Token 包，适合正在密集开发与测试的团队。', 800, 5000000, 'token', 60, 'zap', 'auto', 2],
    ['图像生成算力包 · 500 次', 'Image Generation Credit · 500', 'Vision Lab', '支持文生图与图生图工作流，运营审核后发放兑换凭证。', 120, 0, 'credit', 100, 'image', 'manual', 3],
    ['AI 编程助手 7 天体验券', 'AI Coding Assistant · 7-Day Pass', 'CodePilot', '代码补全、重构与单测生成，适合快速验证新项目。', 80, 0, 'coupon', 150, 'terminal', 'manual', 4],
    ['创业者 AI 诊断 1v1 · 45 分钟', 'Founder AI Diagnosis 1v1 · 45 min', 'AI Gravity', '由社区顾问与你梳理 AI 产品定位、数据与落地路径。', 600, 0, 'service', 20, 'compass', 'manual', 5],
  ];
  for (const b of benefits) {
    run(
      `INSERT INTO ai_benefits (title, title_en, provider, description, cost_points, token_amount, kind, stock, icon, fulfillment, active, sort, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      ...b,
      daysAgo(30),
    );
  }

  // demo 的积分与兑换记录
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 50, 50, 'task', 'complete_profile', '完善个人资料', '', ?)`,
    userIds.demo,
    daysAgo(31),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 15, 65, 'event', 'event_checkin', '现场签到：Gravity Summit 2026', 'event:seed', ?)`,
    userIds.demo,
    daysAgo(24),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 20, 85, 'event', 'join_event', '报名活动：Gravity Summit 2026', 'event:seed', ?)`,
    userIds.demo,
    daysAgo(25),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 10, 95, 'task', 'publish_post', '发布社区动态', '', ?)`,
    userIds.demo,
    daysAgo(2),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 10, 105, 'task', 'publish_post', '发布社区动态', '', ?)`,
    userIds.demo,
    daysAgo(1),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 5, 110, 'checkin', 'daily_checkin', '每日签到', '', ?)`,
    userIds.demo,
    daysAgo(0, 2),
  );
  // 调整剩余 demo 积分以对齐展示余额
  run('UPDATE users SET points = 185 WHERE id = ?', userIds.demo);
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, 275, 385, 'task', 'community_contributor', '社区共建者奖励', '', ?)`,
    userIds.demo,
    daysAgo(0, 1),
  );
  const tokenBenefit = get("SELECT * FROM ai_benefits WHERE kind = 'token' ORDER BY id ASC LIMIT 1");
  run(
    `INSERT INTO redemptions (redemption_no, user_id, benefit_id, cost_points, status, voucher_code, payload, created_at)
     VALUES (?, ?, ?, ?, 'fulfilled', ?, ?, ?)`,
    `RDMSEED${Date.now()}`,
    userIds.demo,
    tokenBenefit.id,
    tokenBenefit.cost_points,
    'TOK-DEMO-7K9M-2XQ4',
    JSON.stringify({
      provider: 'mock',
      mode: 'mock',
      token_amount: 1000000,
      model: 'gravity-demo',
      issued_at: daysAgo(6),
      expires_at: daysAhead(24),
      note: '种子数据：演示环境签发',
    }),
    daysAgo(6),
  );
  run(
    `INSERT INTO points_ledger (user_id, amount, balance_after, kind, rule_code, description, ref_id, created_at)
     VALUES (?, -200, 185, 'redeem', 'redeem', '兑换：通用大模型 Token 包 · 100 万 Token', ?, ?)`,
    userIds.demo,
    String(tokenBenefit.id),
    daysAgo(6),
  );
  run('UPDATE users SET points = 185 WHERE id = ?', userIds.demo);

  /* ----------------------------------- events ------------------------------------ */
  const eventsData = [
    {
      key: 'closing',
      title: 'AI 产品闭门夜：从 Demo 到第一笔收入',
      title_en: 'AI Product Night: From Demo to First Revenue',
      category: 'Meetup',
      city: '深圳',
      venue: '南山 · 引力空间',
      address: '深圳市南山区科苑南路 3099 号中国储能大厦 12F',
      cover_style: 'aurora',
      start_at: shanghaiTime(14, 19, 0),
      end_at: shanghaiTime(14, 21, 30),
      capacity: 40,
      price_cents: 19900,
      member_price_cents: 14900,
      summary: '4 位正在收钱的 AI 产品创始人，拆解从 0 到 1 的真实路径、定价与踩坑。',
      description: '这不是一场路演，也不是一场泛泛而谈的行业趋势分享。\n\n我们邀请 4 位已经拿到第一笔收入的 AI 产品创始人，用 25 分钟讲清楚一个具体问题：你的产品怎么找到第一批愿意付费的用户？\n\n现场设有闭门交流环节，仅限 40 席。Pro / Founder 会员享专属票价与优先席位。',
      agenda: [
        { time: '19:00', title: '签到与自由交流', speaker: '' },
        { time: '19:30', title: '从 0 到 1：AI 产品的第一批付费用户', speaker: '林知远 · Orbit Labs' },
        { time: '20:10', title: '定价实验：订阅、按量还是按结果收费？', speaker: '周予安 · EvalFlow' },
        { time: '20:50', title: '圆桌：Demo 之后，最容易踩的 5 个坑', speaker: '全体嘉宾' },
        { time: '21:20', title: '自由交流与资源对接', speaker: '' },
      ],
      speakers: [
        { name: '林知远', role: 'Orbit Labs 创始人', bio: '跨境选品 Agent，服务 30+ 卖家团队。', avatar: '' },
        { name: '周予安', role: 'EvalFlow 作者 / 独立开发者', bio: 'Agent + RAG 全栈开发者。', avatar: '' },
        { name: '顾清', role: 'Muse 设计合伙人', bio: 'AI 品牌视觉工具创业者。', avatar: '' },
      ],
      status: 'published',
    },
    {
      key: 'brunch',
      title: 'Builder Brunch · 深圳湾',
      title_en: 'Builder Brunch · Shenzhen Bay',
      category: 'Brunch',
      city: '深圳',
      venue: '深圳湾 · 海岸城露台',
      address: '深圳市南山区文心五路 33 号海岸城露台',
      cover_style: 'lime',
      start_at: shanghaiTime(27, 10, 30),
      end_at: shanghaiTime(27, 13, 0),
      capacity: 30,
      price_cents: 0,
      member_price_cents: 0,
      summary: '周末早午餐 + 无主题开放麦。带上你正在做的东西，认识 30 位同频 Builder。',
      description: '每月一次的 Builder Brunch，没有 PPT，也没有嘉宾席。\n\n每个人用 60 秒介绍自己正在做的事和当下最需要的一个资源，剩下的时间交给自由交流。免费参加，名额 30 人，Pro 会员优先。',
      agenda: [
        { time: '10:30', title: '早午餐与签到', speaker: '' },
        { time: '11:00', title: '60 秒开放麦：你正在做什么？', speaker: '全体参与者' },
        { time: '11:40', title: '自由交流与资源互换', speaker: '' },
      ],
      speakers: [],
      status: 'published',
    },
    {
      key: 'workshop',
      title: 'AI 出海增长工作坊：从 0 到第一个海外客户',
      title_en: 'AI Go-Global Growth Workshop',
      category: 'Workshop',
      city: '杭州',
      venue: '西湖区 · 云栖空间',
      address: '杭州市西湖区文三路 478 号云栖空间 3F',
      cover_style: 'blue',
      start_at: shanghaiTime(40, 14, 0),
      end_at: shanghaiTime(40, 17, 30),
      capacity: 50,
      price_cents: 29900,
      member_price_cents: 19900,
      summary: '3 小时实战工作坊：定位、落地页、冷启动渠道与海外支付合规，带着你的产品来改。',
      description: '面向准备或正在出海的 AI 产品团队。\n\n工作坊采用「讲解 + 现场练习 + 点评」的形式，请带上你的产品链接或落地页草稿。结束后你会带走一版可执行的 30 天出海增长计划。',
      agenda: [
        { time: '14:00', title: '出海定位：谁是你的第一个海外用户', speaker: 'Maya Chen · Nimbus AI' },
        { time: '15:00', title: '落地页与定价的本地化改造', speaker: 'Maya Chen' },
        { time: '16:00', title: '冷启动渠道实战与现场点评', speaker: '全体参与者' },
        { time: '17:00', title: 'Q&A 与资源对接', speaker: '' },
      ],
      speakers: [
        { name: 'Maya Chen', role: 'Nimbus AI 出海业务负责人', bio: '负责东南亚市场 GTM、渠道与支付合规。', avatar: '' },
      ],
      status: 'published',
    },
    {
      key: 'summit',
      title: 'Gravity Summit 2026 · 年度 AI 创造者大会',
      title_en: 'Gravity Summit 2026 · Annual AI Builders Conference',
      category: 'Summit',
      city: '深圳',
      venue: '深圳湾 · 创新剧场',
      address: '深圳市南山区滨海大道 3001 号',
      cover_style: 'ink',
      start_at: shanghaiTime(-25, 9, 30),
      end_at: shanghaiTime(-25, 18, 0),
      capacity: 300,
      price_cents: 49900,
      member_price_cents: 39900,
      summary: '一天 12 场分享、3 场圆桌与 20 个 Builder 展位，年度 AI 创造者聚会。',
      description: 'Gravity Summit 是 AI 引力场的年度大会。2026 年我们围绕「Agent 落地」「AI 出海」「一人公司」三个主题，请来 30 位一线 Builder 分享真实经验。\n\n活动已结束，感谢所有参与者。',
      agenda: [
        { time: '09:30', title: '开场与年度回顾', speaker: 'AI 引力场' },
        { time: '10:00', title: 'Agent 落地的一年：哪些场景真的跑通了', speaker: '林知远' },
        { time: '14:00', title: 'AI 出海：SEA 市场的机会与坑', speaker: 'Maya Chen' },
        { time: '16:30', title: 'Builder 开放麦与颁奖', speaker: '' },
      ],
      speakers: [
        { name: '林知远', role: 'Orbit Labs 创始人', bio: '', avatar: '' },
        { name: 'Maya Chen', role: 'Nimbus AI 出海业务负责人', bio: '', avatar: '' },
      ],
      status: 'published',
    },
    {
      key: 'founder',
      title: 'Founder 闭门私董会 · Q1',
      title_en: 'Founder Circle Board · Q1',
      category: 'Meetup',
      city: '深圳',
      venue: '待定',
      address: '',
      cover_style: 'coral',
      start_at: shanghaiTime(55, 14, 0),
      end_at: shanghaiTime(55, 17, 0),
      capacity: 12,
      price_cents: 0,
      member_price_cents: 0,
      summary: '仅限 Founder 会员。围绕增长、融资与组织三个议题的闭门讨论。',
      description: '内部筹备中，仅面向 Founder 共创者开放。',
      agenda: [],
      speakers: [],
      status: 'draft',
    },
  ];
  for (const e of eventsData) {
    const info = run(
      `INSERT INTO events (title, title_en, category, city, venue, address, cover_style, start_at, end_at, capacity, price_cents, member_price_cents, summary, description, agenda, speakers, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      e.title,
      e.title_en,
      e.category,
      e.city,
      e.venue,
      e.address,
      e.cover_style,
      e.start_at,
      e.end_at,
      e.capacity,
      e.price_cents,
      e.member_price_cents,
      e.summary,
      e.description,
      JSON.stringify(e.agenda),
      JSON.stringify(e.speakers),
      e.status,
      daysAgo(18),
    );
    eventIds[e.key] = info.lastInsertRowid;
  }

  function addRegistration(eventKey, userKey, status = 'registered', { priceCents = 0, ticketType = 'standard', createdAt = daysAgo(5) } = {}) {
    const eventId = eventIds[eventKey];
    const info = run(
      `INSERT INTO event_registrations (event_id, user_id, ticket_no, ticket_type, price_cents, order_id, qr_token, status, checked_in_at, checked_in_by, answers, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, '{}', ?)`,
      eventId,
      userIds[userKey],
      ticketNo(),
      ticketType,
      priceCents,
      randomToken(20),
      status,
      status === 'checked_in' ? daysAgo(24, 1) : null,
      status === 'checked_in' ? userIds.admin : null,
      createdAt,
    );
    if (priceCents > 0) {
      const ev = get('SELECT * FROM events WHERE id = ?', eventId);
      const ord = run(
        `INSERT INTO orders (order_no, user_id, type, ref_id, title, original_amount_cents, amount_cents, discount_cents, promo_code, status, pay_channel, transaction_id, paid_at, meta, created_at)
         VALUES (?, ?, 'event', ?, ?, ?, ?, 0, '', 'paid', 'mock', ?, ?, ?, ?)`,
        orderNo('EVT'),
        userIds[userKey],
        eventId,
        `活动票务 · ${ev.title}`,
        priceCents,
        priceCents,
        `SEED-${randomToken(4)}`,
        createdAt,
        JSON.stringify({ event_id: eventId, ticket_type: ticketType, base_price_cents: priceCents, answers: {} }),
        createdAt,
      );
      run('UPDATE event_registrations SET order_id = ? WHERE id = ?', ord.lastInsertRowid, info.lastInsertRowid);
    }
  }
  addRegistration('summit', 'demo', 'checked_in', { priceCents: 39900, ticketType: 'member', createdAt: daysAgo(28) });
  addRegistration('summit', 'zhou', 'checked_in', { priceCents: 39900, ticketType: 'member', createdAt: daysAgo(28) });
  addRegistration('summit', 'maya', 'checked_in', { priceCents: 39900, ticketType: 'member', createdAt: daysAgo(27) });
  addRegistration('summit', 'su', 'registered', { priceCents: 39900, ticketType: 'member', createdAt: daysAgo(26) });
  addRegistration('closing', 'demo', 'registered', { priceCents: 14900, ticketType: 'member', createdAt: daysAgo(3) });
  addRegistration('closing', 'zhou', 'registered', { priceCents: 14900, ticketType: 'member', createdAt: daysAgo(2) });
  addRegistration('closing', 'gu', 'registered', { priceCents: 14900, ticketType: 'member', createdAt: daysAgo(1) });
  addRegistration('closing', 'chen', 'registered', { priceCents: 19900, ticketType: 'standard', createdAt: daysAgo(1) });
  addRegistration('brunch', 'demo', 'registered', { priceCents: 0, ticketType: 'free', createdAt: daysAgo(1) });
  addRegistration('brunch', 'he', 'registered', { priceCents: 0, ticketType: 'free', createdAt: daysAgo(1) });
  addRegistration('brunch', 'che', 'registered', { priceCents: 0, ticketType: 'free', createdAt: daysAgo(0) });
  addRegistration('workshop', 'maya', 'registered', { priceCents: 19900, ticketType: 'member', createdAt: daysAgo(1) });
  addRegistration('workshop', 'shen', 'registered', { priceCents: 29900, ticketType: 'standard', createdAt: daysAgo(0) });

  /* ------------------------------ services & cases ------------------------------- */
  const servicesData = [
    {
      key: 'diagnose',
      title: 'AI 战略与产品诊断',
      title_en: 'AI Strategy & Product Diagnosis',
      category: '战略咨询',
      summary: '用一场深度诊断，帮你看清 AI 产品的机会、定位与 90 天优先级。',
      summary_en: 'A deep-dive session to clarify your AI product opportunity, positioning and 90-day priorities.',
      description: '适合已经有一个 AI 产品想法或早期产品的团队。由社区导师与行业顾问共同参与，从用户、场景、数据、模型与商业模式五个维度做系统诊断。',
      deliverables: ['2 小时深度诊断会', 'AI 机会地图与优先级矩阵', '90 天落地路线图', '会后 7 天书面答疑'],
      price_from_cents: 680000,
      icon: 'compass',
      featured: 1,
      sort: 1,
    },
    {
      key: 'brand',
      title: 'AI 品牌与增长全案',
      title_en: 'AI Brand & Growth Program',
      category: '品牌增长',
      summary: '从定位、视觉到内容与投放，为 AI 产品搭建一套可复用的增长系统。',
      summary_en: 'Positioning, identity, content and acquisition — a reusable growth system for AI products.',
      description: '面向 AI 产品与 AI 原生品牌，8 周完成品牌定位、视觉识别、官网落地页、内容矩阵与冷启动投放方案，并陪跑首轮 launch。',
      deliverables: ['品牌定位与叙事手册', '视觉识别与官网落地页设计', '30 天内容与冷启动计划', '首轮 Launch 陪跑'],
      price_from_cents: 2980000,
      icon: 'megaphone',
      featured: 1,
      sort: 2,
    },
    {
      key: 'tech',
      title: 'AI 技术架构与模型落地',
      title_en: 'AI Architecture & Model Deployment',
      category: '技术落地',
      summary: '从 PoC 到生产：Agent / RAG 架构、评测体系、成本优化与团队搭建。',
      summary_en: 'From PoC to production: Agent / RAG architecture, evals, cost optimization and team setup.',
      description: '由一线 AI 工程师团队交付。适合想把大模型真正接入业务系统的企业或创业团队，重点关注可评测、可观测、可控成本与数据安全。',
      deliverables: ['现有架构评估报告', 'Agent / RAG 技术方案', '评测与成本优化清单', '4 周落地陪跑'],
      price_from_cents: 4980000,
      icon: 'cpu',
      featured: 0,
      sort: 3,
    },
    {
      key: 'capital',
      title: '融资与资源对接',
      title_en: 'Fundraising & Resource Matching',
      category: '资源对接',
      summary: '帮你梳理融资叙事、对接合适的投资人与产业资源。',
      summary_en: 'Sharpen your fundraising narrative and get matched with the right investors and partners.',
      description: '面向种子轮到 A 轮的 AI 创业团队，提供 BP 诊断、数据室梳理、投资人名单匹配与模拟路演，也可按需对接产业落地资源。',
      deliverables: ['BP 与融资叙事诊断', '目标投资人 / 产业资源清单', '1 次模拟路演与反馈', '定向引荐（按需）'],
      price_from_cents: 1980000,
      icon: 'handshake',
      featured: 0,
      sort: 4,
    },
  ];
  for (const s of servicesData) {
    const info = run(
      `INSERT INTO services (title, title_en, category, summary, summary_en, description, deliverables, price_from_cents, icon, featured, active, sort, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      s.title,
      s.title_en,
      s.category,
      s.summary,
      s.summary_en,
      s.description,
      JSON.stringify(s.deliverables),
      s.price_from_cents,
      s.icon,
      s.featured,
      s.sort,
      daysAgo(30),
    );
    serviceIds[s.key] = info.lastInsertRowid;
  }

  const casesData = [
    {
      service_id: serviceIds.brand,
      title: '从 0 到 1：跨境 AI 选品工具的首发增长',
      client: 'Orbit Labs',
      industry: '跨境电商 SaaS',
      summary: '重新定位为「跨境卖家的选品副驾驶」，上线 6 周获得 1,200 位注册卖家，首月付费转化率 8.4%。',
      metrics: [
        { value: '1,200+', label: '6 周注册卖家' },
        { value: '8.4%', label: '首月付费转化' },
        { value: '3.2x', label: '试用申请增长' },
      ],
      tags: ['品牌定位', '冷启动', 'SaaS'],
      cover_style: 'lime',
      sort: 1,
    },
    {
      service_id: serviceIds.tech,
      title: '制造企业质检 Agent：从人工抽检到实时闭环',
      client: '恒屿制造',
      industry: '先进制造',
      summary: '搭建多模态质检 Agent 与人工复核工作流，质检漏检率下降 37%，平均处理时长缩短 62%。',
      metrics: [
        { value: '-37%', label: '漏检率' },
        { value: '-62%', label: '平均处理时长' },
        { value: '4 周', label: '上线周期' },
      ],
      tags: ['多模态', 'Agent', '制造业'],
      cover_style: 'blue',
      sort: 2,
    },
    {
      service_id: serviceIds.capital,
      title: 'Agent 基础设施团队：种子轮融资叙事与引荐',
      client: 'EvalFlow',
      industry: 'AI 开发者工具',
      summary: '重构「Agent 可观测性与评测」叙事，完成数据室梳理，8 周内对接 14 家机构并完成超募种子轮。',
      metrics: [
        { value: '14 家', label: '定向机构引荐' },
        { value: '8 周', label: '完成融资' },
        { value: '¥3,000 万', label: '种子轮金额' },
      ],
      tags: ['融资', '开发者工具', 'Agent'],
      cover_style: 'aurora',
      sort: 3,
    },
    {
      service_id: serviceIds.diagnose,
      title: 'AI 法律助手：从泛场景到高价值切入口',
      client: 'LegalMind',
      industry: '法律科技',
      summary: '通过 2 轮诊断将产品从「全能法律 AI」收窄到合同审查场景，付费试点转化率提升至 31%。',
      metrics: [
        { value: '31%', label: '试点转付费' },
        { value: '4.7/5', label: '用户满意度' },
        { value: '90 天', label: '落地周期' },
      ],
      tags: ['产品诊断', '垂直 AI', '法律'],
      cover_style: 'coral',
      sort: 4,
    },
  ];
  for (const c of casesData) {
    run(
      `INSERT INTO cases (service_id, title, client, industry, summary, metrics, tags, cover_style, active, sort, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      c.service_id,
      c.title,
      c.client,
      c.industry,
      c.summary,
      JSON.stringify(c.metrics),
      JSON.stringify(c.tags),
      c.cover_style,
      c.sort,
      daysAgo(25),
    );
  }

  const leadsData = [
    ['赵屿', '恒屿制造', '13800001234', 'zhao@example.com', 'tech', '¥20–50 万', '1–3 个月', '我们是一家精密制造企业，希望评估用多模态模型做外观质检的可行性与大致投入。', '工作日 14:00 后', 'new', daysAgo(0, 3)],
    ['Maya Chen', 'Nimbus AI', '13900002222', 'maya@example.com', 'capital', '¥5–20 万', '1 个月内', '正在准备东南亚市场的下一轮融资，需要梳理英文 BP 并引荐新加坡和香港的 AI 基金。', '下周任意时间', 'contacted', daysAgo(2)],
    ['陈一鸣', '云启智能', '13700003333', 'chen@example.com', 'diagnose', '¥5–20 万', '1–3 个月', '我们有一条企业知识库产品线，想找顾问一起明确 AI Workflow 的切入场景与商业化节奏。', '周三下午', 'qualified', daysAgo(5)],
    ['顾清', 'Muse', '13600004444', 'gu@example.com', 'brand', '¥5–20 万', '1 个月内', '独立产品即将上线，希望完成品牌定位、官网和首发内容方案。', '晚上 8 点后', 'won', daysAgo(9)],
  ];
  for (const l of leadsData) {
    run(
      `INSERT INTO leads (name, company, phone, email, service_id, budget, timeline, message, preferred_time, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      l[0],
      l[1],
      l[2],
      l[3],
      serviceIds[l[4]],
      l[5],
      l[6],
      l[7],
      l[8],
      l[9],
      l[9] === 'new' ? '' : '已通过电话初步沟通，需求匹配度较高。',
      l[10],
      l[10],
    );
  }

  /* ----------------------------------- posts ------------------------------------- */
  const postsData = [
    {
      user: 'demo',
      type: 'resource',
      title: '寻找一位 Agent 全栈合伙人，一起做跨境选品 Copilot',
      content: '我们正在做面向 Amazon / TikTok Shop 卖家的 AI 选品 Agent，目前已服务 30+ 卖家团队，有稳定付费收入。\n\n想找一位偏工程、熟悉 RAG / Agent 编排、愿意长期一起把产品做深的合伙人。可以 remote，深圳优先。\n\n有兴趣可以直接连接我，或留言聊聊你最想做什么样的 AI 产品。',
      tags: ['寻找合伙人', '跨境电商', 'Agent'],
      days: 2,
      likes: ['zhou', 'su', 'maya', 'gu', 'chen', 'he', 'che'],
      comments: [
        ['zhou', '方向很有意思，我最近正好在研究电商评论数据的结构化抽取，可以聊聊。'],
        ['maya', '东南亚市场也有类似需求，如果之后要出海可以一起碰一下。'],
        ['gu', '如果需要品牌视觉方面的支持，也欢迎随时找我。'],
      ],
      pinned: 1,
    },
    {
      user: 'zhou',
      type: 'update',
      title: '我把 RAG 评估从 3 天缩到 40 分钟：一套可复用的 eval pipeline',
      content: '过去每次改 chunking 或换 embedding，最痛苦的是没有可信的回归基线。\n\n最近把评估拆成三层：检索召回、答案忠实度、任务成功率；测试集自动从历史工单生成，再让 LLM 交叉打分，人工只复核分歧样本。\n\n现在一次完整回归 40 分钟，能直接看到每次改动到底改善了哪类问题。代码整理中，之后开源。',
      tags: ['RAG', '工程实践', 'LLM'],
      days: 1,
      likes: ['demo', 'he', 'shen', 'chen', 'su', 'che'],
      comments: [
        ['he', '求开源！自动生成测试集这块是怎么保证覆盖度的？'],
        ['zhou', '先用真实工单聚类，每个簇按比例抽样，再补边界样本，覆盖度主要靠簇分布来兜底。'],
        ['shen', '忠实度打分用的是哪个模型？成本和一致性怎么样？'],
      ],
    },
    {
      user: 'maya',
      type: 'resource',
      title: '新加坡 AI 峰会归来：SEA 市场最缺的不是模型，而是本地化 GTM',
      content: '这周在新加坡见了十几家做 AI 应用的团队，最大的感受是：大家都能拿到不错的模型能力，真正拉开差距的是渠道、语言、支付和本地信任。\n\n我们整理了一份 SEA 六国的 GTM 资源清单（渠道伙伴、支付、合规、本地 KOL），有出海计划的团队可以留言，我拉个小群一起交流。',
      tags: ['出海', '新加坡', 'GTM'],
      days: 3,
      likes: ['demo', 'su', 'che', 'zhao', 'chen'],
      comments: [
        ['demo', '报名！我们正在看 TikTok Shop 东南亚的选品场景。'],
        ['che', '想采访你一期《Builder 现场》，聊中国 AI 团队出海最容易踩的坑。'],
      ],
    },
    {
      user: 'su',
      type: 'question',
      title: '早期 AI 项目看团队还是看数据？我们最近投了 3 个 Agent 项目的真实标准',
      content: '最近连续看了几十个 Agent 项目，发现一个有意思的现象：很多团队在 demo 阶段数据很好看，但一问「谁付费、为什么付费、续费靠什么」就开始含糊。\n\n我们内部现在更看重三件事：1）是否有真实的、重复发生的任务；2）团队是否懂这个行业的工作流；3）数据飞轮是不是能自然形成。\n\n欢迎创业者来评论区对线，也可以把你们踩过的坑写出来。',
      tags: ['融资', '早期投资', 'Agent'],
      days: 4,
      likes: ['demo', 'zhou', 'maya', 'he'],
      comments: [
        ['demo', '第 3 点很认同。我们最开始做通用工具，后来收到最多付费的是「每周都要做一次」的选品报告。'],
        ['su', '对，重复发生的任务才有机会做订阅。'],
      ],
    },
    {
      user: 'gu',
      type: 'cofounder',
      title: '设计师寻找技术合伙人：想做一款给独立开发者的 AI 品牌视觉工具',
      content: '我是产品设计师，做过几个 SaaS 和消费品牌的从 0 到 1。最近在打磨一个叫 Muse 的产品：输入产品信息和风格偏好，一次性产出 Logo、配色、字体、落地页和社媒素材。\n\n目前原型已经能跑，想找一位擅长前端 / 全栈的技术合伙人，一起把体验做顺、上线收第一笔钱。可以按项目或股权合作，深圳线下优先。',
      tags: ['寻找技术合伙人', '设计', 'AI 工具'],
      days: 2,
      likes: ['zhou', 'shen', 'che', 'demo'],
      comments: [
        ['shen', '前端 + 后端都能做，对设计工具很感兴趣，已发连接申请。'],
        ['gu', '通过了！约个时间聊聊～'],
      ],
    },
    {
      user: 'he',
      type: 'update',
      title: '高校开发者如何拿到第一个 AI 创业团队实习？我的踩坑记录',
      content: '大二开始投 AI 创业公司的实习，前 20 封邮件石沉大海。后来换了思路：不再发简历，而是直接把他们的产品用一遍，写一份 2 页的体验报告 + 一个能跑的小修复 PR。\n\n发了 6 家，收到 3 个面试，最后拿到了一家 Agent 团队的兼职实习。\n\n给同样在学校的同学一个建议：作品比头衔有用，主动比等待有用。',
      tags: ['求职', '高校', 'AI'],
      days: 5,
      likes: ['zhou', 'gu', 'che', 'demo'],
      comments: [
        ['che', '很真实的分享，准备转给几个正在找实习的同学。'],
        ['zhou', '做体验报告这个思路很好，能直接证明你懂用户。'],
      ],
    },
    {
      user: 'che',
      type: 'resource',
      title: '《Builder 现场》寻访嘉宾：正在做 AI 产品的一线创业者',
      content: '我在做一档访谈一线 AI Builder 的内容系列，不聊宏大叙事，只聊具体的产品决策、定价、踩坑和真实数据。\n\n如果你或你认识的团队正在做有意思的 AI 产品，欢迎自荐或推荐。线下录制优先深圳 / 广州，线上也可以。',
      tags: ['内容共创', 'Builder访谈', '线下活动'],
      days: 6,
      likes: ['maya', 'gu', 'demo'],
      comments: [
        ['maya', '可以聊一期 AI 出海 GTM。'],
      ],
    },
  ];
  const postIds = [];
  for (const p of postsData) {
    const created = daysAgo(p.days, 3);
    const info = run(
      `INSERT INTO posts (user_id, type, title, content, tags, status, like_count, comment_count, is_pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'published', 0, 0, ?, ?, ?)`,
      userIds[p.user],
      p.type,
      p.title,
      p.content,
      JSON.stringify(p.tags),
      p.pinned || 0,
      created,
      created,
    );
    const postId = info.lastInsertRowid;
    postIds.push(postId);
    let likeCount = 0;
    for (const liker of p.likes || []) {
      run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)', postId, userIds[liker], created);
      likeCount += 1;
    }
    let commentCount = 0;
    for (let i = 0; i < (p.comments || []).length; i += 1) {
      const [commenter, content] = p.comments[i];
      run(
        "INSERT INTO comments (post_id, user_id, content, status, created_at) VALUES (?, ?, ?, 'published', ?)",
        postId,
        userIds[commenter],
        content,
        daysAgo(p.days, 2 - i * 0.5),
      );
      commentCount += 1;
    }
    run('UPDATE posts SET like_count = ?, comment_count = ? WHERE id = ?', likeCount, commentCount, postId);
  }

  /* --------------------------------- connections --------------------------------- */
  const connectionSeeds = [
    ['demo', 'zhou', 'accepted', '一起聊聊 Agent 和 RAG 的落地', daysAgo(20)],
    ['demo', 'maya', 'accepted', '东南亚出海资源交流', daysAgo(15)],
    ['demo', 'su', 'accepted', '想请教早期融资的判断标准', daysAgo(10)],
    ['zhou', 'maya', 'accepted', 'EvalFlow 出海合作', daysAgo(12)],
    ['gu', 'shen', 'accepted', 'Muse 技术合伙', daysAgo(2)],
    ['su', 'maya', 'accepted', 'AI 出海项目交流', daysAgo(8)],
    ['gu', 'demo', 'pending', '看到你的跨境 Agent 项目，想聊聊合作可能', daysAgo(1)],
    ['he', 'zhou', 'pending', '学长好，想请教 RAG 评估的问题', daysAgo(0, 5)],
    ['che', 'demo', 'pending', '想邀请你录一期《Builder 现场》', daysAgo(0, 2)],
    ['zhao', 'su', 'pending', '想了解 AI 项目融资与资源对接', daysAgo(2)],
  ];
  for (const c of connectionSeeds) {
    run(
      'INSERT INTO connections (requester_id, addressee_id, status, message, created_at, responded_at) VALUES (?, ?, ?, ?, ?, ?)',
      userIds[c[0]],
      userIds[c[1]],
      c[2],
      c[3],
      c[4],
      c[2] === 'accepted' ? c[4] : null,
    );
  }

  /* ---------------------------------- promos ------------------------------------- */
  const promos = [
    ['GRAVITY20', '新朋友 8 折', 'percent', 20, 0, 'all', 200, '', '2027-12-31T23:59:59.000Z'],
    ['NEWYEAR50', '会员立减 ¥50', 'fixed', 5000, 9900, 'membership', 100, '', '2027-03-31T23:59:59.000Z'],
    ['EARLYBIRD', '活动早鸟立减 ¥30', 'fixed', 3000, 9900, 'event', 100, '', '2027-03-31T23:59:59.000Z'],
  ];
  for (const p of promos) {
    run(
      `INSERT INTO promo_codes (code, name, type, value, min_amount_cents, scope, max_uses, used_count, starts_at, ends_at, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?)`,
      ...p,
      daysAgo(10),
    );
  }

  /* ---------------------------------- settings ----------------------------------- */
  setSetting('site', {
    brand: 'AI 引力场',
    brand_en: 'AI GRAVITY',
    tagline: '让每一位 AI 创造者彼此相连',
    tagline_en: 'Where AI builders find their orbit.',
    contact_email: 'hello@aigravity.cn',
    wechat_id: 'AIGravity_Club',
  });
  setSetting('moderation_posts_require_review', false);
  setSetting('ai_provider', {
    mode: process.env.AI_PROVIDER_MODE || 'mock',
    base_url: process.env.AI_PROVIDER_BASE_URL || '',
    api_key: process.env.AI_PROVIDER_API_KEY || '',
    model: process.env.AI_PROVIDER_MODEL || 'gpt-4o-mini',
    token_endpoint: '',
    note: '预留第三方 AI 模型 / Token 供应商接口。mock 模式会签发本地演示权益码。',
  });

  return {
    skipped: false,
    users: users.length,
    events: eventsData.length,
    posts: postsData.length,
    db: DB_PATH,
  };
}

const isCli = process.argv[1] && process.argv[1].replaceAll('\\', '/').endsWith('/src/seed.js');
if (isCli) {
  const result = seedDatabase({ force: process.argv.includes('--reset') });
  console.log('[seed]', JSON.stringify(result, null, 2));
}
