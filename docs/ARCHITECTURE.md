# 架构与设计说明

## 1. 总览

```
┌─────────────────────┐      ┌──────────────────────┐      ┌──────────────────────┐
│  Web 网站 / 管理后台  │      │  微信小程序 (原生)     │      │  未来扩展：App / H5    │
│  React 19 + Vite     │      │  WXML / WXSS / JS     │      │                      │
└──────────┬──────────┘      └──────────┬───────────┘      └──────────┬───────────┘
           │ Bearer JWT                 │ Bearer JWT (wx.login)       │
           └────────────────────────────┴─────────────────────────────┘
                                        │  HTTPS / JSON
                         ┌──────────────▼───────────────┐
                         │        Express API (8787)      │
                         │  auth · membership · points    │
                         │  events · posts · network      │
                         │  services · leads · payments   │
                         │  admin · uploads · meta        │
                         └──────┬───────────────┬─────────┘
                                │               │
             ┌──────────────────▼───┐     ┌─────▼─────────────────────┐
             │  SQLite (node:sqlite) │     │ 外部适配层（可替换/预留）     │
             │  WAL · 22 张表         │     │  · WeChat Pay v3 Native/JSAPI │
             │  data/aigravity.db    │     │  · WeChat jscode2session      │
             │                       │     │  · AI Token Provider (mock/HTTP)│
             └───────────────────────┘     │  · 短信 / 邮件（待接入）        │
                                           └───────────────────────────────┘
```

设计目标：

- **一套数据，多端复用**：网站、小程序、管理后台共用 REST API 与同一 SQLite 数据库；账号、会员编号、订单、积分、票券、连接关系实时一致。
- **零外部依赖即可跑通**：Node 内置 SQLite、演示支付、mock 微信登录、mock AI 供应商，`npm install && npm run dev` 即可体验完整闭环；所有真实第三方能力通过环境变量/后台配置切换。
- **运营可配置**：会员方案与价格、优惠码、积分规则、权益商品、活动、服务案例、审核开关、AI 供应商均由后台维护，不需要改代码。

## 2. 技术选型

| 层 | 选型 | 理由 |
| --- | --- | --- |
| 运行时 | Node.js ≥ 22.5 | 内置 `node:sqlite`，Windows/Linux 均无需编译原生模块 |
| API | Express 4 + Zod | 轻量、同步 SQLite 事务简单直接；Zod 统一入参校验 |
| 鉴权 | JWT（7 天）+ bcrypt | 无状态，Web 与小程序共用；`optionalAuth` 支持游客浏览 |
| Web | React 19 + Vite 6 + React Router 7 | 构建快；自建 CSS 设计系统，无 UI 框架锁定 |
| 小程序 | 原生 WXML/WXSS/JS | 零构建、包体小，直接复用 API |
| 数据库 | SQLite WAL | 单文件、易备份；业务查询集中在 route/service，便于迁移 PostgreSQL |

## 3. 目录职责

- `apps/server/src/lib/db.js`：打开数据库、建表、提供 `all/get/run/tx/parseJson`。
- `apps/server/src/lib/auth.js`：密码哈希、JWT 签发/校验、`authRequired/optionalAuth/adminRequired`、会员信息聚合 `getMembershipInfo`、用户脱敏 `serializeUser`。
- `apps/server/src/lib/settings.js`：`settings` 表的读写与默认值、支付配置读取。
- `apps/server/src/lib/util.js`：`ApiError`、单号生成、CSV、分页、掩码等。
- `apps/server/src/services/`：
  - `membership.js`：优惠码计算、会员下单、会员履约（续费顺延/切换方案）。
  - `events.js`：活动价格计算、报名、票券与二维码、核销签到。
  - `points.js`：积分规则判定、发放、调整、兑换、权益履约、积分概览。
  - `payments.js`：支付参数创建（mock/微信 Native/JSAPI）、订单履约、模拟支付。
  - `wechatPay.js`：微信支付 v3 签名、下单、JSAPI 参数、回调解密/验签。
  - `aiProvider.js`：AI Token 供应商适配层。
