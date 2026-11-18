import { formatMoney } from '../../../lib/money';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import styles from './SearchBox.module.css';
import SearchIcon from '../../../assets/icons/search.svg?react';
import ClearIcon from '../../../assets/icons/clear.svg?react';
import RepeatIcon from '../../../assets/icons/return.svg?react';
import { useLanguage } from '../../../context/LanguageContext';
import { NAV_COPY } from './customerLayout.copy';
import { useSearchSuggestions } from '../../../hooks/useSearchSuggestions';
import { useDismissAnimation } from '../../../hooks/useDismissAnimation';
import { useScrollLock } from '../../../hooks/useScrollLock';
import { useVisualViewport } from '../../../hooks/useVisualViewport';
import { useRecentSearches } from '../../../hooks/useRecentSearches';
import HandymanCharacter from '../../animations/Handymancharacter';

// ============================================================
//  SearchBox — пошук товарів у шапці
//
//  Два різні інтерфейси, а не один адаптивний. На комп'ютері поле живе
//  просто в шапці: місця вистачає, і випадайка з підказками лягає під
//  нього. На телефоні шапка завузька для поля, у якому щось видно, тому
//  там лишається іконка, а сам пошук відкривається окремим вікном на
//  весь екран — так само, як розділи профілю.
//
//  Ширина визначається у JS, а не лише в CSS: різниця тут не в тому, як
//  елементи виглядають, а в тому, які з них узагалі існують. Ховати
//  вікно пошуку через display:none означало б тримати в дереві другий
//  <input> із тим самим призначенням і ловити фокус то в одному, то в
//  іншому.
// ============================================================

/** Нижче цієї ширини пошук відкривається окремим вікном. */
// До 1024px пошук відкривається з бічного меню аркушем на весь екран —
// поля в шапці там немає (див. COMPACT_QUERY у useIsMobile).
const PHONE_QUERY = '(max-width: 1024px)';

/** Як довго тримається кожен приклад запиту в порожньому полі. */
const EXAMPLE_MS = 3200;

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Ctrl на Windows і Linux, ⌘ на Mac — підпис має збігатися з клавішею. */
function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

interface Props {
  /**
   * Вигляд кнопки на телефоні. У шапці це значок-лупа, а в бічному меню
   * — рядок зі значком і підписом, як решта пунктів меню.
   */
  phoneTriggerClassName?: string;
  phoneTriggerLabel?: string;
  /** Кнопку натиснули: бічне меню цим себе закриває, щоб пошук був зверху. */
  onPhoneOpen?: () => void;
}

