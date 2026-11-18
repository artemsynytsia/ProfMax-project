const registry=require('../local-data/terminus-film-published.json');
const variants=new Map(registry.groups.flatMap(group=>group.options.map(option=>[option.id,{group,option}])));
function terminusFilmSnapshot(productId,row){
 const match=variants.get(String(productId));if(!match)return null;const {group,option}=match;
 if(row.variant_extra?.['Модель']!==group.model||row.variant_extra?.['Серія']!==group.series||row.variant_extra?.['Декор']!==option.decor||row.variant_extra?.['Категорія покриття']!==option.coating)throw Object.assign(new Error('Декор змінився. Перевірте вибір дверей.'),{status:409});
 return {name:row.name+' · '+option.decor,image_url:row.image_url,kind:'leaf',decor:option.decor,coating:option.coating,glass:option.glass,composition:'Лише полотно',swatch_url:option.swatch,source:{brand:'Terminus',model:group.model,sheet:group.sheet,filename:registry.source,sha256:registry.sha256,row:option.sourceRow}};
}
module.exports={terminusFilmSnapshot};
