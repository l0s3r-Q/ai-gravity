# API 参考

Base URL：`http://localhost:8787/api`（生产为你的域名 + `/api`）。

## 约定

- 请求/响应均为 JSON（上传接口为 `multipart/form-data`，CSV 导出为 `text/csv; charset=utf-8`）。
- 认证：`Authorization: Bearer <JWT>`，JWT 有效期 7 天。
- 小程序请求可带 `X-Client: miniprogram` 或在请求体传 `client: "miniprogram"`，用于区分 JSAPI 支付。
- 错误统一格式：

```json
{ "error": { "code": "VALIDATION", "message": "邮箱格式不正确", "details": null } }
```

常见状态码：`400` 参数/业务校验、`401` 未登录或登录过期、`403` 无权限、`404` 不存在、`409` 冲突、`429` 频率限制、`500` 服务端错误、`502` 微信/供应商上游错误。

分页接口使用 `page`（从 1 开始）与 `limit`，返回 `total`、`has_more`。

---

## 健康检查与元数据

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | `{ ok, service, version, payment_mode, time }` |
| GET | `/meta` | 站点设置、身份/需求/技能/城市等选项、支付模式 |
| GET | `/uploads/<filename>` | 头像等上传文件静态访问（非 `/api` 前缀） |

---

## 认证 `/auth`

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| POST | `/auth/register` | 否 | 邮箱或手机号注册。邮箱注册 `{ email, password, name }`；手机号注册需先取验证码，`{ phone, otp_code, password, name }`。返回 `{ token, user, payment }` |
| POST | `/auth/login` | 否 | `{ account, password }`，`account` 可为邮箱或手机号 |
| POST | `/auth/otp` | 否 | `{ target, purpose: "login" \| "register" }` 发送验证码。开发模式响应包含 `dev_code`；生产接入短信/邮件商后不返回 |
| POST | `/auth/otp-login` | 否 | `{ phone, code, name? }` 验证码登录；未注册手机号自动创建账号 |
| POST | `/auth/wechat` | 否 | `{ code, mock_openid?, nickname?, avatar? }`。配置 `WECHAT_APP_ID/SECRET` 时调用 `jscode2session`；未配置为 mock 模式，按 `mock_openid` 稳定映射用户 |
| GET | `/auth/me` | 是 | 当前用户完整资料（含邮箱/手机、隐私设置、项目经历、会员方案与权益） |
| PATCH | `/auth/me` | 是 | 更新 `name/avatar/headline/occupation/company/location/bio/website/identity_tags/need_tags/skills/privacy/projects`。`projects` 传入则全量替换 |
| POST | `/auth/me/password` | 是 | `{ current_password, new_password }` |

`user` 对象关键字段：`id, name, avatar, headline, occupation, company, location, bio, website, role, member_no, identity_tags, need_tags, skills, privacy, points, ai_tokens, profile_completed, membership: { plan, membership, is_paid, level }, tier`。

资料完善判定：`name`、`headline`、`bio`（≥ 8 字）、`occupation` 或 `company`、至少 1 个 `identity_tags`。

---

