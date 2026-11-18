import { nsdProducts } from '../../../../lib/nsd.catalog';
import { useEffect, useState } from 'react';
import { searchProducts } from '../../../../lib/catalog.api';
import { vporteProducts } from '../../../../lib/vporte.catalog';
import { qdoorsProducts } from '../../../../lib/qdoors.catalog';
import { bulatProducts } from '../../../../lib/bulat.catalog';
import { grandProducts } from '../../../../lib/grand.catalog';
import type { Product } from '../../../../type/product';
import type { SortOption } from '../../../../type/catalog';

// Filters run over the complete active slice, never only the first visible page.
// Keep the existing public API and database SKUs intact.
const cache = new Map<string, { at: number; products: Product[] }>();
export function useDoorModels(subcategory: string, q: string, sort: SortOption, attempt: number) {
  const [state, setState] = useState<{ key: string; products: Product[]; loading: boolean; error: boolean }>({ key: '', products: [], loading: true, error: false });
  const key = JSON.stringify([subcategory, q, sort, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const cached = cache.get(key);
      if (cached && Date.now() - cached.at < 120000) return cached.products;
      const products: Product[] = [];
      const searchQueries=subcategory==='interior' && /^(modern|модерн)$/i.test(q.trim()) ? ['MODERN','Модерн'] : [q];
      for(const searchQuery of searchQueries){
      let offset = 0;
      while (!controller.signal.aborted) {
        const page = await searchProducts({ category: 'doors', subcategory, q:searchQuery, sort, limit: 200, offset }, controller.signal);
        if (controller.signal.aborted) return;
        products.push(...page.products);
        offset += page.products.length;
        if (offset >= page.total) break;
        if (!page.products.length) throw new Error('Incomplete catalogue response');
      }
      if (controller.signal.aborted) return;
      }
      if (subcategory === 'interior') products.push(...vporteProducts(q));
      if (subcategory === 'interior') products.push(...await grandProducts(q));
      if (subcategory === 'entrance') products.push(...await bulatProducts(q));
      if (subcategory==='entrance') products.push(...await qdoorsProducts(q));
      if (subcategory === 'interior') {
        const nsd=await nsdProducts(q);
        const names=new Set(nsd.map(p=>p.name.toLocaleLowerCase('uk-UA').replace(/[^\p{L}\p{N}]/gu,'')));
        for(let i=products.length-1;i>=0;i--){
          const p=products[i],brand=p.specs.find(s=>['Виробник','Бренд'].includes(s.label))?.value??'';
          if(p.specs.some(s=>(s.key??s.label)==='nsd_model_key')||(/^(?:НСД(?:\s+Двері)?|NSD(?:\s+DOORS)?)$/iu.test(brand)&&names.has(p.name.toLocaleLowerCase('uk-UA').replace(/[^\p{L}\p{N}]/gu,''))))products.splice(i,1);
        }
        products.push(...nsd);
      }
      const unique = [...new Map(products.map(p => [p.id, p])).values()];
      if (cache.size > 12) cache.delete(cache.keys().next().value!);
      cache.set(key, { at: Date.now(), products: unique });
      return unique;
    }
    void load().then(products => {
      if (products && !controller.signal.aborted) setState({ key, products, loading: false, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ key, products: [], loading: false, error: true });
    });
    return () => controller.abort();
  }, [key, subcategory, q, sort]);
  return state.key === key ? state : { products: [], loading: true, error: false };
}
