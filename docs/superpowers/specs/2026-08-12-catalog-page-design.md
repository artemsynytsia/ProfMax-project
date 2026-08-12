# Сторінка «Каталог» — дизайн

Дата: 2026-08-12
Статус: затверджено, готове до планування реалізації

## Мета

Дати покупцю сторінку, на якій він обирає товар: категорія → підкатегорія →
сортування → сітка карток. Плюс випадайка категорій у шапці на десктопі.

Ця ітерація свідомо працює на мок-даних. Реальний конвеєр наповнення бази
(прайси дилерів, сайти постачальників) — окремий підпроєкт зі своїм спеком.
Контракт даних тут визначений так, щоб перехід на реальну базу не змінював
жодного компонента інтерфейсу.

## Що вже є в проєкті

- `profmax-server/routes/products.js` — `GET /categories`, `POST /search`
  (фільтри, сортування, пагінація), `GET /:id`, `GET /:id/similar`
- Схема PostgreSQL: `category`, `product`, `product_characteristic`,
  причому `product_characteristic.extra` — JSONB
- `profmax-client/src/type/product.ts` — тип `Product` з `ProductSpec[]`
- `profmax-client/src/components/product/ProductCard.tsx` — картка, візуально
  вже близька до потрібної
- `LanguageContext` з `useTranslated` для перекладу контенту з БД

## Розділ 1. Маршрути й джерело істини

Стан каталогу живе в URL, не в React-стейті.

```
/catalog                              усі товари
/catalog/:category                    категорія
/catalog/:category/:subcategory       підкатегорія
?sort=popular|price_asc|price_desc|new
```

Категорія і підкатегорія — сегменти шляху, сортування — query-параметр.
Компоненти читають `useParams()` / `useSearchParams()` і не дублюють цей стан
у себе. Наслідки: працює кнопка «назад», посилання можна надіслати клієнту,
менеджер може дати пряме посилання на підкатегорію.

Невідомий сегмент категорії або підкатегорії → редірект на `/catalog`.

## Розділ 2. Таксономія

Живе в одному файлі `catalog.taxonomy.ts`. Слаги стабільні (їх видно в URL),
підписи беруться зі словника перекладів.

| Слаг категорії | Підкатегорії (слаги) |
|---|---|
| `doors` — Двері | `interior` Міжкімнатні · `entrance` Вхідні · `balcony` Балконні · `sliding` Розсувні · `hidden` Прихованого монтажу |
| `windows` — Вікна | `pvc` Металопластикові · `aluminium` Алюмінієві · `wood` Дерев'яні · `panoramic` Панорамні · `roof` Мансардні |
| `shutters` — Ролети | `protective` Захисні · `day-night` «День-ніч» · `roller` Рулонні штори · `blinds` Жалюзі |
| `nets` — Сітки | `frame` Рамкові · `sliding` Розсувні · `roller` Ролетні · `pet` «Антикіт» |
| `handles` — Ручки | `door` Дверні · `window` Віконні · `locks` Замки та циліндри · `hinges` Петлі |

На вихідному рисунку категорія підписана «Рулети» — це описка, правильно
«Ролети».

Слаги підкатегорій унікальні лише в межах своєї категорії: `sliding` є і в
дверях, і в сітках, `roller` — і в ролетах, і в сітках. Колізії немає, бо в
URL підкатегорія завжди йде після категорії, а в коді пошук підкатегорії
завжди починається з категорії.

Зв'язок з бекендом двонапрямний і має бути узгодженим:

- **запит** — слаг категорії (`doors`) → числовий `category_id` через мапу
  `CATEGORY_DB_ID` у тому ж файлі; поки бекенд не наповнений, мапа може бути
  неповною, і тоді запит просто не передає `category_id`
- **відповідь** — `category_type` з БД → слаг категорії, який лягає в
  `Product.categoryId`

Отже значення `category.type` у базі мають збігатися зі слагами цієї таблиці.
Коли база наповнюватиметься, це вимога до сідера, а не до клієнта.

## Розділ 3. Навігація — один компонент, два місця

Верхній ряд категорій на сторінці і вміст випадайки в шапці — це **один**
компонент `CategoryTabs` з пропом `variant: 'page' | 'menu'`. Варіант впливає
лише на відступи й тінь; логіка й розмітка спільні.

### CatalogMenu (шапка, десктоп)

- Рендериться лише на `min-width: 641px`. На мобільному кнопка «Каталог» —
  звичайне посилання на `/catalog`.