## 会员 `/membership`

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/membership/plans` | 否 | 上架会员方案（含 `explorer` 免费方案），`benefits` 为 `[{ zh, en }]` |
| GET | `/membership/me` | 是 | 当前会员信息、电子卡 `card: { member_no, name, member_since }`、历史会员订单、支付模式 |
| POST | `/membership/promos/validate` | 是 | `{ code, amount_cents, scope: "membership" \| "event" }` 校验优惠码并返回 `discount_cents / final_cents` |
| POST | `/membership/orders` | 是 | `{ plan_id, promo_code?, client? }` 创建待支付会员订单并返回支付参数 `{ order, plan, payment }` |

`payment` 结构：

```json
// 演示模式
{ "mode": "mock", "order_id": 12, "order_no": "MEM...", "amount_cents": 63920, "message": "..." }
// 微信 Native（Web）
{ "mode": "wechat", "channel": "native", "code_url": "weixin://wxpay/...", "qr_data_url": "data:image/png;base64,..." }
// 微信 JSAPI（小程序）
{ "mode": "wechat", "channel": "jsapi", "prepay_id": "...", "pay_params": { "timeStamp": "...", "nonceStr": "...", "package": "prepay_id=...", "signType": "RSA", "paySign": "..." } }
```

---

## 订单与支付 `/orders`、`/payments`

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/orders` | 是 | 我的全部订单（会员 + 活动） |
| GET | `/orders/:id` | 是 | 单个订单（本人或管理员） |
| POST | `/orders/:id/pay` | 是 | 为待支付订单重新获取支付参数；`{ client: "web" \| "miniprogram" }` |
| POST | `/orders/:id/mock-pay` | 是 | 演示支付并履约（真实支付模式且 `ALLOW_MOCK_PAY!=true` 时禁用） |
| POST | `/orders/:id/cancel` | 是 | 取消待支付订单 |
| POST | `/payments/wechat/notify` | 否 | 微信支付 v3 回调（验签可选 → AES-GCM 解密 → 校验金额 → 幂等履约） |

会员订单履约：同方案续费顺延 `duration_days`；不同方案或首次开通则旧会员失效并新建。活动订单履约：生成 `event_registrations` 票券并触发 `join_event` 积分。

---

## 积分与 AI 权益 `/points`（均需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/points/overview` | `{ points, ai_tokens, rules, benefits, ledger, redemptions }`；`rules[].claimed` 表示当日/一次性任务是否已领 |
| POST | `/points/checkin` | 每日签到；返回 `{ awarded, points, balance, message }` |
| POST | `/points/claim/:code` | 手动领取任务奖励，目前支持 `complete_profile`（需 `profile_completed=1`） |
| POST | `/points/redeem` | `{ benefit_id }`；扣积分、减库存、签发权益码/Token；返回 `{ redemption_id, redemption_no, status, voucher_code, payload, benefit, message, overview }` |

兑换状态：`processing`（Token 发放中）→ `fulfilled`（已发放）或 `pending`（人工/供应商失败待发放）；后台可标记已发放或取消退款。

---

## 活动 `/events`、票券 `/tickets`

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/events` | 可选 | 已发布活动（含 `registered_count/checked_in_count/remaining`；登录后附带 `my_price_cents/my_ticket_type/is_registered`） |
| GET | `/events/:id` | 可选 | 活动详情 + 同城/近期推荐 `similar` |
| POST | `/events/:id/register` | 是 | `{ promo_code?, answers?, client? }`。已报名返回 `already_registered`；免费返回 `{ free: true, registration, points_awarded }`；付费返回 `{ order, payment, promo, event }` |
| GET | `/events/me/registrations` | 是 | 我的报名记录 |
| GET | `/tickets` | 是 | 我的票券（活动信息 + 报名状态） |
| GET | `/tickets/:id` | 是 | 电子票详情，含 `qr_data_url`（PNG data URL）与 `qr_payload = AGRAVITY:TICKET:<qr_token>` |

签到接口见后台：`POST /api/admin/events/:id/checkin`，可传 `{ qr_payload }` 或 `{ registration_id }`。

---

## 社区 `/posts`

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/posts?type=&tag=&q=&sort=latest\|hot&mine=1&page=&limit=` | 可选 | 已发布动态；`liked_by_me` 随登录态返回 |
| POST | `/posts` | 是 | `{ type, title?, content, tags? }`，`type ∈ update/resource/cofounder/question/recruit`；若开启先审后发则 `status=pending` |
| GET | `/posts/:id` | 可选 | 单条动态（待审核仅作者/管理员可见） |
| DELETE | `/posts/:id` | 是 | 作者或管理员删除 |
| POST | `/posts/:id/like` | 是 | 点赞/取消点赞，返回 `{ liked, like_count }` |
| GET | `/posts/:id/comments` | 可选 | 评论列表（含作者卡片） |
| POST | `/posts/:id/comments` | 是 | `{ content }` |

