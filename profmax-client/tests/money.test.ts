import {test} from 'node:test';
import assert from 'node:assert/strict';
import {totalsByCurrency,formatCurrencyTotals,formatMoney,currencyOf} from '../src/lib/money.ts';
test('USD and UAH quantities have independent totals',()=>{
 const totals=totalsByCurrency([{price:8153,quantity:1,currency:'UAH'},{price:48,quantity:2,currency:'USD'}]);
 assert.deepEqual(totals,{UAH:8153,USD:96});
 assert.match(formatCurrencyTotals(totals),/96 USD/);
 assert.ok(!formatCurrencyTotals(totals).includes('8249'));
});
test('legacy UAH rows and fractional values keep cent accuracy',()=>{
 assert.deepEqual(totalsByCurrency([{price:'0.10',quantity:3},{price:0.2,quantity:1}]),{UAH:0.5});
 assert.equal(currencyOf(undefined),'UAH');
 assert.match(formatMoney(48,'USD'),/48 USD/);
 assert.ok(!formatMoney(48,'USD').includes('₴'));
});
test('invalid currencies and invalid amounts cannot become a total',()=>{
 assert.throws(()=>totalsByCurrency([{price:1,quantity:1,currency:'EUR'}]));
 assert.throws(()=>totalsByCurrency([{price:NaN,quantity:1}]));
 assert.throws(()=>totalsByCurrency([{price:1,quantity:1.5}]));
});