- Відкривається по `mouseenter` на обгортці «кнопка + панель», закривається по
  `mouseleave` з тієї ж обгортки із затримкою ~150 мс. Затримка потрібна, щоб
  меню не гасло, поки курсор їде від кнопки до панелі.
- Доступність: `aria-haspopup="true"`, `aria-expanded`, відкриття по кліку та
  `Enter`, закриття по `Escape`, панель — `role="menu"`. Клавіатурний
  користувач не залежить від наведення.
- Закривається при зміні маршруту.
- Вигляд: біла панель, `border-radius: 20px`,
  `box-shadow: 0 10px 28px rgba(26, 18, 8, 0.16)` — та сама тінь, що вже
  використана в попапі характеристик картки.

### Ряди на сторінці

1. `CategoryTabs variant="page"` — 5 категорій з іконками
2. `SubcategoryTabs` — підкатегорії активної категорії; на `/catalog` без
   категорії ряд не рендериться
3. `SortSelect` — «За популярністю» / «Спочатку дешевші» / «Спочатку дорожчі» /
   «Новинки»

### Іконки

У `src/assets/icons` іконок категорій немає. Треба намалювати 5 нових SVG
(двері, вікно, ролета, сітка, ручка) у тонкому лінійному стилі наявних
`cart.svg` / `chat.svg`, колір `#3B4A3F`, розмір 24×24, імпорт через
`?react`, як усюди в проєкті.

## Розділ 4. Картка товару

`ProductCard` змінюється один раз для всього застосунку — окремої картки
каталогу не буде.

Зміни:

- ціна переїжджає з попапа на лицьову сторону картки, великим шрифтом
  (`Playfair Display`, як назва), одразу під назвою
- підпис кнопки розгортки: «Характеристики та ціна» → «Всі характеристики»
- у попапі лишаються тільки характеристики
- ширина стає плинною: `width: 100%`, `min-width: 0`. Фіксовану ширину для
  горизонтального ряду на головній задає `Productstopsection` через свій
  контейнер, а не сама картка
- прибрати помилку `width: 6px` (ProductCard.module.css, рядок 12) та мертвий
  `<style>`-блок у `ProductCard.tsx` (рядки 8–11), який нічого не робить
- локальні дублікати типів `Product` / `ProductSpec` / `ProductBadge` у
  `ProductCard.tsx` замінити на імпорт із `src/type/product.ts` — зараз є два
  визначення одного типу

Головна сторінка від цього виграє: ціна стає видимою без кліку.

## Розділ 5. Сітка

```css
grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
gap: 24px;
```

3 колонки на широкому екрані, 2 на планшеті, 1 на телефоні. Фіксованої
кількості колонок немає.

## Розділ 6. Шар даних

Три файли з чіткими межами.

### `src/lib/catalog.api.ts`

`searchProducts(params) → { products: Product[], total: number }`.
Викликає `POST /api/products/search` і перекладає рядок БД у клієнтський
`Product`:

| поле БД | у `Product` |
|---|---|
| `id`, `name`, `image_url` | `id`, `name`, `imageUrl` |
| `sale_price` | `price` |
| `category_type` | `categoryId` |
| `height_mm` | spec «Висота» → «2050 мм» |
| `width_mm` | spec «Ширина» → «860 мм» |
| `material`, `color`, `fittings` | specs «Матеріал», «Колір», «Фурнітура» |
| `extra` (JSONB) | по одному spec на кожен ключ, підпис = ключ як є |

Це і є відповідь на проблему «характеристики в дилерів дуже різні»: відомі
колонки отримують людські українські підписи, а все нестандартне з `extra`
виводиться як пари «ключ → значення». `ProductSpec` — просто пара рядків, тож
картка переживе будь-який набір полів. Схема БД для цього вже правильна,
міняти її не треба.

`inStock` і `badge` бекенд зараз не повертає. До появи цих колонок мапер
ставить `inStock: true` і не ставить бейдж.

### `src/lib/catalog.fixtures.ts`

Близько 12 мок-товарів, розподілених по всіх 5 категоріях, у форматі
`Product`. Це те, на чому працює інтерфейс до наповнення бази.

### Перемикач джерела

Змінна оточення `VITE_CATALOG_SOURCE` зі значеннями `mock` або `api`.
Поточне значення — `mock`. Тихого фолбеку немає навмисно: якщо стоїть `api` і
бекенд недоступний, сторінка показує помилку, а не вдає, що все гаразд на
мок-даних.

### `src/hooks/useCatalogSearch.ts`

