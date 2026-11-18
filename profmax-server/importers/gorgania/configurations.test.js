const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeConfigurations } = require('./configurations');
const row = (overrides = {}) => ({ subcategory:'interior',sheet:'прайс Горганія',sku:'gorgania/test/blade',currency:'UAH',costOriginal:100,specs:{'Модель':'ТЕСТ','Декор':'білий','Скло':'біле / чорне','Ширина полотна (мм)':'600, 700','Висота (мм)':'2000'},...overrides });
test('expands explicit colours and sizes without hidden blocks', () => {
  const [model] = normalizeConfigurations([row(),row({subcategory:'hidden'})]);
  assert.equal(model.configurations.length,4);
  assert.deepEqual([...new Set(model.configurations.map(c=>c.glass))],['біле','чорне']);
  assert.equal(model.configurations[0].composition,'Лише полотно');
});
test('does not invent glass or widths for panel doors', () => {
  const input=row({sheet:'ЩИТОВІ'}); delete input.specs.Скло;
  const [model]=normalizeConfigurations([input]);
  assert.equal(model.variantLabel,'Молдинг');
  assert.equal(model.configurations[0].glass,'');
  delete input.specs['Ширина полотна (мм)'];
  assert.throws(()=>normalizeConfigurations([input]),/Missing explicit sizes/);
});
test('rejects conflicting source positions rather than silently overwriting', () => {
  assert.throws(()=>normalizeConfigurations([row(),row()]),/Duplicate configuration/);
  assert.throws(()=>normalizeConfigurations([row({costOriginal:0})]),/Invalid retail price/);
});
