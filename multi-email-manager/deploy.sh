#!/bin/bash

# 多邮箱管理系统 - 一键部署脚本
# 支持 Ubuntu/CentOS/Debian

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 打印信息
info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 检查是否以root运行
check_root() {
    if [[ $EUID -ne 0 ]]; then
        error "请使用 root 用户运行此脚本"
        exit 1
    fi
}

# 检查系统类型
check_os() {
    if [[ -f /etc/os-release ]]; then
        . /etc/os-release
        OS=$NAME
    else
        error "无法检测操作系统类型"
        exit 1
    fi
    info "检测到操作系统: $OS"
}

# 安装 Docker
install_docker() {
    if command -v docker &> /dev/null; then
        info "Docker 已安装，跳过安装步骤"
        docker --version
        return
    fi

    info "正在安装 Docker..."
    
    if [[ "$OS" == *"Ubuntu"* ]] || [[ "$OS" == *"Debian"* ]]; then
        apt-get update
        apt-get install -y apt-transport-https ca-certificates curl gnupg lsb-release
        curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
        echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null
        apt-get update
        apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
    elif [[ "$OS" == *"CentOS"* ]] || [[ "$OS" == *"Red Hat"* ]]; then
        yum install -y yum-utils
        yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
        yum install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
        systemctl start docker
        systemctl enable docker
    else
        error "不支持的操作系统: $OS"
        exit 1
    fi

    info "Docker 安装完成"
    docker --version
}

# 安装 Docker Compose
install_docker_compose() {
    if command -v docker-compose &> /dev/null; then
        info "Docker Compose 已安装，跳过安装步骤"
        docker-compose --version
        return
    fi

    info "正在安装 Docker Compose..."
    
    # 使用 Docker 官方插件
    if docker compose version &> /dev/null; then
        info "Docker Compose 插件已可用"
        return
    fi

    # 备用方案：安装独立版本
    COMPOSE_VERSION=$(curl -s https://api.github.com/repos/docker/compose/releases/latest | grep 'tag_name' | cut -d\" -f4)
    curl -L "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    ln -sf /usr/local/bin/docker-compose /usr/bin/docker-compose

    info "Docker Compose 安装完成"
    docker-compose --version
}

# 配置环境变量
setup_env() {
    info "配置环境变量..."
    
    if [[ -f .env ]]; then
        warn ".env 文件已存在，是否覆盖？(y/N)"
        read -r response
        if [[ ! "$response" =~ ^[Yy]$ ]]; then
            info "保留现有 .env 文件"
            return
        fi
    fi

    # 生成随机密钥
    JWT_SECRET=$(openssl rand -base64 32)
    ENCRYPT_KEY=$(openssl rand -base64 24)

    cat > .env << EOF
# 安全密钥（自动生成）
JWT_SECRET=${JWT_SECRET}
ENCRYPT_KEY=${ENCRYPT_KEY}

# 端口配置
HTTP_PORT=80
HTTPS_PORT=443

# 前端URL
FRONTEND_URL=http://localhost

# Node环境
NODE_ENV=production
EOF

    info "环境变量配置完成"
    info "JWT_SECRET: ${JWT_SECRET:0:20}..."
    info "ENCRYPT_KEY: ${ENCRYPT_KEY:0:20}..."
}

# 创建必要目录
setup_directories() {
    info "创建数据目录..."
    mkdir -p data nginx/ssl
    chmod 755 data nginx/ssl
}

# 配置防火墙
setup_firewall() {
    info "配置防火墙..."
    
    if command -v ufw &> /dev/null; then
        ufw allow 80/tcp
        ufw allow 443/tcp
        info "UFW 防火墙规则已添加"
    elif command -v firewall-cmd &> /dev/null; then
        firewall-cmd --permanent --add-service=http
        firewall-cmd --permanent --add-service=https
        firewall-cmd --reload
        info "Firewalld 防火墙规则已添加"
    else
        warn "未检测到支持的防火墙，请手动开放 80/443 端口"
    fi
}

# 启动服务
start_services() {
    info "启动服务..."
    
    docker-compose down 2>/dev/null || true
    docker-compose up -d --build
    
    info "等待服务启动..."
    sleep 10
    
    # 检查服务状态
    if docker-compose ps | grep -q "Up"; then
        info "服务启动成功！"
    else
        error "服务启动失败，请检查日志"
        docker-compose logs
        exit 1
    fi
}

# 显示访问信息
show_info() {
    IP=$(hostname -I | awk '{print $1}')
    
    echo ""
    echo "========================================"
    echo "  多邮箱管理系统部署完成！"
    echo "========================================"
    echo ""
    echo "  访问地址:"
    echo "    - 本机: http://localhost"
    echo "    - 内网: http://${IP}"
    echo ""
    echo "  默认账户:"
    echo "    - 用户名: admin"
    echo "    - 密码: admin123"
    echo ""
    echo "  重要提示:"
    echo "    1. 首次登录后请立即修改默认密码"
    echo "    2. 请妥善保管 .env 文件中的密钥"
    echo "    3. 建议配置 HTTPS 以确保安全"
    echo ""
    echo "  常用命令:"
    echo "    - 查看日志: docker-compose logs -f"
    echo "    - 停止服务: docker-compose down"
    echo "    - 重启服务: docker-compose restart"
    echo ""
    echo "========================================"
}

# 主函数
main() {
    echo "========================================"
    echo "  多邮箱管理系统 - 一键部署脚本"
    echo "========================================"
    echo ""

    check_root
    check_os
    install_docker
    install_docker_compose
    setup_directories
    setup_env
    setup_firewall
    start_services
    show_info
}

# 运行主函数
main "$@"
