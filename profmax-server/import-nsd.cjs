const fs=require('fs'),path=require('path');
const catalogPath=process.env.NSD_CATALOG_PATH||(fs.existsSync(path.join(__dirname,'catalog.json'))?path.join(__dirname,'catalog.json'):path.resolve(__dirname,'../windows-v2/public/nsd/catalog.json'));
const composition=kind=>kind==='leaf'?'Полотно':'Полотно + 2,5 телескопічної коробки + 2,5 лиштви 70 мм на одну сторону; без фурнітури й монтажу';
async function importNsd(db,catalog=JSON.parse(fs.readFileSync(catalogPath))){
 await db.query('BEGIN');
 try{
 await db.query(`CREATE TABLE IF NOT EXISTS nsd_product_binding (key TEXT PRIMARY KEY,product_id INTEGER NOT NULL UNIQUE REFERENCES product(id),model_key TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('model','priced')))`);
 let category=(await db.query("SELECT id FROM category WHERE type='doors' ORDER BY id LIMIT 1")).rows[0];
 if(!category)category=(await db.query("INSERT INTO category(type,display_name) VALUES('doors','Двері') RETURNING id")).rows[0];
 async function product(key,m,role,price,name){
  let row=(await db.query('SELECT product_id FROM nsd_product_binding WHERE key=$1',[key])).rows[0];
  if(!row){const p=(await db.query('INSERT INTO product(category_id,name,sale_price,catalog_price_amount,catalog_price_currency,image_url) VALUES($1,$2,$3,$3,\'UAH\',$4) RETURNING id',[category.id,name,price,m.image])).rows[0];row={product_id:p.id};await db.query('INSERT INTO nsd_product_binding(key,product_id,model_key,role) VALUES($1,$2,$3,$4)',[key,p.id,m.id,role]);}
  else await db.query("UPDATE product SET name=$2,sale_price=$3,catalog_price_amount=$3,catalog_price_currency='UAH',image_url=$4,is_active=true,updated_at=now() WHERE id=$1",[row.product_id,name,price,m.image]);
  const extra={subcategory:role==='model'?'interior':'nsd-component','Виробник':'НСД','Модель':m.name,'Колекція':m.collection,'Тип покриття':'Натуральний шпон','nsd_model_key':m.id};
  await db.query('DELETE FROM product_characteristic WHERE product_id=$1',[row.product_id]);
  await db.query('INSERT INTO product_characteristic(product_id,material,extra) VALUES($1,$2,$3)',[row.product_id,'Натуральний шпон дуба',JSON.stringify(extra)]);
  return row.product_id;
 }
 let configurations=0;
 for(const m of catalog.products){
  const modelId=await product(m.id,m,'model',m.leaf,`НСД ${m.name}`);
  await db.query('UPDATE product_configuration SET is_active=false WHERE model_product_id=$1',[modelId]);
  const rows=[];
  for(const v of m.variants)for(const kind of ['leaf','set']){
   const price=kind==='leaf'?v.leaf:v.block;
   const productId=await product(`${m.id}/${v.groupId}/${kind}`,m,'priced',price,`НСД ${m.name} · ${v.groupId} · ${kind==='leaf'?'полотно':'блок'}`);
   for(const color of catalog.colors.filter(c=>c.groupId===v.groupId))for(const width of [600,700,800,900])rows.push({product_id:productId,kind,decor:color.name,glass:'',width_mm:width,height_mm:2000,composition:composition(kind),source:{brand:'НСД',model:m.name,modelKey:m.id,filename:'NSD doors роздріб від 10.08.26.pdf',date:catalog.priceDate,sheet:`сторінка ${m.sourcePage}`,sha256:catalog.sourceSha256,priceBasis:'supplier-retail',catalogSha256:catalog.sourceSha256,groupId:v.groupId,components:kind==='set'?v.components:null,standardGlazing:m.glazing}});
  }
  await db.query(`INSERT INTO product_configuration(model_product_id,product_id,kind,decor,glass,width_mm,height_mm,composition,source,is_active)
   SELECT $1,x.product_id,x.kind,x.decor,x.glass,x.width_mm,x.height_mm,x.composition,x.source,true FROM jsonb_to_recordset($2::jsonb) AS x(product_id int,kind text,decor text,glass text,width_mm int,height_mm int,composition text,source jsonb)
   ON CONFLICT(model_product_id,kind,decor,glass,width_mm,height_mm) DO UPDATE SET product_id=EXCLUDED.product_id,composition=EXCLUDED.composition,source=EXCLUDED.source,is_active=true`,[modelId,JSON.stringify(rows)]);
  configurations+=rows.length;
 }
 await db.query('COMMIT');return {models:catalog.products.length,configurations};
 }catch(e){await db.query('ROLLBACK');throw e;}
}
module.exports={importNsd};
if(require.main===module){if(process.env.NSD_IMPORT_APPLY!=='yes')throw Error('Для запису потрібне явне NSD_IMPORT_APPLY=yes. Перевірте цільову базу.');const {Client}=require('pg');const db=new Client({host:process.env.PGHOST||process.env.DB_HOST,port:Number(process.env.PGPORT||process.env.DB_PORT||5432),database:process.env.PGDATABASE||process.env.DB_DATABASE,user:process.env.PGUSER||process.env.DB_USER,password:process.env.PGPASSWORD||process.env.DB_PASSWORD});(async()=>{await db.connect();try{console.log(await importNsd(db));}finally{await db.end();}})().catch(e=>{console.error(e.message);process.exitCode=1;});}
