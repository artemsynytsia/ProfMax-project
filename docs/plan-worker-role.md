# Майстер як повноцінна роль — план реалізації

> **Для агентів:** виконувати задача за задачею через
> `superpowers:subagent-driven-development` або
> `superpowers:executing-plans`. Кроки позначені чекбоксами.

**Мета:** зробити майстра самостійним учасником — щоб він міг писати
клієнтам і менеджеру, знаходити потрібний виїзд серед десятків, бачити
дорогу від магазину до клієнта й отримувати нагадування завчасно.

**Підхід:** серверної роботи майже немає — чат, права доступу й push при
призначенні вже написані (перевірено читанням коду, див. спеку §1).
Основне на клієнті: третя гілка в `ChatPage` і спільна оболонка секції,
якою користуються обидві ролі. Єдина справді нова серверна річ —
планувальник нагадувань.

**Стек:** React 19 + TypeScript + Vite, CSS-модулі; Express + `pg` +
socket.io; тести сервера на вбудованому `node --test`.

## Наскрізні обмеження

- **Тести є тільки на сервері.** У клієнта немає раннера: перевірка —
  `npx tsc -b`, `npx eslint`, і вимірювання в браузері через
  `javascript_tool`. Це усталений спосіб цього проєкту, а не послаблення.
- **Тексти — у `*.copy.ts`**, українська й англійська. Жодних рядків у
  розмітці.
- **Коментарі пояснюють ЧОМУ, а не що.** Кожне неочевидне рішення має
  поруч причину.
- **`perl` і `sed` ламають UTF-8 на цій машині.** Правки з кирилицею —
  через Node-скрипт або Edit.
- **`git add -A` захоплює чуже.** Додавати перелічені шляхи.
- **Значки на `currentColor`.** Зашитий колір зникає в темній темі.
- **Обидва розміри значка в CSS.** svgr зібрано з `icon: true`, тож
  `height: auto` не працює.

---

## Структура файлів

**Створюються:**

| файл | відповідальність |
|---|---|
| `profmax-client/src/components/shared/SectionList.tsx` | оболонка секції: кнопка з лічильником, одна картка, вікно-перелік |
| `profmax-client/src/components/shared/SectionList.module.css` | стилі оболонки, перенесені з `ManagerHome.module.css` |
| `profmax-client/src/lib/company.ts` | координата магазину ProfMax |
| `profmax-server/scheduler/visitReminders.js` | планувальник нагадувань |
| `profmax-server/scheduler/visitReminders.test.js` | тести вікна вибірки |

**Змінюються:**

| файл | що саме |
|---|---|
| `profmax-client/src/components/pages/manager/RequestSection.tsx` | переходить на `SectionList` |
| `profmax-client/src/components/pages/manager/ManagerHome.module.css` | звідси виїжджають стилі оболонки |
| `profmax-client/src/components/pages/worker/WorkerHome.tsx` | три секції замість плаского списку |
| `profmax-client/src/components/pages/worker/WorkerHome.module.css` | стилі рядка переліку й позначки «Нова» |
| `profmax-client/src/components/pages/worker/WorkerCard.tsx` | друга точка на карті |
| `profmax-client/src/components/pages/worker/Worker.copy.ts` | написи секцій і позначки |
| `profmax-client/src/components/pages/customer/home/Home.tsx` | координата з константи |
| `profmax-client/src/components/pages/customer/chat/ChatPage.tsx` | третя гілка ролі |
| `profmax-client/src/components/pages/customer/orders/OrdersPage.tsx` | підпис «Майстер у дорозі» |
| `profmax-client/src/components/pages/customer/orders/Orders.copy.ts` | новий напис |
| `profmax-server/pushPayloads.js` | текст нагадування |
| `profmax-server/pushPayloads.test.js` | тест тексту |
| `profmax-server/server.js` | запуск планувальника |

---

## Задача 1: оболонка секції

**Файли:**
- Створити: `profmax-client/src/components/shared/SectionList.tsx`
- Створити: `profmax-client/src/components/shared/SectionList.module.css`
- Змінити: `profmax-client/src/components/pages/manager/RequestSection.tsx`
- Змінити: `profmax-client/src/components/pages/manager/ManagerHome.module.css`

**Інтерфейси:**
- Споживає: нічого з попередніх задач.
- Віддає: компонент `SectionList<T>` із пропсами нижче. Задача 2
  покладається саме на ці імена.

```ts
export interface SectionListProps<T> {
  items: T[];
  loading: boolean;
  failed: boolean;
  /** Значок, що називає секцію. */
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  showAllLabel: string;
  allTitle: string;
  emptyLabel: string;
  pickHint: string;
  closeLabel: string;
  loadingLabel: string;
  failedLabel: string;
  /** Помилка останньої дії — окремо від помилки завантаження. */
  actionError?: string | null;
  getKey: (item: T) => number | string;
  /** Рядок у вікні-переліку. */
  renderRow: (item: T) => ReactNode;
  /** Те, що видно на головній. */
  renderCard: (item: T) => ReactNode;
  /** Домальовка порожнього стану — персонаж у менеджера. */
  emptyExtra?: ReactNode;
  onOpenChange?: (open: boolean) => void;
}
```

