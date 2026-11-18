import research from './windows.research.json';
export type LocalText = { uk: string; en: string };
export type WindowType = 'pvc' | 'aluminium' | 'hybrid';
export interface WindowBrand { slug: string; name: string; published: boolean; description: LocalText }
export interface WindowVariant {
  supplier: string | null; source: string; relatedSource?: string; depth: number | null;
  chambers: string | null; seals: string | null; glazing: string | null; notes: string;
  conflict?: string; checkedAt: string; referenceOnly?: boolean;
}
export interface WindowSystem {
  id: string; slug: string; brand: string; brandName: string; type: WindowType; opening: 'window' | 'sliding'; legacyTypes?: string[]; name: string;
  published: boolean; depth: number | null; chambers: string | null; seals: string | null;
  glazing: string | null; material: string; thermal: string; image?: string; imageUrl?: string | null;
  hasConflict: boolean; variants: WindowVariant[]; suppliers: string[]; sources: string[];
}
export const windowResearch = research;
export const windowSystems = research.systems as WindowSystem[];
export const windowBrands: WindowBrand[] = [...new Map(windowSystems.map(s => [s.brand, {
  slug: s.brand, name: s.brandName, published: true,
  description: {uk: `Профільні системи ${s.brandName}. Порівняйте конструкцію, скління та варіанти виконання.`,en: `${s.brandName} profile systems. Compare construction, glazing and configurations.`},
}])).values()];
export const WINDOW_TYPES: {slug: WindowType; label: LocalText; hint: LocalText}[] = [
  {slug:'pvc',label:{uk:'Металопластикові',en:'PVC windows'},hint:{uk:'ПВХ та композитні профілі для вікон',en:'PVC and composite window profiles'}},
  {slug:'aluminium',label:{uk:'Алюмінієві',en:'Aluminium'},hint:{uk:'Теплі та холодні системи з алюмінію',en:'Thermal-break and non-thermal aluminium systems'}},
  {slug:'hybrid',label:{uk:'Гібридні',en:'Hybrid windows'},hint:{uk:'Поєднання ПВХ та алюмінію в одній конструкції',en:'PVC and aluminium combined in one construction'}},
];
export function publishedWindowSystems(systems: readonly WindowSystem[] = windowSystems, brands: readonly WindowBrand[] = windowBrands) {
  return systems.filter(s => s.published && brands.some(b => b.published && b.slug === s.brand));
}
export function visibleWindowTypes(systems: readonly WindowSystem[] = windowSystems, brands: readonly WindowBrand[] = windowBrands): string[] {
  const all=publishedWindowSystems(systems,brands); return WINDOW_TYPES.filter(t=>all.some(s=>s.type===t.slug)).map(t=>t.slug);
}
export function visibleWindowBrands(type?: string, systems: readonly WindowSystem[] = windowSystems, brands: readonly WindowBrand[] = windowBrands) {
  const all=publishedWindowSystems(systems,brands); return brands.filter(b=>b.published&&all.some(s=>(!type||s.type===type)&&s.brand===b.slug));
}
export function windowSystemPath(s: WindowSystem) { return `/catalog/windows/${s.type}/${s.brand}/${s.slug}`; }
export function systemLabel(s: WindowSystem) { return s.name.toLocaleLowerCase().startsWith(s.brandName.toLocaleLowerCase())?s.name:`${s.brandName} ${s.name}`; }
export interface WindowFilters { opening?: string; type?: string; brand?: string; company?: string; depth?: string; thermal?: string; q?: string; sort?: string }
export function filterWindowSystems(filters: WindowFilters, systems = publishedWindowSystems()) {
  const q=(filters.q||'').toLocaleLowerCase().trim();
  const brandOrder=new Map(windowBrands.map((brand,index)=>[brand.slug,index]));
  return systems.filter(s=>(!filters.type||s.type===filters.type)&&(!filters.opening||s.opening===filters.opening)&&(!filters.brand||s.brand===filters.brand)&&(!filters.company||s.suppliers.includes(filters.company))&&(!filters.depth||String(s.depth)===filters.depth)&&(!filters.thermal||s.thermal===filters.thermal)&&(!q||`${systemLabel(s)} ${s.slug}`.toLocaleLowerCase().includes(q))).sort((a,b)=>{
    if(filters.sort==='name')return systemLabel(a).localeCompare(systemLabel(b),'uk');
    if(filters.sort==='depth_asc'||filters.sort==='depth_desc'){
      if(a.depth===null)return b.depth===null?0:1;if(b.depth===null)return -1;
      return (a.depth-b.depth)*(filters.sort==='depth_desc'?-1:1);
    }return (brandOrder.get(a.brand)??Number.MAX_SAFE_INTEGER)-(brandOrder.get(b.brand)??Number.MAX_SAFE_INTEGER);
  });
}
export function comparisonFromIds(ids: string[], systems = publishedWindowSystems()) {
  const selected=[...new Set(ids)].map(id=>systems.find(s=>s.id===id)).filter((s):s is WindowSystem=>!!s);
  return selected.filter(s=>s.type===selected[0]?.type&&s.opening===selected[0]?.opening).slice(0,3);
}

/** Keep previously shared sliding and AluConnect URLs usable. */
export function legacyWindowRedirect(type?: string, brand?: string, slug?: string) {
  if(type==='sliding'){
    const item=publishedWindowSystems().find(s=>s.brand===brand&&s.slug===slug&&s.opening==='sliding');
    if(item)return windowSystemPath(item);
    const query=new URLSearchParams({opening:'sliding'});if(brand)query.set('brand',brand);
    return '/catalog/windows?'+query;
  }
  const item=publishedWindowSystems().find(s=>s.brand===brand&&s.slug===slug&&s.type!==type&&s.legacyTypes?.includes(type||''));
  return item?windowSystemPath(item):undefined;
}
