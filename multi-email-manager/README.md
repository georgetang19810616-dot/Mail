# 多邮箱统一管理系统

一个支持 Outlook、163、阿里邮箱的统一管理 Web 应用，可在云服务器上部署，实现多邮箱一站式管理。

## 功能特性

- 多邮箱支持：同时管理 Outlook、163邮箱、阿里邮箱
- 统一收件箱：在一个页面查看所有邮箱的未读邮件
- 邮件操作：查看、回复、转发、删除邮件
- 实时同步：自动刷新邮件，支持手动刷新
- 安全存储：密码加密存储，JWT 身份认证
- 响应式设计：支持桌面和移动设备

## 技术架构

```
┌─────────────────────────────────────────┐
│              Nginx (反向代理)            │
├─────────────────────────────────────────┤
│              React Frontend             │
│         (Vite + Tailwind CSS)           │
├─────────────────────────────────────────┤
│              Node.js Backend            │
│         (Express + IMAP/SMTP)           │
├─────────────────────────────────────────┤
│              SQLite 数据库               │
└─────────────────────────────────────────┘
```

## 快速部署

### 1. 环境要求

- Docker 20.10+
- Docker Compose 2.0+
- 2GB+ 内存
- 10GB+ 磁盘空间

### 2. 下载项目

```bash
git clone <repository-url>
cd multi-email-manager
```

### 3. 配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件，修改安全密钥
nano .env
```

**必须修改的配置项：**

```bash
# 生成随机密钥
JWT_SECRET=$(openssl rand -base64 32)
ENCRYPT_KEY=$(openssl rand -base64 24)
```

### 4. 启动服务

```bash
docker-compose up -d
```

### 5. 访问系统

打开浏览器访问：`http://your-server-ip`

默认管理员账户：
- 用户名：`admin`
- 密码：`admin123`

**注意：首次登录后请立即修改默认密码！**

## 邮箱配置指南

### Outlook / Hotmail

1. 登录 Outlook 网页版
2. 进入设置 → 邮件 → 同步邮件
3. 确保 IMAP 已启用
4. 使用常规密码或应用专用密码登录

**IMAP:** outlook.office365.com:993  
**SMTP:** smtp.office365.com:587

### 163 邮箱

1. 登录 163 邮箱网页版
2. 进入设置 → POP3/SMTP/IMAP
3. 开启 IMAP/SMTP 服务
4. **获取客户端授权码**（不是登录密码！）

**IMAP:** imap.163.com:993  
**SMTP:** smtp.163.com:465

### 阿里邮箱

1. 登录阿里邮箱网页版
2. 进入设置 → 客户端设置
3. 开启 IMAP/SMTP 服务
4. **获取客户端授权码**

**IMAP:** imap.aliyun.com:993  
**SMTP:** smtp.aliyun.com:465

## 目录结构

```
multi-email-manager/
├── backend/              # 后端服务
│   ├── config/          # 配置文件
│   ├── middleware/      # 中间件
│   ├── models/          # 数据模型
│   ├── routes/          # API 路由
│   ├── services/        # 业务服务
│   ├── Dockerfile
│   ├── package.json
│   └── server.js        # 入口文件
├── frontend/            # 前端应用
│   ├── src/
│   │   ├── components/  # 组件
│   │   ├── services/    # API 服务
│   │   ├── types/       # TypeScript 类型
│   │   └── App.tsx      # 主应用
│   ├── Dockerfile
│   └── package.json
├── nginx/               # Nginx 配置
│   └── nginx.conf
├── data/                # 数据存储（自动创建）
├── docker-compose.yml   # Docker 编排
├── .env.example         # 环境变量模板
└── README.md            # 本文件
```

## 常用命令

```bash
# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 查看后端日志
docker-compose logs -f backend

# 重启服务
docker-compose restart

# 停止服务
docker-compose down

# 完全清理（包括数据）
docker-compose down -v
rm -rf ./data

# 重新构建
docker-compose up -d --build
```

## 安全配置

### 1. 修改默认密钥

编辑 `.env` 文件，生成强密钥：

```bash
JWT_SECRET=$(openssl rand -base64 32)
ENCRYPT_KEY=$(openssl rand -base64 24)
```

### 2. 启用 HTTPS（推荐）

#### 使用 Let's Encrypt 证书

1. 安装 certbot
```bash
sudo apt install certbot
```

2. 获取证书
```bash
sudo certbot certonly --standalone -d your-domain.com
```

3. 复制证书
```bash
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem ./nginx/ssl/cert.pem
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem ./nginx/ssl/key.pem
```

4. 修改 `nginx/nginx.conf`，取消 HTTPS 配置的注释

5. 重启服务
```bash
docker-compose restart nginx
```

### 3. 配置防火墙

```bash
# 允许 HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 启用防火墙
sudo ufw enable
```

## 故障排查

### 无法添加邮箱

1. 检查邮箱 IMAP/SMTP 是否已开启
2. 163/阿里邮箱需要使用**授权码**而非登录密码
3. 检查服务器是否能访问外网（IMAP/SMTP 端口）

### 邮件同步失败

1. 查看后端日志：`docker-compose logs -f backend`
2. 检查邮箱账户状态是否正常
3. 尝试重新添加邮箱账户

### 前端无法访问

1. 检查端口是否被占用：`netstat -tlnp | grep 80`
2. 检查防火墙设置
3. 查看 nginx 日志：`docker-compose logs nginx`

## 开发模式

### 后端开发

```bash
cd backend
npm install
npm run dev
```

### 前端开发

```bash
cd frontend
npm install
npm run dev
```

## API 文档

### 认证

- `POST /api/auth/login` - 登录
- `POST /api/auth/register` - 注册
- `GET /api/auth/me` - 获取当前用户

### 邮箱账户

- `GET /api/accounts` - 获取所有邮箱
- `POST /api/accounts` - 添加邮箱
- `PUT /api/accounts/:id` - 更新邮箱
- `DELETE /api/accounts/:id` - 删除邮箱

### 邮件

- `GET /api/messages/dashboard` - 获取仪表板数据
- `GET /api/messages/account/:id` - 获取邮箱邮件列表
- `GET /api/messages/:accountId/:uid` - 获取邮件详情
- `POST /api/messages/send` - 发送邮件
- `POST /api/messages/reply` - 回复邮件
- `POST /api/messages/forward` - 转发邮件

## 许可证

MIT License

## 更新日志

### v1.0.0 (2024-03)

- 初始版本发布
- 支持 Outlook、163、阿里邮箱
- 实现邮件查看、回复、转发功能
- Docker 一键部署
