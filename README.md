<div align="center">

# 🎮 Своя Игра: НейроПак (v2.0)

**Браузерная мультиплеерная командная викторина в стиле ТВ «Своя игра» и SIGame с генерацией паков через любые нейросети OpenRouter, постоянной библиотекой игр и конструктором тем**

[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![GSAP](https://img.shields.io/badge/GSAP-3.15-88CE02?style=for-the-badge&logo=greensock&logoColor=black)](https://gsap.com/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![WebSockets](https://img.shields.io/badge/WebSockets-Real--Time-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)
[![OpenRouter AI](https://img.shields.io/badge/OpenRouter-AI_Catalog-6366F1?style=for-the-badge)](https://openrouter.ai/)
[![Docker](https://img.shields.io/badge/Docker-Compose_%2B_Caddy-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

</div>

---

**Своя Игра: НейроПак (v2.0)** — это полноценная студийная веб-арена для командных интеллектуальных игр с друзьями или коллегами прямо в браузере (с ПК, планшета или смартфона по QR-коду). Никаких установок клиентов: создайте комнату, сгенерируйте авторский пак через **DeepSeek V3 / R1**, **Hy4.1 Flash**, **Gemini**, **GPT-4o mini**, **Claude** или любую другую модель OpenRouter, соберите микс из готовых тем прошлых игр и играйте с бесплатными мультимедийными механиками SIGame.

---

## 📸 Галерея интерфейса

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/01-welcome.png" alt="Стартовый экран создания комнаты и входа по коду / QR" />
      <br />
      <sub><b>1. Стартовый экран</b> — создание комнаты с паролем и быстрый вход по 5-символьному коду или QR</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/02-lobby-ai.png" alt="Лобби команд, ИИ-генератор OpenRouter, История паков и Конструктор из готовых тем" />
      <br />
      <sub><b>2. Лобби, ИИ-генератор и Библиотека</b> — OpenRouter, история паков и конструктор из готовых тем</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/03-board-5x5.png" alt="Монолитное студийное ТВ-табло 5×5" />
      <br />
      <sub><b>3. Студийное ТВ-табло 5×5</b> — монолитный экран <code>100dvh</code>, SpotlightCard и GSAP Stagger</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/04-question-buzzer.png" alt="Арена вопроса с проявлением текста и кнопкой ЖМЯК!" />
      <br />
      <sub><b>4. Арена вопроса и баззер</b> — плавное GSAP SplitReveal проявление текста и кнопка «ЖМЯК!»</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/05-fullscreen-answer.png" alt="Полноэкранный показ правильного ответа и разбор факта" width="72%" />
      <br />
      <sub><b>5. Полноэкранный разбор ответа</b> — вердикт ведущего/ИИ-судьи, показ факта и проигрывание оригинального медиа</sub>
    </td>
  </tr>
</table>

---

## ✨ Ключевые возможности

### 📚 Библиотека истории паков и Конструктор готовых тем
- Все сгенерированные и загруженные паки автоматически сохраняются на диске сервера (`data/packs_history/`).
- **Мгновенный запуск за 0.05 сек:** любой прошлый пак можно запустить повторно в один клик.
- **Конструктор игр без траты токенов:** отметьте галочками отдельные любимые темы из разных прошлых игр и соберите из них новый сбалансированный пак без повторной генерации через ИИ.

### 👥 Командный мультиплеер (2–6 команд + зрители)
- Вход в комнату по **5-символьному коду**, опциональному **паролю** или **QR-коду** со смартфона.
- Автоматическое или ручное распределение игроков по 2–6 командам + режим **зрителей**.
- **Приватный командный чат** с быстрой отправкой подсказок **`💡 Версия`**, чтобы обсуждать ответ внутри команды без спойлеров соперникам.
- **Круговая ротация ходов** между командами и **автоматическое переподключение** при потере сети или обновлении страницы.

### 🎧 100% бесплатные мультимедиа-фишки SIGame
Весь медиа-контент подбирается автоматически из бесплатных публичных источников и проксируется через встроенный анти-спойлер прокси `/api/media/{token}` с поддержкой **`HTTP 206 Range`** (полная совместимость с iOS / Safari):
- 🔄 **Апож (Припев задом наперёд)** — автоматический поиск самого громкого участка припева (RMS-пик) и реверс в браузере через **Web Audio API**; на экране ответа звучит оригинал.
- ⚡ **Ускоренный припев (1.5x)** / 🐢 **Замедленный бас** / 🎵 **Угадай хит по припеву** — на базе публичного **iTunes Audio Preview** и **Wikimedia**.
- 🔇 **Клип без звука** — воспроизведение начинается с середины клипа с анти-титр кропом против спойлеров названия; звук автоматически включается на экране разбора ответа.
- 🔍 **Проявляющийся размытый кадр** — постепенное снятие размытия и реальные фотографии из **Wikipedia / Wikimedia Commons**.

### 🎯 Все спецвопросы SIGame, Финал и Судейство
- **Спецвопросы:**
  - 🐈 **Кот в мешке** — передача вопроса другой команде.
  - 🎁 **Секрет с открытой темой** и **Секрет-подарок** — особые условия и бонусы.
  - 🔨 **Аукцион** — торги со ставками, поддержкой **Ва-банка** и стартовым кредитом при нулевом/отрицательном счёте.
  - 🛡️ **Без риска (Щит)** — ответ без потери очков при ошибке.
  - 👤 **Для себя** и 🌐 **Вопрос для всех** (одновременный ответ всех команд).
- **🏆 3-этапный Финальный раунд:** поочерёдное вычёркивание тем, скрытые ставки и одновременный письменный ответ.
- **Два режима судейства:** 🤖 **ИИ-судья** (лояльная проверка опечаток и синонимов через OpenRouter) и 🎙️ **Живой ведущий** (ручной зачёт/незачёт и управление игрой).

### 🎨 Студийный дизайн и анимации
- Строгая модульная типографика (`Onest` + `JetBrains Mono` с `tabular-nums`, адаптивная шкала `clamp()`).
- Интерактивные визуальные эффекты **React Bits**: `AuroraBackground`, `SpotlightCard`, `ClickSpark`, `ShinyText`, `StarBorder`.
- Плавные студийные таймлайны на **GSAP (`@gsap/react`)** для появления табло, карточек и раскрытия вопросов.

---

## 🏗️ Архитектура и структура проекта

```mermaid
flowchart LR
    Clients["Игроки и Ведущий<br/>(Desktop / Mobile QR)"]
    Proxy["Caddy Auto-HTTPS<br/>или Nginx (:80 / :443)"]
    FastAPI["FastAPI Backend (:8000)<br/>REST + WebSockets + SPA"]
    RoomMgr["RoomManager & GameRoom<br/>(Машина состояний, чат, таймеры)"]
    PacksStore["Packs Store<br/>(data/packs_history/)"]
    MediaProxy["Anti-Spoiler Media Proxy<br/>(/api/media/{token}, HTTP 206 Range)"]
    OpenRouter["OpenRouter API<br/>(Генерация паков и ИИ-судья)"]
    PublicMedia["iTunes Preview &<br/>Wikipedia / Wikimedia"]

    Clients <-->|"HTTPS / WSS"| Proxy
    Proxy <-->|"HTTP / WS"| FastAPI
    FastAPI --> RoomMgr
    FastAPI --> PacksStore
    FastAPI --> MediaProxy
    RoomMgr --> OpenRouter
    MediaProxy --> PublicMedia
```

```text
svoya-igra-neuropack/
├── backend/
│   ├── ai/
│   │   ├── judge.py              # ИИ-судья для проверки ответов
│   │   ├── models_registry.py    # Реестр и фильтрация моделей OpenRouter
│   │   ├── openrouter_client.py  # Асинхронный клиент OpenRouter API
│   │   └── pack_generator.py     # Генератор тематических паков и спецвопросов
│   ├── game/
│   │   ├── manager.py            # Менеджер комнат и автоочистка
│   │   ├── room.py               # Игровая логика, баззер, ставки, финал, чат
│   │   └── router.py             # REST API и WebSocket-эндпоинты (/ws/*)
│   ├── media/
│   │   ├── resolver.py           # Поиск аудио/видео/фото (iTunes, Wikimedia)
│   │   └── router.py             # Анти-спойлер медиа-прокси с HTTP 206 Range
│   ├── config.py                 # Настройки окружения и защита ключей (SecretKey)
│   ├── main.py                   # Точка входа FastAPI + раздача SPA статики
│   ├── packs_store.py            # Хранилище истории паков и конструктор тем
│   └── schemas.py                # Pydantic-схемы паков, тем и запросов
├── frontend/
│   ├── public/                   # Фавиконки и SVG-иконки
│   ├── src/
│   │   ├── components/           # Студийное табло, арена, баззер, лобби, React Bits
│   │   ├── store/                # Zustand-стор состояния комнаты и игрока
│   │   ├── types/                # TypeScript-типы протокола и паков
│   │   └── utils/                # Web Audio (Апож / RMS), утилиты
│   ├── package.json              # React 19, GSAP, Tailwind CSS v4, Zustand
│   └── vite.config.ts
├── deploy/
│   ├── Caddyfile                 # Конфиг Caddy для автоматического HTTPS
│   ├── deploy-vps.sh             # Интерактивный скрипт деплоя на Ubuntu/Debian VPS
│   └── nginx.conf.example        # Готовый шаблон Nginx (WS + HTTP 206 Range)
├── docs/
│   └── screenshots/              # Скриншоты интерфейса
├── tests/
│   └── test_e2e_sigame.py        # E2E-тесты игрового цикла
├── .env.example                  # Шаблон переменных окружения
├── Dockerfile                    # Multi-stage сборка (Node 22 + Python 3.12)
├── docker-compose.yml            # App + Caddy + Volume packs_data
├── LICENSE                       # MIT License
└── requirements.txt              # Python-зависимости
```

---

## 💻 Локальный запуск и разработка (macOS / Linux)

### Предварительные требования
- **Python 3.12+**
- **Node.js 22+** и **npm**

### 1. Клонирование и настройка окружения
```bash
git clone https://github.com/diilka/svoya-igra-neuropack.git
cd svoya-igra-neuropack
cp .env.example .env
```
При необходимости впишите ваш `OPENROUTER_API_KEY` в `.env` (либо вводите ключ прямо в интерфейсе в режиме `hybrid` / `byok_only`).

### 2. Запуск Backend (FastAPI)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

### 3. Запуск Frontend (Vite Dev Server)
В отдельном терминале:
```bash
cd frontend
npm install
npm run dev
```
После запуска откройте адрес, который покажет Vite (обычно `http://localhost:5173`). Для запуска E2E-тестов:
```bash
pytest
```

---

## 🚀 Пошаговая инструкция по деплою на свой сервер и домен (Production VPS Guide)

### Шаг 1. Настройка DNS и файрвола
1. В панели управления вашего регистратора домена создайте **`A`-запись**:
   - Имя (Host): `@` (для корневого домена `yourdomain.com`) или `game` (для поддомена `game.yourdomain.com`).
   - Значение (Value): публичный IPv4-адрес вашего VPS.
   - TTL: минимальный (например, `300` или `Auto`).
2. Подключитесь к серверу по SSH и откройте порты HTTP, HTTPS и HTTP/3 в файрволе `ufw`:
   ```bash
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw allow 443/udp
   sudo ufw enable
   ```

---

### Шаг 2. Вариант А — Автоматический деплой за 2 минуты через Docker + Caddy Auto-HTTPS (Рекомендуется)

Caddy автоматически выпустит и будет продлевать SSL-сертификат Let's Encrypt, настроит проксирование WebSockets (`wss://`), а именованный Docker volume `packs_data` сохранит всю историю паков в `/app/data` при любых обновлениях контейнера.

#### 1) Установка Docker (Ubuntu 22.04/24.04 или Debian 12)
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
```

#### 2) Клонирование репозитория
```bash
git clone https://github.com/diilka/svoya-igra-neuropack.git
cd svoya-igra-neuropack
```

#### 3) Настройка `.env` через интерактивный мастер (или вручную)
Запустите интерактивный скрипт развёртывания — он проверит Docker, настроит `.env` и поднимет контейнеры:
```bash
chmod +x deploy/deploy-vps.sh
./deploy/deploy-vps.sh
```

Либо создайте `.env` вручную на основе `.env.example`:
```bash
cp .env.example .env
nano .env
```

| Переменная | Описание | Пример / Значение по умолчанию |
| :--- | :--- | :--- |
| `DOMAIN` | Ваш домен для Caddy Auto-HTTPS и заголовка `HTTP-Referer` в OpenRouter | `game.yourdomain.com` |
| `APP_PUBLIC_URL` | Публичный URL приложения (формирует ссылки в QR-кодах) | `https://game.yourdomain.com` |
| `PORT` | Внутренний порт FastAPI внутри контейнера | `8000` |
| `AI_KEY_POLICY` | Политика API-ключей: `hybrid` (серверный + свой ключ игрока), `byok_only` (только ключ игрока), `server_only` (только серверный) | `hybrid` |
| `OPENROUTER_API_KEY` | Серверный API-ключ OpenRouter (опционально для `hybrid` и `byok_only`) | `sk-or-v1-...` |
| `SERVER_KEY_PIN` | Опциональный PIN-код, ограничивающий доступ к серверному ключу | `""` (пусто — без PIN) |
| `DEFAULT_OPENROUTER_MODEL` | Модель OpenRouter, выбранная по умолчанию в генераторе | `tencent/hy4.1-flash` |

#### 4) Запуск, обновление и логи
Если вы настраивали `.env` вручную, запустите стек командой:
```bash
docker compose up -d --build
```
Полезные команды эксплуатации:
```bash
# Просмотр логов в реальном времени (приложение + Caddy)
docker compose logs -f

# Проверка состояния и healthcheck
docker compose ps

# Обновление до последней версии с GitHub (история паков в packs_data сохранится)
git pull && docker compose up -d --build
```

---

### Шаг 3. Вариант Б — Если на сервере УЖЕ установлен свой Nginx с другими сайтами

Если порты `80` и `443` уже заняты вашим системным Nginx, запускайте только контейнер приложения без Caddy, пробросив порт `8000` строго на `127.0.0.1`:

1. Соберите и запустите контейнер приложения с сохранением `packs_data`:
   ```bash
   cp .env.example .env
   # Отредактируйте .env под ваш домен и ключи
   nano .env

   docker build -t svoya-igra-app .
   docker run -d \
     --name svoya-igra \
     --restart unless-stopped \
     --env-file .env \
     -p 127.0.0.1:8000:8000 \
     -v packs_data:/app/data \
     svoya-igra-app
   ```
   *(Либо запустите `uvicorn backend.main:app --host 127.0.0.1 --port 8000 --proxy-headers --forwarded-allow-ips=*` через `systemd`, предварительно собрав фронтенд командой `cd frontend && npm ci && npm run build`.)*

2. Подключите готовый шаблон Nginx из [`deploy/nginx.conf.example`](deploy/nginx.conf.example) — в нём уже настроены проксирование WebSockets (`/ws/`), `HTTP 206 Range`-запросы для медиа (`/api/media/`) и увеличенные таймауты для генерации паков:
   ```bash
   sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/svoya-igra
   sudo nano /etc/nginx/sites-available/svoya-igra   # Замените yourdomain.com на ваш домен
   sudo ln -s /etc/nginx/sites-available/svoya-igra /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

3. Выпустите SSL-сертификат через Certbot:
   ```bash
   sudo certbot --nginx -d yourdomain.com
   ```

---

## 📄 Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
