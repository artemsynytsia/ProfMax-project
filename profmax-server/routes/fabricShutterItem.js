const fabrics=require('./fabricShuttersProducts.json');
const rates=require('./fabricShuttersRates.json');
const {calculateShutter}=require('./fabricShutterCalculation');
const fail=message=>Object.assign(new Error(message),{status:409});
function normalizeFabricSelection(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw fail('Некоректна комплектація ролети.');
 const {fabricId,widthMm,heightMm,system,color}=value;
 if(typeof fabricId!=='string'||!fabrics.some(x=>x.id===fabricId)||![widthMm,heightMm].every(n=>Number.isSafeInteger(n)&&n>0)||typeof system!=='string'||typeof color!=='string'||system.length>120||color.length>80)throw fail('Некоректна комплектація ролети.');
 return {fabricId,widthMm,heightMm,system,color};
}
function quoteFabricShutter(value){
 const selection=normalizeFabricSelection(value);
 const fabric=fabrics.find(x=>x.id===selection.fabricId);
 const rate=rates[selection.fabricId]?.options.find(x=>x.system===selection.system&&x.color===selection.color);
 if(!rate)throw fail('Система або колір механізму недоступні.');
 const result=calculateShutter(String(selection.widthMm/10),String(selection.heightMm/10),rate,fabric.name);
 if(result.total===undefined)throw fail(result.error);
 const key=JSON.stringify(Object.values(selection));
 return {productId:900000+Number(fabric.id),price:result.total,price_currency:'EUR',snapshot:{kind:'fabric_shutter',selection_key:key,selection,
 name:`${fabric.name} · ${selection.widthMm} × ${selection.heightMm} мм · ${selection.system} · ${selection.color}`,
 image_url:fabric.image,currency:'EUR',decor:fabric.name,
 composition:`Тканина: ${fabric.name} · ${selection.widthMm} × ${selection.heightMm} мм · Система: ${selection.system} · Колір механізму: ${selection.color} · ${result.billedArea} м² × ${rate.rate} €/м²`,
 price_unit:'piece',rate:rate.rate,billed_area:result.billedArea,source:fabric.sourcePage}};
}
async function resolveFabricShutter(client,item){
 const quote=quoteFabricShutter(item.fabric_shutter);
 if(quote.productId!==item.product_id)throw fail('Тканина не відповідає товару.');
 const {rows}=await client.query(`SELECT id FROM product WHERE id=$1 AND is_active FOR SHARE`,[quote.productId]);
 if(!rows.length)throw fail('Тканина недоступна.');
 return {...item,price:quote.price,price_currency:quote.price_currency,snapshot:quote.snapshot};
}
module.exports={normalizeFabricSelection,quoteFabricShutter,resolveFabricShutter};
