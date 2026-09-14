#!/usr/bin/env bash
# ============================================================
#  backup.sh — резервна копія бази й завантажених файлів
#
#  Досі копій не робилося зовсім: інструкція в README була, але
#  автоматично ніщо не запускалось. Зламаний диск, помилкова міграція чи
#  шифрувальник на сервері — і всі замовлення, клієнти й листування
#  зникли б без вороття.
#
#  ЗАПУСК на сервері (від користувача profmax, не root):
#    bash deploy/backup.sh                 — зробити копію просто зараз
#    bash deploy/backup.sh --install-cron  — щодня о 03:30 автоматично
#
#  Що зберігається в $BACKUP_DIR (за замовчуванням ~/backups):
#    db-YYYYmmdd-HHMM.sql.gz        — повний дамп бази
#    uploads-YYYYmmdd-HHMM.tar.gz   — фото товарів, аватари, вкладення чату
#  Старші за KEEP_DAYS (14) днів видаляються.
#
#  ВАЖЛИВО. Копія на тому самому сервері рятує від помилки, але не від
#  втрати сервера. Задайте RCLONE_REMOTE (наприклад, Hetzner Storage Box
#  чи Google Drive через rclone) — тоді кожна копія ще й вивантажується
#  назовні.
#
#  Відновити базу з копії:
#    gunzip -c ~/backups/db-....sql.gz | docker compose exec -T postgres_db psql -U postgres -d profmax_db
# ============================================================
set -euo pipefail

DIR="${APP_DIR:-$HOME/profmax}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

if [ "${1:-}" = "--install-cron" ]; then
  mkdir -p "$BACKUP_DIR"
  line="30 3 * * * bash $DIR/deploy/backup.sh >> $BACKUP_DIR/backup.log 2>&1"
  ( crontab -l 2>/dev/null | grep -v 'deploy/backup.sh' || true; echo "$line" ) | crontab -
  echo "Додано в cron: $line"
  echo "Перевірити: crontab -l"
  exit 0
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cd "$DIR"

stamp=$(date +%Y%m%d-%H%M)
db_file="$BACKUP_DIR/db-$stamp.sql.gz"
up_file="$BACKUP_DIR/uploads-$stamp.tar.gz"

echo "[$(date '+%F %T')] копія бази"
docker compose exec -T postgres_db pg_dump -U postgres profmax_db | gzip -9 > "$db_file.tmp"

# Порожній архів — ознака зламаного дампу, а не «бази без даних».
if [ "$(gzip -dc "$db_file.tmp" | head -c 1000 | wc -c)" -lt 100 ]; then
  rm -f "$db_file.tmp"
  echo "ПОМИЛКА: дамп бази порожній — копію не збережено"
  exit 1
fi
mv "$db_file.tmp" "$db_file"
chmod 600 "$db_file"

echo "[$(date '+%F %T')] копія файлів"
docker compose exec -T backend tar czf - -C /app uploads > "$up_file.tmp"
mv "$up_file.tmp" "$up_file"
chmod 600 "$up_file"

find "$BACKUP_DIR" -name 'db-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'uploads-*.tar.gz' -mtime +"$KEEP_DAYS" -delete

if [ -n "${RCLONE_REMOTE:-}" ] && command -v rclone >/dev/null 2>&1; then
  echo "[$(date '+%F %T')] вивантаження в $RCLONE_REMOTE"
  rclone copy "$db_file" "$RCLONE_REMOTE"
  rclone copy "$up_file" "$RCLONE_REMOTE"
fi

echo "[$(date '+%F %T')] готово: $(du -h "$db_file" | cut -f1) база, $(du -h "$up_file" | cut -f1) файли"
