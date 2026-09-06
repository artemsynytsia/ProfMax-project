# Від чистого сервера до робочого сайту

Порядок кроків тут не довільний. Кожен наступний спирається на те, що
попередній уже перевірено — а перевіряти є що: на справжньому Ubuntu цей
застосунок досі не працював жодного разу.

Головна ідея: **спершу підняти сайт по звичайному HTTP на голому IP і
переконатися, що він живий, і тільки потім чіпляти домен, сертифікат і
Cloudflare.** Якщо зробити все одним махом і воно не запрацює, буде
незрозуміло, що саме зламалося — код, мережа, DNS чи налаштування в
чужій панелі.

---

## 0. Перед усім: злити гілку в main

`deploy.sh` бере гілку `main`. Робота зараз у `feat/catalog-inline-edit`.

```bash
git checkout main && git merge feat/catalog-inline-edit && git push origin main
```

Інакше на сервер поїде старий код без Caddy і без правок каталогу.

---

## 1. Сервер у Hetzner

| Пункт | Значення | Чому |
|---|---|---|
| Location | Falkenstein або Nuremberg | Найближче до України з їхніх майданчиків |
| Image | Ubuntu 24.04 | Скрипти писані під нього |
| Type | CX22 (2 vCPU / 4 ГБ) або CPX11 (2 / 2 ГБ) | Див. нижче |
| SSH keys | твій ключ `profmax-vps` | Обовʼязково — інакше пароль root прийде поштою |
| Volumes | не треба | Дані живуть у томах docker на системному диску |
| Firewall | правила з кроку 1.1 | |
| Backups | **увімкнути** | +20% до ціни. Єдине, що рятує, коли зіпсовано саму базу |
| Placement groups | не треба | Для одного сервера не має сенсу |
| Labels | не треба | Це підписи для великих господарств |
| Cloud config | **порожньо** | Усе робить `setup-server.sh`, і його видно очима |
| Name | `profmax` | |

**Про памʼять.** На 2 ГБ збірка фронтенда проходить — я це міряв, Vite
вклався в 1.5 ГБ. Але поруч працюватимуть Postgres і бекенд, тож запас
тонкий. `setup-server.sh` додає 2 ГБ підкачки саме для цього піку. Якщо
різниця в ціні неістотна, 4 ГБ прибирають цілий клас проблем, які
проявляються як «збірка раптом впала без пояснень».

### 1.1 Правила стіни

| Назва | Protocol | Port | Port range | Source |
|---|---|---|---|---|
| ssh | TCP | 22 | *порожньо* | Any IPv4 / Any IPv6 |
| http | TCP | 80 | *порожньо* | Any IPv4 / Any IPv6 |
| https | TCP | 443 | *порожньо* | Any IPv4 / Any IPv6 |

`Port range` заповнювати не треба: два поля разом означають **діапазон**,
а не два порти. `Port 80` + `Port range 443` відкриває всі 364 порти між
ними.

**5432 не відкривати.** Postgres назовні знаходять автоматичні сканери за
години. Бекенд дістає базу всередині мережі docker, зовнішній порт їй не
потрібен зовсім.

---

## 2. Перший вхід

```bash
ssh root@<IP>
```

Якщо ключ підхопився — пароля не спитає. Якщо просить пароль, значить у
Hetzner ключ не додався до цього сервера; простіше перестворити сервер,
ніж розбиратися.

---

## 3. Підготовка сервера

Від root:

```bash
apt-get update && apt-get install -y git
git clone https://github.com/artemsynytsia/ProfMax-project.git /tmp/pm
bash /tmp/pm/deploy/setup-server.sh
```

Скрипт заводить користувача `profmax`, додає 2 ГБ підкачки, ставить
docker, вмикає ufw (22/80/443), ставить fail2ban і **вимикає вхід по
паролю**.

**Не закривай це вікно.** Спершу переконайся в іншому, що новий
користувач заходить:

```bash
ssh profmax@<IP>
```

