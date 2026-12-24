# AI 引力场 · AI GRAVITY

面向 **AI 创业者、开发者及 AI 兴趣人群** 的会员制线上社群平台 —— 网站、微信小程序、管理后台共用一套 API、账号与数据库。

参考 LinkedIn 的资源连接属性与会员制社区的运营模式，把「认识谁」「拿到什么资源」「如何使用 AI」放在同一个地方：会员体系、人脉与资源匹配、社区动态、AI Token/积分权益、线下活动票务与二维码签到、商业服务获客，以及一套可运营的管理后台。

---

## 功能总览

| 模块 | 已实现能力 |
| --- | --- |
| 注册与个人主页 | 邮箱注册/登录、手机号验证码登录（开发模式返回验证码，可接短信商）、微信授权登录（配置 AppID 后自动走 `jscode2session`，未配置为 mock）；头像上传；职业/公司/城市/简介/技能/项目经历；身份标签与需求标签；隐私开关；公开主页 `/u/:id` |
| Membership 会员体系 | 免费探索会员 + Pro 月/年卡 + Founder 年卡；后台自主调价、改权益、上下架；优惠码（折扣/立减、范围、门槛、次数、有效期）；订单、续费顺延、切换方案；独立会员编号；电子会员卡；支付（演示 Mock / 微信支付 v3 Native + JSAPI 适配层） |
| AI Token 与积分权益 | 签到、完善资料、发帖、报名活动、现场签到等积分规则（后台可改）；积分流水；权益商品（Token 包/算力包/体验券/1v1 服务）；兑换扣分、库存、权益码；Token 包自动发放并累加 AI Tokens；取消兑换自动退积分/回滚 Token；预留第三方 AI 供应商签发接口 |
| 线下活动 | 活动发布、草稿/发布/结束/取消；免费/付费票、会员价、优惠码；报名与支付；电子票与二维码；后台名单、扫码/手动核销签到；签到送积分；票券在网站与小程序同步 |
| 社区与人脉 | 动态/资源对接/找合伙人/提问/招聘；点赞、评论、标签、置顶、审核（可配置发帖先审后发）；人脉目录按身份/需求/城市筛选；连接申请、通过、忽略、撤回；我的连接列表 |
| 商业服务 | 服务项目与交付内容展示；合作案例与量化指标；咨询表单（称呼、公司、联系方式、预算、时间、需求）；后台需求跟进状态与备注；CSV 导出 |
| 后台管理系统 | 数据概览（用户、付费会员、转化率、收入、报名、签到率、待审核、咨询、积分、Token、14 天趋势、方案分布、标签分布）；用户管理（搜索、筛选、积分调整、手动授予会员、停用/恢复、管理员角色）；订单管理；内容审核；活动与签到；积分规则/权益/兑换；服务/案例/需求；会员方案与优惠码；站点与 AI 供应商设置；多类 CSV 导出 |
| UI 与技术 | 深色科技感 Hero + 米白内容区的会员制社群视觉；响应式 Web；中英文切换（公共页面与数据 `_en` 字段）；Node.js + SQLite 零外部服务依赖；Web / 小程序 / 后台共享 API |

---

## 技术栈

- **后端**：Node.js ≥ 22.5（使用内置 `node:sqlite`，无需编译原生模块）、Express 4、JWT、bcryptjs、Zod、qrcode、multer
- **Web**：React 19、Vite 6、React Router 7、lucide-react、Space Grotesk 字体、自建设计系统 CSS（无 UI 框架依赖）
- **微信小程序**：原生 WXML / WXSS / JS，10 个页面，统一请求封装，复用同一套 REST API
- **数据库**：SQLite（WAL 模式），启动自动建表；首次启动自动写入演示数据
- **测试**：`node:test` 端到端 API 测试（内存数据库）

