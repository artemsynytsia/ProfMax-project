import { useEffect } from 'react';
import styles from './InfoPage.module.css';
import { useLanguage } from '../../../context/LanguageContext';
import { INFO_DOCS, INFO_UPDATED } from './info.content';
import type { InfoSlug } from './info.content';

// ============================================================
//  InfoPage — «Про нас», контакти, оплата, гарантія, оферта, політика
//
//  Одна розмітка на всі сторінки: відрізняється лише текст (див.
//  info.content.tsx). Тексти українською — саме українську версію
//  перевіряє monobank, а юридичний переклад англійською без юриста
//  був би гіршим за його відсутність.
// ============================================================

const DEFAULT_TITLE = document.title;

export default function InfoPage({ slug }: { slug: InfoSlug }) {
  const doc = INFO_DOCS[slug];
  const { language } = useLanguage();

  const english = language === 'en' ? doc.english : undefined;
  const title = english?.title ?? doc.title;

  useEffect(() => {
    // Посилання на ці сторінки стоять у футері, тобто внизу. Без цього
    // нова сторінка відкривалася б прокрученою до самого кінця.
    window.scrollTo(0, 0);
    document.title = `${title} — ProfMax`;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title]);

  return (
    <article className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      {doc.legal && <p className={styles.updated}>Редакція від {doc.updated ?? INFO_UPDATED}</p>}
      {language === 'en' && !english && (
        <p className={styles.notice}>This page is available in Ukrainian only.</p>
      )}
      <div className={styles.body}>{(english?.body ?? doc.body)()}</div>
    </article>
  );
}