- `apps/server/src/routes/`：按领域拆分路由，仅做参数校验与编排。
- `apps/web/src/lib/`：`api.js`（fetch 封装、401 事件、下载）、`auth.jsx`、`i18n.jsx`、`toast.jsx`、`format.js`、`icons.jsx`。
- `apps/web/src/components/`：Layout、AuthShell、Avatar、CoverArt、PostCard、EventCard、MemberCard、PlanCard、PaymentModal、ConnectButton、ProtectedRoute。
- `apps/web/src/pages/admin/`：每个后台模块一个页面，复用 `components/admin/AdminUI.jsx` 与 `AdminLayout.jsx`。

## 4. 数据模型

共 22 张表（SQLite，金额均以「分」存储，时间以 UTC ISO 字符串存储）：

| 领域 | 表 | 关键字段 |
| --- | --- | --- |
| 用户 | `users` | `email, phone, password_hash, wechat_openid, name, headline, occupation, company, location, bio, role, status, member_no, identity_tags/need_tags/skills(JSON), privacy(JSON), points, ai_tokens, profile_completed` |
| | `projects` | `user_id, title, role, description, link, start_date, end_date` |
| 会员 | `membership_plans` | `code, name/name_en, price_cents, original_price_cents, duration_days, level, badge, accent, benefits(JSON {zh,en}), recommended, active, sort` |
| | `memberships` | `user_id, plan_id, plan_code, status, start_at, expires_at, order_id` |
| 订单 | `orders` | `order_no, user_id, type(membership/event), ref_id, title, original/amount/discount_cents, promo_code, status, pay_channel, transaction_id, paid_at, meta(JSON)` |
| | `promo_codes` | `code, type(percent/fixed), value, min_amount_cents, scope, max_uses, used_count, starts_at, ends_at, active` |
| 内容 | `posts` | `user_id, type, title, content, tags(JSON), status(published/pending/rejected), like_count, comment_count, is_pinned, reviewed_by, review_note` |
| | `post_likes` | `(post_id, user_id)` 联合主键 |
| | `comments` | `post_id, user_id, content, status` |
| 人脉 | `connections` | `requester_id, addressee_id, status(pending/accepted/rejected), message, responded_at` |
| 活动 | `events` | `title/title_en, category, city, venue, address, cover_style, start_at, end_at, capacity, price_cents, member_price_cents, summary, description, agenda/speakers(JSON), status` |
| | `event_registrations` | `event_id, user_id, ticket_no, ticket_type(free/member/standard), price_cents, order_id, qr_token, status(registered/checked_in/cancelled), checked_in_at, checked_in_by, UNIQUE(event_id,user_id)` |
| 服务 | `services` | `title/title_en, category, summary/summary_en, description, deliverables(JSON), price_from_cents, icon, featured, active, sort` |
| | `cases` | `service_id, title, client, industry, summary, metrics(JSON [{value,label}]), tags(JSON), cover_style, active` |
| | `leads` | `user_id, name, company, phone, email, service_id, budget, timeline, message, preferred_time, status(new/contacted/qualified/won/lost), notes` |
| 积分 | `points_rules` | `code, name, points, frequency(daily/once/unlimited), description, active, sort` |
| | `points_ledger` | `user_id, amount, balance_after, kind(checkin/task/redeem/admin/event/refund), rule_code, description, ref_id` |
| | `ai_benefits` | `title/title_en, provider, description, cost_points, token_amount, kind(token/credit/coupon/service), stock, icon, fulfillment(auto/manual), active, sort` |
| | `redemptions` | `redemption_no, user_id, benefit_id, cost_points, status, voucher_code, payload(JSON)` |
| 其他 | `verification_codes` | 手机/邮箱验证码（10 分钟有效，一次性使用） |
| | `settings` | `key/value(JSON)`：站点信息、审核开关、AI 供应商 |

索引覆盖用户会员查询、订单状态/时间、动态状态、评论、连接双向查询、活动时间、报名活动/用户、咨询状态、积分流水与兑换记录。

## 5. 关键流程

### 5.1 登录与身份