- [ ] **Крок 1: перенести стилі оболонки**

Вирізати з `ManagerHome.module.css` і вставити в новий
`SectionList.module.css` рівно ці правила разом із коментарями:
`.showAll`, `.showAllIcon`, `.showAllCount`, `.card`, `.cardHint`,
`.cardIcon`, `.cardIconStroke`, `.requestsStatus`, `.allOverlay`,
`.allCard`, `.allHead`, `.allTitle`, `.allTitleIcon`, `.allClose`,
`.allHint`, `.allList`, `.allItem`, `.allItemActive`, `.allTop`,
`.allName`, `.allWhen`, `.allAddress`, а також темні перекриття
`:global(:root[data-theme='dark']) .allCard` і `.allItemActive`.

Оболонка живе в порталі поверх body й успадкувати токени теми їй нема
від кого — тому в `.allCard` колір і тло задані явно. Це вже так у
вихідних правилах; перенести без змін.

- [ ] **Крок 2: написати `SectionList.tsx`**

```tsx
import { useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import styles from "./SectionList.module.css";

// ============================================================
//  SectionList — секція зі списком, схованим у вікно
//
//  Механіка одна на дві ролі: кнопка «Показати всі» з лічильником над
//  карткою, РІВНО ОДНА картка на екрані, решта — у вікні-переліку,
//  звідки запис обирається на головну.
//
//  Компонент нічого не знає ні про заявки, ні про виїзди: що малювати
//  рядком і що карткою, вирішує той, хто його вставляє. Саме тому в
//  менеджера всередині RequestCard із його діями, а в майстра
//  WorkerCard зі своїми — і копії розмітки не існує.
// ============================================================

export interface SectionListProps<T> {
  items: T[];
  loading: boolean;
  failed: boolean;
  /** Значок, що називає секцію. */
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  showAllLabel: string;
  allTitle: string;
  emptyLabel: string;
  pickHint: string;
  closeLabel: string;
  loadingLabel: string;
  failedLabel: string;
  /** Помилка останньої дії — окремо від помилки завантаження. */
  actionError?: string | null;
  getKey: (item: T) => number | string;
  /** Рядок у вікні-переліку. */
  renderRow: (item: T) => ReactNode;
  /** Те, що видно на головній. */
  renderCard: (item: T) => ReactNode;
  /** Домальовка порожнього стану — персонаж у менеджера. */
  emptyExtra?: ReactNode;
  onOpenChange?: (open: boolean) => void;
}

export default function SectionList<T>({
  items, loading, failed, icon: Icon, showAllLabel, allTitle, emptyLabel,
  pickHint, closeLabel, loadingLabel, failedLabel, actionError,
  getKey, renderRow, renderCard, emptyExtra, onOpenChange,
}: SectionListProps<T>) {
  const [open, setOpen] = useState(false);
  const [pickedKey, setPickedKey] = useState<number | string | null>(null);

  /** Вікно відкриваємо ТІЛЬКИ через обгортку: сторінці треба знати про
      відкриття, а ефект на стан спрацював би ще й на першому рендері. */
  const setListOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  const shown = items.find((item) => getKey(item) === pickedKey) ?? items[0] ?? null;
  const empty = !loading && !failed && items.length === 0;

  return (
    <>
      {/* Кнопка над карткою, за її межею: вона керує тим, що нижче, і
          всередині картки читалася б як частина самого запису.
          Показуємо від ПЕРШОГО запису — інакше секція з єдиним записом
          лишається без підпису, і незрозуміло, з якого вона списку. */}
      {!loading && !failed && items.length > 0 && (
        <button type="button" className={styles.showAll} onClick={() => setListOpen(true)}>
          <Icon className={styles.showAllIcon} aria-hidden="true" />
          <span>{showAllLabel}</span>
          <span className={styles.showAllCount}>{items.length}</span>
        </button>
      )}

      <section className={styles.card}>
        {empty && <p className={styles.cardHint}>{emptyLabel}</p>}
        {empty && emptyExtra}
        {loading && <p className={styles.requestsStatus}>{loadingLabel}</p>}
        {!loading && failed && <p className={styles.requestsStatus}>{failedLabel}</p>}
        {actionError && (
          <p className={styles.requestsStatus} role="alert">{actionError}</p>
        )}
        {!loading && !failed && shown && renderCard(shown)}
      </section>

      {open && (
        <div
          className={styles.allOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setListOpen(false);
          }}
        >
          <div className={styles.allCard} role="dialog" aria-modal="true" aria-label={allTitle}>
            <header className={styles.allHead}>
              <h2 className={styles.allTitle}>
                <Icon className={styles.allTitleIcon} aria-hidden="true" />
                {allTitle}
              </h2>
              <button type="button" className={styles.allClose} onClick={() => setListOpen(false)}>
                {closeLabel}
              </button>
            </header>
            <p className={styles.allHint}>{pickHint}</p>
            <ul className={styles.allList}>
              {items.map((item) => (
                <li key={getKey(item)}>
                  <button
                    type="button"
                    className={`${styles.allItem} ${
                      shown && getKey(shown) === getKey(item) ? styles.allItemActive : ""
                    }`}
                    onClick={() => {
                      setPickedKey(getKey(item));
                      setListOpen(false);
                    }}
                  >
                    {renderRow(item)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
```

