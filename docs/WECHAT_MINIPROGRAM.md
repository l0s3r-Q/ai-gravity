# 微信小程序联调与发布

小程序位于 `apps/miniprogram`，原生 WXML/WXSS/JS，无构建步骤。

## 页面与功能

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 首页 | `pages/index/index` | Hero、数据概览、近期活动、社区精选、成员、会员入口；支持下拉刷新 |
| 社区 | `pages/community/community` | 动态列表、类型筛选（全部/动态/资源对接/找合伙人/提问/招聘）、最新/热门、发布入口 |
| 活动 | `pages/events/events` | 即将开始/往期、活动卡片、会员价展示、会员入口 |
| 会员 | `pages/membership/membership` | 电子会员卡、方案列表、优惠码、开通/续费、Mock/微信 JSAPI 支付 |
| 我的 | `pages/me/me` | 会员卡、积分/Token、积分任务（签到/领取）、AI 权益兑换、我的票券、最近订单（待支付可继续支付）、退出登录 |
| 活动详情 | `pages/event-detail/event-detail` | 活动信息、议程、嘉宾、优惠码、报名/支付、查看电子票 |
| 电子票券 | `pages/ticket/ticket` | 二维码、票号、持票人、状态、复制票券内容 |
| 动态详情 | `pages/post/post` | 正文、点赞、评论列表、发表评论 |
| 发布动态 | `pages/post-create/post-create` | 类型、标题、正文、标签；支持先审后发提示 |
| 人脉 | `pages/network/network` | 成员列表、身份/需求标签、建立/通过连接 |

## 本地联调

1. 启动后端：根目录 `npm run dev` 或 `npm start`（API 在 `http://localhost:8787`）。
2. 微信开发者工具 → 导入项目 → 目录选择 `apps/miniprogram`。
3. `project.config.json` 默认 `appid: "touristappid"`（测试号）；正式发布改为自己的 AppID。
4. 详情 → 本地设置：勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
5. `app.js` 中 `globalData.baseUrl = 'http://localhost:8787'`（真机调试改为电脑局域网 IP，如 `http://192.168.1.10:8787`，并确保防火墙放行 8787）。
6. 编译运行；点击「微信一键登录」或进入「我的」触发登录。

### 登录说明

- 后端未配置 `WECHAT_APP_ID` / `WECHAT_APP_SECRET` 时进入 **mock 模式**：小程序调用 `wx.login` 获取 code，并附带固定 `mock_openid: "miniprogram-demo"`；后端按该 openid 稳定映射同一个演示微信用户，首次登录自动创建账号并分配会员编号。
- 配置真实 AppID/Secret 后，后端改用 `code` 调 `jscode2session` 获取真实 `openid/unionid`，`mock_openid` 被忽略。
- 登录态保存在本地存储 `ag_mp_token` / `ag_mp_user`，401 时自动清除。

### 支付说明

- 后端 `WECHAT_PAY_ENABLED=false`（默认）：下单返回 `payment.mode = "mock"`，小程序弹出确认框，确认后调用 `POST /api/orders/:id/mock-pay` 完成支付。
- 后端启用微信支付：小程序下单传 `client: "miniprogram"`，后端返回 `payment.pay_params`，小程序调用 `wx.requestPayment({ ...pay_params })`；支付结果以后端订单状态/回调为准（支付成功后页面重新拉取数据）。
- 小程序支付要求当前登录用户有 `wechat_openid`（通过小程序登录即有）；若账号仅通过邮箱在网站注册、未绑定微信，JSAPI 下单会提示缺少 openid。

## 发布前配置

1. 服务端：`WECHAT_APP_ID`、`WECHAT_APP_SECRET` 填入正式小程序凭证；配置微信支付商户参数与回调 HTTPS 地址。
2. `app.js`：`baseUrl` 改为正式 HTTPS 域名（如 `https://your-domain.com`）。
3. `project.config.json`：`appid` 改为正式 AppID，`projectname` 可改中文名。
4. 小程序后台 → 开发管理 → 开发设置 → 服务器域名：`request 合法域名` 添加正式域名。
5. 小程序后台完善用户隐私保护指引（登录、头像昵称等），按实际收集信息填写。
6. 如启用微信支付：商户平台关联小程序 AppID，确认 JSAPI 支付已开通。
7. 上传代码 → 提交审核 → 发布。

## 可扩展方向

- **资料编辑页**：复用 `PATCH /api/auth/me` 与 `POST /api/uploads/avatar`（小程序文件上传需用 `wx.uploadFile`）。
- **商业服务表单**：复用 `POST /api/leads`。
- **订阅消息**：连接申请通过、活动开始前提醒、兑换发放通知（需小程序订阅消息模板与后端发送接口）。
- **扫码核销管理端**：新增管理员页面，使用 `wx.scanCode` 获取 `AGRAVITY:TICKET:<token>` 后调用 `POST /api/admin/events/:id/checkin`。
- **英文版**：WXML 文案集中，可在 `app.js` 增加 locale 状态与文案表；后端数据已提供 `title_en` 等字段。

## 常见问题

- **请求失败 / 无法连接服务器**：确认后端已启动、`baseUrl` 正确、开发者工具已关闭域名校验；真机确认手机与电脑同一局域网且防火墙放行端口。
- **登录后每次都是新用户**：真实 AppID 未配置但未传固定 `mock_openid` 时会按 code 哈希生成不同 openid；本项目已固定 `miniprogram-demo`，如自行修改请保持稳定。
- **图片不显示**：电子票二维码为后端生成的 base64 data URL；`<image>` 已设置 `mode="aspectFit"`，若基础库较旧可升级调试基础库。
- **支付后未跳转**：真实微信支付依赖服务端回调更新订单；确认 `WECHAT_PAY_NOTIFY_URL` 公网可达且平台证书验签配置正确。
