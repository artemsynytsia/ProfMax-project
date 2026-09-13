import { useState } from 'react';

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

export default function PhotoSection() {
  const { language } = useLanguage();
  const copy = HOME_COPY[language];
  // Індекс відкритого знімка, а не сам URL: за ним видно, котрий саме
  // з ряду зараз дивляться, і стрілки «далі/назад» додаються без зміни
  // самої моделі стану.
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Тека порожня — секції немає взагалі. Порожній ряд із полями згори
  // й знизу виглядав би як прогалина у верстці.
  if (!photos.length) return null;

  return (
    <>
      {/* Заголовок живе ТУТ, а не в Home поруч із «Як проходить
          замовлення» й «Де ми знаходимося»: секція зникає разом із
          порожньою текою, і напис у Home лишився б висіти сам над
          порожнім місцем. */}
      <div className={styles.heading}>
        <h1>{copy.photosTitle}</h1>
      </div>

      <section className={styles.section}>
        <div className={styles.scrollContainer}>
          {photos.map((src, index) => (
            /* Кнопка, а не div з onClick: перегляд на весь екран мають
               відкривати і клавіатура, і читач екрана, а не лише миша. */
            <button
              key={src}
              type="button"
              className={styles.card}
              onClick={() => setOpenIndex(index)}
              aria-label={`Відкрити фото ${index + 1} на весь екран`}
            >
              <img
                className={styles.photo}
                src={src}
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