- [ ] **Крок 3: перевести `RequestSection` на оболонку**

Прибрати з нього власну розмітку кнопки, картки й вікна. Лишити те, чим
він відрізняється: `act()`, стан `busyId`/`actionError`, `workers` і
`RequestCard`. Рядок переліку віддати як `renderRow`:

```tsx
renderRow={(request) => (
  <>
    <span className={styles.allTop}>
      <span className={styles.allName}>{request.customer_name ?? copy.requestsNoName}</span>
      <span className={styles.allWhen}>{stamp(request.created_at)}</span>
    </span>
    <span className={styles.allAddress}>{request.address}</span>
  </>
)}
```

`styles` тут — уже `SectionList.module.css`, імпортований у
`RequestSection`: класи рядка переїхали разом із рештою.

Годинник у порожньому стані лишався частиною `RequestSection`, тож
`emptyLabel` тепер приходить рядком, а сам значок малюється через
`emptyExtra`.

- [ ] **Крок 4: перевірити типи й правила**

```bash
cd profmax-client && npx tsc -b && npx eslint src/components/shared/SectionList.tsx src/components/pages/manager/RequestSection.tsx
```
Очікується: обидві команди без виводу.

- [ ] **Крок 5: перевірити, що панель менеджера не змінилася на вигляд**

Відкрити `/manager` менеджером, виміряти в браузері:

```js
(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => /Показати всі/.test(b.textContent));
  const card = document.querySelector('[class*="card_"]');
  return JSON.stringify({
    кнопок: btns.length,
    лічильники: btns.map(b => b.textContent.replace(/\D+/g, '')),
    карткаЄ: !!card,
  });
})()
```
Очікується: `кнопок: 2`, обидва лічильники непорожні, `карткаЄ: true`.
Далі натиснути «Показати всі заміри» й переконатися, що
`document.querySelector('[role="dialog"]')` існує, а клік по рядку
закриває вікно й міняє картку.

- [ ] **Крок 6: коміт**

```bash
git add profmax-client/src/components/shared/SectionList.tsx profmax-client/src/components/shared/SectionList.module.css profmax-client/src/components/pages/manager/RequestSection.tsx profmax-client/src/components/pages/manager/ManagerHome.module.css
git commit -m "refactor(ui): оболонка секції окремо від панелі менеджера"
```

---

## Задача 2: три секції на головній майстра (разом з архівом)

**Файли:**
- Змінити: `profmax-client/src/components/pages/worker/WorkerHome.tsx`
- Змінити: `profmax-client/src/components/pages/worker/WorkerHome.module.css`
- Змінити: `profmax-client/src/components/pages/worker/Worker.copy.ts`

**Інтерфейси:**
- Споживає: `SectionList` із задачі 1.
- Віддає: нічого — це екран.

- [ ] **Крок 1: написи в обидва словники**

У `WorkerCopy` додати поля, у блоки `uk` і `en` — значення:

```ts
// інтерфейс
sectionMeasure: string;
sectionInstall: string;
sectionHistory: string;
showAllMeasure: string;
showAllInstall: string;
showAllHistory: string;
emptyMeasure: string;
emptyInstall: string;
emptyHistory: string;
badgeNew: string;

// uk
sectionMeasure: "Заміри",
sectionInstall: "Монтажі",
sectionHistory: "Історія",
showAllMeasure: "Показати всі заміри",
showAllInstall: "Показати всі монтажі",
showAllHistory: "Показати всю історію",
emptyMeasure: "Замірів поки немає",
emptyInstall: "Монтажів поки немає",
emptyHistory: "Виконані виїзди зберігаються тут",
badgeNew: "Нова",

// en
sectionMeasure: "Surveys",
sectionInstall: "Installations",
sectionHistory: "History",
showAllMeasure: "Show all surveys",
showAllInstall: "Show all installations",
showAllHistory: "Show full history",
emptyMeasure: "No surveys yet",
emptyInstall: "No installations yet",
emptyHistory: "Completed visits are kept here",
badgeNew: "New",
```

- [ ] **Крок 2: поділ і порядок**

У `WorkerHome.tsx` замість плаского `requests.map(...)` — три набори.
Сортування спільне: за часом виїзду, безчасові в кінець.

```tsx
/** Найближчий виїзд згори; ті, кому час ще не призначили, — в кінець:
    доти вони спливали нагору, бо NULL сортувався як найменше. */
const byVisitTime = (a: WorkerRequest, b: WorkerRequest) => {
  if (!a.scheduled_at && !b.scheduled_at) return 0;
  if (!a.scheduled_at) return 1;
  if (!b.scheduled_at) return -1;
  return a.scheduled_at.localeCompare(b.scheduled_at);
};

const done = (r: WorkerRequest) => r.measurement_status === "completed";

const history = requests.filter(done).sort(byVisitTime);
const measures = requests.filter((r) => !done(r) && !r.is_installation).sort(byVisitTime);
const installs = requests.filter((r) => !done(r) && r.is_installation).sort(byVisitTime);
```