```
ai-gravity/
├─ apps/
│  ├─ server/                 # Express API + SQLite + 种子数据 + 测试
│  │  ├─ src/
│  │  │  ├─ app.js            # 应用装配、静态托管 web/dist
│  │  │  ├─ index.js          # 启动入口
│  │  │  ├─ seed.js           # 演示数据（node src/seed.js --reset）
│  │  │  ├─ lib/              # db、auth、settings、validate、util
│  │  │  ├─ routes/           # auth、membership、points、events、posts、network、services、leads、payments、admin…
│  │  │  └─ services/         # membership、events、points、payments、wechatPay、aiProvider
│  │  ├─ test/api.test.js
│  │  └─ data/                # 运行时生成：aigravity.db、uploads/（已 gitignore）
│  ├─ web/                    # React 网站 + 管理后台
│  │  ├─ src/pages/           # 首页、社区、人脉、活动、服务、会员、登录注册、个人中心、票券、公开主页
│  │  ├─ src/pages/admin/     # 9 个后台页面
│  │  ├─ src/components/      # Layout、PostCard、EventCard、PlanCard、PaymentModal…
│  │  ├─ src/lib/             # api、auth、i18n、toast、format、icons
│  │  └─ src/styles/          # base / layout / home / components / pages / admin
│  └─ miniprogram/            # 微信小程序（首页、社区、活动、会员、我的、详情、票券、人脉、发帖…）
├─ docs/                      # API、架构、部署、小程序文档
├─ .env.example
└─ package.json               # npm workspaces
```

---

## 快速开始

> 需要 **Node.js ≥ 22.5**（内置 `node:sqlite`）。本项目在 Node 24 上开发验证。

```bash
# 1. 安装依赖（根目录，一次安装 workspaces）
npm install

# 2. 环境变量（可选；不配置也能以默认演示模式运行）
cp .env.example apps/server/.env

# 3. 开发模式：后端 8787 + 前端 5173（Vite 代理 /api 与 /uploads）
npm run dev
# 打开 http://localhost:5173
```

也可以构建后由后端单端口托管：

```bash
npm run build
npm start
# 打开 http://localhost:8787
```

### 演示账号

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 普通成员（Pro 年卡，含数据） | `demo@aigravity.cn` | `Demo@123456` |
| 管理员 | `admin@aigravity.cn` | `Admin@123456` |

登录页有「填入演示账号」按钮；管理后台入口：`/admin`。

### 重置演示数据

```bash
cd apps/server
node src/seed.js --reset
```

种子数据包含 11 位成员、5 场活动（含 1 场草稿）、7 条动态、会员/活动订单、积分流水、权益兑换、连接关系、4 个服务、4 个案例、4 条咨询需求、3 个优惠码。优惠码：`GRAVITY20`（8 折）、`NEWYEAR50`（会员减 ¥50）、`EARLYBIRD`（活动减 ¥30）。

---

## 关键流程

### 1. 支付（演示 / 微信支付 v3）

- **默认演示模式**：`WECHAT_PAY_ENABLED=false`。下单返回 `payment.mode = "mock"`，前端弹出模拟支付弹窗，调用 `POST /api/orders/:id/mock-pay` 完成支付并履约。
- **真实微信支付**：在 `.env` 配置 `WECHAT_PAY_ENABLED=true`、AppID、商户号、证书序列号、商户私钥路径、API v3 Key、回调地址。
  - Web 端走 **Native 扫码**：服务端调用微信统一下单，返回 `code_url` 并生成二维码 data URL，前端轮询订单状态。
  - 小程序端走 **JSAPI**：`POST /api/orders/:id/pay` 传 `client: "miniprogram"`，返回 `wx.requestPayment` 所需参数。
  - 回调：`POST /api/payments/wechat/notify`，AES-256-GCM 解密 `resource`，校验金额后幂等履约（订单状态 `pending → paid`）。配置 `WECHAT_PLATFORM_CERT_PATH` 后启用回调验签。
- **履约**：会员订单 → 同方案顺延 / 切换方案立即生效；活动订单 → 生成票券与二维码；优惠码使用次数在支付成功时累加。
- **退款**：后台「标记退款」用于演示与对账；真实微信退款需调用商户退款 API（当前未自动发起），文档已注明。

### 2. 会员与电子会员卡

- 每个用户注册即分配独立会员编号（如 `AG2026000002`），电子会员卡在 `/membership` 与 `/me` 展示。
- 免费「探索会员」level 0；Pro level 1；Founder level 2。活动会员价、积分权益、徽章由 level 与后台配置驱动。
- 同一方案续费：`expires_at += duration_days`；切换方案：旧会员失效，新方案立即生效（不折现，前端有提示）。

### 3. 积分与 AI 权益

