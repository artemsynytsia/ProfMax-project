import type { FunctionComponent, SVGProps } from 'react';
import type { CategorySlug, SortOption } from '../../../../type/catalog';

import DoorsIcon from '../../../../assets/icons/cat-doors.svg?react';
import WindowsIcon from '../../../../assets/icons/cat-windows.svg?react';
import ShuttersIcon from '../../../../assets/icons/cat-shutters.svg?react';
import NetsIcon from '../../../../assets/icons/cat-nets.svg?react';
import HandlesIcon from '../../../../assets/icons/handles.svg?react';
import WindowsillsIcon from '../../../../assets/icons/windowsill.svg?react';

// ============================================================
//  catalog.taxonomy.ts — структура каталогу в одному місці
//
//  Тут лише слаги, іконки та зв'язок з базою. Підписи українською
//  та англійською — в Catalog.copy.ts, щоб додавання мови не змушувало
//  чіпати структуру, а перейменування розділу — словники.
// ============================================================

type IconComponent = FunctionComponent<SVGProps<SVGSVGElement>>;

export interface CatalogCategory {
  slug: CategorySlug;
  Icon: IconComponent;
  /** Слаги підкатегорій у порядку показу. */
  subcategories: readonly string[];
}

export const CATEGORIES: readonly CatalogCategory[] = [
  {
    slug: 'doors',
    Icon: DoorsIcon,
    subcategories: ['interior', 'entrance', 'balcony', 'sliding', 'hidden'],
  },
  {
    slug: 'windows',
    Icon: WindowsIcon,
    subcategories: ['pvc', 'aluminium', 'hybrid', 'wood', 'panoramic', 'roof'],
  },
  {
    slug: 'shutters',
    Icon: ShuttersIcon,
    subcategories: ['all', 'day-night', 'roller', 'blackout', 'screen', 'components'],
  },
  {
    slug: 'nets',
    Icon: NetsIcon,
    subcategories: ['frame', 'sliding', 'roller', 'pet'],
  },
  {
    slug: 'handles',
    Icon: HandlesIcon,
    subcategories: ['door', 'window', 'locks', 'hinges'],
  },
  {
    slug: 'windowsills',
    Icon: WindowsillsIcon,
    subcategories: ['pvc', 'stone', 'wood', 'outer'],
  },
] as const;

export const SORT_OPTIONS: readonly SortOption[] = [
  'popular',
  'price_asc',
  'price_desc',
  'new',
] as const;

/** Категорія за слагом; undefined для невідомого слага (тоді редірект). */
export function findCategory(slug: string | undefined): CatalogCategory | undefined {
  if (!slug) return undefined;
  return CATEGORIES.find((category) => category.slug === slug);
}

/** Чи належить підкатегорія саме цій категорії. Слаги повторюються між
 *  категоріями (`sliding` є і в дверях, і в сітках), тому перевіряти
 *  підкатегорію у відриві від категорії не можна. */
export function hasSubcategory(category: CatalogCategory | undefined, slug: string | undefined): boolean {
  if (!category || !slug) return false;
  return category.subcategories.includes(slug);
}