- [ ] **Крок 3: три `SectionList` замість списку**

Кожна секція отримує свій значок: заміри — `SizeIcon`
(`measurment.svg`), монтажі — `InstallerIcon`, історія — `ClockIcon`.
Спільний рядок переліку:

```tsx
const row = (request: WorkerRequest) => (
  <>
    <span className={styles.rowTop}>
      <span className={styles.rowName}>{request.customer_name ?? copy.requestsNoName}</span>
      {/* «Нова» — виїзд, за яким майстер ще не натиснув «Я в дорозі».
          Окремого поля для цього не заводимо: статус заявки вже має
          рівно три значення, і pending означає саме це. */}
      {request.measurement_status === "pending" && (
        <span className={styles.rowBadge}>{copy.badgeNew}</span>
      )}
      <span className={styles.rowWhen}>{when(request.scheduled_at) ?? copy.requestsNoDate}</span>
    </span>
    <span className={styles.rowAddress}>{request.address}</span>
  </>
);

const card = (request: WorkerRequest) => (
  <WorkerCard
    request={request}
    copy={copy}
    onEvent={onEvent}
    onQuote={onQuote}
    busy={busyId === request.id}
    when={when}
  />
);
```

Секції відрізняються рівно чотирма пропсами — решта в них однакові:

| секція | `items` | `icon` | `showAllLabel` / `allTitle` | `emptyLabel` |
|---|---|---|---|---|
| заміри | `measures` | `SizeIcon` | `showAllMeasure` / `sectionMeasure` | `emptyMeasure` |
| монтажі | `installs` | `InstallerIcon` | `showAllInstall` / `sectionInstall` | `emptyInstall` |
| історія | `history` | `ClockIcon` | `showAllHistory` / `sectionHistory` | `emptyHistory` |

`SizeIcon` — це `measurment.svg`, він уже імпортований у `WorkerCard`;
у `WorkerHome` імпорти `SizeIcon` і `ClockIcon` треба додати,
`InstallerIcon` там уже є.

```tsx
<SectionList
  items={measures}
  loading={loading}
  failed={failed}
  icon={SizeIcon}
  showAllLabel={copy.showAllMeasure}
  allTitle={copy.sectionMeasure}
  emptyLabel={copy.emptyMeasure}
  pickHint={copy.requestsPickOne}
  closeLabel={copy.requestsClose}
  loadingLabel={copy.requestsLoading}
  failedLabel={copy.requestsFailed}
  actionError={actionError ? copy.actionFailed : null}
  getKey={(r) => r.id}
  renderRow={row}
  renderCard={card}
/>

<SectionList
  items={installs}
  loading={loading}
  failed={failed}
  icon={InstallerIcon}
  showAllLabel={copy.showAllInstall}
  allTitle={copy.sectionInstall}
  emptyLabel={copy.emptyInstall}
  pickHint={copy.requestsPickOne}
  closeLabel={copy.requestsClose}
  loadingLabel={copy.requestsLoading}
  failedLabel={copy.requestsFailed}
  actionError={actionError ? copy.actionFailed : null}
  getKey={(r) => r.id}
  renderRow={row}
  renderCard={card}
/>

{/* Історія — той самий механізм: виконані виїзди нікуди не діваються,
    але й не заважають тим, куди ще треба їхати. */}
<SectionList
  items={history}
  loading={loading}
  failed={failed}
  icon={ClockIcon}
  showAllLabel={copy.showAllHistory}
  allTitle={copy.sectionHistory}
  emptyLabel={copy.emptyHistory}
  pickHint={copy.requestsPickOne}
  closeLabel={copy.requestsClose}
  loadingLabel={copy.requestsLoading}
  failedLabel={copy.requestsFailed}
  actionError={actionError ? copy.actionFailed : null}
  getKey={(r) => r.id}
  renderRow={row}
  renderCard={card}
/>
```

- [ ] **Крок 4: стилі рядка**

У `WorkerHome.module.css` додати `.rowTop`, `.rowName`, `.rowBadge`,
`.rowWhen`, `.rowAddress`. Позначка «Нова» — пігулка на латунному тлі
(`--accent-secondary`), решта повторює рядок переліку менеджера.
Прибрати `.list`, який більше нікому не потрібен.

- [ ] **Крок 5: перевірити типи й правила**

```bash
cd profmax-client && npx tsc -b && npx eslint src/components/pages/worker
```
Очікується: без виводу.

- [ ] **Крок 6: перевірити в браузері**

Увійти майстром, відкрити `/worker`:

```js
(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => /Показати всі/.test(b.textContent));
  const cards = document.querySelectorAll('[class*="card_"]').length;
  return JSON.stringify({ секцій: btns.length, підписи: btns.map(b => b.textContent.trim()), карток: cards });
})()
```
Очікується: `секцій: 3` (менше — якщо якась порожня), картка кожної
секції одна. Відкрити перелік замірів і переконатися, що виконаних
виїздів там немає, а в «Історії» — тільки вони.

- [ ] **Крок 7: коміт**