Поки перше вікно відкрите, будь-яку помилку в налаштуванні SSH ще можна
виправити. Коли закриєш обидва, не зайшовши, — залишиться тільки
веб-консоль у панелі Hetzner.

---

## 4. Термінал у VS Code

Постав розширення **Remote - SSH** (`ms-vscode-remote.remote-ssh`).

Створи на своїй машині `C:\Users\synar\.ssh\config`:

```
Host profmax
    HostName <IP>
    User profmax
    IdentityFile C:/Users/synar/.ssh/id_ed25519
    ServerAliveInterval 60
```

`ServerAliveInterval` тут не дрібниця: без нього зʼєднання тихо вмирає
під час довгої збірки, і ти бачиш обірваний вивід замість результату.

Далі в VS Code: `F1` → **Remote-SSH: Connect to Host** → `profmax`.
Відкриється вікно, де і файли сервера, і термінал у ньому — правити
`.env` і дивитися логи можна прямо звідти, як у локальному проєкті.

Перевірка з боку Windows, що ключ узагалі працює:

```bash
ssh profmax
```

---

## 5. Змінні

Уже як `profmax`:

```bash
bash /tmp/pm/deploy/deploy.sh
```

Перший запуск склонує код у `~/profmax`, створить `.env` із зразка і
зупиниться з проханням його заповнити. Це навмисно: секрети в git не
лежать і взятися самі не можуть.

```bash
nano ~/profmax/.env
```

Що куди:

| Змінна | Звідки взяти |
|---|---|
| `POSTGRES_PASSWORD` | вигадати довгий; руками його ніхто не вводить |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `GOOGLE_MAPS_API_KEY`, `GOOGLE_TRANSLATE_API_KEY` | з `profmax-server/.env` |
| `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID` | з `profmax-client/.env` |
| `VAPID_*` | з `profmax-server/.env` |
| `STORE_LAT`, `STORE_LNG`, `STORE_ADDRESS` | з `profmax-server/.env` |

**`JWT_SECRET` замінити обовʼязково.** Локально там `2023` — цим рядком
підписуються токени входу, і з таким значенням будь-хто може виписати
собі токен менеджера.

**Ключі карти для клієнта — це нове.** Раніше вони лежали тільки в
`profmax-client/.env`, а той файл у `.dockerignore` і в образ не
потрапляє. Без цих двох рядків збірка мовчки проходить, а карта в
застосунку не зʼявляється ніде: ні в замірі, ні в адресі клієнта, ні в
картці майстра.

**На цьому кроці — режим без домену:**

```
SITE_ADDRESS=
VITE_API_URL=
NODE_ENV=development
FRONTEND_URL=
TRUST_PROXY=2
```

Порожній `SITE_ADDRESS` лишає звичайний HTTP на IP. `NODE_ENV` саме
`development`, і це не недбалість: у `production` кука входу отримує
прапорець `Secure`, браузер по HTTP таку куку викидає, і **зайти не
зможе ніхто** — зовні це виглядає як «неправильний пароль».

---

## 6. Перший запуск

```bash
bash ~/profmax/deploy/deploy.sh
```

Перевір по черзі:

```bash
docker compose -f ~/profmax/docker-compose.yml ps
```

Усі чотири контейнери — `running`, база ще й `healthy`.

```bash
curl -I http://<IP>/
```

Далі відкрий `http://<IP>/` у браузері, зайди в каталог, спробуй
залогінитися. База поки порожня — це нормально.

Якщо щось не так:

```bash
docker compose -f ~/profmax/docker-compose.yml logs backend --tail 50
```

---

## 7. Дані з локальної машини

На своїй машині:

```bash
npm --prefix profmax-server run db:dump
```

Далі туди:

```bash
scp profmax-server/dump/data-catalog.sql profmax@<IP>:~/
```

```bash
scp profmax-server/dump/uploads.tar.gz profmax@<IP>:~/
```

І вже на сервері:

