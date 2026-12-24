import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret-ai-gravity';
process.env.AUTO_SEED = 'false';
process.env.WECHAT_PAY_ENABLED = 'false';
process.env.ALLOW_MOCK_PAY = 'true';
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { seedDatabase } = await import('../src/seed.js');
const { db } = await import('../src/lib/db.js');

let server;
let base;
let demoToken;
let adminToken;
let newUserToken;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, body: json, text };
}

before(async () => {
  seedDatabase({ force: true });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  const adminLogin = await api('/auth/login', {
    method: 'POST',
    body: { account: 'admin@aigravity.cn', password: 'Admin@123456' },
  });
  adminToken = adminLogin.body.token;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

test('public endpoints and health', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.equal(health.body.payment_mode, 'mock');

  const plans = await api('/membership/plans');
  assert.equal(plans.status, 200);
  assert.ok(plans.body.plans.length >= 4);
  assert.ok(plans.body.plans.some((p) => p.code === 'pro_annual' && p.recommended));

  const events = await api('/events');
  assert.equal(events.status, 200);
  assert.ok(events.body.events.length >= 4);

  const posts = await api('/posts?limit=3');
  assert.equal(posts.status, 200);
  assert.equal(posts.body.items.length, 3);

  const members = await api('/members?limit=5');
  assert.equal(members.status, 200);
  assert.ok(members.body.total >= 10);

  const services = await api('/services');
  assert.equal(services.status, 200);
  assert.ok(services.body.services.length >= 4);
  assert.ok(services.body.cases.length >= 3);
});

test('auth: login, me, register, duplicate, otp', async () => {
  const bad = await api('/auth/login', { method: 'POST', body: { account: 'demo@aigravity.cn', password: 'wrong' } });
  assert.equal(bad.status, 401);

  const login = await api('/auth/login', { method: 'POST', body: { account: 'demo@aigravity.cn', password: 'Demo@123456' } });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  assert.equal(login.body.user.member_no, 'AG2026000002');
  assert.equal(login.body.user.membership.plan.code, 'pro_annual');
  demoToken = login.body.token;

  const me = await api('/auth/me', { token: demoToken });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'demo@aigravity.cn');
  assert.ok(me.body.user.projects.length >= 2);

  const noAuth = await api('/auth/me');
  assert.equal(noAuth.status, 401);

  const reg = await api('/auth/register', {
    method: 'POST',
    body: { email: 'newbie@example.com', password: 'Newbie@123456', name: '新成员' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.membership.plan.code, 'explorer');
  assert.match(reg.body.user.member_no, /^AG\d{10}$/);
  newUserToken = reg.body.token;

  const dup = await api('/auth/register', {
    method: 'POST',
    body: { email: 'newbie@example.com', password: 'Newbie@123456', name: '新成员' },
  });
  assert.equal(dup.status, 409);

  const otp = await api('/auth/otp', { method: 'POST', body: { target: '13900009999', purpose: 'login' } });
  assert.equal(otp.status, 200);
  assert.ok(otp.body.dev_code);
  const otpLogin = await api('/auth/otp-login', { method: 'POST', body: { phone: '13900009999', code: otp.body.dev_code } });
  assert.equal(otpLogin.status, 200);
  assert.ok(otpLogin.body.token);

  const wechat = await api('/auth/wechat', { method: 'POST', body: { code: 'test-code', mock_openid: 'tester' } });
  assert.equal(wechat.status, 200);
  assert.equal(wechat.body.wechat_mock, true);
});

test('profile completion, check-in and points claim', async () => {
  const patch = await api('/auth/me', {
    method: 'PATCH',
    token: newUserToken,
    body: {
      headline: '独立开发者，正在做 AI 工具',
      occupation: '全栈开发者',
      company: 'Solo Lab',
      location: '深圳',
      bio: '我是独立开发者，正在做 AI 工作流工具，希望认识产品和增长方向的伙伴。',
      identity_tags: ['开发者'],
      need_tags: ['寻找技术合伙人'],
      privacy: { show_email: false, allow_connect: true },
      projects: [{ title: 'AI 工作流工具', role: '独立开发者', description: '一个效率工具' }],
    },
  });
  assert.equal(patch.status, 200);
  assert.equal(patch.body.user.profile_completed, true);
  assert.equal(patch.body.user.projects.length, 1);

  const checkin1 = await api('/points/checkin', { method: 'POST', token: newUserToken, body: {} });
  assert.equal(checkin1.status, 200);
  assert.equal(checkin1.body.awarded, true);
  assert.equal(checkin1.body.points, 5);
  const checkin2 = await api('/points/checkin', { method: 'POST', token: newUserToken, body: {} });
  assert.equal(checkin2.body.awarded, false);

  const claim = await api('/points/claim/complete_profile', { method: 'POST', token: newUserToken, body: {} });
  assert.equal(claim.status, 200);
  assert.equal(claim.body.awarded, true);
  assert.equal(claim.body.points, 50);
  assert.equal(claim.body.balance, 55);

  const claimAgain = await api('/points/claim/complete_profile', { method: 'POST', token: newUserToken, body: {} });
  assert.equal(claimAgain.body.awarded, false);
});

test('membership order with promo, mock payment and renewal extension', async () => {
  const invalidPromo = await api('/membership/orders', {
    method: 'POST',
    token: demoToken,
    body: { plan_id: 3, promo_code: 'NOTEXIST' },
  });
  assert.equal(invalidPromo.status, 400);

  const order = await api('/membership/orders', {
    method: 'POST',
    token: newUserToken,
    body: { plan_id: 3, promo_code: 'GRAVITY20' },
  });
  assert.equal(order.status, 201);
  assert.equal(order.body.order.original_amount_cents, 79900);
  assert.equal(order.body.order.discount_cents, 15980);
  assert.equal(order.body.order.amount_cents, 63920);
  assert.equal(order.body.payment.mode, 'mock');

  const paid = await api(`/orders/${order.body.order.id}/mock-pay`, { method: 'POST', token: newUserToken, body: {} });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.order.status, 'paid');
  assert.equal(paid.body.membership.plan_code, 'pro_annual');

  const member = await api('/membership/me', { token: newUserToken });
  assert.equal(member.status, 200);
  assert.equal(member.body.membership.is_paid, true);
  assert.equal(member.body.membership.plan.code, 'pro_annual');
  const firstExpiry = new Date(member.body.membership.membership.expires_at).getTime();

  // 同一方案续费：有效期顺延 365 天
  const renew = await api('/membership/orders', { method: 'POST', token: newUserToken, body: { plan_id: 3 } });
  const renewPaid = await api(`/orders/${renew.body.order.id}/mock-pay`, { method: 'POST', token: newUserToken, body: {} });
  assert.equal(renewPaid.status, 200);
  const afterRenew = await api('/membership/me', { token: newUserToken });
  const secondExpiry = new Date(afterRenew.body.membership.membership.expires_at).getTime();
  assert.ok(Math.abs(secondExpiry - firstExpiry - 365 * 86400000) < 60000);
});

test('events: free registration, paid registration with promo, ticket and check-in', async () => {
  // 免费活动（id=2 Builder Brunch）
  const free = await api('/events/2/register', { method: 'POST', token: newUserToken, body: { client: 'web' } });
  assert.equal(free.status, 201);
  assert.equal(free.body.free, true);
  assert.ok(free.body.registration.qr_token);

  const ticket = await api(`/tickets/${free.body.registration.id}`, { token: newUserToken });
  assert.equal(ticket.status, 200);
  assert.ok(ticket.body.ticket.qr_data_url.startsWith('data:image/png;base64,'));
  assert.equal(ticket.body.ticket.user_name, '新成员');

  // 付费活动（id=3 工作坊，标准价 299，早鸟券减 30）
  const paidReg = await api('/events/3/register', {
    method: 'POST',
    token: newUserToken,
    body: { client: 'web', promo_code: 'EARLYBIRD' },
  });
  assert.equal(paidReg.status, 201);
  assert.equal(paidReg.body.free, false);
  // 新用户此时已是 Pro 年卡会员，按会员价 199 再减早鸟券 30 = 169
  assert.equal(paidReg.body.order.original_amount_cents, 19900);
  assert.equal(paidReg.body.order.amount_cents, 16900);
  const paid = await api(`/orders/${paidReg.body.order.id}/mock-pay`, { method: 'POST', token: newUserToken, body: {} });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.registration.event_id, 3);

  const checkin = await api('/admin/events/2/checkin', {
    method: 'POST',
    token: adminToken,
    body: { qr_payload: ticket.body.ticket.qr_payload },
  });
  assert.equal(checkin.status, 200);
  assert.equal(checkin.body.already_checked_in, false);
  assert.equal(checkin.body.registration.status, 'checked_in');

  const again = await api('/admin/events/2/checkin', {
    method: 'POST',
    token: adminToken,
    body: { qr_payload: ticket.body.ticket.qr_payload },
  });
  assert.equal(again.body.already_checked_in, true);
});

