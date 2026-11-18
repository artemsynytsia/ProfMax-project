import { formatMoney } from '../../lib/money';
import type { Product } from '../../type/product';
import { doorOffer } from '../../lib/doorOffer';
import { useLanguage } from '../../context/LanguageContext';
import styles from './DoorPriceSummary.module.css';

export default function DoorPriceSummary({ product, detailed = false }: { product: Product; detailed?: boolean }) {
  const { language } = useLanguage();
  if(product.nsdPrices) return <div className={styles.summary} aria-label="Ціни комплектацій дверей"><dl className={styles.prices}><div><dt>Полотно</dt><dd>від {formatMoney(product.nsdPrices.leaf)}</dd></div><div><dt><abbr title="Полотно + 2,5 коробки + 2,5 лиштви 70 мм на одну сторону. Без фурнітури й монтажу.">Блок</abbr></dt><dd>від {formatMoney(product.nsdPrices.block)}</dd></div></dl></div>;
  const offer = doorOffer(product) ?? (product.doorOptions ? { kind: 'set' as const, standardSet: false } : null);
  if (!offer) return null;
  const en = language === 'en';
  const price = `${product.priceFrom ? (en ? 'from ' : 'від ') : ''}${formatMoney(product.price, product.currency)}`;
  const unknown = en ? 'On request' : 'Уточнити';
  const optionPrice = (kind: 'leaf' | 'set') => {
    const decors = product.doorOptions?.decors.filter((decor) => !product.doorSelection || decor.name === product.doorSelection.decor);
    if (!decors?.length) return null;
    const rows = product.doorOptions?.configurations;
    const prices = (rows ? rows.filter((row) => row.kind === kind && (!product.doorSelection || (row.decor === product.doorSelection.decor && row.glass === product.doorSelection.glass && row.width === product.doorSelection.width))).map((row) => row.price) : decors.map((decor) => decor[kind])).filter((value) => Number.isFinite(value) && value > 0);
    if (!prices.length) return null;
    const minimum = Math.min(...prices);
    return `${Math.max(...prices) > minimum ? (en ? 'from ' : 'від ') : ''}${formatMoney(minimum, product.currency)}`;
  };
  const sets = product.doorOptions?.configurations?.filter(row => row.kind === 'set') ?? [];
  const oneSidedSet = sets.length > 0 && sets.every(row =>
    /полотно/iu.test(row.composition) && /короб/iu.test(row.composition)
    && /лиштва.*на одну сторону/iu.test(row.composition) && /без добору/iu.test(row.composition));
  const setNote = en ? 'Set: leaf, frame and architrave on one side. No extension.' : 'Комплект: полотно, коробка та лиштва на одну сторону. Без добору.';
  const leafPrice = optionPrice('leaf');
  const setPrice = optionPrice('set');
  const fallback = (kind: 'leaf' | 'set') => !product.doorOptions && offer.kind === kind ? price : unknown;
  return (
    <div className={styles.summary} aria-label={en ? 'Door configuration prices' : 'Ціни комплектацій дверей'}>
      <dl className={styles.prices}>
        <div className={leafPrice || offer.kind === 'leaf' ? styles.current : styles.pending}>
          <dt>{en ? 'Door leaf' : 'Полотно'}</dt>
          <dd>{leafPrice ?? fallback('leaf')}</dd>
        </div>
        <div className={setPrice || offer.kind === 'set' ? styles.current : styles.pending}>
          <dt>{en ? 'Set' : 'Комплект'}</dt>
          <dd>{setPrice ?? fallback('set')}</dd>
        </div>
      </dl>
      {!detailed && oneSidedSet && <p className={styles.note}>{setNote}</p>}
      {detailed && (
        <>
          <p className={styles.note}>
            {oneSidedSet ? setNote : offer.standardSet
              ? (en ? 'Set without extensions: door leaf, frame and architrave for one side.' : 'Комплект без добору: полотно, коробка та лиштва на одну сторону.')
              : offer.kind === 'leaf'
                ? (en ? 'Door leaf only. Frame, architraves and extensions are quoted separately.' : 'Лише полотно. Коробка, лиштва й добори розраховуються окремо.')
                : (en ? 'See specifications for the set contents.' : 'Склад комплекту вказано в характеристиках.')}
          </p>
          <p className={styles.note}>{en
            ? 'The button adds the priced configuration to your request. Other configurations require a manager’s quote. Delivery and installation are quoted separately.'
            : 'До заявки додається комплектація з указаною ціною. Іншу комплектацію розрахує менеджер. Доставка й монтаж — окремо.'}</p>
        </>
      )}
    </div>
  );
}
