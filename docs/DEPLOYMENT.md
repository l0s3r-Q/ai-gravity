# 部署指南

本项目是单进程 Node.js 服务：生产模式下由 Express 同时提供 `/api`、`/uploads` 与构建后的 Web 静态资源（`apps/web/dist`），因此只需暴露一个端口，前面挂 Nginx + HTTPS 即可。小程序直接访问同一 API 域名。

## 1. 环境要求

- Linux 服务器（Ubuntu 22.04/24.04 推荐），1C2G 起步即可
- Node.js ≥ 22.5（推荐 24 LTS）
- Nginx（反向代理 + HTTPS）
- 可选：Docker / Docker Compose

## 2. 手动部署（systemd）

```bash
# 1) 安装 Node 24（示例：NodeSource）
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs nginx

# 2) 拉取代码
sudo mkdir -p /opt/ai-gravity && sudo chown $USER /opt/ai-gravity
git clone <your-repo-url> /opt/ai-gravity
cd /opt/ai-gravity

# 3) 安装依赖并构建
npm ci
npm run build

# 4) 生产环境变量
cp .env.example apps/server/.env
# 编辑 apps/server/.env，见下方「生产环境变量」

# 5) 首次初始化演示数据（可选；不需要演示数据可跳过并设 AUTO_SEED=false）
cd apps/server && node src/seed.js --reset && cd ../..

# 6) 启动
NODE_ENV=production npm start
# 访问 http://服务器IP:8787 验证
```

### 生产环境变量（`apps/server/.env`）

```dotenv
NODE_ENV=production
PORT=8787
WEB_ORIGIN=https://your-domain.com
JWT_SECRET=请替换为至少 32 位随机字符串
DB_PATH=data/aigravity.db
AUTO_SEED=false

# 微信登录（小程序）
WECHAT_APP_ID=wx...
WECHAT_APP_SECRET=...

# 微信支付 v3（上线前确认）
WECHAT_PAY_ENABLED=true
WECHAT_MCH_ID=...
WECHAT_MCH_SERIAL_NO=...
WECHAT_MCH_PRIVATE_KEY_PATH=/opt/ai-gravity/secrets/apiclient_key.pem
WECHAT_API_V3_KEY=...
WECHAT_PAY_NOTIFY_URL=https://your-domain.com/api/payments/wechat/notify
WECHAT_PLATFORM_CERT_PATH=/opt/ai-gravity/secrets/wechatpay_platform_cert.pem
ALLOW_MOCK_PAY=false

# AI Token 供应商（可选；后台保存的配置优先）
AI_PROVIDER_MODE=mock
AI_PROVIDER_BASE_URL=
AI_PROVIDER_API_KEY=
AI_PROVIDER_MODEL=gpt-4o-mini
```

> 上线前务必修改管理员密码：首次部署后登录后台，用数据库或直接改 `users.password_hash`（bcrypt）替换默认管理员密码；或先注册自己的账号，再用默认管理员把该账号设为管理员，然后停用默认管理员。

### systemd 服务

`/etc/systemd/system/ai-gravity.service`：

```ini
[Unit]
Description=AI GRAVITY Community Platform
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/opt/ai-gravity
Environment=NODE_ENV=production
ExecStart=/usr/bin/node apps/server/src/index.js
Restart=always
RestartSec=3
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data:www-data /opt/ai-gravity
sudo systemctl daemon-reload
sudo systemctl enable --now ai-gravity
sudo systemctl status ai-gravity
journalctl -u ai-gravity -f
```

## 3. Nginx + HTTPS

`/etc/nginx/sites-available/ai-gravity`：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 6m;

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/ai-gravity /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

HTTPS 生效后把 `WEB_ORIGIN` 改为 `https://your-domain.com` 并重启服务。微信支付回调、小程序 request 合法域名都要求 HTTPS。

## 4. Docker Compose 部署

仓库提供 `Dockerfile` 与 `docker-compose.yml`：

```bash
cp .env.example .env
# 编辑 .env：JWT_SECRET、微信支付、WECHAT_PAY_NOTIFY_URL 等
docker compose up -d --build
docker compose logs -f
```

- 数据（SQLite + 上传头像）持久化在宿主机 `./data` → 容器 `/app/apps/server/data`。
- 首次启动 `AUTO_SEED=true` 会写入演示数据；生产建议初始化完成后设 `AUTO_SEED=false`。
- 在宿主机用 Nginx 反代到 `127.0.0.1:8787` 并配置 HTTPS。

## 5. 微信支付 v3 上线步骤