---

## 人脉与连接

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/members?q=&identity=&need=&location=&page=&limit=` | 可选 | 成员目录（排除管理员；登录后排除自己并返回连接状态） |
| GET | `/users/:id` | 可选 | 公开主页：资料、项目（遵循隐私）、统计、连接状态 |
| GET | `/connections` | 是 | `{ incoming, outgoing, accepted }` |
| POST | `/connections` | 是 | `{ user_id, message? }`。双向去重；若对方已向我申请则自动通过 |
| PATCH | `/connections/:id` | 是 | `{ action: "accept" \| "reject" }`（仅收件人） |
| DELETE | `/connections/:id` | 是 | 撤回申请 / 解除连接（任意一方） |

`connection_status`：`none / pending_out / pending_in / accepted / rejected / self`。

---

## 商业服务与咨询

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| GET | `/services` | 否 | `{ services, cases }` 已上架内容 |
| POST | `/leads` | 可选 | 咨询表单 `{ name, company?, phone?, email?, service_id?, budget?, timeline?, message, preferred_time? }`，手机/邮箱至少一项 |
| GET | `/leads/mine` | 是 | 我提交的咨询 |

---

## 上传

| 方法 | 路径 | 认证 | 说明 |
| --- | --- | --- | --- |
| POST | `/uploads/avatar` | 是 | `multipart/form-data`，字段 `file`；JPG/PNG/WebP/GIF，≤ 2MB；返回 `{ url: "/uploads/xxx" }` |

生产多实例建议替换为对象存储。

---

## 管理后台 `/admin`（需 `role=admin`）

### 数据与用户

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/stats` | `{ overview, series[14], plan_distribution, top_tags, recent_orders, recent_leads, recent_users }` |
| GET | `/admin/users?q=&status=&role=&paid=1&page=&limit=` | 用户分页（含会员、订单数、消费） |
| PATCH | `/admin/users/:id` | `{ status?: "active"\|"banned", role?: "user"\|"admin" }` |
| POST | `/admin/users/:id/points` | `{ amount, description? }` 正数加、负数减 |
| POST | `/admin/users/:id/membership` | `{ plan_id, duration_days? }` 手动授予/续期会员 |
| GET | `/admin/export/users` | 用户 CSV |

### 内容

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/posts?status=&type=&q=&page=&limit=` | 全部动态 + 各状态数量 |
| PATCH | `/admin/posts/:id` | `{ status?, review_note?, is_pinned? }`；审核通过时触发发帖积分 |
| DELETE | `/admin/posts/:id` | 删除动态（级联评论/点赞） |
| GET | `/admin/comments?page=&limit=` | 评论列表 |
| DELETE | `/admin/comments/:id` | 删除评论 |

### 活动

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/events` | 全部活动（含草稿/结束/取消与统计） |
| POST | `/admin/events` | 创建活动（字段见下方） |
| PATCH | `/admin/events/:id` | 更新活动（请求体与现有字段合并后整体校验） |
| DELETE | `/admin/events/:id` | 删除活动（已有报名会被拒绝，建议改为 `cancelled`） |
| GET | `/admin/events/:id/registrations` | 报名名单 |
| POST | `/admin/events/:id/checkin` | `{ qr_payload? \| registration_id? }` 核销签到；首次签到发积分 |
| GET | `/admin/export/registrations` | 报名 CSV |

活动字段：`title, title_en, category, city, venue, address, cover_style(aurora|lime|coral|blue|ink), start_at, end_at, capacity, price_cents, member_price_cents, summary, description, agenda[{time,title,speaker}], speakers[{name,role,bio,avatar}], status(draft|published|ended|cancelled)`。

