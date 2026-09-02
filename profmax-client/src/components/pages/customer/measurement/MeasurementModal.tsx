import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './MeasurementModal.module.css';
import { MEASUREMENT_COPY } from './Measurement.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useSearchSuggestions } from '../../../../hooks/useSearchSuggestions';
import { useCart } from '../../../../context/CartContext';
import { useChatSocket } from '../../../../context/ChatSocketContext';
import { useTheme } from '../../../../hooks/useTheme';
import { useIsMobile } from '../../../../hooks/useIsMobile';
import { useVisualViewport } from '../../../../hooks/useVisualViewport';
import { ErrorBoundary } from '../../../shared/ErrorBoundary';
import { OrderMap } from '../../../map-google-api/mapSection';
import MarkerIcon from '../../../../assets/icons/mapMarker.svg?react';

/** Ті самі ключі, що в решти карт застосунку. */
const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const MAPS_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '';
import { apiFetch } from '../../../../lib/api';
import { notifyAuthChanged, useUser } from '../../../../hooks/useUser';
import { markOrderPlaced } from '../../../shared/PushPrompt';
import type { Product } from '../../../../type/product';
import SearchIcon from '../../../../assets/icons/search.svg?react';
// cancel.svg, а не clear.svg. У clear.svg хрестик намальований від 8 до
// 16 у полі 24 — тобто займає третину коробки, і на 20px від нього
// лишається видимих ~7px. Саме тому кнопка закриття читалася як дрібний
// значок збоку, а не як дія. У cancel.svg хрестик іде від 2.5 до 14.5 у
// полі 17, тобто на 70% коробки — той самий розмір дає вдвічі більший
// знак. Ним же закриваються вікна профілю, отже й вигляд спільний.
import CancelIcon from '../../../../assets/icons/cancel.svg?react';
// Рулетка — про ЗАМІР, тобто про те, чим є сама заявка; стоїть у
// заголовку вікна. Олівець лишається за полями, які людина заповнює
// руками. Різні значки за різні речі: коли обидва однакові, вони
// перестають щось означати й читаються як прикраса.
import MeasurementIcon from '../../../../assets/icons/measurment.svg?react';
import EditIcon from '../../../../assets/icons/edit.svg?react';
import ApprovedIcon from '../../../../assets/icons/approved.svg?react';

// ============================================================
//  MeasurementModal — заявка на замір у чотири кроки
//
//  Кроки, а не одна довга форма: людина натискає «Заявка на замір» із
//  головної, ще нічого про нас не знаючи, і сім полів одразу читаються
//  як анкета. Чотири коротких питання поспіль на це не схожі.
//
//  Порядок питань не випадковий. Спершу телефон — це єдине, без чого
//  заявка не має сенсу взагалі. Потім адреса. Товар третій і
//  НЕОБОВʼЯЗКОВИЙ: менеджер однаково прив'язує позиції зі свого боку,
//  тому змушувати клієнта обирати двері до розмови із замірником —
//  означає втрачати заявки посеред форми.
//
//  Останній крок — розміри, і він міняє СУТЬ заявки, а не доповнює її.
//  Хто знає розміри, тому замір уже не потрібен: сервер створює запис у
//  installation_request замість measurement_request, і заявка з'являється
//  в іншому списку панелі менеджера. Тому крок і стоїть у кінці — до
//  нього людина вже назвалася й лишила адресу, тож навіть «Пропустити»
//  дає повноцінну заявку.
//
//  Введене НЕ втрачається при русі назад: усі поля живуть у стані
//  вікна, а не кроку.
// ============================================================

const TOTAL_STEPS = 4;

/** Мінімум цифр у номері: без коду країни це вже 9. */
const PHONE_MIN_DIGITS = 9;

/* Меж сторони тут більше немає: форма не збирає розмір числами, а
   вільний текст перевіряти нема за чим. Самі межі лишаються на сервері
   (routes/openingSize.js) — туди ще ходять інші джерела заявок. */

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Chosen {
  product: Product;
  quantity: number;
}

