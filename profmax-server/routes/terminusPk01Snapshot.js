const registry=require('../local-data/terminus-pk01.json');
function terminusPk01Snapshot(productId,row){
 const group=registry.groups[0], option=group.options.find(option=>option.id===String(productId));
 if(!option)return null;
 if(row.variant_extra?.['Модель']!=='ПК-01'||row.variant_extra?.['Серія']!=='Двері LITE'||row.variant_extra?.['Декор']!==option.decor||row.variant_extra?.['Категорія покриття']!==option.coating)throw Object.assign(new Error('Декор змінився. Перевірте вибір дверей.'),{status:409});
 return {name:row.name+' · '+option.decor,image_url:row.image_url,kind:'leaf',decor:option.decor,coating:option.coating,glass:option.glass,composition:'Лише полотно',swatch_url:option.swatch,source:{brand:'Terminus',model:group.model,sheet:group.sheet,filename:registry.source,sha256:registry.sha256,row:option.sourceRow}};
}
module.exports={terminusPk01Snapshot};
