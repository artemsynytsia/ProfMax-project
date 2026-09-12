import { Link } from 'react-router-dom';
import styles from './CategoryTabs.module.css';
import { CATEGORIES } from './catalog.taxonomy';
import { CATALOG_COPY } from './Catalog.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useKeepActiveVisible } from '../../../../hooks/useKeepActiveVisible';
import type { CategorySlug } from '../../../../type/catalog';

// ============================================================
//  CategoryTabs — верхній ряд категорій
//
//  Той самий компонент стоїть і на сторінці каталогу, і у випадайці
//  шапки. Варіант впливає лише на оформлення; розмітка, порядок і
//  посилання спільні, щоб два місця не розповзалися з часом.
// ============================================================

interface Props {
  variant: 'page' | 'menu';
  activeCategory?: CategorySlug;
  /** Викликається після кліку — випадайка цим себе закриває. */
  onSelect?: () => void;
}

export default function CategoryTabs({ variant, activeCategory, onSelect }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  // У випадайці шапки ряд не прокручується — там утримувати нічого.
  const { listRef, activeRef } = useKeepActiveVisible<HTMLUListElement, HTMLAnchorElement>(
    activeCategory,
    variant === 'page',
  );

  return (
    <ul ref={listRef} className={`${styles.list} ${styles[variant]}`} role={variant === 'menu' ? 'menu' : undefined}>
      {CATEGORIES.map(({ slug, Icon }) => {
        const isActive = slug === activeCategory;

        return (
          <li key={slug} role={variant === 'menu' ? 'none' : undefined}>
            <Link
              ref={isActive ? activeRef : undefined}
              to={`/catalog/${slug}`}
              className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
              role={variant === 'menu' ? 'menuitem' : undefined}
              aria-current={isActive ? 'page' : undefined}
              onClick={onSelect}
            >
              <Icon className={styles.icon} aria-hidden="true" />
              <span className={styles.label}>{copy.categories[slug]}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
