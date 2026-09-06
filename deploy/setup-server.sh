#!/usr/bin/env bash
# ============================================================
#  setup-server.sh — підготовка чистого Ubuntu під ProfMax
#
#  Запускати ОДИН РАЗ на щойно створеному сервері, від root:
#      bash setup-server.sh
#
#  Що робить: заводить робочого користувача, замикає вхід по SSH на
#  ключі, вмикає стіну, ставить docker і fail2ban. Застосунок не
#  розгортає — це наступний крок, deploy.sh.
#
#  Скрипт можна запускати повторно: кожен крок перевіряє, чи не
#  зроблений він уже. Це не примха — з першого разу все проходить
#  рідко, а другий запуск не має нічого ламати.
# ============================================================

set -euo pipefail

USER_NAME="${DEPLOY_USER:-profmax}"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "Запускати треба від root: sudo bash setup-server.sh"
  exit 1
fi

# ── Користувач ──────────────────────────────────────────────
# Працювати від root щодня — це коли будь-яка помилка одразу
# остаточна. Заводимо окремого користувача з sudo й переносимо
# йому той самий ключ, яким ти щойно зайшов.
say "Користувач $USER_NAME"
if id "$USER_NAME" >/dev/null 2>&1; then
  echo "вже є"
else
  adduser --disabled-password --gecos "" "$USER_NAME"
  usermod -aG sudo "$USER_NAME"
  echo "створено"
fi

if [ -f /root/.ssh/authorized_keys ]; then
  install -d -m 700 -o "$USER_NAME" -g "$USER_NAME" "/home/$USER_NAME/.ssh"
  install -m 600 -o "$USER_NAME" -g "$USER_NAME" \
    /root/.ssh/authorized_keys "/home/$USER_NAME/.ssh/authorized_keys"
  echo "ключ перенесено з root"
fi

# ── Підкачка ────────────────────────────────────────────────
# На 2 ГБ памʼяті збірка фронтенда — найважче, що взагалі
# відбувається на цьому сервері: Vite тримає в памʼяті весь граф
# модулів, а поруч уже працюють Postgres і бекенд. Без підкачки
# складання падає з «killed» посеред роботи, і причина з того
# повідомлення не видна зовсім.
#
# 2 ГБ файлом, а не розділом: розділ довелося б різати при створенні
# сервера, а файл можна додати будь-коли й так само прибрати.
say "Файл підкачки"
if swapon --show | grep -q swapfile; then
  echo "вже є: $(swapon --show=SIZE --noheadings | head -1)"
else
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  # 10 замість типових 60: підкачка тут — запас на пік збірки, а не
  # місце, куди система має щодня зсипати робочу памʼять. З високим
  # значенням Postgres починає впиратися в диск на рівному місці.
  sysctl -w vm.swappiness=10 >/dev/null
  grep -q 'vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' >> /etc/sysctl.conf
  echo "створено 2 ГБ"
fi
free -h | head -3

# ── Оновлення системи ───────────────────────────────────────
say "Оновлення пакетів"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq

# ── Docker ──────────────────────────────────────────────────
say "Docker"
if command -v docker >/dev/null 2>&1; then
  echo "вже є: $(docker --version)"
else
  # Офіційний скрипт docker, а не пакет з репозиторію Ubuntu: у
  # другому версія буває старша на роки, і compose там окремий.
  curl -fsSL https://get.docker.com | sh
fi
usermod -aG docker "$USER_NAME"
systemctl enable --now docker

# ── Стіна ───────────────────────────────────────────────────
# Пускаємо рівно три речі. 5432 і 5000 назовні НЕ відкриваємо:
# база й бекенд спілкуються всередині мережі docker, а відкритий
# Postgres в інтернет знаходять за години.
say "Фаєрвол (ufw)"
apt-get install -y -qq ufw
ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp    comment 'SSH'
ufw allow 80/tcp    comment 'HTTP'
ufw allow 443/tcp   comment 'HTTPS'
ufw --force enable
ufw status numbered

# ── fail2ban ────────────────────────────────────────────────
# Проти перебору паролів по SSH. На сервері з публічним IP спроби
# входу починаються за лічені хвилини після створення — це не
# паранойя, а фон інтернету.
say "fail2ban"
apt-get install -y -qq fail2ban

# jail.local, а не правка jail.conf: оновлення пакета перезапише
# jail.conf і мовчки знесе будь-які зміни в ньому.
cat > /etc/fail2ban/jail.local <<'CONF'
[DEFAULT]
# Скільки тримати в бані. Година — достатньо, щоб перебір втратив
# сенс, і недостатньо, щоб самому лишитися замкненим надовго через
# власну описку.
bantime  = 1h
# Вікно, за яке рахуються спроби.
findtime = 10m
maxretry = 5

# Не забанити себе. Свою адресу можна дописати сюди ж через пробіл.
ignoreip = 127.0.0.1/8 ::1

# Ubuntu 24.04+ пише журнал SSH у systemd, а не у файл — без цього
# рядка fail2ban шукає /var/log/auth.log, не знаходить і мовчки не
# банить нікого.
backend = systemd

[sshd]
enabled = true
port    = ssh
CONF

systemctl enable --now fail2ban
systemctl restart fail2ban
sleep 2
fail2ban-client status sshd || true

# ── Вхід по SSH ─────────────────────────────────────────────
# Паролі вимикаємо ТІЛЬКИ якщо ключ справді на місці: інакше
# наступне підключення буде неможливим, і сервер лишиться замкненим
# сам у собі.
say "Замикаємо SSH на ключі"
if [ -s "/home/$USER_NAME/.ssh/authorized_keys" ]; then
  sed -i 's/^#*PermitRootLogin.*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config
  sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/'  /etc/ssh/sshd_config

  # На Ubuntu 24.04+ ці ж налаштування часто перекриваються файлами
  # у sshd_config.d, і правка головного файлу нічого не змінює.
  install -d /etc/ssh/sshd_config.d
  printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' \
    > /etc/ssh/sshd_config.d/99-profmax.conf

  sshd -t && systemctl reload ssh
  echo "вхід паролем вимкнено"
else
  echo "⚠ ключа в /home/$USER_NAME/.ssh/authorized_keys немає — паролі НЕ вимикаю."
  echo "  Інакше наступне підключення стало б неможливим."
fi

say "Готово"
cat <<INFO

Далі:
  1. Перевір, що новим користувачем справді заходиш — НЕ закриваючи
     поточне вікно:
         ssh $USER_NAME@<IP>
     Якщо не пустить, поточне вікно ще відкрите й усе можна поправити.

  2. Уже в ньому розгортай застосунок — deploy.sh поруч.

Стан захисту:
INFO
ufw status | head -8
echo
fail2ban-client status sshd 2>/dev/null || echo "fail2ban: перевір 'systemctl status fail2ban'"