```bash
git add profmax-client/src/components/pages/worker/WorkerHome.tsx profmax-client/src/components/pages/worker/WorkerHome.module.css profmax-client/src/components/pages/worker/Worker.copy.ts
git commit -m "feat(worker): три секції на головній замість плаского списку"
```

---

## Задача 3: чат майстра

**Файли:**
- Змінити: `profmax-client/src/components/pages/customer/chat/ChatPage.tsx`

**Інтерфейси:**
- Споживає: нічого з попередніх задач. Серверні ендпоінти без змін.
- Віддає: нічого.

- [ ] **Крок 1: роль замість прапорця**

Замінити `const isManager = user?.role === "MANAGER"` на три величини —
щоб гілки не будувалися на запереченні:

```tsx
const isManager = user?.role === "MANAGER";
const isWorker = user?.role === "WORKER";
```

- [ ] **Крок 2: майстер бачить ЗАМОВЛЕННЯ, а не наявні треди**

Список будується з його виїздів, а не з тредів. Різниця принципова:
треда може ще не існувати — клієнт мовчав, — і тоді список із тредів
порожній, а написати першим майстер не може взагалі. Спека каже прямо:
«по одному рядку на замовлення, де він призначений».

```tsx
import { useWorkerRequests } from "../../../../hooks/useWorkerRequests";

// Виїзди майстра — джерело списку співрозмовників. Хук уже є й уже
// вміє перечитуватися по сокету, коли менеджер призначив новий виїзд.
const { requests: workerOrders } = useWorkerRequests();

/** Внутрішня розмова з панеллю. У неї немає клієнта — цим і впізнається. */
const workerManagerThread = allThreads.find((t) => t.thread_type === "internal") ?? null;

/** Тред цього замовлення, якщо його вже створено. */
const threadForOrder = (orderId: number) =>
  allThreads.find((t) => t.order_id === orderId) ?? null;
```

`activeThread` дістає третю гілку:

```tsx
const activeThread = isManager
  ? allThreads.find((t) => t.id === selectedThreadId) ?? null
  : isWorker
    ? activeTab === "manager"
      ? workerManagerThread
      : allThreads.find((t) => t.id === selectedThreadId) ?? null
    : activeTab === "manager"
      ? supportThread
      : orderThread;
```

- [ ] **Крок 3: відкрити розмову по замовленню**

Клік по рядку знаходить тред або створює його. Створення саме тут, а не
в `handleSend`: майстер має побачити порожню розмову й поле вводу ще до
того, як щось напише.

```tsx
const [openingOrder, setOpeningOrder] = useState<number | null>(null);

const openOrderThread = async (orderId: number) => {
  const existing = threadForOrder(orderId);
  if (existing) return setSelectedThreadId(existing.id);

  setOpeningOrder(orderId);
  try {
    const created = await apiFetch<{ threadId: number }>("/api/chat/threads", {
      method: "POST",
      body: JSON.stringify({ orderId }),
    });
    // Перечитуємо список: далі тред шукається в allThreads за id, і
    // дописати його лише в локальний стан означало б розходження.
    await loadThreads();
    setSelectedThreadId(created.threadId);
  } catch {
    setSendError("Не вдалося відкрити розмову");
  } finally {
    setOpeningOrder(null);
  }
};
```

- [ ] **Крок 4: полагодити поле вводу**

Зараз умова написана під дві ролі, і майстер потрапляє в гілку, де поле
вимкнене завжди:

```tsx
// Писати нема кому, поки не обрано співрозмовника. У майстра це
// стосується лише вкладки з клієнтами: розмова з панеллю в нього одна,
// і якщо її ще немає, її створить перше ж надіслане повідомлення.
const isComposerDisabled =
  isLoadingThreads ||
  (isManager
    ? !activeThread
    : isWorker
      ? activeTab === "worker" && !activeThread
      : activeTab === "worker" && !orderThread);
```

- [ ] **Крок 5: створення внутрішнього треду при першому повідомленні**

У `handleSend` гілка `if (!thread)` дописує створений тред у
`supportThread` або `orderThread` — жодного з них гілка майстра не
читає, тож після відправлення розмова лишалася б порожньою. Замінити
дві останні присвоювання на три гілки:

```tsx
if (isWorker) {
  // Майстер читає треди з allThreads, а не з локальних полів —
  // перечитуємо список і одразу обираємо створений.
  await loadThreads();
  setSelectedThreadId(created.threadId);
} else if (activeTab === "manager") {
  setSupportThread(thread);
} else {
  setOrderThread(thread);
}
```

- [ ] **Крок 6: підписи**

```tsx
if (isWorker) {
  if (activeTab === "manager") return "Напишіть менеджеру";
  const who = activeThread?.customer_name?.trim();
  return who ? `Відповісти: ${who}` : "Оберіть клієнта зі списку";
}
```

Вкладки для майстра — «Менеджер» і «Клієнти»:

```tsx
<span>{isManager ? "Клієнти" : "Менеджер"}</span>
<span>{isManager ? "Майстри" : isWorker ? "Клієнти" : "Майстер"}</span>
```

Атрибут `disabled={!isManager && !orderThread}` на другій вкладці
змінюється на `disabled={!isManager && !isWorker && !orderThread}` —
інакше майстер не потрапить у свій же список.