- 规则在 `points_rules` 表：`daily_checkin`（每日）、`complete_profile`（一次）、`publish_post`（每日）、`join_event` / `event_checkin`（按活动去重）。
- 用户端：`/me?tab=benefits` 签到、领任务、积分兑换、查看兑换记录与积分流水。
- 兑换：`POST /api/points/redeem` → 事务扣分/减库存/写流水 → 调用 `services/aiProvider.js`：
  - `mock`：本地签发 `TOK-XXXX-XXXX-XXXX` 权益码，Token 包自动累加 `ai_tokens`；
  - `openai-compatible` / `custom`：向后台配置的 `token_endpoint` POST JSON，成功返回后自动发放，失败进入「待发放」队列由后台人工处理；
  - 非 Token 类型默认人工发放，可在后台兑换记录中标记已发放或取消退款。
- 后台取消兑换：自动退还积分、恢复库存；若已发放 Token 包则同步扣回。

### 4. 活动票务与二维码签到

- 报名：`POST /api/events/:id/register`。免费活动直接生成票券；付费活动创建订单，支付成功后生成票券。
- 票券：`ticket_no` + 随机 `qr_token`，二维码内容为 `AGRAVITY:TICKET:<qr_token>`，服务端 `qrcode` 生成 PNG data URL。
- 签到：后台「活动管理 → 报名 / 签到」粘贴二维码内容或直接点击「手动签到」；接口 `POST /api/admin/events/:id/checkin`（同时供小程序管理端扫码调用）。重复签到幂等返回 `already_checked_in`，首次签到给用户发积分。

### 5. 社区与人脉

- 发帖可配置「先审后发」（后台 → 系统设置）。审核通过自动发放 `publish_post` 积分。
- 人脉目录支持关键词、身份标签、需求标签、城市筛选；连接申请双向去重，对方已向我申请时自动通过；隐私设置可关闭连接申请、隐藏邮箱/手机/城市/项目。

---

## 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `PORT` | API 端口 | `8787` |
| `WEB_ORIGIN` | CORS 允许的前端源（逗号分隔；留空允许全部） | 空 |
| `JWT_SECRET` | JWT 签名密钥（生产必须修改） | 开发默认值 |
| `DB_PATH` | SQLite 文件路径（相对 `apps/server`） | `data/aigravity.db` |
| `AUTO_SEED` | 启动时若库为空自动写入演示数据 | `true` |
| `WECHAT_APP_ID` / `WECHAT_APP_SECRET` | 小程序/公众号登录凭证；留空启用 mock 登录 | 空 |
| `WECHAT_PAY_ENABLED` | 是否启用真实微信支付 v3 | `false` |
| `WECHAT_MCH_ID` / `WECHAT_MCH_SERIAL_NO` / `WECHAT_MCH_PRIVATE_KEY_PATH` / `WECHAT_API_V3_KEY` / `WECHAT_PAY_NOTIFY_URL` | 微信支付商户配置 | 空 |
| `WECHAT_PLATFORM_CERT_PATH` | 微信支付平台证书路径，用于回调验签（建议生产配置） | 空 |
| `ALLOW_MOCK_PAY` | 真实支付模式下是否仍允许模拟支付（生产请设 `false`） | `true` |
| `AI_PROVIDER_MODE` / `AI_PROVIDER_BASE_URL` / `AI_PROVIDER_API_KEY` / `AI_PROVIDER_MODEL` | AI Token 供应商默认配置（后台保存后以数据库配置优先） | `mock` |

`.env` 可放在仓库根目录或 `apps/server/.env`（后者优先），真实进程环境变量优先级最高。

---

## 微信小程序

代码在 `apps/miniprogram`，原生小程序，10 个页面：

`首页` · `社区` · `活动` · `会员` · `我的`（TabBar）+ `活动详情` · `电子票券` · `动态详情` · `发布动态` · `人脉与资源匹配`

使用步骤：

1. 微信开发者工具导入 `apps/miniprogram`（`project.config.json` 默认 `touristappid`，可替换为你的 AppID）。
2. 修改 `app.js` 中 `globalData.baseUrl`（本地联调 `http://localhost:8787`；真机需局域网 IP 或已备案 HTTPS 域名，并在开发者工具勾选「不校验合法域名」或在小程序后台配置 request 合法域名）。
3. 未配置 `WECHAT_APP_ID` 时，小程序登录走 mock 模式（固定 `mock_openid: miniprogram-demo`，稳定映射同一个演示微信用户）；配置 AppID/Secret 后自动切换真实 `jscode2session`。
4. 支付：`client: "miniprogram"` 下单，Mock 模式下弹确认框模拟支付；真实微信支付返回 JSAPI `pay_params` 并调用 `wx.requestPayment`。
5. 小程序与网站共用账号、会员、积分、订单、票券与连接数据，实时同步。

