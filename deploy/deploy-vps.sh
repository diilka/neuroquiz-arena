#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Своя Игра: НейроПак (v2.0) — Интерактивный скрипт развёртывания на VPS
# Поддерживаемые ОС: Ubuntu 22.04 / 24.04, Debian 12
# ==============================================================================

BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m'

log_info()  { echo -e "${CYAN}[INFO]${NC} $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC} $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_err()   { echo -e "${RED}[ERROR]${NC} $1"; }

# Переходим в корень репозитория (на уровень выше deploy/)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "$PROJECT_ROOT"

echo -e "${BOLD}"
echo "=============================================================="
echo "   Своя Игра: НейроПак (v2.0) — Production VPS Installer"
echo "=============================================================="
echo -e "${NC}"

# Проверка наличия прав root или sudo
SUDO=""
if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    if command -v sudo >/dev/null 2>&1; then
        SUDO="sudo"
    else
        log_err "Запустите скрипт от root или установите sudo."
        exit 1
    fi
fi

# 1. Проверка и установка Docker + Docker Compose Plugin
if ! command -v docker >/dev/null 2>&1; then
    log_info "Docker не найден. Устанавливаем официальный Docker Engine..."
    $SUDO apt-get update -qq
    $SUDO apt-get install -y -qq ca-certificates curl gnupg
    curl -fsSL https://get.docker.com | $SUDO sh
    if [[ -n "$SUDO" ]]; then
        $SUDO usermod -aG docker "$USER" || true
    fi
    log_ok "Docker установлен."
else
    log_ok "Docker уже установлен: $(docker --version)"
fi

if ! $SUDO docker compose version >/dev/null 2>&1; then
    log_info "Устанавливаем docker-compose-plugin..."
    $SUDO apt-get update -qq
    $SUDO apt-get install -y -qq docker-compose-plugin
    log_ok "Docker Compose Plugin установлен."
else
    log_ok "Docker Compose доступен."
fi

# 2. Настройка файрвола UFW (опционально)
if command -v ufw >/dev/null 2>&1; then
    read -r -p "Открыть порты 22, 80, 443 (TCP) и 443 (UDP для HTTP/3) в UFW? [y/N]: " OPEN_UFW
    if [[ "${OPEN_UFW,,}" == "y" || "${OPEN_UFW,,}" == "yes" ]]; then
        $SUDO ufw allow 22/tcp >/dev/null
        $SUDO ufw allow 80/tcp >/dev/null
        $SUDO ufw allow 443/tcp >/dev/null
        $SUDO ufw allow 443/udp >/dev/null
        log_ok "Правила UFW добавлены (22, 80, 443/tcp, 443/udp)."
    fi
fi

# 3. Интерактивная настройка .env
echo ""
log_info "Настройка переменных окружения (.env)"

read -r -p "Введите ваш домен (например, game.example.com, или localhost для локального теста): " INPUT_DOMAIN
DOMAIN="${INPUT_DOMAIN:-localhost}"

if [[ "$DOMAIN" == "localhost" || "$DOMAIN" == "127.0.0.1" ]]; then
    APP_PUBLIC_URL="http://${DOMAIN}:8000"
else
    APP_PUBLIC_URL="https://${DOMAIN}"
fi

echo ""
echo "Выберите политику API-ключей OpenRouter (AI_KEY_POLICY):"
echo "  1) hybrid      — серверный ключ (опционально по PIN) + свой ключ игрока (BYOK) [рекомендуется]"
echo "  2) byok_only   — каждый ведущий вводит свой ключ OpenRouter в интерфейсе"
echo "  3) server_only — используется только серверный ключ из .env"
read -r -p "Ваш выбор [1/2/3, по умолчанию 1]: " POLICY_CHOICE
case "${POLICY_CHOICE:-1}" in
    2) AI_KEY_POLICY="byok_only" ;;
    3) AI_KEY_POLICY="server_only" ;;
    *) AI_KEY_POLICY="hybrid" ;;
esac

OPENROUTER_API_KEY=""
if [[ "$AI_KEY_POLICY" != "byok_only" ]]; then
    read -r -s -p "Введите OPENROUTER_API_KEY (можно оставить пустым, если добавите позже): " OPENROUTER_API_KEY
    echo ""
fi

SERVER_KEY_PIN=""
if [[ -n "$OPENROUTER_API_KEY" ]]; then
    read -r -p "Задайте PIN-код для доступа к серверному ключу (Enter — без PIN): " SERVER_KEY_PIN
fi

read -r -p "Модель OpenRouter по умолчанию [tencent/hy4.1-flash]: " INPUT_MODEL
DEFAULT_OPENROUTER_MODEL="${INPUT_MODEL:-tencent/hy4.1-flash}"

if [[ -f ".env" ]]; then
    BACKUP_NAME=".env.backup.$(date +%Y%m%d_%H%M%S)"
    cp .env "$BACKUP_NAME"
    log_warn "Существующий .env сохранён в ${BACKUP_NAME}"
fi

cat > .env <<EOF
# Сгенерировано deploy/deploy-vps.sh
DOMAIN=${DOMAIN}
APP_PUBLIC_URL=${APP_PUBLIC_URL}
PORT=8000

# Режим ключей OpenRouter: hybrid | byok_only | server_only
AI_KEY_POLICY=${AI_KEY_POLICY}
OPENROUTER_API_KEY=${OPENROUTER_API_KEY}
SERVER_KEY_PIN=${SERVER_KEY_PIN}
DEFAULT_OPENROUTER_MODEL=${DEFAULT_OPENROUTER_MODEL}
EOF

log_ok "Файл .env создан."

# 4. Сборка и запуск контейнеров
echo ""
log_info "Собираем и запускаем Docker-контейнеры (App + Caddy Auto-HTTPS)..."
$SUDO docker compose up -d --build

echo ""
log_ok "Готово! Приложение запущено."
echo -e "  • Адрес:     ${BOLD}${APP_PUBLIC_URL}${NC}"
echo -e "  • Статус:    ${CYAN}docker compose ps${NC}"
echo -e "  • Логи:      ${CYAN}docker compose logs -f${NC}"
echo -e "  • Обновить:  ${CYAN}git pull && docker compose up -d --build${NC}"
echo ""
if [[ "$DOMAIN" != "localhost" ]]; then
    log_warn "Убедитесь, что A-запись домена ${DOMAIN} указывает на IP этого сервера — Caddy автоматически выпустит SSL-сертификат Let's Encrypt."
fi