```bash
cat ~/data-catalog.sql | docker exec -i profmax_db psql -U postgres -d profmax_db -v ON_ERROR_STOP=1
```

```bash
docker cp ~/uploads.tar.gz profmax_backend:/tmp/u.tar.gz && docker exec profmax_backend sh -c "tar -xzf /tmp/u.tar.gz -C /app/uploads && rm /tmp/u.tar.gz"
```

```bash
rm ~/data-catalog.sql ~/uploads.tar.gz
```

Останній рядок не зайвий: у дампі хеші паролів співробітників, і лишати
його в домашній теці немає підстав. Через репозиторій цей файл не
передавати ніколи — саме тому `profmax-server/dump/` у `.gitignore`.

---

## 8. Домен через Cloudflare

Cloudflare дає безкоштовно захист від навали запитів, ховає справжню
адресу сервера і роздає статику зі своїх точок. Ціна — весь трафік іде
через них, і ще одна панель, у якій можна помилитися.

### 8.1 Завести зону

1. `dash.cloudflare.com` → **Add a site** → `profmax.in.ua` → план **Free**.
2. Cloudflare просканує наявні записи. Видали все, що вказує на паркінг
   реєстратора.
3. Додай два записи, **обидва з сірою хмаркою (DNS only)**:

   | Type | Name | Content | Proxy |
   |---|---|---|---|
   | A | `@` | `<IP сервера>` | DNS only |
   | A | `www` | `<IP сервера>` | DNS only |

   Сіра хмарка тут принципова. Помаранчева ставить Cloudflare між
   Let's Encrypt і сервером, і перевірка домену може провалитися — а
   невдалі спроби рахуються до ліміту видач.

4. Cloudflare покаже двоє своїх NS. Впиши їх у кабінеті ukraine.com.ua
   замість `a.ns.express` / `b.ns.works` / `c.ns.gold`.

Зміна NS зазвичай доходить за годину, іноді довше. Перевірка:

```bash
nslookup profmax.in.ua
```

Має відповісти IP твого сервера. Поки відповідає щось інше — далі не йди.

> Якщо Cloudflare відмовиться приймати зону `.in.ua`, це не глухий кут:
> постав A-запис просто в кабінеті ukraine.com.ua і пропусти пункт 8.3.
> Сайт і сертифікат працюватимуть без Cloudflare, тільки без його
> захисту.

### 8.2 Увімкнути HTTPS

Коли `nslookup` показує твій IP:

```bash
nano ~/profmax/.env
```

```
SITE_ADDRESS=profmax.in.ua
VITE_API_URL=https://profmax.in.ua
FRONTEND_URL=https://profmax.in.ua
NODE_ENV=production
ACME_EMAIL=synartem2023@gmail.com
```

```bash
cd ~/profmax && docker compose up -d --build
```

`--build` обовʼязково: `VITE_API_URL` вшивається в код **на збірці**,
перезапуск контейнера його не змінить.

Що робить Caddy: побачить домен, попросить сертифікат у Let's Encrypt,
ті звернуться до `profmax.in.ua` ззовні, потраплять на цей сервер —
і видадуть. Далі він оновлює його сам, без cron і без certbot.

```bash
docker compose logs caddy --tail 30
```

Шукай `certificate obtained successfully`. Потім:

```bash
curl -I https://profmax.in.ua
```

Тепер саме час перевірити вхід у застосунок: `NODE_ENV=production`
щойно ввімкнув `Secure` на куці, і якщо десь помилка в ланцюгу, це
виявиться саме тут.

### 8.3 Увімкнути захист

Тільки після того, як HTTPS працює.

1. DNS → обидва A-записи → **Proxied** (помаранчева хмарка).
2. SSL/TLS → **Full (strict)**.
   Не `Flexible`: у ньому Cloudflare ходить до сервера відкритим HTTP,
   і половина захисту зникає непомітно для всіх.