- [ ] **Крок 7: список замовлень у вкладці майстра**

`renderConversation` дістає гілку перед клієнтською:

```tsx
if (isWorker && activeTab === "worker" && !activeThread) {
  if (!workerOrders.length) {
    return (
      <p className={styles.emptyMessages}>
        Розмови з клієнтами з'являться, щойно вам призначать виїзд.
      </p>
    );
  }
  return (
    <ul className={styles.threadList}>
      {workerOrders.map((order) => {
        const thread = threadForOrder(order.id);
        return (
          <li key={order.id}>
            <button
              type="button"
              className={styles.threadItem}
              disabled={openingOrder === order.id}
              onClick={() => void openOrderThread(order.id)}
            >
              <span className={styles.threadName}>
                {order.customer_name?.trim() || order.customer_phone || `Замовлення #${order.id}`}
              </span>
              {/* Підсвічуємо, коли останнім писав КЛІЄНТ: тоді черга
                  відповідати за майстром. Якщо треда ще немає —
                  показуємо адресу, щоб рядок було з чим упізнати. */}
              <span
                className={`${styles.threadLast} ${
                  thread?.last_sender_role === "customer" ? styles.threadLastNew : ""
                }`}
              >
                {thread?.last_message?.trim() || order.address || "Написати першим"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
```

Кнопка «до списку» показується й майстрові: умову
`isManager && activeThread` замінити на
`(isManager || (isWorker && activeTab === "worker")) && activeThread`.

- [ ] **Крок 8: перевірити типи й правила**

```bash
cd profmax-client && npx tsc -b && npx eslint src/components/pages/customer/chat/ChatPage.tsx
```
Очікується: без виводу.

- [ ] **Крок 9: перевірити відправлення наскрізь**

Увійти майстром `DemaTkachyk`, відкрити `/chat`:

```js
(() => {
  const input = document.querySelector('textarea, input[type="text"]');
  return JSON.stringify({
    вкладки: [...document.querySelectorAll('[class*="tab_"]')].map(t => t.textContent.trim()),
    полеВимкнене: input ? input.disabled : 'поля немає',
  });
})()
```
Очікується: вкладки `["Менеджер", "Клієнти"]`, `полеВимкнене: false` на
вкладці «Менеджер».

Далі надіслати повідомлення в розмову з панеллю й переконатися, що воно
з'явилося. Прибрати тестове повідомлення з бази після перевірки.

- [ ] **Крок 10: коміт**

```bash
git add profmax-client/src/components/pages/customer/chat/ChatPage.tsx
git commit -m "feat(worker): чат майстра з клієнтами й панеллю"
```

---

## Задача 4: магазин на карті

**Файли:**
- Створити: `profmax-client/src/lib/company.ts`
- Змінити: `profmax-client/src/components/pages/customer/home/Home.tsx:289`
- Змінити: `profmax-client/src/components/pages/worker/WorkerCard.tsx`

**Інтерфейси:**
- Віддає: `SHOP_POINT: { lat: number; lng: number }` і
  `SHOP_NAME: string` — задачі далі їх не використовують.

- [ ] **Крок 1: константа**

```ts
// ============================================================
//  company.ts — те, що стосується самої компанії, а не даних
//
//  Координата магазину доти жила прямо в розмітці головної сторінки.
//  Щойно вона знадобилася вдруге — на карті майстра, — стало ясно, що
//  друге число в іншому файлі рано чи пізно розійдеться з першим.
// ============================================================

/** Чернівці, магазин ProfMax. */
export const SHOP_POINT = { lat: 48.2693, lng: 25.9244 };

export const SHOP_NAME = "ProfMax";
```

- [ ] **Крок 2: головна бере координату звідти**

У `Home.tsx` замінити `initialCenter={{ lat: 48.2693, lng: 25.9244 }}`
на `initialCenter={SHOP_POINT}` з імпортом.

- [ ] **Крок 3: друга точка в картці майстра**

У `WorkerCard.tsx` масив `orders` карти отримує другий запис:

```tsx
orders={[
  {
    id: String(request.id),
    lat: Number(request.lat),
    lng: Number(request.lng),
    address: request.address ?? "",
    clientName: name,
    status: request.status as never,
  },
  // Магазин другою точкою: майстер щоразу відповідає собі на питання
  // «звідки і куди» — виріб він забирає тут.
  {
    id: "shop",
    lat: SHOP_POINT.lat,
    lng: SHOP_POINT.lng,
    address: "",
    clientName: SHOP_NAME,
    status: request.status as never,
  },
]}
```

- [ ] **Крок 4: перевірити типи**

```bash
cd profmax-client && npx tsc -b
```
Очікується: без виводу.

- [ ] **Крок 5: перевірити в браузері**

Відкрити `/worker` майстром і переконатися, що на карті картки дві
мітки, а не одна:

```js
document.querySelectorAll('[class*="map_"] [role="button"], [class*="map_"] img').length
```
Очікується: 2 — точка клієнта й точка магазину. Звірити візуально, що
друга мітка стоїть у Чернівцях на місці магазину.

- [ ] **Крок 6: коміт**

```bash
git add profmax-client/src/lib/company.ts profmax-client/src/components/pages/customer/home/Home.tsx profmax-client/src/components/pages/worker/WorkerCard.tsx
git commit -m "feat(worker): магазин другою точкою на карті виїзду"
```

---

## Задача 5: нагадування за дві години

**Файли:**
- Створити: `profmax-server/scheduler/visitReminders.js`
- Створити: `profmax-server/scheduler/visitReminders.test.js`
- Змінити: `profmax-server/pushPayloads.js`
- Змінити: `profmax-server/pushPayloads.test.js`
- Змінити: `profmax-server/server.js`

**Інтерфейси:**
- Споживає: `logEvent`, `hasEvent`, `EVENT` з `routes/orderEvents.js`;
  `sendToUser` з `push.js`.
- Віддає: `reminderWindow(now)` → `{ from: Date, to: Date }`,
  `findDueVisits(db, now)` → масив рядків,
  `startVisitReminders({ pool, io })` → функція зупинки.

- [ ] **Крок 1: написати тест вікна, що падає**

`profmax-server/scheduler/visitReminders.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderWindow } = require('./visitReminders');