详见 [docs/WECHAT_MINIPROGRAM.md](docs/WECHAT_MINIPROGRAM.md)。

---

## 中英文双语

- Web 顶部导航「EN / 中文」可切换语言并持久化到 `localStorage`；首页、社区、人脉、活动、会员、服务、登录注册等公共页面的文案与数据字段（`title_en`、`name_en`、`summary_en`、`tagline_en`、权益 `en` 字段等）均支持英文展示。
- 后台录入内容时可同时填写中英文；个人中心与管理后台当前以中文为主，i18n 框架（`src/lib/i18n.jsx` + 页面局部 copy 表）可直接扩展。
- 小程序当前为中文，文案集中在各页面 WXML，可按同一模式扩展英文版本。

---

## 管理后台

访问 `/admin`（需管理员账号）：

- **数据概览**：8 个核心指标、14 天注册/收入趋势、方案分布、身份标签 Top 8、最近订单/咨询/新成员、快捷入口。
- **用户管理**：搜索、状态/付费筛选、调整积分、手动授予会员、停用/恢复、设置/移除管理员、导出 CSV。
- **订单与支付**：筛选、取消待支付、标记退款、导出。
- **内容审核**：动态通过/拒绝（含备注）/置顶/删除；评论管理。
- **活动管理**：新建/编辑/删除、封面风格、议程/嘉宾、报名名单、二维码核销与手动签到、导出报名。
- **积分与权益**：积分规则编辑、权益商品 CRUD、兑换记录发放/取消退款、导出流水。
- **商业服务**：服务项目、合作案例、咨询需求跟进、导出需求。
- **会员与营销**：会员方案 CRUD（价格/时长/等级/权益/推荐）、优惠码 CRUD。
- **系统设置**：站点信息、发帖审核开关、支付状态只读展示、AI 供应商配置与测试。

---

## 测试

```bash
npm test
```

`apps/server/test/api.test.js` 使用内存 SQLite 覆盖 10 组端到端场景：公开接口、注册/登录/OTP/微信 mock、资料完善与积分领取、会员下单/优惠码/续费、免费与付费活动报名/票券/签到、社区发帖/点赞/评论/审核、人脉连接、咨询与后台导出、积分兑换与取消退款、后台方案/活动/设置 CRUD 与权限。当前全部通过。

---

## 生产部署

详见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。上线前至少检查：

- 修改 `JWT_SECRET`，设置 `ALLOW_MOCK_PAY=false`、`NODE_ENV=production`、`AUTO_SEED=false`，关闭或保护演示账号；
- 使用 HTTPS 反向代理，配置 `WEB_ORIGIN`；`data/` 定期备份；
- 微信支付配置完整并配置平台证书验签；接入真实短信/邮件服务替换开发验证码返回；
- 头像上传当前落本地磁盘（`data/uploads`），多实例部署建议替换为对象存储（OSS/COS）；
- SQLite 适合单机与中小规模；需要水平扩展时可迁移 PostgreSQL（数据访问集中在 `src/lib/db.js` 与各 route 的 SQL）。

---

## 已知边界与后续路线

- 微信支付退款 API 未自动调用：后台「标记退款」用于演示/对账，真实退款需在商户平台操作或补充退款接口。
- 短信/邮件验证码仅开发模式返回，未接入供应商。
- 会员方案切换不折现；如需按剩余价值折算可在 `services/membership.js` 扩展。
- 管理员为单一角色，未做细粒度 RBAC 与操作审计日志。
- 小程序暂未包含资料编辑与商业服务表单（网站端已完整实现），可复用现有 API 快速补充。
- 未实现邀请返佣、自动续费（微信委托代扣）、发票系统、内容举报与通知中心，已预留数据结构扩展空间。

---

## 文档

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 架构、数据模型、关键流程与扩展点
- [docs/API.md](docs/API.md) — REST API 速查与示例
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — 生产部署、Nginx、备份与上线清单
- [docs/WECHAT_MINIPROGRAM.md](docs/WECHAT_MINIPROGRAM.md) — 小程序联调、登录与支付
