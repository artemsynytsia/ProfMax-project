import type { ReactNode } from 'react';
import styles from './InfoPage.module.css';
import { CONTACT_PHONE, SELLER, SHOP_ADDRESS } from '../../../lib/company';

// ============================================================
//  InfoParts — спільні блоки сторінок про компанію
//
//  Окремим файлом, бо info.content.tsx експортує дані, а не компоненти:
//  у файлі впереміш із ними fast refresh не оновлює сторінку на льоту.
// ============================================================

/** Рядок картки: підпис і значення. */
export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** Реквізити ФОП. Порожні поля не показуємо зовсім: рядок «ІПН: —»
 *  виглядає гірше, ніж його відсутність. */
export function Requisites() {
  const rows: [string, string | null][] = [
    ['Продавець', SELLER.fullName && `ФОП ${SELLER.fullName}`],
    ['РНОКПП', SELLER.taxId],
    ['Місце реєстрації', SELLER.registrationAddress],
    ['Адреса магазину', SHOP_ADDRESS],
    ['Телефон', CONTACT_PHONE.display],
    ['E-mail', SELLER.email],
  ];
  const filled = rows.filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <dl className={styles.card}>
      {filled.map(([label, value]) => (
        <Row key={label} label={label} value={value} />
      ))}
    </dl>
  );
}