test('вікно починається за дві години попереду', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from } = reminderWindow(now);
  assert.equal(from.toISOString(), '2026-08-25T12:00:00.000Z');
});

test('вікно завширшки в один прохід планувальника', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from, to } = reminderWindow(now);
  assert.equal(to - from, 15 * 60 * 1000);
});

test('вікна двох сусідніх проходів не лишають щілини', () => {
  const first = reminderWindow(new Date('2026-08-25T10:00:00.000Z'));
  const second = reminderWindow(new Date('2026-08-25T10:15:00.000Z'));
  assert.equal(first.to.getTime(), second.from.getTime());
});
```

- [ ] **Крок 2: запустити й переконатися, що падає**

```bash
cd profmax-server && node --test scheduler/visitReminders.test.js
```
Очікується: FAIL — модуля ще немає.

- [ ] **Крок 3: написати планувальник**

```js
// ============================================================
//  visitReminders.js — «через дві години замір»
//
//  Планувальника в проєкті немає, а заводити cron заради одного
//  нагадування дорожче за сам setInterval при старті процесу.
//
//  Прапорець «уже нагадали» — подія reminder_sent у журналі замовлення,
//  а не колонка: журнал уже існує, константа вже оголошена, і окреме
//  поле стало б четвертим місцем, де зберігається те саме.
// ============================================================

const { EVENT, logEvent, hasEvent } = require('../routes/orderEvents');
const { sendToUser } = require('../push');
const { visitReminder } = require('../pushPayloads');

/** Крок планувальника. Він же ширина вікна — див. reminderWindow. */
const STEP_MS = 15 * 60 * 1000;

/** За скільки до виїзду попереджаємо. */
const LEAD_MS = 2 * 60 * 60 * 1000;

/**
 * Вікно вибірки на цей прохід.
 *
 * Ширина дорівнює кроку навмисно: вікна сусідніх проходів стикаються
 * краями, тож жоден виїзд не проскочить між ними й жоден не потрапить
 * у вибірку двічі.
 */
function reminderWindow(now = new Date()) {
  const from = new Date(now.getTime() + LEAD_MS);
  return { from, to: new Date(from.getTime() + STEP_MS) };
}

/** Виїзди, до яких лишилося рівно дві години. */
async function findDueVisits(db, now = new Date()) {
  const { from, to } = reminderWindow(now);
  const { rows } = await db.query(
    `SELECT o.id, o.employee_id,
            COALESCE(mr.scheduled_at, ir.scheduled_at) AS scheduled_at,
            COALESCE(mr.address, ir.address)           AS address,
            (ir.id IS NOT NULL)                        AS is_installation
       FROM "order" o
       LEFT JOIN measurement_request mr  ON mr.order_id = o.id
       LEFT JOIN installation_request ir ON ir.order_id = o.id
      WHERE o.employee_id IS NOT NULL
        AND o.status <> 'cancelled'
        AND COALESCE(mr.status, ir.status) <> 'completed'
        AND COALESCE(mr.scheduled_at, ir.scheduled_at) >= $1
        AND COALESCE(mr.scheduled_at, ir.scheduled_at) <  $2`,
    [from, to],
  );
  return rows;
}

