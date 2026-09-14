#!/usr/bin/env bash
# ============================================================
#  cloudflare-only.sh — сайт приймає трафік ЛИШЕ через Cloudflare
#
#  НАВІЩО. Cloudflare фільтрує атаки й ховає сервер — але лише тих, хто
#  йде через нього. IP сервера відомий (він є навіть у текстах помилок
#  Google), і досі на 80/443 можна було стукати напряму, повз увесь захист.
#
#  ПАСТКА, ЧЕРЕЗ ЯКУ UFW ТУТ НЕ ДОПОМАГАЄ. Порти контейнерів Docker
#  відкриває власними правилами iptables, і ті спрацьовують РАНІШЕ за ufw.
#  Тобто «ufw deny» на опублікований порт контейнера нічого не закриває.
#  Для такого трафіку Docker лишає ланцюжок DOCKER-USER — фільтр ставимо
#  саме туди. Для IPv6 і для випадку, коли порт тримає docker-proxy,
#  додатково обмежуємо правила ufw.
#
#  ЗАПУСК на сервері, від root:
#    sudo bash deploy/cloudflare-only.sh           — лише показати план
#    sudo bash deploy/cloudflare-only.sh --apply   — увімкнути
#    sudo bash deploy/cloudflare-only.sh --status  — що зараз діє
#    sudo bash deploy/cloudflare-only.sh --revert  — повернути як було
#
#  SSH (22) не зачіпається — доступ до сервера лишається за будь-яких умов.
#
#  Перед увімкненням скрипт перевіряє, що домен справді йде через
#  Cloudflare (помаранчева хмарка). Якщо ні — він зупиниться: інакше
#  відвідувачі, які йдуть на сервер напряму, втратили б сайт.
# ============================================================
set -euo pipefail