- 邮箱/手机号 → bcrypt 校验 → JWT（`sub=user.id, role`）。
- 手机验证码：`verification_codes` 表存 6 位码，10 分钟过期，使用后置 `used=1`；同一目标 60 秒限流（仅生产）。
- 微信登录：配置 `WECHAT_APP_ID/SECRET` 时用 `code` 调 `jscode2session` 获取 `openid/unionid`；未配置时用 `mock_openid`（或 code 哈希）稳定映射，方便本地/小程序联调。按 `wechat_openid`/`wechat_unionid` 查找或创建用户，自动分配会员编号。
- `authRequired` 每次请求读取用户最新行（保证封禁/角色变更即时生效）并更新 `last_active_at`；`optionalAuth` 用于公开页个性化（`liked_by_me`、`is_registered`、`connection_status`）。

### 5.2 会员与订单

- `getMembershipInfo(userId)` 先将过期 `active` 记录置为 `expired`，再取当前有效会员；无则回退到 `explorer` 免费方案。
- 下单 `createMembershipOrder`：校验方案上架/价格、计算优惠码（百分比或固定金额、门槛、范围、有效期、次数），写入 `pending` 订单。
- 履约 `fulfillMembershipWithinTx`（在事务中）：同方案续费顺延；否则旧会员置 `expired`，新建会员记录；优惠码 `used_count+1`。
- 支付幂等：`UPDATE orders SET status='paid' WHERE id=? AND status='pending'`，`changes=0` 直接返回已支付。

### 5.3 活动与票券

- 价格：Pro/Founder 且 `member_price_cents < price_cents` 时使用会员价；否则标准价。优惠码作用于最终单价。
- 免费活动：事务内创建 `event_registrations`，`qr_token` 为 20 字节随机 hex；随后发 `join_event` 积分（按 `refId=event:<id>` 去重）。
- 付费活动：创建 `event` 类型订单，`meta` 保存 `event_id/ticket_type/base_price_cents/answers`；支付履约时创建报名记录并累加优惠码次数，事务提交后发积分。
- 二维码：`AGRAVITY:TICKET:<qr_token>`，服务端生成 320px PNG data URL；核销时解析 token 查 `event_registrations`，校验活动归属与状态，`registered → checked_in`，幂等。
- 并发/容量：下单与履约时都检查容量；SQLite 事务 `BEGIN IMMEDIATE` 串行写，避免超卖（高并发场景可改为数据库唯一约束 + 预占库存）。

### 5.4 积分与 AI 权益

- `awardPoints` 判定频率：`daily` 查当日（UTC 日期）流水、`once` 查历史、`unlimited` 不限；支持 `oncePerRef` 按业务引用去重。积分与流水在同一事务内更新。
- `redeemBenefit`：事务内校验库存与余额 → 扣分/减库存/写流水 → 创建 `processing` 或 `pending` 兑换记录 → 返回上下文。
- `fulfillRedemption`：Token 自动发放调用 `aiProvider.issueBenefit`；成功则状态 `fulfilled` 并累加 `users.ai_tokens`；异常降级为 `pending` 并记录 `provider_error`，后台可重试/标记发放/取消退款。
- 后台取消：退积分、恢复库存、若已发 Token 则扣回 `ai_tokens`。

### 5.5 社区审核

- 开关 `moderation_posts_require_review`（`settings` 表，后台实时修改）。
- 关闭：发帖直接 `published` 并尝试发放每日 `publish_post` 积分。
- 开启：发帖 `pending`；后台通过时置 `published` 并补发积分（同一天已发过则不重复）；拒绝可写 `review_note`。
- 待审核动态仅作者/管理员可通过 `GET /api/posts/:id` 访问，公开列表只返回 `published`。

### 5.6 连接关系

- `connections` 表不强制唯一约束，由路由保证一对用户只保留一条最新记录：已 `accepted` 直接返回；`pending` 同向提示已发送、反向自动通过；`rejected` 重新发起时复用记录。
- 隐私 `allow_connect=false` 拒绝新申请；`serializeUser` 根据 `privacy.show_email/show_phone/show_location/show_projects` 与查看者身份脱敏。

