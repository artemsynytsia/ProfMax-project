import { formatMoney } from '../../lib/money';
import { useEffect, useId, useMemo, useState } from 'react';
import type { DoorSelection, Product } from '../../type/product';
import { availableDoorSelection, configureDoor } from '../../lib/doorConfiguration';
import styles from './DoorConfigurator.module.css';
import { solidDecorPremium } from '../../lib/solidDecorPricing';

export default function DoorConfigurator({ product, onChange, selectedDecor, onDecorChange, onGlassChange, hideDecor }: { hideDecor?: boolean; product: Product; onChange: (selected: Product | null) => void; selectedDecor?: string; onDecorChange?: (decor: string) => void; onGlassChange?: (glass: string) => void }) {
  const options = product.doorOptions!;
  const radioName = useId();
  const [localDecorChosen, setDecorChosen] = useState(Boolean(product.doorSelection));
  const [desired, setSelection] = useState<DoorSelection>(() => product.doorSelection ?? { kind: 'set', decor: options.decors[0]?.name ?? '', glass: options.glass[0] ?? '', width: options.widths.includes(600) ? 600 : options.widths[0] });
  const decorChosen = localDecorChosen || Boolean(selectedDecor);
  // Reconcile during render: refreshed supplier rows must never reach configureDoor with stale values.
  const selection = useMemo(() => availableDoorSelection(product, selectedDecor ? { ...desired, decor: selectedDecor } : desired, selectedDecor ? 'decor' : undefined), [product, desired, selectedDecor]);
  const change = (key: keyof DoorSelection, value: string | number) => setSelection(availableDoorSelection(product, { ...selection, [key]: value }, key));
  const configured = useMemo(() => {
    try { return configureDoor(product, selection); }
    catch { return null; }
  }, [product, selection]);
  const premium = solidDecorPremium(product, selection);
  const decor = options.decors.find((item) => item.name === selection.decor);
  const selectedPriceFor = (kind: 'leaf' | 'set') => options.configurations ? options.configurations.find((item) => item.kind === kind && item.decor === selection.decor && item.glass === selection.glass && item.width === selection.width)?.price : decor?.[kind];
  const minimumPriceFor = (kind: 'leaf' | 'set') => {
    const prices = options.configurations
      ? options.configurations.filter(item => item.kind === kind).map(item => item.price)
      : options.decors.map(item => item[kind]);
    const valid = prices.filter(value => Number.isFinite(value) && value > 0);
    return valid.length ? Math.min(...valid) : undefined;
  };
  const priceFor = (kind: 'leaf' | 'set') => decorChosen ? selectedPriceFor(kind) : minimumPriceFor(kind);
  const glasses = options.configurations ? [...new Set(options.configurations.filter((item) => item.decor === selection.decor).map((item) => item.glass))] : options.glass;
  const widths = options.configurations ? [...new Set(options.configurations.filter((item) => item.decor === selection.decor && item.glass === selection.glass).map((item) => item.width))].sort((a,b) => a-b) : options.widths;
  const money = (value: number) => formatMoney(value, product.currency);
  useEffect(() => { onChange(decorChosen ? configured : null); }, [configured, decorChosen, onChange]);
  if (!configured) return <section className={styles.panel} aria-label="Комплектація дверей"><h2>Комплектації тимчасово недоступні</h2><p className={styles.note} role="status">Немає підтвердженого поєднання та ціни. Поверніться до каталогу або уточніть доступність у менеджера.</p></section>;
  return (
    <section className={styles.panel} aria-label="Оберіть комплектацію дверей">
      <h2>Оберіть свої двері</h2>
      <p className={styles.preview}>{import.meta.env.VITE_LOCAL_TEST === 'true' ? 'Тестова база: заявки надходять лише тестовому менеджеру. ' : product.previewOnly ? 'Локальна перевірка моделі. ' : ''}Попередній розрахунок за вибраною комплектацією; остаточну суму підтвердить менеджер.</p>
      {options.source.brand==='Terminus Frezato'&&<p className={styles.note}>Три стандартні кольори емалі — без доплати.</p>}
      <fieldset className={styles.kinds}>
        <legend>Комплектація</legend>
        {(['leaf', 'set'] as const).filter(kind=>!['Terminus Solid','Terminus Frezato'].includes(options.source.brand??'')||kind==='leaf').map((kind) => (
          <label key={kind} className={selection.kind === kind ? styles.selected : styles.option}>
            <input type="radio" name={radioName} value={kind} checked={selection.kind === kind} disabled={!priceFor(kind)} onChange={() => change('kind', kind)} />
            <span>{kind === 'leaf' ? 'Лише полотно' : 'Комплект'}</span>
            <strong>{priceFor(kind) ? `${decorChosen ? '' : 'від '}${money(priceFor(kind)!)}` : 'Недоступно'}</strong>
          </label>
        ))}
      </fieldset>
      {!hideDecor && <label className={styles.field}>Декор
        <select value={decorChosen ? selection.decor : ''} onChange={(e) => { change('decor', e.target.value); setDecorChosen(true); onDecorChange?.(e.target.value); }}>
          <option value="" disabled>Оберіть декор</option>
          {options.decors.map((item) => <option key={item.name}>{item.name}</option>)}
        </select>
      </label>}
      <div className={styles.fields}>
        {glasses.some(Boolean) && <label className={styles.field}>{options.variantLabel ?? 'Скло'}
          <select value={selection.glass} onChange={(e) => { change('glass', e.target.value); onGlassChange?.(e.target.value); }}>
            {glasses.map((glass) => <option key={glass} value={glass}>{glass || 'Без скла / вставки'}</option>)}
          </select>
        </label>}
        <label className={styles.field}>Ширина полотна
          <select value={selection.width} onChange={(e) => change('width', Number(e.target.value))}>
            {widths.map((width) => <option key={width} value={width}>{width} мм</option>)}
          </select>
        </label>
      </div>
      <p className={styles.note}>Висота полотна — {options.height} мм. {selection.kind === 'set' ? `${configured.specs[0].value.replace(/[.\s]+$/, '')}.` : 'Коробка, лиштва та добір не входять.'} Фурнітура, доставка й монтаж — окремо.{options.source.brand==='Terminus Solid' ? ' Інші розміри — за окремим прорахунком.' : ''}</p>
      <p className={styles.total}>{decorChosen ? 'За вибрану комплектацію' : options.source.brand==='Terminus Solid' ? 'Оберіть декор та виконання' : 'Ціна залежить від декору'} <strong>{decorChosen ? money(configured.price) : priceFor(selection.kind) ? `від ${money(priceFor(selection.kind)!)}` : 'Уточнюється'}</strong></p>
      {decorChosen && premium !== null && <p className={styles.note} role="status">{premium > 0 ? `Доплата за декор: +${money(premium)} за полотно. Уже врахована у ціні.` : 'Декор без доплати.'}</p>}
      <p className={styles.note} role="status">{decorChosen ? selection.decor : 'Оберіть декор для розрахунку та додавання до заявки'}{selection.glass ? ` · ${(options.variantLabel ?? 'Скло').toLocaleLowerCase('uk-UA')} ${selection.glass}` : ''} · {selection.width} × {options.height} мм</p>
    </section>
  );
}
