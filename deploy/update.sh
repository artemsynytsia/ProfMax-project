#!/usr/bin/env bash
# ============================================================
#  update.sh — викотити свіжий код на робочий сервер
#
#  Запускати на сервері, від робочого користувача:
#      bash ~/profmax/deploy/update.sh
#
#  Відрізняється від deploy.sh тим, що перезбирає РІВНО те, що
#  змінилося. Повна перезбірка обох образів на 2 ГБ памʼяті займає
#  кілька хвилин і на цей час кладе сайт; правка одного файлу стилів
#  такої ціни не варта.
#
#  Дані не страждають: вони в томах docker, а томи переживають
#  перезбирання образів.
# ============================================================

set -euo pipefail

DIR="${APP_DIR:-$HOME/profmax}"
BRANCH="${REPO_BRANCH:-main}"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

cd "$DIR"

# ── Що приїхало ─────────────────────────────────────────────
say "Забираю свіжий код"
before=$(git rev-parse HEAD)
git fetch --quiet origin "$BRANCH"
git checkout --quiet "$BRANCH"
git pull --ff-only --quiet
after=$(git rev-parse HEAD)

FORCE="${1:-}"

if [ "$before" = "$after" ] && [ "$FORCE" != "--all" ]; then
  echo "нічого нового — уже на $(git rev-parse --short HEAD)"
  echo
  echo "Якщо код ти забрав раніше вручну, а образи ще старі:"
  echo "    bash deploy/update.sh --all"
  exit 0
fi

echo "$(git rev-parse --short "$before") → $(git rev-parse --short "$after")"
git --no-pager log --oneline "$before..$after" | head -10

changed=$(git diff --name-only "$before" "$after")

# ── Кого перезбирати ────────────────────────────────────────
# Клієнт вшивається в образ НА ЗБІРЦІ: Vite кладе і код, і значення
# VITE_* прямо у файли. Тому будь-яка правка клієнта означає новий
# образ — перезапуск контейнера сам собою нічого не змінить.
services=""
if [ "$FORCE" = "--all" ]; then
  # Ручний режим: перезібрати все. Потрібен, коли код уже на місці, а
  # образи від нього відстали — наприклад після git pull руками або
  # після правки .env, яка вшивається в клієнта на збірці.
  services="frontend backend caddy"
else
  grep -q '^profmax-client/' <<<"$changed" && services="$services frontend"
  grep -q '^profmax-server/' <<<"$changed" && services="$services backend"
  grep -qE '^(docker-compose\.yml|deploy/Caddyfile)$' <<<"$changed" && services="$services caddy"
fi

if [ -z "$services" ]; then
  say "Код змінився, але не в тому, що складається в образи"
  echo "нічого перезбирати не треба"
  exit 0
fi

say "Перезбираю:$services"
# shellcheck disable=SC2086
docker compose up -d --build $services

# Caddyfile підключений як файл: контейнер від його зміни не
# перезапускається і нового вмісту сам не помічає. Перечитуємо явно.
# Хибний конфіг Caddy відхиляє й лишає попередній — сайт не падає.
if grep -q caddy <<<"$services"; then
  if docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1; then
    echo "Caddy перечитав конфіг"
  else
    echo "УВАГА: Caddy не прийняв конфіг — перевір: docker compose logs caddy"
  fi
fi

# ── Чи піднялося ────────────────────────────────────────────
say "Перевіряю"
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost/ || true)
  if [ "$code" = "200" ]; then echo "сайт відповідає: 200"; break; fi
  sleep 2
done

docker compose ps --format "table {{.Name}}\t{{.Status}}"

# Помилки старту видно тут, а не на екрані у відвідувача.
say "Останні рядки журналу бекенда"
docker compose logs backend --tail 15 2>/dev/null || true

cat <<'INFO'

Готово.

Якщо правка була в клієнті, а в браузері досі старе — це service
worker: він показує збережену копію, доки не побачить нову. Оновлення
приходить саме, але не миттєво. Щоб перевірити одразу — відкрити сайт
у приватному вікні.
INFO