## 6. 扩展点

| 需求 | 位置 | 做法 |
| --- | --- | --- |
| 新 AI Token 供应商 | `services/aiProvider.js` | 新增 adapter 或在后台配置 `base_url + token_endpoint + api_key`；请求体已包含 `benefit_id, token_amount, user_id, member_no, redemption_no, idempotency_key`，期望返回 `token/api_key, token_amount, expires_at` |
| 短信/邮件验证码 | `routes/auth.js` 的 `/otp` | 在生成验证码后调用供应商 SDK；生产关闭 `dev_code` 返回 |
| 真实微信退款 | `routes/admin.js` 的 `PATCH /orders/:id` | 调用微信 v3 退款 API 并用 `transaction_id` 对账 |
| 对象存储 | `routes/uploads.js` | 将 multer 磁盘存储替换为 OSS/COS SDK，返回 CDN URL |
| PostgreSQL | `lib/db.js` | 当前 SQL 基本为标准 SQL；替换 `all/get/run/tx` 实现并调整 `AUTOINCREMENT`、`strftime` 等方言 |
| 新语言 | `web/src/lib/i18n.jsx` + 各页 copy 表 | 增加字典与 `pick` 字段映射；后台内容已支持 `_en` 字段 |
| 通知中心 | 新增 `notifications` 表 | 在连接申请、审核结果、兑换发放、活动开始前写入，站内信/小程序订阅消息消费 |
| 会员权益扩展 | `membership_plans.benefits` + 前端展示 | 权益文案双语 JSON；等级 `level` 驱动活动价与徽章 |

## 7. 安全与风控

- 密码 bcrypt（cost 10）；JWT 密钥通过环境变量配置；生产必须替换默认值。
- 输入校验：Zod schema 覆盖注册、资料、发帖、评论、活动、方案、优惠码、设置等；SQL 全部使用参数绑定。
- 越权防护：订单/票券/动态/连接均校验归属；后台路由统一 `authRequired + adminRequired`；管理员不能停用自己或移除最后一名管理员。
- 支付安全：金额以服务端订单为准；回调校验 `out_trade_no` 与金额，支持平台证书验签；`ALLOW_MOCK_PAY` 生产应关闭。
- 上传限制：仅图片 MIME、单文件 2MB、随机文件名；生产建议对象存储 + 图片处理。
- CSV 导出：`csvEscape` 处理引号并对 `= + - @` 开头内容加前缀，降低 CSV 公式注入风险。
- 当前未实现：接口级限流（仅 OTP 生产限流）、RBAC 细粒度权限、操作审计日志、内容敏感词过滤；上线前按需补充。

## 8. 前端设计系统

- 设计变量集中在 `web/src/styles/base.css`：`--ink #0A0B0F`、`--paper #F4F2EB`、`--lime #C9FF3D`、`--blue #5B6CFF`、`--coral #FF6B4A`，圆角 20–36px，Space Grotesk（拉丁/数字）+ PingFang SC / 微软雅黑（中文）。
- 视觉语言：深色 Hero + 荧光绿重点色 + 米白内容区 + 轨道/引力隐喻；卡片化 Bento、玻璃浮层、电子会员卡、二维码票券。
- 响应式断点：1240 / 1080 / 1020 / 960 / 700 / 540 / 390px；导航在 1020px 以下折叠为抽屉，会员方案与 Bento 网格自动单列。
- 无障碍/可用性：语义化按钮与表单 label、focus 样式、弹窗 ESC 关闭与滚动锁定、Toast 提示、加载/空状态/骨架屏。

## 9. 测试策略

- `apps/server/test/api.test.js` 使用内存 SQLite 启动真实 Express 实例，覆盖主要业务路径与权限边界（10 组测试，全部通过）。
- 前端通过构建 + 浏览器手工/自动化巡检关键页面与交互（登录、会员购买、活动报名/支付/票券、签到、发帖/审核、连接、后台弹窗与导出）。
- 建议后续补充：Playwright E2E（Web 主流程）、微信支付回调签名单测、小程序自动化（miniprogram-automator）。
