@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo [1/2] push GitHub origin (触发 Actions 部署)...
git push origin master
if errorlevel 1 (
  echo GitHub 推送失败
  exit /b 1
)

echo [2/2] push Gitee (触发 Gitee Go 部署)...
git push gitee master
if errorlevel 1 (
  echo Gitee 推送失败（GitHub 已成功；可稍后单独: git push gitee master）
  exit /b 1
)

echo.
echo 两边都已推送。
echo - GitHub Actions: https://github.com/c-sy1/ai-agent/actions
echo - Gitee Go: 打开 Gitee 仓库 → 流水线
echo 网站: http://公网IP:8000
pause
