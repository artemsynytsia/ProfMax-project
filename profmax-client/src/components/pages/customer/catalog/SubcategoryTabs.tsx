import { Link } from 'react-router-dom';
import styles from './SubcategoryTabs.module.css';
import { CATALOG_COPY, subcategoryLabel } from './Catalog.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useKeepActiveVisible } from '../../../../hooks/useKeepActiveVisible';
import { useVisibleCatalog } from './useVisibleCatalog';
import type { CatalogCategory } from './catalog.taxonomy';

// ============================================================
//  SubcategoryTabs — другий ряд, підрозділи активної категорії
//
//  На вихідному макеті біля кожного підрозділу стоїть «галочка», ніби він
//  розкривається далі. Третього рівня в каталозі немає, тож замість неї
//  активний підрозділ підкреслюється: стрілка, яка нікуди не веде,
//  дратує більше, ніж її відсутність.
// ============================================================

interface Props {
  category: CatalogCategory;
  activeSubcategory?: string;
}

export default function SubcategoryTabs({ category, activeSubcategory }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];
  const visibleCategory = useVisibleCatalog().find(item => item.slug === category.slug);

  // Те саме, що в ряді категорій: обраний підрозділ має бути видним
  // одразу, а не ховатися за краєм після переходу.
  const { listRef, activeRef } = useKeepActiveVisible<HTMLUListElement, HTMLAnchorElement>(
    activeSubcategory,
  );

  return (
    <ul ref={listRef} className={styles.list}>
      {visibleCategory?.subcategories.map((slug) => {
        const isActive = slug === activeSubcategory;

        return (
          <li key={slug}>
            <Link
              ref={isActive ? activeRef : undefined}
              // Повторний клік по активному підрозділу повертає до всієї
              // категорії — інакше звузивши вибір, розширити його назад
              // можна було б лише через шапку.
              to={isActive ? `/catalog/${category.slug}` : `/catalog/${category.slug}/${slug}`}
              className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              {subcategoryLabel(copy, category.slug, slug)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