/** Запустити нагадування. Повертає функцію зупинки. */
function startVisitReminders({ pool }) {
  const tick = async () => {
    try {
      for (const visit of await findDueVisits(pool)) {
        // Перевіряємо ПЕРЕД надсиланням: процес міг перезапуститися
        // всередині того самого вікна, і тоді прохід повторюється.
        if (await hasEvent(pool, visit.id, EVENT.REMINDER_SENT)) continue;

        await sendToUser('worker', visit.employee_id, visitReminder(visit));
        await logEvent(pool, {
          orderId: visit.id,
          kind: EVENT.REMINDER_SENT,
          actorRole: 'system',
        });
      }
    } catch (err) {
      console.error('❌ Нагадування про виїзд не пішли:', err.message);
    }
  };

  const timer = setInterval(tick, STEP_MS);
  // unref, щоб таймер не тримав процес живим сам по собі.
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = { reminderWindow, findDueVisits, startVisitReminders, STEP_MS, LEAD_MS };
```

- [ ] **Крок 4: текст push і його тест**

У `pushPayloads.js` додати поруч із `workerMoved`:

```js
/**
 * Нагадування майстрові за дві години до виїзду.
 *
 * Адреса в тілі важливіша за час: час людина щойно прочитала в
 * заголовку, а поїхати їй треба саме туди.
 */
function visitReminder({ scheduled_at, address, is_installation } = {}) {
  const what = is_installation ? 'монтаж' : 'замір';
  return {
    title: `Через дві години ${what}`,
    body: [formatVisit(scheduled_at), shorten(address || '', 80)].filter(Boolean).join(' · '),
    url: '/worker',
    tag: 'profmax-visit-reminder',
  };
}
```

Дописати `visitReminder` у `module.exports`, а в `pushPayloads.test.js` —
у наявний `require('./pushPayloads')` зверху файлу. Далі тест:

```js
test('нагадування називає тип виїзду й адресу', () => {
  const push = visitReminder({
    scheduled_at: '2026-08-25T12:00:00.000Z',
    address: 'вул. Головна 1',
    is_installation: true,
  });
  assert.match(push.title, /монтаж/);
  assert.match(push.body, /Головна 1/);
  assert.equal(push.url, '/worker');
});
```

- [ ] **Крок 5: запустити тести**

```bash
cd profmax-server && node --test scheduler/visitReminders.test.js pushPayloads.test.js
```
Очікується: PASS усі.

- [ ] **Крок 6: увімкнути при старті**

У `server.js` перед `httpServer.listen`:

```js
// Нагадування «через дві години замір». Тримаємо разом із запуском
// сервера: окремого процесу під планувальник у проєкті немає.
const { startVisitReminders } = require('./scheduler/visitReminders');
startVisitReminders({ pool });
```

`pool` імпортується там, де решта — `require('./db')`. Якщо його в
`server.js` ще немає, додати рядок.

- [ ] **Крок 7: перевірити на живих даних**

Призначити тестовій заявці `scheduled_at` рівно за дві години й
переконатися, що вибірка її бачить:

```bash
cd profmax-server && node -e "
require('dotenv').config();
const pool=require('./db');
const {findDueVisits}=require('./scheduler/visitReminders');
findDueVisits(pool).then(r=>{console.table(r);pool.end();});
"
```
Очікується: таблиця з тією заявкою. Повернути `scheduled_at` назад.

- [ ] **Крок 8: коміт**

```bash
git add profmax-server/scheduler/visitReminders.js profmax-server/scheduler/visitReminders.test.js profmax-server/pushPayloads.js profmax-server/pushPayloads.test.js profmax-server/server.js
git commit -m "feat(worker): нагадування за дві години до виїзду"
```

---

## Задача 6: «Майстер у дорозі» в таймлайні клієнта

**Файли:**
- Змінити: `profmax-client/src/components/pages/customer/orders/OrdersPage.tsx`
- Змінити: `profmax-client/src/components/pages/customer/orders/Orders.copy.ts`

**Інтерфейси:**
- Споживає: нічого. Поле `status = 'in_progress'` уже ставить подія
  виїзду майстра.

- [ ] **Крок 1: напис у словники**

```ts
// інтерфейс
stageOnWay: string;
// uk
stageOnWay: 'Майстер у дорозі',
// en
stageOnWay: 'Specialist on the way',
```

- [ ] **Крок 2: підпис активної крапки**

Сьомої крапки не додаємо — виїзд трапляється двічі, і фіксована крапка
після «Заявки» закрилася б після заміру, а на монтажі не сказала б
нічого. Замість цього підпис міняє той етап, який ТРИВАЄ:

```tsx
{
  label: request.status === 'in_progress' ? copy.stageOnWay : copy.stageMeasure,
  done: request.kind === 'installation' || request.status === 'completed',
},
```

і так само в етапі монтажу:

```tsx
{
  label:
    order.installation_status === 'in_progress' ? copy.stageOnWay : copy.stageInstall,
  done: order.installation_status === 'completed',
},
```

- [ ] **Крок 3: перевірити типи**

```bash
cd profmax-client && npx tsc -b
```
Очікується: без виводу.

- [ ] **Крок 4: перевірити на живих даних**

Увійти майстром, натиснути «Я в дорозі» на заявці. Увійти клієнтом цієї
заявки, відкрити `/cart`:

```js
document.body.innerText.includes('Майстер у дорозі')
```
Очікується: `true`. Після «Виконано» — знову «Замір».

- [ ] **Крок 5: коміт**

```bash
git add profmax-client/src/components/pages/customer/orders/OrdersPage.tsx profmax-client/src/components/pages/customer/orders/Orders.copy.ts
git commit -m "feat(lifecycle): клієнт бачить, що майстер уже в дорозі"
```

---

## Наприкінці

- [ ] `cd profmax-client && npm run build` — збірка проходить
- [ ] `cd profmax-server && npm test` — усі тести зелені
- [ ] позначити зроблене в `docs/spec-worker-role.md`
- [ ] оновити `docs/handoff.md`: нові файли, нові рішення, нові пастки