test('community: create post, like, comment and admin moderation', async () => {
  const created = await api('/posts', {
    method: 'POST',
    token: newUserToken,
    body: { type: 'resource', title: '寻找 AI 产品设计伙伴', content: '我们正在做 AI 工作流工具，希望认识设计和增长方向的伙伴。', tags: ['找合伙人', 'AI 工具'] },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.post.status, 'published');
  assert.ok(created.body.points_awarded > 0);
  const postId = created.body.post.id;

  const like1 = await api(`/posts/${postId}/like`, { method: 'POST', token: demoToken, body: {} });
  assert.equal(like1.body.liked, true);
  const like2 = await api(`/posts/${postId}/like`, { method: 'POST', token: demoToken, body: {} });
  assert.equal(like2.body.liked, false);

  const comment = await api(`/posts/${postId}/comments`, { method: 'POST', token: demoToken, body: { content: '方向很有意思，可以聊聊。' } });
  assert.equal(comment.status, 201);
  const comments = await api(`/posts/${postId}/comments`);
  assert.equal(comments.body.comments.length, 1);

  const single = await api(`/posts/${postId}`);
  assert.equal(single.status, 200);
  assert.equal(single.body.post.comment_count, 1);

  const rejected = await api(`/admin/posts/${postId}`, { method: 'PATCH', token: adminToken, body: { status: 'rejected', review_note: '测试拒绝' } });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.post.status, 'rejected');
  const hidden = await api(`/posts/${postId}`);
  assert.equal(hidden.status, 404);
});

