import { useSyncExternalStore } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useUser } from '../../../../hooks/useUser';
import { visibleWindowTypes } from './windows.data';
import { CATEGORIES, type CatalogCategory } from './catalog.taxonomy';

type Inventory = { categories: { category: string; total: number; subcategories: Record<string, number> }[] };
const localGroups = CATEGORIES.filter(group => group.slug === 'windows' || group.slug === 'doors' || group.slug === 'shutters').map(group => ({ ...group, subcategories: group.slug === 'shutters' ? group.subcategories.filter(slug => slug !== 'components') : group.slug === 'windows' ? visibleWindowTypes() : ['interior', 'entrance'] }));
let visible: readonly CatalogCategory[] = localGroups;
let updated = 0;
let fetching = false;
const listeners = new Set<() => void>();
const ttl = 60_000;
let timer: ReturnType<typeof setInterval>;

async function refresh() {
  if (fetching || Date.now() - updated < ttl || document.hidden) return;
  fetching = true;
  try {
    const inventory = await apiFetch<Inventory>('/api/products/availability');
    const next = CATEGORIES.map(group => {
      const counts = inventory.categories.find(row => row.category === group.slug);
      // Interior doors also contain the client-side VPorte and Grand collections.
      const subcategories = group.subcategories.filter(slug =>
        group.slug === 'shutters' && slug !== 'components' ? true : group.slug === 'windows' ? visibleWindowTypes().includes(slug) : (group.slug === 'doors' && ['interior','entrance'].includes(slug)) || (counts?.subcategories[slug] ?? 0) > 0);
      return { ...group, subcategories };
    }).filter(group => group.subcategories.length > 0);
    visible = next;
    updated = Date.now();
  } catch {
    // Retain the last known inventory; hide empty sections on request failure.
  } finally {
    fetching = false;
    listeners.forEach(notify => notify());
  }
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    void refresh();
    timer = setInterval(refresh, ttl);
    document.addEventListener('visibilitychange', refresh);
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    }
  };
}
export function useVisibleCatalog(): readonly CatalogCategory[] {
  const groups = useSyncExternalStore(subscribe, () => visible);
  const { isManager } = useUser();
  return isManager ? CATEGORIES : groups;
}