Повертає `{ products, total, loading, error, loadMore, retry }`. Скасовує
застарілі запити через `AbortController` — коли користувач швидко клацає
категорії, має виграти останній клік, а не та відповідь, що прийшла пізніше.

### Супутній фікс бекенду

`profmax-server/routes/products.js`, рядок 95: `p.name,0` — описка, через яку
`POST /search` не виконується взагалі. Без неї режим `api` не запрацює ніколи.

## Розділ 7. Стани сторінки

- **Завантаження** — 6 карток-скелетонів. Додати `ProductGridSkeleton` у
  наявний `src/components/shared/Skeletons.tsx`, використати
  `AppSkeletonTheme`, щоб кольори збігалися з рештою застосунку.
- **Порожньо** — «У цій категорії поки немає товарів» + кнопка «Показати всі»
  (веде на `/catalog`).
- **Помилка** — текст + кнопка «Спробувати ще раз», без технічних деталей.
- **Пагінація** — кнопка «Показати ще», по 12 товарів за раз. Уже завантажені
  товари при цьому лишаються на місці.

## Розділ 8. i18n, теми, мобільний

- **i18n** — `Catalog.copy.ts` зі словниками `uk` / `en` за зразком
  `Home.copy.ts`: назви категорій і підкатегорій, підписи сортувань, тексти
  станів. Назви товарів з БД і далі йдуть через `useTranslated`, як уже
  зроблено в картці.
- **Темна тема** — патерн `:global(:root[data-theme='dark'])`, як по всьому
  проєкту.
- **Мобільний (`max-width: 640px`)** — випадайки немає; ряди категорій і
  підкатегорій прокручуються горизонтально як чіпи; сітка в одну колонку;
  мобільні стилі картки вже є в `ProductCard.module.css`.

## Розділ 9. Файли

Нові:

```
src/components/pages/customer/catalog/CatalogPage.tsx
src/components/pages/customer/catalog/CatalogPage.module.css
src/components/pages/customer/catalog/Catalog.copy.ts
src/components/pages/customer/catalog/catalog.taxonomy.ts
src/components/pages/customer/catalog/CategoryTabs.tsx
src/components/pages/customer/catalog/CategoryTabs.module.css
src/components/pages/customer/catalog/SubcategoryTabs.tsx
src/components/pages/customer/catalog/SubcategoryTabs.module.css
src/components/pages/customer/catalog/SortSelect.tsx
src/components/pages/customer/catalog/SortSelect.module.css
src/components/pages/customer/catalog/ProductGrid.tsx
src/components/pages/customer/catalog/ProductGrid.module.css
src/components/layouts/customer/CatalogMenu.tsx
src/components/layouts/customer/CatalogMenu.module.css
src/lib/catalog.api.ts
src/lib/catalog.fixtures.ts
src/hooks/useCatalogSearch.ts
src/assets/icons/cat-doors.svg
src/assets/icons/cat-windows.svg
src/assets/icons/cat-shutters.svg
src/assets/icons/cat-nets.svg
src/assets/icons/cat-handles.svg
```

Змінюються:

```
src/components/routes/AppRoutes.tsx              маршрут каталогу
src/components/layouts/customer/customerLayout.tsx   кнопка «Каталог» → CatalogMenu
src/components/layouts/customer/customerLayout.module.css
src/components/product/ProductCard.tsx           ціна на лице, спільні типи
src/components/product/ProductCard.module.css    плинна ширина, стилі ціни
src/components/product/Productstopsection.module.css  фіксована ширина ряду
src/components/shared/Skeletons.tsx              ProductGridSkeleton
profmax-server/routes/products.js                фікс p.name,0
```

## Розділ 10. Чого свідомо не робимо

Сторінка окремого товару, фільтри за розміром/матеріалом/ціною, підключення
поля пошуку в шапці, скрапер сайтів постачальників, збереження кошика на
сервері. Кожне з цього — окрема задача зі своїм спеком.

## Критерії готовності

1. `/catalog`, `/catalog/doors`, `/catalog/doors/interior` відкриваються й
   показують відповідний зріз мок-даних
2. Сортування змінює порядок і відображається в URL
3. Наведення на «Каталог» у шапці на десктопі відкриває панель з 5 категоріями;
   `Escape` закриває; на мобільному панелі немає, кнопка веде на `/catalog`
4. Картка показує ціну на лицьовій стороні, підпис «Всі характеристики»,
   попап відкривається й позиціюється правильно в сітці
5. Сітка перебудовується 3 → 2 → 1 колонку при звуженні вікна
6. Темна тема не має неоформлених елементів
7. `npm run build` проходить без помилок TypeScript