### 订单

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/orders?status=&type=&q=&page=&limit=` | 订单分页（含用户信息与 `meta`） |
| PATCH | `/admin/orders/:id` | `{ action: "cancel" \| "refund" }`；`refund` 会同步取消关联活动票券 |
| GET | `/admin/export/orders` | 订单 CSV |

### 积分与权益

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/points/rules` | 积分规则 |
| PATCH | `/admin/points/rules/:id` | `{ name, points, frequency(daily\|once\|unlimited), description, active, sort }` |
| GET | `/admin/points/benefits` | 权益商品（含下架） |
| POST | `/admin/points/benefits` | 创建权益：`title, title_en, provider, description, cost_points, token_amount, kind(token\|credit\|coupon\|service), stock, active, sort, icon, fulfillment(auto\|manual)` |
| PATCH | `/admin/points/benefits/:id` | 更新权益 |
| DELETE | `/admin/points/benefits/:id` | 无兑换记录则删除，否则软下架 |
| GET | `/admin/points/redemptions?status=&page=&limit=` | 兑换记录 |
| PATCH | `/admin/points/redemptions/:id` | `{ status: "fulfilled" \| "pending" \| "cancelled" }`；取消自动退分/回滚 Token/恢复库存 |
| GET | `/admin/export/points` | 积分流水 CSV |

### 商业服务

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/services` | 全部服务与案例（含下架） |
| POST / PATCH / DELETE | `/admin/services`、`/admin/services/:id` | 服务 CRUD（有咨询记录时删除转为下架） |
| POST / PATCH / DELETE | `/admin/cases`、`/admin/cases/:id` | 案例 CRUD |
| GET | `/admin/leads?status=&q=&page=&limit=` | 咨询需求 + 各状态数量 |
| PATCH | `/admin/leads/:id` | `{ status: new\|contacted\|qualified\|won\|lost, notes? }` |
| GET | `/admin/export/leads` | 咨询 CSV |

### 会员方案与优惠码

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/plans` | 全部方案 |
| POST | `/admin/plans` | 创建方案：`code, name, name_en, tagline, tagline_en, price_cents, original_price_cents, duration_days, level, badge, accent, benefits[{zh,en}], recommended, active, sort` |
| PATCH | `/admin/plans/:id` | 更新方案（可改价格、时长、权益等） |
| DELETE | `/admin/plans/:id` | `explorer` 不可删；已有会员记录则软下架 |
| GET | `/admin/promos` | 全部优惠码 |
| POST | `/admin/promos` | 创建：`code, name, type(percent\|fixed), value, min_amount_cents, scope(all\|membership\|event), max_uses, starts_at, ends_at, active` |
| PATCH | `/admin/promos/:id` | 更新优惠码 |
| DELETE | `/admin/promos/:id` | 已使用过则停用 |

### 系统设置

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/settings` | 站点信息、审核开关、AI 供应商（密钥掩码 + `has_api_key`）、支付状态（只读） |
| PUT | `/admin/settings` | `{ site?, moderation_posts_require_review?, ai_provider?: { mode, base_url, token_endpoint, model, note, api_key?, clear_api_key? } }`；`api_key` 留空保持原值 |
| POST | `/admin/ai/test` | 检查当前 AI 供应商配置是否就绪 |

---

## 典型调用示例

```bash
# 登录
curl -s -X POST http://localhost:8787/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"account":"demo@aigravity.cn","password":"Demo@123456"}'

# 下单会员 + 8 折券
curl -s -X POST http://localhost:8787/api/membership/orders \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"plan_id":3,"promo_code":"GRAVITY20"}'

# 演示支付
curl -s -X POST http://localhost:8787/api/orders/12/mock-pay \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" -d '{}'

# 免费活动报名
curl -s -X POST http://localhost:8787/api/events/2/register \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"client":"web"}'

# 后台核销签到
curl -s -X POST http://localhost:8787/api/admin/events/2/checkin \
  -H "Authorization: Bearer <ADMIN_TOKEN>" -H "Content-Type: application/json" \
  -d '{"qr_payload":"AGRAVITY:TICKET:<qr_token>"}'
```
