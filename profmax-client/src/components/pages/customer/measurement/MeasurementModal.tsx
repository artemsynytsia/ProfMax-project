import { fetchProduct } from '../../../../lib/catalog.api';
import DecorSample from '../../../product/DecorSample';
import { formatMoney, formatCurrencyTotals, totalsByCurrency } from '../../../../lib/money';
import { refreshCartPrices, pricesChanged } from '../../../../lib/cartPricing';
import { useEffect, useRef, useState } from 'react';
import styles from './MeasurementModal.module.css';
import { MEASUREMENT_COPY } from './Measurement.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useSearchSuggestions } from '../../../../hooks/useSearchSuggestions';
import PhotoViewer from '../../../shared/PhotoViewer';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';
import { useCart } from '../../../../context/CartContext';
import { useChatSocket } from '../../../../context/ChatSocketContext';
import { useTheme } from '../../../../hooks/useTheme';
import { useIsMobile } from '../../../../hooks/useIsMobile';
import { useSheetSwipe } from '../../../../hooks/useSheetSwipe';
import { useScrollLock } from '../../../../hooks/useScrollLock';
import { useDismissAnimation } from '../../../../hooks/useDismissAnimation';
import { useVisualViewport } from '../../../../hooks/useVisualViewport';
import { ErrorBoundary } from '../../../shared/ErrorBoundary';
import DeliveryVan from '../../../animations/DeliveryVan';
import { OrderMap } from '../../../map-google-api/mapSection';
import MarkerIcon from '../../../../assets/icons/mapMarker.svg?react';

/** Ті самі ключі, що в решти карт застосунку. */
const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const MAPS_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '';
import { apiFetch } from '../../../../lib/api';
import { rememberProfile } from '../../../../lib/knownProfiles';
import { notifyAuthChanged, useUser } from '../../../../hooks/useUser';
import { markOrderPlaced } from '../../../shared/PushPrompt';
import type { Product } from '../../../../type/product';
import SearchIcon from '../../../../assets/icons/search.svg?react';
import DoorConfigurator from '../../../product/DoorConfigurator';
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
  /**
   * 'page' — той самий майстер, але без оправи вікна: заявка живе
   * окремою сторінкою (див. MeasurementPage). Кроки, поля й перевірки
   * ті самі, різна лише коробка навколо.
   */
  variant?: 'modal' | 'page';
  initialNotes?: string;
}

interface Chosen {
  product: Product;
  quantity: number;
}

