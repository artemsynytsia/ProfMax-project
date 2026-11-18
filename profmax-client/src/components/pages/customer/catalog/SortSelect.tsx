import styles from './SortSelect.module.css';
import ChevronIcon from '../../../../assets/icons/chevron.svg?react';
import { SORT_OPTIONS } from './catalog.taxonomy';
import { CATALOG_COPY } from './Catalog.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import type { SortOption } from '../../../../type/catalog';

// ============================================================
//  SortSelect — третій ряд каталогу
//
//  Всередині звичайний <select>. Свій випадайний список виглядав би
//  однаково, але на телефоні програв би нативному вибору, а з клавіатури
//  його довелося б навчати всьому з нуля.
// ============================================================

interface Props {
  value: SortOption;
  onChange: (next: SortOption) => void;
}

export default function SortSelect({ value, onChange }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  return (
    <div className={styles.wrapper}>
      <select
        className={styles.select}
        value={value}
        aria-label={copy.sortLabel}
        onChange={(event) => onChange(event.target.value as SortOption)}
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {copy.sort[option]}
          </option>
        ))}
      </select>
      <ChevronIcon className={styles.chevron} aria-hidden="true" />
    </div>
  );
}