MODE="${1:-}"
DOMAIN="${SITE_DOMAIN:-profmax.in.ua}"
CHAIN="PROFMAX-CF"
SET4="profmax-cf4"
SET6="profmax-cf6"
UNIT="/etc/systemd/system/profmax-cf-firewall.service"
SELF="$(readlink -f "$0")"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }
die() { printf '\033[1;31mПОМИЛКА: %s\033[0m\n' "$1" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "потрібен root: sudo bash $0 $MODE"

# Запасний список — якщо cloudflare.com не відповість. Джерело:
# https://www.cloudflare.com/ips-v4 та /ips-v6
FALLBACK_V4="173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22
141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20
197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13
104.24.0.0/14 172.64.0.0/13 131.0.72.0/22"
FALLBACK_V6="2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32
2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32"

V4=""
V6=""

fetch_ranges() {
  V4=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v4 2>/dev/null || true)
  V6=$(curl -fsS --max-time 10 https://www.cloudflare.com/ips-v6 2>/dev/null || true)
  if [ -z "$V4" ] || [ -z "$V6" ]; then
    echo "cloudflare.com не відповів — беру вшитий список"
    V4="$FALLBACK_V4"
    V6="$FALLBACK_V6"
  fi
  V4=$(tr -s ' \t\r\n' '\n' <<<"$V4" | grep -E '^[0-9.]+/[0-9]+$' || true)
  V6=$(tr -s ' \t\r\n' '\n' <<<"$V6" | grep -Ei '^[0-9a-f:]+/[0-9]+$' || true)
  [ -n "$V4" ] || die "не вдалося отримати діапазони Cloudflare"
}

ext_iface() {
  ip -4 route show default | awk '{print $5; exit}'
}

ensure_tools() {
  command -v ipset >/dev/null 2>&1 || { apt-get update -qq; apt-get install -y -qq ipset >/dev/null; }
  command -v iptables >/dev/null 2>&1 || die "немає iptables"
}

fill_sets() {
  ipset create "$SET4" hash:net family inet -exist
  ipset create "$SET6" hash:net family inet6 -exist
  ipset flush "$SET4"
  ipset flush "$SET6"
  for r in $V4; do ipset add "$SET4" "$r" -exist; done
  for r in $V6; do ipset add "$SET6" "$r" -exist; done
}

# Домен має резолвитись в адресу Cloudflare, а не в IP цього сервера.
check_domain_proxied() {
  local ip
  ip=$(getent ahostsv4 "$DOMAIN" | awk '{print $1; exit}' || true)
  [ -n "$ip" ] || die "домен $DOMAIN не резолвиться"
  if ipset test "$SET4" "$ip" >/dev/null 2>&1; then
    echo "домен $DOMAIN → $ip — це Cloudflare, можна вмикати"
  else
    die "домен $DOMAIN → $ip — це НЕ Cloudflare. Увімкніть помаранчеву хмарку в DNS Cloudflare і запустіть знову."
  fi
}

# Один фільтр для iptables чи ip6tables: з інтерфейсу назовні на 80/443
# пропускаємо лише адреси Cloudflare. Трафік, який починають самі
# контейнери (бекенд → Google, push), приходить з інтерфейсу docker і під
# правило не потрапляє.
docker_user_rules() {
  local tool="$1" set="$2" iface="$3"
  "$tool" -L DOCKER-USER -n >/dev/null 2>&1 || return 0

  "$tool" -N "$CHAIN" 2>/dev/null || "$tool" -F "$CHAIN"
  "$tool" -A "$CHAIN" -m set --match-set "$set" src -j RETURN
  "$tool" -A "$CHAIN" -j DROP

  while "$tool" -C DOCKER-USER -i "$iface" -p tcp -m multiport --dports 80,443 -j "$CHAIN" 2>/dev/null; do
    "$tool" -D DOCKER-USER -i "$iface" -p tcp -m multiport --dports 80,443 -j "$CHAIN"
  done
  while "$tool" -C DOCKER-USER -i "$iface" -p udp --dport 443 -j "$CHAIN" 2>/dev/null; do
    "$tool" -D DOCKER-USER -i "$iface" -p udp --dport 443 -j "$CHAIN"
  done
  "$tool" -I DOCKER-USER 1 -i "$iface" -p tcp -m multiport --dports 80,443 -j "$CHAIN"
  "$tool" -I DOCKER-USER 1 -i "$iface" -p udp --dport 443 -j "$CHAIN"
  echo "$tool: фільтр у DOCKER-USER на $iface"
}

docker_user_remove() {
  local tool="$1" iface="$2"
  "$tool" -L DOCKER-USER -n >/dev/null 2>&1 || return 0
  while "$tool" -C DOCKER-USER -i "$iface" -p tcp -m multiport --dports 80,443 -j "$CHAIN" 2>/dev/null; do
    "$tool" -D DOCKER-USER -i "$iface" -p tcp -m multiport --dports 80,443 -j "$CHAIN"
  done
  while "$tool" -C DOCKER-USER -i "$iface" -p udp --dport 443 -j "$CHAIN" 2>/dev/null; do
    "$tool" -D DOCKER-USER -i "$iface" -p udp --dport 443 -j "$CHAIN"
  done
  "$tool" -F "$CHAIN" 2>/dev/null || true
  "$tool" -X "$CHAIN" 2>/dev/null || true
}

ufw_cloudflare_only() {
  command -v ufw >/dev/null 2>&1 || return 0
  ufw delete allow 80/tcp >/dev/null 2>&1 || true
  ufw delete allow 443/tcp >/dev/null 2>&1 || true
  for r in $V4 $V6; do
    ufw allow proto tcp from "$r" to any port 80,443 comment 'Cloudflare' >/dev/null
    ufw allow proto udp from "$r" to any port 443 comment 'Cloudflare' >/dev/null
  done
  echo "ufw: 80/443 лише з Cloudflare"
}

ufw_open_again() {
  command -v ufw >/dev/null 2>&1 || return 0
  for r in $V4 $V6; do
    ufw delete allow proto tcp from "$r" to any port 80,443 >/dev/null 2>&1 || true
    ufw delete allow proto udp from "$r" to any port 443 >/dev/null 2>&1 || true
  done
  ufw allow 80/tcp comment 'HTTP' >/dev/null
  ufw allow 443/tcp comment 'HTTPS' >/dev/null
  echo "ufw: 80/443 знову відкриті для всіх"
}

install_unit() {
  cat > "$UNIT" <<UNITFILE
[Unit]
Description=ProfMax: 80/443 лише з Cloudflare
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/bin/bash $SELF --boot
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
UNITFILE
  systemctl daemon-reload
  systemctl enable profmax-cf-firewall.service >/dev/null 2>&1
  echo "правила відновлюватимуться після перезавантаження (systemd: profmax-cf-firewall)"
}

IFACE=$(ext_iface)
[ -n "$IFACE" ] || die "не знайшов зовнішній мережевий інтерфейс"

case "$MODE" in
  --apply)
    say "Діапазони Cloudflare"
    fetch_ranges
    ensure_tools
    fill_sets
    echo "IPv4: $(wc -l <<<"$V4") діапазонів, IPv6: $(wc -l <<<"$V6")"
    say "Перевірка домену"
    check_domain_proxied
    say "Фільтр"
    docker_user_rules iptables "$SET4" "$IFACE"
    docker_user_rules ip6tables "$SET6" "$IFACE"
    ufw_cloudflare_only
    install_unit
    say "Готово"
    cat <<'DONE'
