import type { FilmDecorOption, Product } from '../type/product';

/** Every decor is a real supplier product, never a synthetic price/colour combination. */
export function withFilmDecor(product: Product, options: FilmDecorOption[], apiBase: string): Product {
  const selected = options.find(option => option.id === product.id);
  if (!selected) return product;
  return { ...product, filmDecorOptions: options, filmDecor: selected.decor,
    filmSwatchUrl: selected.swatch ? apiBase + selected.swatch : null,
    name: `${selected.name} · ${selected.decor}`, priceFrom: false,
    specs: [
      { key: 'Комплектація', label: 'Комплектація', value: 'Лише полотно' },
      ...product.specs.filter(spec => spec.key !== 'Комплектація'),
    ],
  };
}
