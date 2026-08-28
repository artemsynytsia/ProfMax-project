import { useEffect, useRef, useState } from 'react';
import styles from './MeasurementModal.module.css';
import { MEASUREMENT_COPY } from './Measurement.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useSearchSuggestions } from '../../../../hooks/useSearchSuggestions';
import { useCart } from '../../../../context/CartContext';
import { useChatSocket } from '../../../../context/ChatSocketContext';
import { apiFetch } from '../../../../lib/api';
import { notifyAuthChanged } from '../../../../hooks/useUser';
import { markOrderPlaced } from '../../../shared/PushPrompt';
import type { Product } from '../../../../type/product';
import SearchIcon from '../../../../assets/icons/search.svg?react';
import ClearIcon from '../../../../assets/icons/clear.svg?react';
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

/** Межі сторони в міліметрах. Мусять збігатися з routes/openingSize.js:
    сервер відхилить те, що не вклалося, і людина побачить сухе «не
    вдалося надіслати» замість пояснення. */
const SIZE_MIN_MM = 300;
const SIZE_MAX_MM = 10000;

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
  const { language } = useLanguage();
  const copy = MEASUREMENT_COPY[language];
  const { items: cart, clear: clearCart, markOrderPlaced: markOrdersNews } = useCart();

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [extra, setExtra] = useState('');

  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  // Куди пішла заявка — у заміри чи в монтаж. Потрібно лише для тексту
  // підтвердження: обіцяти замірника тому, хто розміри вже назвав, —
  // означає з першого ж екрана суперечити самому собі.
  const [asInstallation, setAsInstallation] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  const suggestions = useSearchSuggestions(query);

  // Кожне відкриття починається з чистого аркуша: заявка, що памʼятає
  // недописане з минулого разу, найчастіше памʼятає чужі дані —
  // телефоном у салоні користуються різні люди.
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setName('');
    setPhone('');
    setAddress('');
    // Крок «Що вас цікавить?» відкривається вже заповненим тим, що
    // покупець набрав у каталозі. Доти кошик і заявка не знали один
    // про одного: людина відкладала товари, а у вікні заявки їх не
    // було, і доводилося шукати ті самі позиції вдруге.
    setChosen(cart.map((item) => ({ product: item.product, quantity: item.quantity })));
    setWidth('');
    setHeight('');
    setExtra('');
    setQuery('');
    setError(null);
    setSending(false);
    setDone(false);
    setAsInstallation(false);
  }, [open]);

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

  /** Одна сторона в міліметрах; null — поле порожнє або не число. */
  const side = (value: string): number | null => {
    // «1 200» з пробілом люди пишуть постійно — це не помилка введення.
    const clean = value.replace(/\s/g, '');
    if (!/^\d+$/.test(clean)) return null;
    const mm = Number(clean);
    return mm >= SIZE_MIN_MM && mm <= SIZE_MAX_MM ? mm : null;
  };

  // Крок вважається заповненим щойно в БУДЬ-ЯКОМУ з полів щось є: саме
  // це, а не правильність числа, міняє підпис кнопки з «Пропустити» на
  // «Надіслати заявку». Інакше кнопка мовчки лишалася б «Пропустити»
  // над заповненими полями, і натиснути її означало б викинути введене.
  const sizeTouched = width.trim() !== '' || height.trim() !== '';

  /** Чого бракує на поточному кроці; null — можна йти далі. */
  const problem = (): string | null => {
    if (step === 1) {
      if (!name.trim()) return copy.nameRequired;
      if (!digits) return copy.phoneRequired;
      if (digits.length < PHONE_MIN_DIGITS) return copy.phoneInvalid;
    }
    if (step === 2 && !address.trim()) return copy.addressRequired;
    if (step === 4 && sizeTouched) {
      // Порожнє поле й помилку в числі розрізняємо навмисно: перше
      // означає «ви не дописали», друге — «так розміри не пишуть».
      if (!width.trim() || !height.trim()) return copy.sizeIncomplete;
      if (side(width) === null || side(height) === null) return copy.sizeRange;
    }
    return null;
  };

  const submit = async () => {
    setSending(true);
    setError(null);

    // Розміри йдуть на сервер, лише коли обидві сторони придатні. До
    // цього місця їх уже перевірив problem(), тож тут це не друга
    // перевірка, а перетворення: сервер чекає числа, а не текст поля.
    const mm = { width: side(width), height: side(height) };
    const withSize = mm.width !== null && mm.height !== null;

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
          ...(withSize ? { width_mm: mm.width, height_mm: mm.height } : {}),
          // Опис їде НЕЗАЛЕЖНО від розмірів: людині може бути нічого
          // не відомо про міліметри, але є що сказати про отвір.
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

      setAsInstallation(withSize);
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
      // Клік по підложці закриває, клік усередині картки — ні.
      onMouseDown={(event) => { if (!cardRef.current?.contains(event.target as Node)) onClose(); }}
    >
      <div
        className={styles.card}
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
      >
        <header className={styles.head}>
          <div>
            <h2 className={styles.title}>
              <EditIcon className={styles.titleIcon} aria-hidden="true" />
              {copy.title}
            </h2>
            {!done && <p className={styles.step}>{copy.step(step, TOTAL_STEPS)}</p>}
          </div>
          <button type="button" className={styles.close} aria-label={copy.close} onClick={onClose}>
            <ClearIcon className={styles.closeIcon} />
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
              {asInstallation ? copy.doneTextInstallation : copy.doneText}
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

                  <label className={styles.field}>
                    <span className={styles.label}>{copy.nameLabel}</span>
                    <input
                      ref={firstFieldRef}
                      className={styles.input}
                      value={name}
                      placeholder={copy.namePlaceholder}
                      autoComplete="given-name"
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>

                  <label className={styles.field}>
                    <span className={styles.label}>{copy.phoneLabel}</span>
                    <input
                      className={styles.input}
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      placeholder={copy.phonePlaceholder}
                      autoComplete="tel"
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </label>
                </>
              )}

              {step === 2 && (
                <>
                  <h3 className={styles.question}>{copy.addressTitle}</h3>
                  <p className={styles.hint}>{copy.addressHint}</p>

                  <label className={styles.field}>
                    <span className={styles.label}>{copy.addressLabel}</span>
                    <input
                      ref={firstFieldRef}
                      className={styles.input}
                      value={address}
                      placeholder={copy.addressPlaceholder}
                      autoComplete="street-address"
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </label>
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
                              <ClearIcon className={styles.removeIcon} />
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

                  <div className={styles.sizes}>
                    <label className={`${styles.field} ${styles.sizeField}`}>
                      <span className={styles.label}>
                        <EditIcon className={styles.labelIcon} aria-hidden="true" />
                        {copy.widthLabel}
                      </span>
                      <input
                        ref={firstFieldRef}
                        className={`${styles.input} ${styles.sizeInput}`}
                        // inputMode, а не type="number": лічильник зі
                        // стрілками в полі розміру нікому не потрібен, а
                        // цифрову клавіатуру на телефоні дає й так.
                        inputMode="numeric"
                        value={width}
                        placeholder={copy.widthPlaceholder}
                        onChange={(e) => setWidth(e.target.value)}
                      />
                    </label>

                    <label className={`${styles.field} ${styles.sizeField}`}>
                      <span className={styles.label}>
                        <EditIcon className={styles.labelIcon} aria-hidden="true" />
                        {copy.heightLabel}
                      </span>
                      <input
                        className={`${styles.input} ${styles.sizeInput}`}
                        inputMode="numeric"
                        value={height}
                        placeholder={copy.heightPlaceholder}
                        onChange={(e) => setHeight(e.target.value)}
                      />
                    </label>
                  </div>

                  {/* Вільний опис під розмірами. Без валідації: тут
                      людина пише те, що в два числа не вкладається, і
                      будь-яка перевірка лише заважала б. */}
                  <label className={styles.field}>
                    <span className={styles.label}>
                      <EditIcon className={styles.labelIcon} aria-hidden="true" />
                      {copy.extraLabel}
                    </span>
                    <textarea
                      className={`${styles.input} ${styles.textarea}`}
                      rows={3}
                      value={extra}
                      placeholder={copy.extraPlaceholder}
                      onChange={(e) => setExtra(e.target.value)}
                    />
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