1. 在微信支付商户平台开通 **Native 支付** 与 **JSAPI 支付**（小程序需绑定同一商户号与 AppID）。
2. 下载商户 API 证书，得到 `apiclient_key.pem` 与证书序列号；将私钥放到服务器安全路径（权限 `600`），填写 `WECHAT_MCH_SERIAL_NO` 与 `WECHAT_MCH_PRIVATE_KEY_PATH`。
3. 设置 32 字节 `WECHAT_API_V3_KEY`（APIv3 密钥）。
4. 配置并下载 **微信支付平台证书**（或使用微信支付公钥），放到 `WECHAT_PLATFORM_CERT_PATH` 以启用回调验签。未配置时服务端会解密回调但不校验签名，**生产必须配置**。
5. 回调地址 `WECHAT_PAY_NOTIFY_URL` 必须是公网 HTTPS，指向 `/api/payments/wechat/notify`。
6. 设置 `WECHAT_PAY_ENABLED=true`、`ALLOW_MOCK_PAY=false`，重启服务。
7. 用真实账号下单 1 分钱测试：确认统一下单成功、二维码可扫、回调将订单置为 `paid` 并正确发放会员/票券。
8. 小程序内支付：确保用户通过小程序登录（`wechat_openid` 已写入），下单时传 `client: "miniprogram"` 或 `X-Client: miniprogram`，后端返回 JSAPI `pay_params`。
9. 退款：当前后台「标记退款」只做状态对账与活动票取消；真实退款请在商户平台操作，或扩展 `routes/admin.js` 调用微信退款 API。

## 6. 小程序发布

- 在微信公众平台注册小程序，获取 AppID/Secret 填入服务端环境变量。
- 将 `apps/miniprogram/project.config.json` 的 `appid` 改为正式 AppID。
- 将 `apps/miniprogram/app.js` 的 `baseUrl` 改为 `https://your-domain.com`。
- 小程序后台 → 开发管理 → 开发设置 → 服务器域名：`request 合法域名` 添加 `https://your-domain.com`。
- 配置隐私保护指引（收集昵称/头像/手机号等按实际填写），提交审核发布。
- 若使用真实微信支付，需在商户平台关联小程序 AppID，并确保 `WECHAT_PAY_NOTIFY_URL` 已生效。

## 7. 数据备份与恢复

SQLite 使用 WAL 模式，数据在 `apps/server/data/aigravity.db`（以及 `-wal`、`-shm`）。推荐用 SQLite 在线备份，避免直接拷贝不一致文件：

```bash
sudo apt-get install -y sqlite3
# 在线备份（cron 每日 03:00）
sqlite3 /opt/ai-gravity/apps/server/data/aigravity.db ".backup '/backup/aigravity-$(date +%F).db'"
# 同时备份上传目录
tar czf /backup/uploads-$(date +%F).tgz -C /opt/ai-gravity/apps/server/data uploads
```

恢复：停止服务 → 用备份文件替换 `aigravity.db`（删除旧的 `-wal/-shm`）→ 启动服务。

若使用 Docker，备份宿主机 `./data` 下的数据库与 `uploads/` 即可。

## 8. 上线检查清单

- [ ] `JWT_SECRET` 已替换为强随机值
- [ ] 默认管理员/演示账号密码已修改或停用；`AUTO_SEED=false`
- [ ] `NODE_ENV=production`、`WEB_ORIGIN` 为正式域名
- [ ] 全站 HTTPS，HTTP 301 跳转 HTTPS
- [ ] 微信支付真实参数完整，平台证书验签已配置，`ALLOW_MOCK_PAY=false`
- [ ] 微信登录 AppID/Secret 已配置；小程序合法域名已添加
- [ ] 短信/邮件验证码已接入真实供应商（当前 `/auth/otp` 生产不会返回 `dev_code`，但不会真实发送，需接入）
- [ ] 上传目录权限正确并纳入备份；或替换为对象存储
- [ ] 定时备份数据库与上传目录，并验证过一次恢复
- [ ] 日志与进程守护（systemd / Docker restart）正常
- [ ] 管理后台 AI 供应商配置已确认（mock 或真实供应商）
- [ ] 检查优惠码、会员方案、活动、服务案例等演示数据是否已替换为正式内容

## 9. 扩容与迁移

- 单机 SQLite 可支撑中小规模社群（万级用户、十万级订单）；写操作串行在 WAL 下通常足够。
- 需要多实例/高并发时：将 `src/lib/db.js` 的 `all/get/run/tx` 替换为 PostgreSQL 客户端（或引入 Drizzle/Prisma），迁移 `AUTOINCREMENT`、`strftime` 等方言；上传改为对象存储；会话仍为无状态 JWT，可直接水平扩展。
- 支付回调、活动核销等写接口保持幂等设计，便于多实例重试。
