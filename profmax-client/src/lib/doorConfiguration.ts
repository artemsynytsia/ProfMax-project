import type { DoorSelection, Product } from '../type/product';

/** Select an actual supplier row when models have different available options. */
export function availableDoorSelection(product: Product, desired: DoorSelection, changed?: keyof DoorSelection): DoorSelection {
  const rows = product.doorOptions?.configurations;
  if (!rows?.length) return desired;
  const keys = ['kind', 'decor', 'glass', 'width'] as const;
  const ranked = rows.map((row) => ({ row, score: keys.reduce((sum, key) => sum + (row[key] === desired[key] ? key === changed ? 100 : 1 : 0), 0) }));
  ranked.sort((a, b) => b.score - a.score);
  const row = ranked[0].row;
  return { kind: row.kind, decor: row.decor, glass: row.glass, width: row.width };
}

/** Keep configuration identity separate from the existing production set ID. */
export function configureDoor(product: Product, selection: DoorSelection): Product {
  const options = product.doorOptions;
  const decor = options?.decors.find((item) => item.name === selection.decor);
  if (!options || !decor || !options.widths.includes(selection.width) || !options.glass.includes(selection.glass)
    || !['leaf', 'set'].includes(selection.kind)) throw new Error('Недоступна комплектація дверей');
  const saved = options.configurations?.find((item) => item.kind === selection.kind && item.decor === selection.decor && item.glass === selection.glass && item.width === selection.width);
  if (options.configurations && !saved) throw new Error('Вибрана комплектація недоступна');
  const price = saved?.price ?? decor[selection.kind];
  if (!Number.isFinite(price) || price <= 0) throw new Error('Немає підтвердженої ціни');
  const composition = saved?.composition ?? (selection.kind === 'leaf' ? 'Полотно' : 'Полотно, коробка 80 мм, лиштва на одну сторону з крилом 30 мм');
  return {
    ...product,
    id: saved ? `configuration:${saved.id}` : `preview:gorgania:beskyd:${encodeURIComponent(JSON.stringify([selection.kind, selection.decor, selection.glass, selection.width]))}`,
    configurationId: saved?.id,
    orderProductId: saved?.productId,
    name: `${options.source.brand ?? 'Gorgania'} ${options.model} — ${selection.kind === 'leaf' ? 'полотно' : 'комплект'} · ${selection.decor}${selection.glass ? ` · ${(options.variantLabel ?? 'Скло').toLocaleLowerCase('uk-UA')} ${selection.glass}` : ''} · ${selection.width} × ${saved?.height ?? options.height} мм`,
    price, priceFrom: false, variants: 1, previewOnly: !saved,
    doorSelection: { ...selection },
    specs: [
      { key: 'Комплектація', label: 'Комплектація', value: composition },
      { key: 'Декор', label: 'Декор', value: selection.decor },
      ...(selection.glass ? [{ key: options.variantLabel ?? 'Скло', label: options.variantLabel ?? 'Скло', value: selection.glass }] : []),
      { key: 'Ширина полотна (мм)', label: 'Ширина полотна (мм)', value: String(selection.width) },
      { key: 'Висота (мм)', label: 'Висота (мм)', value: String(options.height) },
    ],
  };
}