Перевірте з ІНШОГО комп'ютера (не з цього сервера):
  curl -m 5 -I http://167.233.53.236     — має зависнути й відвалитися за 5 с
  curl -I https://profmax.in.ua          — має відповісти як завжди
Якщо сайт перестав відкриватися:
  sudo bash deploy/cloudflare-only.sh --revert
DONE
    ;;

  --boot)
    fetch_ranges
    ensure_tools
    fill_sets
    docker_user_rules iptables "$SET4" "$IFACE"
    docker_user_rules ip6tables "$SET6" "$IFACE"
    ;;

  --revert)
    fetch_ranges
    say "Прибираю фільтр"
    docker_user_remove iptables "$IFACE"
    docker_user_remove ip6tables "$IFACE"
    ufw_open_again
    if [ -f "$UNIT" ]; then
      systemctl disable profmax-cf-firewall.service >/dev/null 2>&1 || true
      rm -f "$UNIT"
      systemctl daemon-reload
    fi
    ipset destroy "$SET4" 2>/dev/null || true
    ipset destroy "$SET6" 2>/dev/null || true
    echo "Повернуто: 80/443 знову приймають усіх"
    ;;

  --status)
    say "DOCKER-USER (IPv4)"
    iptables -L DOCKER-USER -n --line-numbers 2>/dev/null || echo "ланцюжка немає"
    say "ufw"
    ufw status numbered 2>/dev/null | head -40 || true
    say "systemd"
    systemctl is-enabled profmax-cf-firewall.service 2>/dev/null || echo "не встановлено"
    ;;

  *)
    say "План (нічого не змінюю)"
    fetch_ranges
    echo "Зовнішній інтерфейс: $IFACE"
    echo "Домен: $DOMAIN → $(getent ahostsv4 "$DOMAIN" | awk '{print $1; exit}' || echo '?')"
    echo "Діапазонів Cloudflare: IPv4 $(wc -l <<<"$V4"), IPv6 $(wc -l <<<"$V6")"
    cat <<'PLAN'

Буде зроблено з --apply:
  1. перевірити, що домен іде через Cloudflare (інакше — зупинка);
  2. у DOCKER-USER (iptables та ip6tables) пропускати на 80/443 лише
     адреси Cloudflare, решту відкидати;
  3. в ufw замінити «80,443 для всіх» на «80,443 лише з Cloudflare»;
  4. поставити systemd-службу, яка відновлює правила після перезавантаження.
SSH (22) не змінюється.

Увімкнути:  sudo bash deploy/cloudflare-only.sh --apply
PLAN
    ;;
esac
