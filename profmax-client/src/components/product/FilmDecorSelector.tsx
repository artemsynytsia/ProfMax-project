import { useEffect, useState } from 'react';
import type { Product } from '../../type/product';
import { fetchProduct } from '../../lib/catalog.api';
import { API_BASE } from '../../lib/api';
import { formatMoney } from '../../lib/money';
import styles from './DoorConfigurator.module.css';
import swatches from './TerminusFilmSamples.module.css';
import filmStyles from './FilmDecorSelector.module.css';

export default function FilmDecorSelector({ product, onChange, selectedOption, hidePicker }: { selectedOption?:string; hidePicker?:boolean; product: Product; onChange: (product: Product | null) => void }) {
  const options = product.filmDecorOptions!;
  const isCaro=options[0]?.name.includes('CARO');
  const isClassic=options[0]?.name.includes('CLASSIC');
  const isModern=options[0]?.name.toUpperCase().includes('MODERN')||options[0]?.name.includes('Модерн');
  const isVeneer=isCaro||isClassic||isModern;
  const storageKey = 'profmax:terminus-decor:' + options[0].id;
  const [localId, setSelectedId] = useState(() => {
    try { const saved = localStorage.getItem(storageKey); if (options.some(option => option.id === saved)) return saved!; } catch { /* Optional. */ }
    return product.id;
  });
  const selectedId = selectedOption ?? localId;
  useEffect(() => { if (selectedOption) { try { localStorage.setItem(storageKey, selectedOption); } catch { /* Optional. */ } } }, [selectedOption, storageKey]);
  const [selected, setSelected] = useState<Product | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    onChange(null); setSelected(null); setFailed(false);
    fetchProduct(selectedId).then(found => {
      if (cancelled) return;
      if (!found.filmDecor || !(found.price > 0) || !options.some(option => option.id === found.id)) throw new Error('Недоступний декор');
      setSelected(found); onChange(found);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [selectedId, product, onChange, options]);
  const choose = (id: string) => {
    setSelectedId(id);
    try { localStorage.setItem(storageKey, id); } catch { /* Choice still works. */ }
  };
  const premium=selected ? Math.max(0,selected.price-Math.min(...options.map(option=>option.price))) : null;
  const option = options.find(option => option.id === selectedId)!;
  return <section className={styles.panel} aria-label="Декори Terminus">
    <h2>{isModern ? 'Оберіть декор шпону Modern' : isClassic ? 'Оберіть декор шпону Classic' : isCaro ? 'Оберіть декор шпону CARO' : 'Оберіть декор Terminus'}</h2>
    {!hidePicker && <><label className={styles.field}>Декор<select value={selectedId} onChange={event => choose(event.target.value)}>
      {options.map(option => <option key={option.id} value={option.id}>{option.decor}</option>)}
    </select></label>
    <div className={filmStyles.samples} role="group" aria-label="Зразки декорів Terminus">
      {options.map(item => <button type="button" className={swatches.choice} key={item.id} aria-label={item.decor} aria-pressed={item.id === selectedId} onClick={() => choose(item.id)}>
        {item.swatch && <img src={API_BASE + item.swatch} alt="" />}
        <span>{item.decor}</span>
      </button>)}
    </div>
    </>}
    <p className={styles.note}>{option.coating}. Лише полотно; коробка, лиштва, добір і фурнітура — окремо.</p>
    {!isVeneer && selected?.filmSwatchUrl && <div className={swatches.texture}><img src={selected.filmSwatchUrl} alt={'Зразок декору: ' + selected.filmDecor} /><span>{selected.filmDecor} — фактура з каталогу виробника</span></div>}
    <p className={styles.note}>{isVeneer ? 'Візуалізація допомагає порівняти відтінки. Натуральний шпон має індивідуальний малюнок; остаточний вибір — за фізичним зразком.' : 'Фото показує модель дверей. Колір і фактуру обраного декору дивіться на зразку.'}{!option.swatch && ' Фото цього зразка ще не підтверджено.'}</p>
    {isVeneer && premium!==null && <p className={styles.note} role="status">{premium>0 ? `Доплата за декор +${formatMoney(premium,selected?.currency)} за полотно — уже врахована у ціні.` : 'Декор без доплати.'}</p>}
    <p className={styles.total} role="status">{failed ? 'Не вдалося перевірити ціну. Спробуйте інший декор або перезавантажте сторінку.' : selected ? <>За вибране полотно <strong>{formatMoney(selected.price, selected.currency)}</strong></> : 'Перевіряємо ціну…'}</p>
  </section>;
}