3. SSL/TLS → Edge Certificates → **Always Use HTTPS** — увімкнути.
4. Speed → Brotli — увімкнути.
5. Security → Bot Fight Mode — увімкнути.

Після вмикання хмарки бекенд бачитиме на один проксі більше:

```bash
sed -i 's/^TRUST_PROXY=.*/TRUST_PROXY=3/' ~/profmax/.env && cd ~/profmax && docker compose up -d backend
```

Це не косметика. На адресі відвідувача тримається обмеження частоти для
перекладу, а він тарифікується за символи. Із неправильним числом усі
відвідувачі зливаються в одного, і спільне відро на 60 запитів за
хвилину вичерпують кілька людей, що просто гортають каталог англійською.

Перевірка після всього:

```bash
curl -sI https://profmax.in.ua | head -5
```

---

## 9. Обмежити ключі Google

Ключ карти вшитий у код сторінки і видимий кожному, хто відкриє сайт.
Так влаштована карта в браузері — сховати його неможливо. Захист інший:

**Google Cloud Console → APIs & Services → Credentials:**

- ключ клієнта (`VITE_GOOGLE_MAPS_API_KEY`) → Application restrictions →
  **HTTP referrers** → `https://profmax.in.ua/*` і `https://www.profmax.in.ua/*`
- серверні ключі (`GOOGLE_MAPS_API_KEY`, `GOOGLE_TRANSLATE_API_KEY`) →
  **IP addresses** → IP сервера
- усім трьом → API restrictions → лише ті API, що справді потрібні

Без цього чужий сайт може крутити рахунок твоїм ключем, і дізнаєшся ти
про це з рахунку.

Окремо, в **Billing → Budgets & alerts**, постав межу з листом. Це не
зупинить витрати, але не дасть їм пройти непоміченими.

---

## 10. Резервні копії бази

Hetzner Backups знімають образ диска цілком. Цього досить, коли сервер
згорів, і замало, коли зіпсовано дані всередині бази: щоденний знімок
уже містить зіпсоване.

Тому окремо, на сервері:

```bash
mkdir -p ~/backups && (crontab -l 2>/dev/null; echo '0 3 * * * docker exec profmax_db pg_dump -U postgres profmax_db | gzip > ~/backups/db-$(date +\%F).sql.gz && find ~/backups -name "db-*.sql.gz" -mtime +14 -delete') | crontab -
```

Щоночі о третій — копія, старші за два тижні прибираються. Раз на
місяць варто забирати одну до себе:

```bash
scp profmax@<IP>:~/backups/db-*.sql.gz ./
```

Копія, що лежить на тому самому сервері, рятує від помилки в даних, але
не від втрати сервера.

---

## 11. Оновлення застосунку далі

Локально закомітив і запушив у `main`, потім на сервері:

```bash
bash ~/profmax/deploy/deploy.sh
```

Скрипт забере свіжий код і перезбере образи. Дані не постраждають —
вони в томах docker, а томи переживають перезбирання.

Нові міграції накочуються самі при старті бекенда: `migrations/run.js`
дивиться в журнал `schema_migrations` і виконує тільки те, чого там ще
немає.

---

## Що піде не так

| Ознака | Причина |
|---|---|
| Вхід не працює, пароль ніби невірний | `NODE_ENV=production` без HTTPS — браузер викидає куку з `Secure` |
| Карта порожня | не заповнені `VITE_GOOGLE_MAPS_API_KEY` / `MAP_ID`, або образ не перезібрано |
| Запити йдуть на `/api/api/...` | у `VITE_API_URL` вписано `/api` замість повної адреси |
| Caddy не отримує сертифікат | DNS ще не переїхав, або ввімкнена помаранчева хмарка |
| `502` від Caddy | бекенд не піднявся, дивись `docker compose logs backend` |
| Збірка падає без пояснень | скінчилася памʼять, перевір `free -h` і чи є підкачка |
| Змінив `VITE_*`, нічого не змінилося | вони вшиваються на збірці, потрібен `--build` |
