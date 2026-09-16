import { useEffect, useRef, useState } from 'react';

import styles from './PhotoSection.module.css';
import PhotoViewer from '../../../shared/PhotoViewer';
import { useLanguage } from '../../../../context/LanguageContext';
import { HOME_COPY } from './Home.copy';

// ============================================================
//  PhotoSection — ряд фотографій робіт на головній
//
//  Ряд гортається вбік і виходить правим краєм за межу сітки сайту.
//  Розміри й поля успадковані від ряду товарів, який стояв тут раніше
//  (ProductsTopSection): його прибрано, а числа лишилися — вони добре
//  лягають у сітку сторінки, і переставляти їх наново не було причини.
//
//  Файли не перелічені руками. Їх майже три десятки, імена в них —
//  «photo_2026-08-31_18-14-01.jpg», і тридцять рядків import перетворили
//  б додавання фото на редагування коду. import.meta.glob збирає теку на
//  збірці: кинули файл у assets/sectionphoto — він з'явився в ряду.
//  Порядок за іменем, а ім'я тут — час зйомки, тож ряд іде хронологічно
//  й не перемішується від збірки до збірки.
//
//  Ряд їде сам, як банер: список повторений двічі, а доріжка всередині
//  рівно й без кінця зсувається на половину своєї ширини — тобто на одну
//  копію. У другій копії ті самі знімки, тож момент повернення на початок
//  непомітний.
//
//  Рух робить CSS, а не кадри JS. Перша версія додавала пікселі до
//  scrollLeft щокадру, і ряд стояв: браузер округлює scrollLeft, тож
//  дробові частки пікселя щоразу губилися. CSS-анімація transform такого
//  не має взагалі й не спиняється, коли головний потік чимось зайнятий.
//
//  Тривалість рахуємо з реальної ширини копії (див. ефект нижче), щоб
//  швидкість була однакова й на телефоні з вузькими картками, і на
//  великому екрані.
// ============================================================

const photos = Object.entries(
  import.meta.glob<string>('../../../../assets/sectionphoto/*.{jpg,jpeg,png,webp}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([, url]) => url);

/** Швидкість самоходу, пікселів за секунду. Повільно навмисно: ряд має
 *  жити, а не змагатися за увагу з текстом поруч. */
const SPEED = 45;

/** Скільки стояти після того, як ряд гортали пальцем чи колесом. */
const RESUME_MS = 1800;

export default function PhotoSection() {
  const { language } = useLanguage();
  const copy = HOME_COPY[language];
  const trackRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const resumeTimerRef = useRef<number | null>(null);
  /** Скільки секунд триває один прохід. 0 — ще не виміряли. */
  const [duration, setDuration] = useState(0);
  /** Ряд щойно гортали руками — самохід чекає. */
  const [paused, setPaused] = useState(false);
  // Секція з'являється, коли до неї догортали, — і лише перший раз.
  // Там, де спостерігача немає (старий браузер), показуємо одразу: це
  // початкове значення, а не виклик усередині ефекту.
  const [revealed, setRevealed] = useState(() => !("IntersectionObserver" in window));
  // Індекс відкритого знімка, а не сам URL: за ним видно, котрий саме
  // з ряду зараз дивляться, і стрілки «далі/назад» додаються без зміни
  // самої моделі стану.
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Поява секції: спостерігач замість слухача прокрутки — він не
  // будить сторінку на кожен піксель.
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || revealed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [revealed]);

  // Тривалість проходу — з реальної ширини однієї копії. ResizeObserver,
  // а не разовий вимір: ширина міняється і від повороту телефона, і коли
  // дообчислилися шрифти, і від зміни масштабу сторінки.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      const copyWidth = track.scrollWidth / 2;
      if (copyWidth > 0) setDuration(copyWidth / SPEED);
    };

    measure();
    if (!('ResizeObserver' in window)) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = resumeTimerRef;
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  /** Людина гортає сама — самохід мовчить і чекає. */
  const holdAutoScroll = () => {
    setPaused(true);
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setPaused(false), RESUME_MS);
  };

  // Тека порожня — секції немає взагалі. Порожній ряд із полями згори
  // й знизу виглядав би як прогалина у верстці.
  if (!photos.length) return null;

  // Дві копії списку: доріжка зсувається рівно на одну з них, тож у мить
  // повернення на початок на екрані стоїть те саме, що й було. index веде
  // до оригінального знімка — перегляд на весь екран відкриває саме його.
  const marquee = [0, 1].flatMap((copy) => photos.map((src, index) => ({ src, index, copy })));

  return (
    <>
      {/* Заголовок живе ТУТ, а не в Home поруч із «Як проходить
          замовлення» й «Де ми знаходимося»: секція зникає разом із
          порожньою текою, і напис у Home лишився б висіти сам над
          порожнім місцем. */}
      <div className={styles.heading}>
        <h1>{copy.photosTitle}</h1>
      </div>

      <section
        ref={sectionRef}
        className={`${styles.section} ${revealed ? styles.sectionVisible : ''}`}
      >
        <div
          className={styles.scrollContainer}
          onPointerDown={holdAutoScroll}
          onWheel={holdAutoScroll}
          onTouchMove={holdAutoScroll}
        >
          {/* Доріжка. Їде саме вона, а смуга прокрутки навколо лишається
              звичайною — тож ряд можна гортати пальцем, як раніше. */}
          <div
            ref={trackRef}
            className={`${styles.track} ${paused || openIndex !== null ? styles.trackPaused : ''}`}
            style={duration ? { animationDuration: `${duration}s` } : undefined}
          >
          {marquee.map(({ src, index }, key) => (
            /* Кнопка, а не div з onClick: перегляд на весь екран мають
               відкривати і клавіатура, і читач екрана, а не лише миша. */
            <button
              key={key}
              type="button"
              className={styles.card}
              onClick={() => setOpenIndex(index)}
              aria-label={`Відкрити фото ${index + 1} на весь екран`}
            >
              <img
                className={styles.photo}
                src={src}
                /* Знімок проявляється, а не з'являється разом із дірою
                   під себе. Клас вішаємо в ref: у кешованого файлу
                   onLoad устигає пройти ще до того, як React підпише
                   обробник, і фото лишалося б прозорим назавжди. */
                ref={(node) => {
                  if (node?.complete) node.classList.add(styles.photoLoaded);
                }}
                onLoad={(event) => event.currentTarget.classList.add(styles.photoLoaded)}
                /* Що саме на фото, код не знає, і вигадувати опис гірше
                   за чесний загальний: читач екрана однаково почує лише
                   нашу вигадку. */
                alt={`Роботи ProfMax, фото ${index + 1}`}
                /* Перші дві картки видно одразу — їх вантажимо звичайно,
                   решту лише коли до них догортають. Без цього відкриття
                   головної тягло б за собою всі файли теки. */
                loading={index < 2 ? 'eager' : 'lazy'}
                decoding="async"
              />
            </button>
          ))}
          </div>
        </div>
      </section>

      {/* Перегляд на весь екран — спільний компонент застосунку.

          Він же дає гортання вбік: ряд робіт для того й ряд, щоб
          дивитися його підряд, а не відкривати кожен знімок окремо. */}
      {openIndex !== null && (
        <PhotoViewer
          items={photos.map((src, i) => ({ url: src, alt: `Роботи ProfMax, фото ${i + 1}` }))}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          label="Роботи ProfMax"
        />
      )}
    </>
  );
}