export default function SearchBox({ phoneTriggerClassName, phoneTriggerLabel, onPhoneOpen }: Props = {}) {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const nav = NAV_COPY[language];
  const isPhone = useMediaQuery(PHONE_QUERY);
  // Підказка, що сама змінюється, — це автооновлюваний вміст. Для тих,
  // кому рух заважає, вона просто стоїть на першому написі.
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  // Поле показує запит, за яким відкрита сторінка результатів. Інакше
  // людина бачить 253 знайдені товари над порожнім полем і не має за що
  // зачепитися, щоб уточнити пошук.
  const location = useLocation();
  const urlQuery = new URLSearchParams(location.search).get('q') ?? '';

  // Початкове значення береться з адреси ОДРАЗУ, а не доганяється потім:
  // при окремій ініціалізації порожнім рядком перше порівняння нижче вже
  // збігалося б, і поле лишалося б порожнім на завантаженій за
  // посиланням сторінці результатів.
  const [value, setValue] = useState(urlQuery);
  const [focused, setFocused] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

  // Поки вікно пошуку відкрите, каталог під ним не гортається.
  useScrollLock(phoneOpen);

  /*
   * Видима частина екрана, поки відкрита клавіатура.
   *
   * Вікно розтягнуте на весь екран через position: fixed, а fixed
   * рахується від layout-в'юпорта — того, що клавіатура НЕ зменшує.
   * Через це все, що нижче поля (персонаж, підказка, перші результати),
   * опинялося під клавіатурою: людина бачила порожній рядок вводу й не
   * здогадувалася, що там щось написано. Тому висоту беремо від
   * visualViewport — тобто від того, що справді видно.
   */
  const viewport = useVisualViewport(phoneOpen);
  /*
   * Мало місця — менший персонаж.
   *
   * З відкритою клавіатурою видимої частини лишається ледь за 300px, і
   * персонаж 260x214 виштовхував підказку вниз, за межу екрана. Поріг у
   * JS, а не медіазапитом: @media (max-height) дивиться на layout-в'юпорт,
   * а він від клавіатури не меншає — правило просто не спрацювало б.
   */
  const tightIdle = viewport ? viewport.height < 560 : false;
  const sheetStyle = viewport
    ? { height: `${Math.round(viewport.height)}px`, top: `${Math.round(viewport.offsetTop)}px`, bottom: 'auto' as const }
    : undefined;

  // Дальші зміни адреси підхоплюються під час рендеру, а не в ефекті:
  // ефект спрацював би вже після того, як старий текст намалювався.
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery);
    setValue(urlQuery);
  }

  // ── Приклади запитів у порожньому полі ──
  // Перший напис — звичайний підпис поля: людина має відразу побачити,
  // що це пошук, а вже потім — чим його годувати. Далі йдуть приклади.
  const rotation = [nav.searchPlaceholder, ...nav.searchExamples];
  const [exampleIndex, setExampleIndex] = useState(0);

  // Змінюється тільки поки поле порожнє й ніхто в ньому не стоїть:
  // напис, що стрибає під курсором, поки людина думає, що набрати, —
  // це вже не підказка, а перешкода.
  const rotating = !value && !focused && !phoneOpen && !reducedMotion;

  useEffect(() => {
    if (!rotating) return;
    const timer = setInterval(
      () => setExampleIndex((index) => index + 1),
      EXAMPLE_MS,
    );
    return () => clearInterval(timer);
  }, [rotating]);

  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const { products, total, loading, error, idle } = useSearchSuggestions(value);

  // Історія пошуку цього пристрою: показується, поки в полі порожньо.
  const recent = useRecentSearches();

  const close = useCallback(() => {
    setFocused(false);
    setPhoneOpen(false);
    inputRef.current?.blur();
  }, []);

  // Закриття теж із рухом: вікно їде назад праворуч, туди ж, звідки
  // приїхало. Доти воно зникало миттєво, і повернення до сторінки
  // читалося як збій, а не як закриття пошуку.
  const { closing, requestClose } = useDismissAnimation(close);

  const openSearch = useCallback(() => {
    if (isPhone) setPhoneOpen(true);
    else inputRef.current?.focus();
  }, [isPhone]);

  // ── Гаряча клавіша ──
  // Ctrl/⌘ + K ловиться на всій сторінці. Браузер сам нічого на неї не
  // вішає, тому перехоплення нічого не ламає.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSearch]);

  // Фокус у вікні пошуку ставимо ПІСЛЯ появи в дереві, інакше
  // фокусувати ще нічого.
  useEffect(() => {
    if (phoneOpen) inputRef.current?.focus();
  }, [phoneOpen]);

  // Клік повз поле згортає випадайку. Слухаємо саме pointerdown:
  // на click випадайка встигала б зникнути до того, як спрацює вибір
  // рядка, і клік по підказці не долітав би.
  useEffect(() => {
    if (!focused || isPhone) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setFocused(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [focused, isPhone]);

  /** Перехід до повної сторінки результатів. */
  const submit = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    // Запам'ятовуємо ДО переходу: далі компонент закривається, і
    // додавати буде вже нічому.
    recent.add(trimmed);
    navigate(`/catalog?q=${encodeURIComponent(trimmed)}`);
    close();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      // Перша Escape стирає текст, друга закриває: інакше випадкове
      // натискання на півдорозі втрачало б і набране, і саме вікно.
      if (value) setValue('');
      else close();
    }
  };

  const showSuggestions = (focused || phoneOpen) && !idle;

  const field = (
    <form
      className={styles.field}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        submit(value);
      }}
    >
      <SearchIcon className={styles.fieldIcon} aria-hidden="true" />

      <input
        ref={inputRef}
        className={styles.input}
        type="search"
        value={value}
        // Індекс росте без межі, а залишок від ділення тримає його в
        // списку: інакше перемикання мови з коротшим списком прикладів
        // лишало б поле без підказки взагалі.
        placeholder={rotation[exampleIndex % rotation.length]}
        // Підпис для читача з екрана лишається сталим: він озвучує
        // призначення поля, а не той приклад, що трапився.
        aria-label={nav.search}
        autoComplete="off"
        onChange={(event) => setValue(event.target.value)}
        onFocus={() => setFocused(true)}
        onKeyDown={onKeyDown}
      />

      {/* Хрестик стає ПОРУЧ із підказкою, а не замість неї.
          Доти вони ділили одне місце заради незмінної ширини поля — і
          ціна виявилася завеликою: підказка зникала рівно тоді, коли
          людина починала друкувати. Тобто «CTRL + K» встигала хіба
          блимнути й ніколи не потрапляла на очі в потрібну мить.
          Тепер підказка стоїть завжди, а поле трохи звужується, коли
          з'являється хрестик. */}
      {value && (
        <button
          type="button"
          className={styles.clearBtn}
          aria-label={nav.searchClear}
          title={nav.searchClear}
          onClick={() => {
            setValue('');
            inputRef.current?.focus();
          }}
        >
          <ClearIcon className={styles.clearIcon} aria-hidden="true" />
        </button>
      )}

      {/* На телефоні пошук відкривається окремим вікном, і фізичної
          клавіатури там зазвичай немає — обіцяти клавішу нема кому. */}
      {!isPhone && <kbd className={styles.hotkey}>{isMac() ? '⌘ K' : 'CTRL + K'}</kbd>}
    </form>
  );

  /*
   * Що вже шукали.
   *
   * Показуємо лише тоді, коли в полі порожньо: щойно людина почала
   * набирати, головне — свіжі підказки, а не вчорашні запити.
   * Рядок цілком натискається й повторює пошук; значок повтору
   * праворуч і каже, що станеться.
   */
  const recentList =
    recent.items.length > 0 ? (
      <div className={styles.recent}>
        <div className={styles.recentHead}>
          <span className={styles.recentTitle}>{nav.searchRecent}</span>
          <button type="button" className={styles.recentClear} onClick={recent.clear}>
            {nav.searchRecentClear}
          </button>
        </div>

        {recent.items.map((item) => (
          <div key={item} className={styles.recentRow}>
            <button
              type="button"
              className={styles.recentItem}
              onClick={() => {
                setValue(item);
                submit(item);
              }}
              title={nav.searchRepeat}
            >
              {/* Лупа, а не годинник: тонкий контур годинника на світлому тлі
                  читався як біла пляма, та й рядок тут — це не «час», а
                  колишній пошук. */}
              <SearchIcon className={styles.recentIcon} aria-hidden="true" />
              <span className={styles.recentText}>{item}</span>
              <RepeatIcon className={styles.recentRepeat} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.recentRemove}
              onClick={() => recent.remove(item)}
              aria-label={nav.searchRecentRemove}
            >
              <ClearIcon className={styles.recentRemoveIcon} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    ) : null;

  const results = (
    <div className={styles.results} role="listbox" aria-label={nav.search}>
      {loading && <p className={styles.status}>…</p>}

      {!loading && error && <p className={styles.status}>{nav.searchFailed}</p>}

      {!loading && !error && products.length === 0 && (
        <p className={styles.status}>{nav.searchEmpty}</p>
      )}

      {!loading && !error && products.map((product, rowIndex) => (
        <button
          /* Ключ разом із запитом: інакше при наборі React лишає ті самі
             елементи на місці, анімація не починається заново — і поява
             видно рівно один раз, на першій же відповіді. */
          key={`${value}-${product.id}`}
          type="button"
          role="option"
          aria-selected="false"
          className={styles.result}
          /* Рядки з’являються один за одним, а не всі разом: так видно,
             що список щойно приїхав саме під те, що набрано. */
          style={{ animationDelay: `${rowIndex * 55}ms` }}
          // Клік веде в каталог із назвою цього товару: сторінки окремого
          // товару в маршрутах ще немає, а картка каталогу вже згортає всі
          // його варіанти в одну позицію.
          onClick={() => submit(product.name)}
        >
          {product.imageUrl ? (
            <img className={styles.resultPhoto} src={product.imageUrl} alt="" loading="lazy" />
          ) : (
            <span className={styles.resultPhoto} aria-hidden="true" />
          )}
          {/* Назва набирається по літері. Кожен символ — власний span зі
              своєю затримкою; читач екрана бачить цілий рядок в
              aria-label, бо розсипаний на символи текст він озвучував би
              по буквах. */}
          <span className={styles.resultName} aria-label={product.name}>
            {Array.from(product.name).map((char, charIndex) => (
              <span
                key={charIndex}
                aria-hidden="true"
                className={styles.resultLetter}
                style={{ animationDelay: `${rowIndex * 70 + charIndex * 22}ms` }}
              >
                {char}
              </span>
            ))}
          </span>
          <span className={styles.resultPrice}>{formatMoney(product.price, product.currency)}</span>
        </button>
      ))}

      {!loading && !error && total > products.length && (
        <button type="button" className={styles.showAll} onClick={() => submit(value)}>
          {nav.searchShowAll} ({total})
        </button>
      )}
    </div>
  );

  // ── Телефон: іконка в шапці, пошук окремим вікном ──
  if (isPhone) {
    return (
      <>
        <button
          type="button"
          className={phoneTriggerClassName ?? styles.phoneTrigger}
          aria-label={phoneTriggerLabel ? undefined : nav.search}
          onClick={() => {
            setPhoneOpen(true);
            onPhoneOpen?.();
          }}
        >
          <SearchIcon className={styles.phoneTriggerIcon} />
          {phoneTriggerLabel && <span>{phoneTriggerLabel}</span>}
        </button>

        {phoneOpen &&
          /*
           * У BODY, а не всередині шапки.
           *
           * Вікно розтягується на весь екран через position: fixed із
           * inset: 0 — але «весь екран» для fixed рахується від
           * найближчого предка з transform, filter або backdrop-filter.
           * Відколи шапка стала скляною (backdrop-filter), таким предком
           * зробилася саме вона: вікно пошуку мало висоту шапки — 56px, —
           * і крізь нього було видно сторінку під ним. Портал виносить
           * його з-під шапки, і fixed знову означає екран.
           */
          createPortal(
          <div
            className={`${styles.sheet} ${closing ? styles.closing : ''}`}
            style={sheetStyle}
            role="dialog"
            aria-modal="true"
            aria-label={nav.searchTitle}
          >
            <div className={styles.sheetHead}>
              {field}
              <button type="button" className={styles.sheetClose} onClick={requestClose}>
                {nav.searchClose}
              </button>
            </div>
            {showSuggestions ? results : recentList ?? (
              // Порожній екран на весь телефон — це нічия земля: людина
              // відкрила пошук і не бачить ані підказки, ані ознаки, що
              // все працює. Персонаж займає її й пояснює, чого чекати.
              <div className={styles.sheetIdle}>
                <HandymanCharacter
                  width={tightIdle ? 168 : 260}
                  height={tightIdle ? 138 : 214}
                />
                <p className={styles.sheetIdleText}>{nav.searchIdle}</p>
              </div>
            )}
          </div>,
          document.body,
        )}
      </>
    );
  }

  // ── Комп'ютер: поле просто в шапці ──
  return (
    <div className={styles.root} ref={rootRef}>
      {field}
      {showSuggestions && <div className={styles.dropdown}>{results}</div>}
      {!showSuggestions && focused && recentList && (
        <div className={styles.dropdown}>{recentList}</div>
      )}
    </div>
  );
}
