import {test} from 'node:test';
import assert from 'node:assert/strict';
import {refreshCartPrices,pricesChanged} from '../src/lib/cartPricing.ts';
import type {Product} from '../src/type/product.ts';
const product={id:'41',price:48,name:'Handle',currency:'UAH'} as Product;
test('legacy stale currency refreshes from server and requires review without losing selection',async()=>{
 const selected=[{product,quantity:2}];
 const refreshed=await refreshCartPrices(selected,async id=>{assert.equal(id,'41');return {...product,price:48,currency:'USD'}});
 assert.equal(refreshed[0].product.currency,'USD');assert.equal(refreshed[0].quantity,2);
 assert.equal(pricesChanged(selected,refreshed),true);assert.equal(selected[0].product.currency,'UAH');
 assert.equal(pricesChanged(refreshed,refreshed),false);
});
test('configuration identity remains while price refresh uses priced supplier product',async()=>{
 const selected=[{product:{...product,id:'configuration:42',configurationId:42,orderProductId:99,name:'Chosen exact configuration'},quantity:1}];
 const refreshed=await refreshCartPrices(selected,async id=>{assert.equal(id,'99');return {...product,price:8153}});
 assert.equal(refreshed[0].product.configurationId,42);assert.equal(refreshed[0].product.id,'configuration:42');assert.equal(refreshed[0].product.name,'Chosen exact configuration');assert.equal(refreshed[0].product.price,8153);
});
test('unavailable and failed refresh stop submission without mutating selection',async()=>{
 const selected=[{product,quantity:2}];
 await assert.rejects(refreshCartPrices(selected,async()=>{throw Error('unavailable')}));
 await assert.rejects(refreshCartPrices(selected,async()=>({...product,price:0})));
 assert.deepEqual(selected,[{product,quantity:2}]);
});
