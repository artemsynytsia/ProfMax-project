#!/usr/bin/env bash
# ============================================================
#  deploy.sh — розгортання ProfMax на підготовленому сервері
#
#  Запускати від робочого користувача (НЕ root), після
#  setup-server.sh:
#      bash deploy.sh
#
#  Перший запуск клонує репозиторій і піднімає стек. Наступні —
#  забирають свіжий код і перезбирають. Дані при цьому не
#  страждають: вони в томах docker, а томи переживають
#  перезбирання образів.
# ============================================================

set -euo pipefail

REPO="${REPO_URL:-https://github.com/artemsynytsia/ProfMax-project.git}"
BRANCH="${REPO_BRANCH:-main}"
DIR="${APP_DIR:-$HOME/profmax}"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

if [ "$(id -u)" -eq 0 ]; then
  echo "Не від root. Зайди робочим користувачем — його завів setup-server.sh."
  exit 1
fi

# ── Код ─────────────────────────────────────────────────────
say "Код"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch --all --quiet
  git -C "$DIR" checkout "$BRANCH" --quiet
  git -C "$DIR" pull --ff-only --quiet
  echo "оновлено до $(git -C "$DIR" rev-parse --short HEAD)"
else
  git clone --branch "$BRANCH" "$REPO" "$DIR"
fi

cd "$DIR"

# ── Змінні ──────────────────────────────────────────────────
# .env у git не потрапляє навмисно — там секрети. Тому на новому
# сервері його треба створити руками рівно один раз.
say "Змінні середовища"
if [ ! -f .env ]; then
  cp .env.example .env
  cat <<'STOP'

.env створено із зразка, але він ПОРОЖНІЙ. Заповни його й запусти
скрипт ще раз:

    nano .env

Обовʼязкові:
  POSTGRES_PASSWORD  — вигадай довгий, він нікуди не вводиться руками
  JWT_SECRET         — openssl rand -base64 48
                       без нього не зайде НІХТО

Решта (ключі Google, VAPID, координати магазину) — з
profmax-server/.env на машині розробника.

STOP
  exit 1
fi

missing=""
for key in POSTGRES_PASSWORD JWT_SECRET; do
  if ! grep -qE "^${key}=.+" .env; then missing="$missing $key"; fi
done
if [ -n "$missing" ]; then
  echo "У .env не заповнено:$missing"
  echo "Без них застосунок підніметься, але працювати не буде."
  exit 1
fi

# ── Підйом ──────────────────────────────────────────────────
say "Збірка й запуск"
docker compose up -d --build

say "Чекаю, поки застосунок відповість"
for i in $(seq 1 30); do
  if curl -fsS -o /dev/null http://localhost/ 2>/dev/null; then
    echo "відповідає"
    break
  fi
  sleep 3
done

say "Стан"
docker compose ps

echo
echo "Схема бази накотилась сама при старті бекенда — ось що він сказав:"
docker compose logs backend 2>/dev/null | grep -E "накочено|пропускаємо|Нових міграцій" | tail -5 || true

cat <<INFO

Готово. Застосунок на http://$(curl -fsS ifconfig.me 2>/dev/null || echo '<IP>')/

База ПОРОЖНЯ — так і задумано. Щоб перенести каталог із машини
розробника, там:

    npm --prefix profmax-server run db:dump

потім сюди (з машини розробника):

    scp profmax-server/dump/data-catalog.sql  $USER@<IP>:~/
    scp profmax-server/dump/uploads.tar.gz    $USER@<IP>:~/

і вже тут:

    cat ~/data-catalog.sql | docker exec -i profmax_db psql -U postgres -d profmax_db -v ON_ERROR_STOP=1
    docker cp ~/uploads.tar.gz profmax_backend:/tmp/u.tar.gz
    docker exec profmax_backend sh -c "tar -xzf /tmp/u.tar.gz -C /app/uploads && rm /tmp/u.tar.gz"
    rm ~/data-catalog.sql ~/uploads.tar.gz

Останній рядок не зайвий: у дампі хеші паролів співробітників, і
лишати його лежати в домашній теці немає підстав.
INFO