export default function MeasurementModal({ open, onClose, variant = 'modal', initialNotes = '' }: Props) {
  const isPage = variant === 'page';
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
  const [configuringProduct, setConfiguringProduct] = useState<Product | null>(null);
  const [configuredChoice, setConfiguredChoice] = useState<Product | null>(null);
  const money = formatMoney;
  const renderChosen = (editable = false) => chosen.length > 0 && (
    <section aria-label={copy.productsChosen}>
      <p className={styles.chosenLabel}>{copy.productsChosen}</p>
      <ul className={styles.chosen}>
        {chosen.map(({ product, quantity }) => (
          <li key={product.id} className={styles.chosenItem}>
            {(product.windowsillDecor || product.fabricShutter) && product.imageUrl && <img src={product.imageUrl} alt={`Фото: ${product.name}`} className={styles.windowsillChosenPhoto} loading="lazy" />}
            <div className={styles.chosenDetails}>
              <span className={styles.chosenName}>{product.name}</span><DecorSample src={product.filmSwatchUrl} decor={product.filmDecor} />
              {(product.doorSelection || product.filmDecor) && <span className={styles.chosenComposition}>{product.specs[0]?.value}</span>}
              <span className={styles.chosenPrice}>{quantity}{product.windowsillDecor ? ' м' : ''} × {money(product.price, product.currency)}{product.windowsillDecor ? ' за пог. м' : ''} = {money(product.price * quantity, product.currency)}</span>
            </div>
            {editable && <button type="button" className={styles.remove} aria-label={`${copy.productsRemove}: ${product.name}`} onClick={() => setChosen((prev) => prev.filter((item) => item.product.id !== product.id))}>
              <CancelIcon className={styles.removeIcon} aria-hidden="true" />
            </button>}
          </li>
        ))}
      </ul>
      <p className={styles.chosenTotal}>{language === 'en' ? 'Estimated goods total: ' : 'Попередня вартість товарів: '}<strong>{formatCurrencyTotals(totalsByCurrency(chosen.map(item => ({ price: item.product.price, currency: item.product.currency, quantity: item.quantity }))))}</strong></p>
      <p className={styles.chosenComposition}>{language === 'en' ? 'The manager will confirm the final amount. Delivery and installation are quoted separately.' : 'Остаточну суму підтвердить менеджер. Доставка й монтаж — окремо.'}{chosen.some((item) => item.product.doorSelection) && (language === 'en' ? ' Door hardware is quoted separately.' : ' Фурнітура — окремо.')}</p>
    </section>
  );
  // Розміри клієнта — одне вільне поле, як у майстра й менеджера.
  // Пари «ширина / висота» тут більше немає: у кожного виробу свої
  // характеристики, і два числа їх не описують.
  const [extra, setExtra] = useState(initialNotes);

  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  // Куди пішла заявка — у заміри чи в монтаж. Потрібно лише для тексту
  // підтвердження: обіцяти замірника тому, хто розміри вже назвав, —
  // означає з першого ж екрана суперечити самому собі.


  const cardRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  // Закриття плавне: аркуш спершу доїжджає вниз і тільки потім зникає.
  // Усередині компонента закриваємо ТІЛЬКИ через requestClose — прямий
  // onClose обриває анімацію на першому ж кадрі.
  const { closing, requestClose } = useDismissAnimation(onClose, 260);

  // Закривання протягуванням униз — спільний хук на всі нижні аркуші
  // застосунку. Тут він був виписаний по місцю, аж поки таких аркушів
  // не стало кілька.
  // На сторінці тягнути нікуди: аркуша немає.
  const swipe = useSheetSwipe({ onClose: requestClose, enabled: isMobile && !isPage });

  // Видима частина екрана. Потрібна лише на телефоні й лише поки аркуш
  // відкритий: без клавіатури обидва в'юпорти збігаються.
  const viewport = useVisualViewport(open && isMobile);

  /**
   * Скільки знизу забрала клавіатура.
   *
   * innerHeight — це layout-в'юпорт, тобто весь екран; visualViewport —
   * те, що лишилося видимим. Різниця між ними (за вирахуванням зсуву
   * згори) і є висотою клавіатури разом із її панеллю автозаповнення.
   */
  const keyboardInset = viewport
    ? Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
    : 0;

  // Перше поле кроку буває і <input>, і <textarea> — на кроці розмірів
  // тепер стоїть друге. Обидва вміють focus(), а спільного типу, який
  // приймають обидва ref-и, у React немає, тож об'єднання.
  const firstFieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  /**
   * Точка, яку людина ткнула на карті; null — адресу набрали руками.
   *
   * Досі ці координати нікуди не йшли: форма слала лише текст, а
   * сервер розбирав його геокодером наново — тобто ми викидали точне
   * місце, показане на екрані, і просили Google вгадати його за
   * рядком. Коли серверний ключ відхилено, заявка лягала зовсім без
   * координат, і на карті менеджера її не було видно.
   */
  const [pickedPoint, setPickedPoint] = useState<{ lat: number; lng: number } | null>(null);

  const suggestions = useSearchSuggestions(query);

  /**
   * Фото товару, відкрите на весь екран; null — жодного.
   *
   * Вибирають тут за назвою, і назва у прайсі каже мало: «ПК-01»
   * нічого не показує людині, яка бачить двері, а не артикул. Тепер у
   * рядку є мініатюра, а клік по ній відкриває знімок цілком — разом
   * з усіма кольорами цього товару.
   */
  const [photos, setPhotos] = useState<{ items: { url: string; alt: string }[]; index: number } | null>(
    null,
  );

  /** Усе, що є показати про товар: фото кольорів, інакше саме фото. */
  const photosOf = (product: Product) => {
    const byColor = (product.colors ?? [])
      .filter((c) => c.imageUrl)
      .map((c) => ({ url: c.imageUrl as string, alt: `${product.name} — ${c.name}` }));
    if (byColor.length) return byColor;
    return product.imageUrl ? [{ url: product.imageUrl, alt: product.name }] : [];
  };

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
    setConfiguringProduct(null);
    setConfiguredChoice(null);
    setExtra(initialNotes);
    setQuery('');
    setError(null);
    setSending(false);
    setDone(false);
    if (!initialNotes && cart.some(item => item.product.windowsillDecor || item.product.fabricShutter)) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('profmax:windowsill-request-draft') || 'null');
        if (saved && saved.signature === cart.map(i => i.product.id).sort().join('|')) {
          setName(typeof saved.name === 'string' ? saved.name : '');
          setPhone(typeof saved.phone === 'string' ? saved.phone : '');
          setAddress(typeof saved.address === 'string' ? saved.address : '');
          setExtra(typeof saved.extra === 'string' ? saved.extra : '');
          setStep(Number.isInteger(saved.step) && saved.step >= 1 && saved.step <= TOTAL_STEPS ? saved.step : 1);
        }
      } catch { /* A damaged optional draft never prevents checkout. */ }
    }
    // Аркуш відкривається з нульового зсуву: якщо минулого разу його
    // потягнули й відпустили, не довівши до закриття, зсув лишився б у
    // стані й новий аркуш виїхав би вже зміщеним.
    swipe.reset();
  }, [open, swipe.reset, initialNotes]);

  useEffect(() => {
    if (!open || initialNotes || !chosen.some(item => item.product.windowsillDecor || item.product.fabricShutter)) return;
    try {
      if (done) sessionStorage.removeItem('profmax:windowsill-request-draft');
      else sessionStorage.setItem('profmax:windowsill-request-draft', JSON.stringify({
        signature: cart.map(i => i.product.id).sort().join('|'), name, phone, address, extra, step,
      }));
    } catch { /* Checkout works when session storage is unavailable. */ }
  }, [open, done, chosen, cart, name, phone, address, extra, step, initialNotes]);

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

  // Capture the opener before autofocus, and restore it when the modal closes.
  useEffect(() => {
    if (!open || isPage) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [open, isPage]);

  // Фокус на перше поле кроку — щоб можна було одразу друкувати.
  //
  // preventScroll обовʼязковий. Браузер при фокусі сам прокручує до
  // поля найближчого прокручуваного предка, а ним тут виявляється
  // сторінка ПІД вікном. Оскільки фокус ставиться на кожному кроці,
  // сторінка з'їжджала вниз крок за кроком і накопичувала зсув: людина
  // закривала заявку й опинялася зовсім не там, звідки її відкривала.
  // Приховане overflow цього не спиняє — воно забороняє гортати
  // пальцем, а не програмну прокрутку.
  //
  // Лише на комп'ютері. На телефоні фокус відкриває клавіатуру: аркуш
  // ще тільки виїжджав, а клавіатура вже забирала пів екрана, стискала
  // його й ховала нижні поля та кнопки. Тепер людина спершу бачить крок
  // цілком — питання, підказку й поля — і сама торкається потрібного.
  useEffect(() => {
    if (open && !done && !isMobile) firstFieldRef.current?.focus({ preventScroll: true });
  }, [open, step, done, isMobile]);

  // Сторінка під вікном не має прокручуватись: інакше на телефоні
  // палець гортає каталог замість форми.
  // Блокування прокрутки — спільним хуком: він тримає html і body
  // (на самому body воно не діє: прокруткою керує html) і рахує
  // вкладені вікна, щоб верхнє не розблоковувало сторінку за нижнє.
  // Сторінка під вікном не має прокручуватись. На сторінці навпаки:
  // прокручується саме вона.
  useScrollLock(open && !isPage);

  /**
   * Поле, якого торкнулися, лишається видимим над клавіатурою.
   *
   * Клавіатура виїжджає вже ПІСЛЯ фокуса, а аркуш стискається за нею з
   * переходом (keyboardInset), тож браузер доводить до поля ще до того,
   * як воно опиняється під клавіатурою. Чекаємо, поки обидва рухи
   * скінчаться, і докручуємо саму середину аркуша. Не scrollIntoView:
   * той прокрутив би й сторінку під вікном (див. коментар до фокуса вище).
   */
  const keepFieldVisible = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!isMobile) return;
    const field = event.target as HTMLElement;
    if (!field.matches("input, textarea")) return;
    const body = event.currentTarget;
    window.setTimeout(() => {
      const box = body.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      const gap = 16;
      if (rect.bottom > box.bottom - gap) body.scrollTop += rect.bottom - box.bottom + gap;
      else if (rect.top < box.top + gap) body.scrollTop -= box.top + gap - rect.top;
    }, 320);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
      if (event.key !== 'Tab' || isPage || !cardRef.current) return;
      const card = cardRef.current;
      const activeDialog = document.activeElement?.closest('[role="dialog"]');
      if (activeDialog && activeDialog !== card) return;
      const fields = [...card.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )].filter(field => field.getClientRects().length > 0 && field.tabIndex >= 0);
      const first = fields[0], last = fields[fields.length - 1];
      if (!first) { event.preventDefault(); card.focus(); return; }
      const active = document.activeElement;
      if (!card.contains(active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, requestClose, isPage]);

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
    if (chosen.some((item) => item.product.doorOptions && !item.product.doorSelection)) {
      setStep(3);
      setError(language === 'en' ? 'Remove the unconfigured model and choose its exact configuration.' : 'Приберіть модель без вибраної комплектації та оберіть її точний варіант.');
      return;
    }
    if (chosen.some((item) => item.product.previewOnly)) {
      setError('Це локальна перевірка комплектації. Вибір збережено у відкладених товарах; надсилання бойової заявки вимкнено.');
      return;
    }
    setSending(true);
    setError(null);


    try {
      const refreshed = await refreshCartPrices(chosen, fetchProduct);
      setChosen(refreshed);
      if (pricesChanged(chosen, refreshed)) {
        setError('Ціни або валюта оновилися. Перевірте суми та надішліть заявку ще раз.');
        return;
      }
      const created = await apiFetch<{
        customer?: { id: number; first_name: string | null; phone: string | null };
      }>('/api/orders/measurement', {
        method: 'POST',
        body: JSON.stringify({
          first_name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          // Координати — лише коли їх справді взяли з карти. Сервер
          // без них робить те саме, що й раніше: розбирає адресу
          // геокодером.
          ...(pickedPoint ? { lat: pickedPoint.lat, lng: pickedPoint.lng } : {}),
          // Ціни не шлемо: сервер бере їх із бази за id.
          items: chosen.map((item) => ({
            product_id: item.product.orderProductId ?? item.product.id,
            ...(item.product.configurationId ? { configuration_id: item.product.configurationId } : {}),
            ...(item.product.windowsillDecor ? { windowsill_decor: item.product.windowsillDecor } : {}),
            ...(item.product.fabricShutter ? {fabric_shutter:item.product.fabricShutter} : {}),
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

      // ...і тим самим перестав бути гостем: сервер завів (або знайшов
      // за номером) клієнта й видав йому сеанс. Такий самий вхід, як
      // через форму, тільки без форми — тож і запам'ятовуємо його так
      // само. Доти перемикач профілів про цю людину не знав нічого:
      // вона ніколи не «входила», і після виходу повернутися в свій
      // акаунт їй було нічим, окрім як подати другу заявку.
      if (created?.customer?.id) {
        void rememberProfile({
          id: created.customer.id,
          role: 'CUSTOMER',
          name: created.customer.first_name || name.trim(),
          phone: created.customer.phone ?? phone.trim(),
          login: null,
          avatarUrl: null,
        });
      }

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
    if (step === 3 && configuringProduct) {
      setError(language === 'en' ? 'Add the selected configuration or cancel the selection.' : 'Додайте обрану комплектацію або скасуйте вибір.');
      return;
    }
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
    if (product.doorOptions && !product.doorSelection) {
      setConfiguringProduct(product);
      setConfiguredChoice(null);
      setError(null);
      return;
    }
    setChosen((prev) => (
      prev.some((item) => item.product.id === product.id)
        ? prev
        : [...prev, { product, quantity: 1 }]
    ));
    setQuery('');
  };

  return (
    <div
      className={isPage ? styles.pageWrap : `${styles.overlay} ${closing ? styles.closing : ''}`}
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
      style={!isPage && keyboardInset ? { paddingBottom: keyboardInset } : undefined}
      // Клік по підложці закриває, клік усередині картки — ні.
      onMouseDown={
        isPage
          ? undefined
          : (event) => {
              if (!cardRef.current?.contains(event.target as Node)) requestClose();
            }
      }
    >
      <div
        className={isPage ? styles.pageCard : `${styles.card} ${styles.cardWithArt}`}
        ref={cardRef}
        role={isPage ? undefined : 'dialog'}
        tabIndex={isPage ? undefined : -1}
        aria-modal={isPage ? undefined : true}
        aria-label={copy.title}
        {...swipe.sheetProps}
      >
        {/* Дрібна машина над заголовком — лише в аркуші на телефоні:
            на сторінці вона й так стоїть праворуч. */}
        {!isPage && (
          // Смужку, за яку тягнуть аркуш, малює саме цей блок: вона має
          // бути НАД машиною, а не під нею. Тягнеться теж за нього.
          <div className={styles.sheetArt} {...swipe.handleProps}>
            <DeliveryVan width={280} height={128} />
          </div>
        )}

        <header className={styles.head} {...swipe.handleProps}>
          <div>
            <h2 className={styles.title}>
              <MeasurementIcon className={styles.titleIcon} aria-hidden="true" />
              {copy.title}
            </h2>
            {!done && <p className={styles.step}>{copy.step(step, TOTAL_STEPS)}</p>}
          </div>
          {/* На сторінці закривати нема чого: назад веде кнопка над карткою. */}
          {!isPage && (
            <button type="button" className={styles.close} aria-label={copy.close} onClick={requestClose}>
              <CancelIcon className={styles.closeIcon} />
            </button>
          )}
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

            <div className={styles.body} onFocus={keepFieldVisible}>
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

                  <div className={styles.field}>
  <label htmlFor="address-input" className={styles.label}>
    <EditIcon className={styles.labelIcon} aria-hidden="true" />
    {copy.addressLabel}
  </label>

  <span className={`${styles.fieldControl} ${styles.addressControl}`}>
    <input
      id="address-input"
      ref={firstFieldRef}
      className={`${styles.input} ${styles.addressInput}`}
      value={address}
      placeholder={copy.addressPlaceholder}
      autoComplete="street-address"
      onChange={(e) => {
        setAddress(e.target.value);
        // Текст правлять руками — отже, точка з карти вже не про цю
        // адресу. Лишити її означало б послати майстра за тим місцем,
        // яке людина щойно переписала.
        setPickedPoint(null);
      }}
    />
    <span className={`${styles.fieldActions} ${styles.addressActions}`}>
      {address && (
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()} 
          className={styles.clear}
          onClick={() => {
            setAddress('');
            firstFieldRef.current?.focus();
          }}
          aria-label={copy.clearField}
        >
          <CancelIcon className={styles.clearIcon} aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        tabIndex={-1} 
        onMouseDown={(e) => e.preventDefault()} 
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
        <span className={styles.mapPinText}>
          {mapOpen ? copy.addressMapHide : copy.addressMapPick}
        </span>
      </button>
    </span>
  </span>
</div>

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
                            setPickedPoint({ lat: picked.lat, lng: picked.lng });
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
                        // Рядок лишається однією кнопкою «додати», а
                        // мініатюра всередині — своєю власною: клік по
                        // ній відкриває фото й НЕ додає товар. Тому вона
                        // зупиняє подію, а не покладається на порядок
                        // обробників.
                        <button
                          key={product.id}
                          type="button"
                          className={styles.result}
                          onClick={() => addProduct(product)}
                        >
                          <span
                            className={styles.resultThumb}
                            role={photosOf(product).length ? "button" : undefined}
                            tabIndex={photosOf(product).length ? 0 : undefined}
                            aria-label={photosOf(product).length ? `Переглянути фото: ${product.name}` : undefined}
                            onClick={(event) => {
                              const items = photosOf(product);
                              if (!items.length) return;
                              event.stopPropagation();
                              setPhotos({ items, index: 0 });
                            }}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter" && event.key !== " ") return;
                              const items = photosOf(product);
                              if (!items.length) return;
                              event.preventDefault();
                              event.stopPropagation();
                              setPhotos({ items, index: 0 });
                            }}
                          >
                            {product.imageUrl ? (
                              <img
                                className={styles.resultThumbImg}
                                src={product.imageUrl}
                                alt=""
                                loading="lazy"
                              />
                            ) : (
                              <NoImageIcon className={styles.resultThumbEmpty} aria-hidden="true" />
                            )}
                          </span>
                          <span className={styles.resultName}>{product.name}</span>
                          <span className={styles.resultPrice}>
                            {product.doorOptions ? (language === 'en' ? 'Choose options' : 'Обрати комплектацію') : formatMoney(product.price, product.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {configuringProduct && <section aria-label={language === 'en' ? 'Door configuration' : 'Вибір комплектації'}>
                    <h3 className={styles.question}>{configuringProduct.name}</h3>
                    <DoorConfigurator key={configuringProduct.id} product={configuringProduct} onChange={setConfiguredChoice} />
                    <button type="button" className={styles.primary} disabled={!configuredChoice} onClick={() => {
                      if (!configuredChoice) return;
                      addProduct(configuredChoice);
                      setConfiguringProduct(null);
                      setConfiguredChoice(null);
                      setError(null);
                    }}>{language === 'en' ? 'Add selected configuration' : 'Додати обрану комплектацію'}</button>
                    <button type="button" className={styles.secondary} onClick={() => { setConfiguringProduct(null); setConfiguredChoice(null); setError(null); }}>{language === 'en' ? 'Cancel selection' : 'Скасувати вибір'}</button>
                  </section>}
                  {renderChosen(true)}
                </>
              )}

              {step === 4 && (
                <>
                  <h3 className={styles.question}>{copy.sizesTitle}</h3>
                  <p className={styles.hint}>{copy.sizesHint}</p>
                  {renderChosen()}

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
                        rows={2}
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
            <button type="button" className={styles.primary} onClick={requestClose}>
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
             : step === 3
             ? chosen.length > 0 ? copy.next : copy.skip
             : step < TOTAL_STEPS
             ? copy.next
             : sizeTouched ? copy.submit : copy.skip}
              </button>
            </>
          )}
        </footer>
      </div>

      {/* Фото товару на весь екран — спільний перегляд застосунку.
          Портал у body він робить сам, тож шар лягає ПОВЕРХ вікна
          заявки, а не всередині нього. */}
      {photos && (
        <PhotoViewer
          items={photos.items}
          index={photos.index}
          onIndexChange={(next) => setPhotos({ ...photos, index: next })}
          onClose={() => setPhotos(null)}
        />
      )}
    </div>
  );
}
