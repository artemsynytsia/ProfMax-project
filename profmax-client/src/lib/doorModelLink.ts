import { vporteLink } from './vporte.catalog';
export function doorModelLink(id: string) {
  if(id.startsWith('nsd:'))return '/catalog/collections/nsd?model='+encodeURIComponent(id.slice(4));
  return id.startsWith('grand:') ? '/catalog/collections/grand?model='+encodeURIComponent(id.slice(6)) : vporteLink(id);
}
