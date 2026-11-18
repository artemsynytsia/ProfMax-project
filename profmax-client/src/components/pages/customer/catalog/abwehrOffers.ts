export interface Offer {
 productId:number; sourceId:string; groupId:string; name:string; color:string; series:string;
 catalogStatus?:string; statusText?:string; specs?:Record<string,string>;
 variantLabel?:string; variantDifference?:string;
}
export function isCurrentOffer(row:Offer){return row.catalogStatus==='in_stock'||row.catalogStatus==='preorder';}
export function statusLabel(row:Offer){return row.catalogStatus==='in_stock'?'На складі виробника':row.catalogStatus==='preorder'?'Під замовлення':row.catalogStatus==='discontinued'?'Знято з виробництва':'Немає в актуальних пропозиціях';}
const differences=['Модель замків','Товщина полотна','Товщина коробу','Товщина накладок','Розмір дверей','Фурнітура','Особливості'];
export function describeOffers<T extends Offer>(rows:T[]):T[]{
 const active=rows.filter(isCurrentOffer);
 return active.map(row=>{
  const group=active.filter(r=>r.groupId===row.groupId);
  const keys=differences.filter(k=>new Set(group.map(r=>r.specs?.[k]||'Не зазначено')).size>1);
  const detail=keys.map(k=>`${k}: ${row.specs?.[k]||'Не зазначено'}`).join(' · ');
  const label=[row.color||row.name,statusLabel(row),detail].filter(Boolean).join(' · ');
  const same=group.filter(r=>[r.color||r.name,statusLabel(r),keys.map(k=>`${k}: ${r.specs?.[k]||'Не зазначено'}`).join(' · ')].filter(Boolean).join(' · ')===label);
  const ordinal=same.length>1?` · Пропозиція виробника ${same.findIndex(r=>r.productId===row.productId)+1}`:'';
  return {...row,variantLabel:label+ordinal,variantDifference:detail||(group.length>1?'Основні технічні характеристики збігаються. Відрізнятися можуть умови пропозиції; виробник не пояснює окремо причину різниці цін.':'')};
 });
}