export default function MeasurementModal({ open, onClose }: Props) {
  const { reportRequestFlow } = useChatSocket();
  // Хто це. Потрібен, щоб не питати вдруге те, що вже є в сесії.
  const { user } = useUser();
  const theme = useTheme();
  const { language } = useLanguage();
  const copy = MEASUREMENT_COPY[language];
  const { items: cart, clear: clearCart, markOrderPlaced: markOrdersNews } = useCart();

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  // Карта на кроці адреси — за запитом, а не завжди: див. коментар
  // біля кнопки.
  const [mapOpen, setMapOpen] = useState(false);
  const [chosen, setChosen] = useState<Chosen[]>([]);
  // Розміри клієнта — одне вільне поле, як у майстра й менеджера.
  // Пари «ширина / висота» тут більше немає: у кожного виробу свої
  // характеристики, і два числа їх не описують.
  const [extra, setExtra] = useState('');

  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  // Куди пішла заявка — у заміри чи в монтаж. Потрібно лише для тексту
  // підтвердження: обіцяти замірника тому, хто розміри вже назвав, —
  // означає з першого ж екрана суперечити самому собі.


  const cardRef = useRef<HTMLDivElement>(null);

  // ── Закривання аркуша свайпом униз (тільки телефон) ──
  //
  // Жест починається З ШАПКИ, а не з будь-якого місця аркуша: усередині
  // прокручується вміст, і тягнути за нього означало б щоразу вибирати
  // між «гортаю форму» і «закриваю вікно». Смужка-ручка над заголовком
  // саме про це й натякає.
  //
  // dragY тримаємо в стані, бо його малює transform самої картки;
  // dragFrom — у ref, бо він потрібен обробникам, а перемальовувати
  // через нього нічого.
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragFrom = useRef<number | null>(null);
  // Той самий зсув у ref: обробники на window створюються один раз, і
  // читати з них стан через замикання означало б читати застаріле.
  const dragYRef = useRef(0);
  const isMobile = useIsMobile();

  // Видима частина екрана. Потрібна лише на телефоні й лише поки аркуш
  // відкритий: без клавіатури обидва в'юпорти збігаються, і поправка
  // нічого не змінює.
  const viewport = useVisualViewport(open && isMobile);

  /**
   * Скільки знизу забрала клавіатура.
   *
   * innerHeight — це layout-в'юпорт, тобто весь екран; visualViewport —
   * те, що лишилося видимим. Різниця між ними (за вирахуванням зсуву
   * згори) і є висотою клавіатури разом із її панеллю автозаповнення.
   *
   * Коли клавіатури немає, різниця нульова, і жодної поправки не
   * застосовується — на комп'ютері ця гілка не працює взагалі.
   */
  const keyboardInset = viewport
    ? Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
    : 0;

  const applyDrag = useCallback((value: number) => {
    dragYRef.current = value;
    setDragY(value);
  }, []);

  // Рух і відпускання слухаємо на WINDOW, а не на самій шапці.
  //
  // Палець легко з'їжджає з вузької смуги заголовка, а на телефоні ще й
  // виходить за межу екрана. Якщо слухати тільки шапку, аркуш у такому
  // разі лишається висіти зсунутим: відпускання до нього просто не
  // доходить. Той самий прийом, що в hooks/useLongPress.
  useEffect(() => {
    if (!dragging) return;

    /** Скільки треба протягнути, щоб аркуш закрився. */
    const CLOSE_AT = 110;

    const controller = new AbortController();
    const { signal } = controller;

    const onMove = (event: PointerEvent) => {
      if (dragFrom.current === null) return;
      // Тільки вниз: угору аркуш і так упирається у свою межу, а
      // від'ємний зсув відкривав би смугу під ним.
      applyDrag(Math.max(0, event.clientY - dragFrom.current));
    };

    const finish = () => {
      dragFrom.current = null;
      setDragging(false);
      if (dragYRef.current > CLOSE_AT) onClose();
      else applyDrag(0);
    };

    window.addEventListener('pointermove', onMove, { signal });
    window.addEventListener('pointerup', finish, { signal });
    window.addEventListener('pointercancel', finish, { signal });

    return () => controller.abort();
  }, [dragging, applyDrag, onClose]);
  // Перше поле кроку буває і <input>, і <textarea> — на кроці розмірів
  // тепер стоїть друге. Обидва вміють focus(), а спільного типу, який
  // приймають обидва ref-и, у React немає, тож об'єднання.
  const firstFieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  const suggestions = useSearchSuggestions(query);

  // Кожне відкриття починається з чистого аркуша: заявка, що памʼятає
  // недописане з минулого разу, найчастіше памʼятає чужі дані —
  // телефоном у салоні користуються різні люди.
  //
  // У залежностях ТІЛЬКИ open, і це принципово.
  //
  // Тут стояло [open, user] — щоб підхопити сесію, яка приїжджає
  // окремо від рендера. Через це заявка й «поверталася на початок»
  // одразу після відправлення: submit викликає notifyAuthChanged()
  // (гість щойно отримав куку й став клієнтом), useUser перепитує
  // сервер і віддає НОВИЙ обʼєкт user — ефект спрацьовує вдруге, уже
  // при відкритому вікні, і зносить setDone(true) разом із заповненою
  // формою. Заявка при цьому створювалася справді, тому й виглядало
  // так, ніби нічого не сталося.
  //
  // Дані сесії підставляє окремий ефект нижче.
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setName('');
    setPhone('');
    setAddress('');
    setMapOpen(false);
    // Крок «Що вас цікавить?» відкривається вже заповненим тим, що
    // покупець набрав у каталозі. Доти кошик і заявка не знали один
    // про одного: людина відкладала товари, а у вікні заявки їх не
    // було, і доводилося шукати ті самі позиції вдруге.
    setChosen(cart.map((item) => ({ product: item.product, quantity: item.quantity })));
    setExtra('');
    setQuery('');
    setError(null);
    setSending(false);
    setDone(false);
    // Аркуш відкривається з нульового зсуву: якщо минулого разу його
    // потягнули й відпустили, не довівши до закриття, зсув лишився б у
    // стані й новий аркуш виїхав би вже зміщеним.
    applyDrag(0);
    setDragging(false);
  }, [open, applyDrag]);

  // Того, хто вже увійшов, не питаємо про те, що ми й так знаємо: імʼя
  // й телефон лежать у сесії з моменту входу.
  //
  // Заповнюємо лише ПОРОЖНЄ поле — тому функціональна форма setState.
  // Інакше сесія, що приїхала за секунду після відкриття, затирала б
  // уже набране; а якщо людина стерла підставлене хрестиком, це її
  // рішення, і повертати текст назад не можна.
  //
  // `done` у переліку — запобіжник проти того самого повторного
  // спрацювання після відправлення: на екрані підтвердження чіпати
  // поля вже нема сенсу.
  useEffect(() => {
    if (!open || done) return;
    if (user?.name) setName((current) => current || user.name);
    if (user?.phone) setPhone((current) => current || user.phone || '');
  }, [open, done, user]);

  // Фокус на перше поле кроку — щоб можна було одразу друкувати.
  useEffect(() => {
    if (open && !done) firstFieldRef.current?.focus();
  }, [open, step, done]);

  // Сторінка під вікном не має прокручуватись: інакше на телефоні
  // палець гортає каталог замість форми.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Поки вікно відкрите, менеджер бачить цю людину як «оформлює
  // заявку» — четверта крапка його статистики. З адреси сторінки цього
  // не видно: вікно модальне, і маршрут при ньому лишається тим самим.
  useEffect(() => {
    if (!open) return;
    reportRequestFlow(true);
    return () => reportRequestFlow(false);
  }, [open, reportRequestFlow]);

  if (!open) return null;

  const digits = phone.replace(/\D/g, '');


  // Крок вважається заповненим, щойно в полі щось є: саме це міняє
  // підпис кнопки з «Пропустити» на «Надіслати заявку». Інакше кнопка
  // мовчки лишалася б «Пропустити» над заповненим полем, і натиснути
  // її означало б викинути введене.
  const sizeTouched = extra.trim() !== '';

  /** Чого бракує на поточному кроці; null — можна йти далі. */
  const problem = (): string | null => {
    if (step === 1) {
      if (!name.trim()) return copy.nameRequired;
      if (!digits) return copy.phoneRequired;
      if (digits.length < PHONE_MIN_DIGITS) return copy.phoneInvalid;
    }
    if (step === 2 && !address.trim()) return copy.addressRequired;
    // Крок розмірів перевіряти більше нема чого: там одне вільне поле,
    // і будь-який текст у ньому правильний.
    return null;
  };

  const submit = async () => {
    setSending(true);
    setError(null);


    try {
      await apiFetch('/api/orders/measurement', {
        method: 'POST',
        body: JSON.stringify({
          first_name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          // Ціни не шлемо: сервер бере їх із бази за id.
          items: chosen.map((item) => ({
            product_id: item.product.id,
            quantity: item.quantity,
          })),
          // width_mm / height_mm більше не надсилаються: пари полів у
          // формі немає. Сервер від цього не ламається — normalizeSize
          // на порожньому тілі повертає null, тобто «розмірів не
          // називали», і заявка йде в ЗАМІР. Наслідок навмисний:
          // маршрут «клієнт сам назвав розміри → одразу монтаж» тепер
          // проходить через менеджера, а не через форму.
          extra_notes: extra.trim() || undefined,
        }),
      });
      // Гість щойно отримав куку від сервера — без цього виклику
      // застосунок і далі вважав би його неавторизованим, а банер
      // сповіщень показується лише тим, кого впізнано.
      notifyAuthChanged();

      // Дозвіл на сповіщення просимо саме тут, а не при вході на сайт:
      // до заявки повідомляти людину не було про що. Функція існувала
      // від початку, але її ніхто не викликав, тому банер клієнту не
      // з'являвся жодного разу.
      markOrderPlaced();

      // Кошик спорожнів не тому, що ми його викинули: він щойно
      // ПЕРЕТВОРИВСЯ на замовлення. Лишити його означало б, що ті
      // самі товари поїдуть у наступну заявку вдруге.
      clearCart();

      // Кошик спорожнів — а привід зайти в «Замовлення» щойно
      // з’явився. Без цього рядка позначка з навігації зникала рівно
      // тоді, коли ставала потрібною.
      markOrdersNews();

      setDone(true);
    } catch {
      setError(copy.failed);
    } finally {
      setSending(false);
    }
  };

  const goNext = () => {
    const missing = problem();
    if (missing) { setError(missing); return; }
    setError(null);
    if (step < TOTAL_STEPS) setStep(step + 1);
    else void submit();
  };

  const goBack = () => {
    setError(null);
    if (step > 1) setStep(step - 1);
    else onClose();
  };

  const addProduct = (product: Product) => {
    setChosen((prev) => (
      prev.some((item) => item.product.id === product.id)
        ? prev
        : [...prev, { product, quantity: 1 }]
    ));
    setQuery('');
  };

  return (
    <div
      className={styles.overlay}
      // Шар лишається на весь екран, а клавіатура забирає собі поле
      // ЗНИЗУ — і аркуш підіймається разом із ним.
      //
      // Перша спроба була інакшою: шар підганявся під видиму частину
      // (top + height із visualViewport). Це й дало картинку, на яку
      // ви скаржилися — між низом аркуша й клавіатурою відкривалася
      // смуга, крізь яку видно сторінку, бо підложка закінчувалася там
      // само, де аркуш.
      //
      // Тепер підложка накриває екран цілком, як і має, а клавіатура
      // впливає лише на те, де стоїть сам аркуш. Заразом padding
      // стискає й max-height картки: він рахується у відсотках від
      // вмісту шару, а не від екрана.
      style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
      // Клік по підложці закриває, клік усередині картки — ні.
      onMouseDown={(event) => { if (!cardRef.current?.contains(event.target as Node)) onClose(); }}
    >
      <div
        className={styles.card}
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        style={
          dragY
            ? // Поки палець тягне — рухаємо аркуш за ним і вимикаємо
              // перехід, інакше він відставав би від пальця на свою
              // тривалість. Повернення на місце анімує CSS.
              { transform: `translateY(${dragY}px)`, transition: 'none' }
            : undefined
        }
      >
        <header
          className={styles.head}
          onPointerDown={(event) => {
            // Тільки телефон і тільки основна кнопка: на комп'ютері
            // аркуша немає, а тягнути вікно посеред екрана нікуди.
            if (!isMobile || event.button !== 0) return;
            dragFrom.current = event.clientY;
            setDragging(true);
          }}
        >
          <div>
            <h2 className={styles.title}>
              <MeasurementIcon className={styles.titleIcon} aria-hidden="true" />
              {copy.title}
            </h2>
            {!done && <p className={styles.step}>{copy.step(step, TOTAL_STEPS)}</p>}
          </div>
          <button type="button" className={styles.close} aria-label={copy.close} onClick={onClose}>
            <CancelIcon className={styles.closeIcon} />
          </button>
        </header>

        {done ? (
          <div className={`${styles.body} ${styles.done}`}>
            {/* Значок, а не самий текст: підтвердження — єдиний екран,
                де людині нічого не треба робити, і зелена галочка
                читається швидше за речення. */}
            <ApprovedIcon className={styles.doneIcon} aria-hidden="true" />
            <h3 className={styles.question}>{copy.doneTitle}</h3>
            <p className={styles.hint}>
              {/* Гілки «це монтаж» тут більше немає: форма не збирає
                  розмір числами, тож сервер заводить саме замір, і
                  вибір між двома текстами був би вибором із одного. */}
              {copy.doneText}
            </p>
          </div>
        ) : (
          <>
            {/* Смужка показує, скільки лишилося: три кроки поспіль без
                неї читаються як форма без кінця. */}
            <div className={styles.progress} aria-hidden="true">
              <span className={styles.progressFill} style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
            </div>

            <div className={styles.body}>
              {step === 1 && (
                <>
                  <h3 className={styles.question}>{copy.contactTitle}</h3>
                  <p className={styles.hint}>{copy.contactHint}</p>

                  {/* Олівець біля підпису поля — сірий і дрібний
                      навмисно: він каже «сюди пишете ви», а не бореться
                      за увагу з самим підписом. Той самий значок і той
                      самий клас, що в полі розмірів на кроці 4. */}
                  <label className={styles.field}>
                    <span className={styles.label}>
                      <EditIcon className={styles.labelIcon} aria-hidden="true" />
                      {copy.nameLabel}
                    </span>
                    {/* Хрестик з'являється лише в непорожньому полі:
                        у порожньому він нічого не робить, а місце й
                        увагу забирає. Стерти ім'я цілком інакше
                        доводиться утриманням Backspace. */}
                    <span className={styles.fieldControl}>
                      <input
                        ref={firstFieldRef}
                        className={`${styles.input} ${name ? styles.inputClearable : ''}`}
                        value={name}
                        placeholder={copy.namePlaceholder}
                        autoComplete="given-name"
                        onChange={(e) => setName(e.target.value)}
                      />
                      {name && (
                        <button
                          type="button"
                          className={styles.clear}
                          onClick={() => setName('')}
                          aria-label={copy.clearField}
                        >
                          <CancelIcon className={styles.clearIcon} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </label>

                  <label className={styles.field}>
                    <span className={styles.label}>
                      <EditIcon className={styles.labelIcon} aria-hidden="true" />
                      {copy.phoneLabel}
                    </span>
                    <span className={styles.fieldControl}>
                      <input
                        className={`${styles.input} ${phone ? styles.inputClearable : ''}`}
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        placeholder={copy.phonePlaceholder}
                        autoComplete="tel"
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      {phone && (
                        <button
                          type="button"
                          className={styles.clear}
                          onClick={() => setPhone('')}
                          aria-label={copy.clearField}
                        >
                          <CancelIcon className={styles.clearIcon} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </label>
                </>
              )}

              {step === 2 && (
                <>
                  <h3 className={styles.question}>{copy.addressTitle}</h3>
                  <p className={styles.hint}>{copy.addressHint}</p>

                  <label className={styles.field}>
                    <span className={styles.label}>
                      <EditIcon className={styles.labelIcon} aria-hidden="true" />
                      {copy.addressLabel}
                    </span>
                    {/* Карта відкривається значком У САМОМУ полі, а не
                        окремою кнопкою під ним. Кнопка під полем читалася
                        як наступний крок форми, хоч насправді це другий
                        спосіб заповнити те саме поле — і стояти він має
                        там, де поле.

                        Поле від цього не міняється: у нього так само
                        можна друкувати, значки лежать поверх правого
                        краю, а місце під них дає padding. */}
                    <span className={styles.fieldControl}>
                      <input
                        ref={firstFieldRef}
                        className={`${styles.input} ${styles.inputWithActions} ${
                          address ? styles.inputWithTwoActions : ''
                        }`}
                        value={address}
                        placeholder={copy.addressPlaceholder}
                        autoComplete="street-address"
                        onChange={(e) => setAddress(e.target.value)}
                      />
                      <span className={styles.fieldActions}>
                        {/* Адресу з карти стирають найчастіше: геокодер
                            віддає повний рядок із індексом і країною, а
                            лишити треба своє. */}
                        {address && (
                          <button
                            type="button"
                            className={styles.clear}
                            onClick={() => setAddress('')}
                            aria-label={copy.clearField}
                          >
                            <CancelIcon className={styles.clearIcon} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.mapPin}
                          onClick={() => setMapOpen((open) => !open)}
                          aria-expanded={mapOpen}
                          aria-label={mapOpen ? copy.addressMapHide : copy.addressMapPick}
                          title={mapOpen ? copy.addressMapHide : copy.addressMapPick}
                        >
                          <span
                            className={`${styles.mapToggleIconWrap} ${
                              mapOpen ? styles.mapToggleIconWrapOff : ''
                            }`}
                          >
                            <MarkerIcon className={styles.mapToggleIcon} aria-hidden="true" />
                          </span>
                          {/* Підпис поруч зі шпилькою, і на телефоні теж:
                              сама шпилька в полі читається як позначка
                              того, що в полі адреса, а не як кнопка. Із
                              текстом видно, що по ній можна натиснути. */}
                          <span className={styles.mapPinText}>
                            {mapOpen ? copy.addressMapHide : copy.addressMapPick}
                          </span>
                        </button>
                      </span>
                    </span>
                  </label>

                  {mapOpen && (
                    <div className={styles.mapBox}>
                      <ErrorBoundary
                        fallback={<p className={styles.mapFallback}>{copy.addressMapFailed}</p>}
                      >
                        <OrderMap
                          width="100%"
                          height="100%"
                          apiKey={MAPS_KEY}
                          mapId={MAPS_ID}
                          // Саме CUSTOMER: у цій ролі карта дозволяє
                          // ТКНУТИ в точку, і адресу з неї розбирає
                          // геокодер. Менеджер і майстер адресу не
                          // міняють — вони на неї їдуть.
                          role="CUSTOMER"
                          theme={theme}
                          onLocationPick={(picked) => {
                            // Поле лишається головним: карта його
                            // ЗАПОВНЮЄ, а не заміщає. Дописати
                            // під'їзд і поверх однаково доведеться
                            // руками — геокодер їх не знає.
                            setAddress(picked.address);
                          }}
                        />
                      </ErrorBoundary>
                    </div>
                  )}
                </>
              )}

              {step === 3 && (
                <>
                  <h3 className={styles.question}>{copy.productsTitle}</h3>
                  <p className={styles.hint}>{copy.productsHint}</p>

                  <div className={styles.search}>
                    <SearchIcon className={styles.searchIcon} aria-hidden="true" />
                    <input
                      ref={firstFieldRef}
                      className={styles.searchInput}
                      type="search"
                      value={query}
                      placeholder={copy.productsSearch}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {/* Тут хрестик не лише стирає текст, а й прибирає
                        перелік знахідок під полем: порожній запит
                        повертає пошук у стан idle. */}
                    {query && (
                      <button
                        type="button"
                        className={styles.searchClear}
                        onClick={() => setQuery('')}
                        aria-label={copy.clearField}
                      >
                        <CancelIcon className={styles.clearIcon} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {!suggestions.idle && (
                    <div className={styles.results}>
                      {suggestions.products.length === 0 && !suggestions.loading && (
                        <p className={styles.hint}>{copy.productsEmpty}</p>
                      )}
                      {suggestions.products.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          className={styles.result}
                          onClick={() => addProduct(product)}
                        >
                          <span className={styles.resultName}>{product.name}</span>
                          <span className={styles.resultPrice}>
                            {product.price.toLocaleString('uk-UA')} ₴
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {chosen.length > 0 && (
                    <>
                      <p className={styles.chosenLabel}>{copy.productsChosen}</p>
                      <ul className={styles.chosen}>
                        {chosen.map((item) => (
                          <li key={item.product.id} className={styles.chosenItem}>
                            <span className={styles.resultName}>{item.product.name}</span>
                            <button
                              type="button"
                              className={styles.remove}
                              aria-label={copy.productsRemove}
                              onClick={() => setChosen((prev) => prev.filter((x) => x.product.id !== item.product.id))}
                            >
                              <CancelIcon className={styles.removeIcon} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}

              {step === 4 && (
                <>
                  <h3 className={styles.question}>{copy.sizesTitle}</h3>
                  <p className={styles.hint}>{copy.sizesHint}</p>

                  {/* ОДНЕ поле замість пари «ширина / висота».
                      Те саме, що бачать майстер і менеджер у своїй
                      картці: у кожного виробу свої характеристики — у
                      ролети ще вал і короб, у дверей сторона
                      відкривання, — і два числа їх не описують.
                      Валідації немає навмисно: тут людина пише те, що в
                      числа не вкладається, і будь-яка перевірка лише
                      заважала б. */}
                  <label className={styles.field}>
                    <span className={styles.label}>
                      <EditIcon className={styles.labelIcon} aria-hidden="true" />
                      {copy.extraLabel}
                    </span>
                    <span className={styles.fieldControl}>
                      <textarea
                        ref={firstFieldRef}
                        className={`${styles.input} ${styles.textarea} ${
                          extra ? styles.inputClearable : ''
                        }`}
                        rows={4}
                        value={extra}
                        placeholder={copy.extraPlaceholder}
                        onChange={(e) => setExtra(e.target.value)}
                      />
                      {extra && (
                        <button
                          type="button"
                          className={`${styles.clear} ${styles.clearTextarea}`}
                          onClick={() => setExtra('')}
                          aria-label={copy.clearField}
                        >
                          <CancelIcon className={styles.clearIcon} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </label>
                </>
              )}

              {error && <p className={styles.error} role="alert">{error}</p>}
            </div>
          </>
        )}

        <footer className={styles.foot}>
          {done ? (
            <button type="button" className={styles.primary} onClick={onClose}>
              {copy.doneClose}
            </button>
          ) : (
            <>
              <button type="button" className={styles.secondary} onClick={goBack} disabled={sending}>
                {copy.back}
              </button>
              {/* Права кнопка на останньому кроці називає те, що станеться
                  насправді: поки поля розмірів порожні — «Пропустити», а
                  щойно в них щось написали — «Надіслати заявку». Третьої
                  кнопки не з'являється: підпис міняється, місце ні. */}
              <button type="button" className={styles.primary} onClick={goNext} disabled={sending}>
                {sending
                  ? copy.sending
                  : step < TOTAL_STEPS
                    ? copy.next
                    : sizeTouched ? copy.submit : copy.skip}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
