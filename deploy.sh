#!/usr/bin/env bash
# Apex AI 一键部署（服务器执行）
# 可由 GitHub Actions（SSH）或 Gitee Go（主机 Agent）调用；两边共用本脚本。
# 代码源以 GitHub origin/master 为准，故日常请 GitHub + Gitee 一起推（push-both.bat）。
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/apex-ai}"
cd "$APP_DIR"

# 防止 GitHub Actions 与 Gitee Go 同时部署互相踩踏（无 flock 命令时跳过，避免整次失败）
if command -v flock >/dev/null 2>&1; then
  exec 9>/tmp/apex-ai-deploy.lock
  if ! flock -n 9; then
    echo "另一路部署正在进行，本进程退出（避免并发）"
    exit 0
  fi
else
  echo "提示：未安装 flock，跳过部署互斥锁"
fi

echo "[1/5] git sync"
if [[ "${DEPLOY_SKIP_GIT:-}" == "1" ]]; then
  echo "跳过 git sync（流水线已把代码同步到本机）"
else
  # 默认 GitHub；不通时自动回退 Gitee，保证双通道都能发版
  SYNC_OK=0
  if git remote set-url origin https://github.com/c-sy1/ai-agent.git \
    && git fetch origin master; then
    SYNC_OK=1
    echo "已从 GitHub 同步"
  elif git remote set-url origin https://gitee.com/ccc_59_0/ai-agent.git \
    && git fetch origin master; then
    SYNC_OK=1
    echo "GitHub 不可达，已从 Gitee 同步"
  fi
  if [[ "$SYNC_OK" -ne 1 ]]; then
    echo "GitHub / Gitee 均无法 fetch，部署中止"
    exit 1
  fi
  # 丢弃服务器上对已跟踪文件的本地改动，避免挡住更新（.env / keys 一般在 .gitignore）
  git reset --hard origin/master
  git clean -fd -e backend/.env -e backend/keys -e backend/apex_ai.db -e backend/.venv -e frontend/node_modules
fi


echo "[2/5] Python 依赖"
cd "$APP_DIR/backend"
if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q -r requirements.txt
if [[ ! -f .env && -f .env.example ]]; then
  cp .env.example .env
  echo "已生成 backend/.env，请按需填写密钥"
fi

echo "[3/5] 构建前端"
cd "$APP_DIR/frontend"
npm config set registry https://registry.npmmirror.com
npm install
npm run build

echo "[4/5] 安装/重启 systemd 服务（普通云服务器同样用这套）"
cd "$APP_DIR/backend"
RUN_USER="${SUDO_USER:-${USER:-root}}"
if [[ -f "$APP_DIR/deploy/apex-ai.service" ]]; then
  # 按当前登录用户写入 unit，兼容 root / admin 等
  sed "s/^User=.*/User=${RUN_USER}/" "$APP_DIR/deploy/apex-ai.service" \
    | sudo tee /etc/systemd/system/apex-ai.service >/dev/null
  sudo systemctl daemon-reload
  sudo systemctl enable apex-ai.service >/dev/null 2>&1 || true
fi
# 只走 systemd 重启，避免 pkill 强杀导致正在聊天的连接全部 Failed to fetch
sudo systemctl restart apex-ai.service
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS "http://127.0.0.1:8000/api/health" >/dev/null 2>&1; then
    echo "health:ok (attempt $i)"
    break
  fi
  sleep 1
  if [[ "$i" -eq 10 ]]; then
    echo "health:fail after restart"
    sudo systemctl --no-pager --full status apex-ai.service || true
  fi
done
sudo systemctl --no-pager --full status apex-ai.service || true

echo "[5/5] 部署完成"
echo "日志：journalctl -u apex-ai -f"
echo "访问：http://公网IP:8000 （安全组放行 8000）"