test('network: connection request and accept', async () => {
  const members = await api('/members?q=何嘉木');
  const target = members.body.items.find((m) => m.name === '何嘉木');
  assert.ok(target);

  const req = await api('/connections', { method: 'POST', token: newUserToken, body: { user_id: target.id, message: '想请教 AI 产品设计。' } });
  assert.equal(req.status, 201);
  assert.equal(req.body.status, 'pending_out');

  const incoming = await api('/connections', { token: demoToken });
  // 新用户向何嘉木发起申请，用何嘉木的账号无法直接登录；改用 demo 接受一条既有申请验证流程
  const demoIncoming = incoming.body.incoming[0];
  assert.ok(demoIncoming);
  const accepted = await api(`/connections/${demoIncoming.id}`, { method: 'PATCH', token: demoToken, body: { action: 'accept' } });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.status, 'accepted');
});

test('leads and admin CRUD / export / permissions', async () => {
  const lead = await api('/leads', {
    method: 'POST',
    body: { name: '测试客户', company: '测试科技', email: 'lead@example.com', service_id: 1, budget: '¥5–20 万', timeline: '1–3 个月', message: '希望做 AI 产品诊断与增长咨询。' },
  });
  assert.equal(lead.status, 201);
  assert.ok(lead.body.lead_id);

  const forbidden = await api('/admin/stats', { token: newUserToken });
  assert.equal(forbidden.status, 403);

  const stats = await api('/admin/stats', { token: adminToken });
  assert.equal(stats.status, 200);
  assert.ok(stats.body.overview.total_users >= 12);
  assert.equal(stats.body.series.length, 14);

  const leads = await api('/admin/leads?status=new', { token: adminToken });
  assert.ok(leads.body.items.some((l) => l.name === '测试客户'));
  const updated = await api(`/admin/leads/${lead.body.lead_id}`, { method: 'PATCH', token: adminToken, body: { status: 'contacted', notes: '已电话沟通' } });
  assert.equal(updated.body.lead.status, 'contacted');

  const exportUsers = await fetch(`${base}/api/admin/export/users`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(exportUsers.status, 200);
  assert.match(exportUsers.headers.get('content-type'), /text\/csv/);
  const csv = await exportUsers.text();
  assert.ok(csv.includes('会员编号'));
  assert.ok(csv.includes('新成员'));

  const exportOrders = await fetch(`${base}/api/admin/export/orders`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(exportOrders.status, 200);
  assert.match(await exportOrders.text(), /订单号/);

  const adminUsers = await api('/admin/users?q=newbie@example.com', { token: adminToken });
  assert.equal(adminUsers.status, 200);
  assert.equal(adminUsers.body.items[0].email, 'newbie@example.com');
  assert.equal(adminUsers.body.items[0].membership.plan.code, 'pro_annual');
});

test('points redemption: admin adjust, auto token fulfillment and cancel refund', async () => {
  const users = await api('/admin/users?q=newbie@example.com', { token: adminToken });
  const user = users.body.items[0];

  const adjust = await api(`/admin/users/${user.id}/points`, { method: 'POST', token: adminToken, body: { amount: 500, description: '测试加分' } });
  assert.equal(adjust.status, 200);

  const redeem = await api('/points/redeem', { method: 'POST', token: newUserToken, body: { benefit_id: 1 } });
  assert.equal(redeem.status, 201);
  assert.equal(redeem.body.status, 'fulfilled');
  assert.ok(redeem.body.voucher_code.startsWith('TOK-'));
  assert.equal(redeem.body.overview.ai_tokens, 1000000);

  const redemptionId = redeem.body.redemption_id;
  const cancel = await api(`/admin/points/redemptions/${redemptionId}`, { method: 'PATCH', token: adminToken, body: { status: 'cancelled' } });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.redemption.status, 'cancelled');

  const overview = await api('/points/overview', { token: newUserToken });
  assert.equal(overview.body.ai_tokens, 0);
  // 55（签到+完善资料）+ 20（免费活动）+ 20（付费活动）+ 15（现场签到）+ 10（发帖）+ 500（管理员加分）- 200（兑换）+ 200（取消退款）= 620
  assert.equal(overview.body.points, 620);
});

test('admin plans, promo, services, event CRUD and settings', async () => {
  const planCreate = await api('/admin/plans', {
    method: 'POST',
    token: adminToken,
    body: {
      code: 'pro_quarterly',
      name: 'Pro 连接者 · 季卡',
      name_en: 'Pro Connector · Quarterly',
      tagline: '季度连接计划',
      price_cents: 25900,
      original_price_cents: 29700,
      duration_days: 90,
      level: 1,
      badge: 'PRO',
      accent: '#C9FF3D',
      benefits: [{ zh: '包含 Pro 权益', en: 'Includes Pro benefits' }],
      recommended: 0,
      active: 1,
      sort: 5,
    },
  });
  assert.equal(planCreate.status, 201);
  const planId = planCreate.body.plan.id;

  const planPatch = await api(`/admin/plans/${planId}`, { method: 'PATCH', token: adminToken, body: { price_cents: 24900 } });
  assert.equal(planPatch.status, 200);
  assert.equal(planPatch.body.plan.price_cents, 24900);

  const promoCreate = await api('/admin/promos', {
    method: 'POST',
    token: adminToken,
    body: { code: 'test10', name: '测试九折', type: 'percent', value: 10, min_amount_cents: 0, scope: 'all', max_uses: 5, active: 1 },
  });
  assert.equal(promoCreate.status, 201);
  assert.equal(promoCreate.body.promo.code, 'TEST10');

  const eventCreate = await api('/admin/events', {
    method: 'POST',
    token: adminToken,
    body: {
      title: '测试活动 · Agent Demo Day',
      category: 'Demo Day',
      city: '深圳',
      venue: '测试空间',
      cover_style: 'aurora',
      start_at: new Date(Date.now() + 10 * 86400000).toISOString(),
      end_at: new Date(Date.now() + 10 * 86400000 + 7200000).toISOString(),
      capacity: 20,
      price_cents: 0,
      member_price_cents: 0,
      summary: '测试活动摘要',
      description: '测试活动详情',
      status: 'published',
    },
  });
  assert.equal(eventCreate.status, 201);
  const eventId = eventCreate.body.event.id;
  const eventPatch = await api(`/admin/events/${eventId}`, { method: 'PATCH', token: adminToken, body: { capacity: 30 } });
  assert.equal(eventPatch.status, 200);
  assert.equal(eventPatch.body.event.capacity, 30);
  const eventDelete = await api(`/admin/events/${eventId}`, { method: 'DELETE', token: adminToken });
  assert.equal(eventDelete.status, 200);

  const settings = await api('/admin/settings', { token: adminToken });
  assert.equal(settings.status, 200);
  assert.equal(settings.body.ai_provider.has_api_key, false);
  const saved = await api('/admin/settings', {
    method: 'PUT',
    token: adminToken,
    body: { moderation_posts_require_review: true, ai_provider: { mode: 'mock', api_key: 'sk-test-secret' } },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.moderation_posts_require_review, true);
  assert.equal(saved.body.ai_provider.has_api_key, true);
  assert.ok(!JSON.stringify(saved.body).includes('sk-test-secret'));

  const testAi = await api('/admin/ai/test', { method: 'POST', token: adminToken, body: {} });
  assert.equal(testAi.status, 200);
  assert.equal(testAi.body.ok, true);

  // 开启审核后发布进入待审核
  const pending = await api('/posts', { method: 'POST', token: demoToken, body: { type: 'update', content: '这条内容需要审核后展示。' } });
  assert.equal(pending.status, 201);
  assert.equal(pending.body.pending_review, true);
  assert.equal(pending.body.post.status, 'pending');
  const approve = await api(`/admin/posts/${pending.body.post.id}`, { method: 'PATCH', token: adminToken, body: { status: 'published' } });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.post.status, 'published');

  // 恢复审核开关
  await api('/admin/settings', { method: 'PUT', token: adminToken, body: { moderation_posts_require_review: false } });
});
