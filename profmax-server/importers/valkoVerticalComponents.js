// Only the two verified accessories from the misleading colour-group heading.
const COMPONENTS = [
  { id: 3298, label: 'Карниз 43х25 мм', name: 'Карниз для вертикальних жалюзі 43×25 мм', unit: 'lm', size: '43×25 мм', type: 'Карниз' },
  { id: 3299, label: 'Кронштейн 128х56 мм', name: 'Кронштейн для вертикальних жалюзі 128×56 мм', unit: 'item', size: '128×56 мм', type: 'Кронштейн' },
];
const OLD_NAME = 'Вертикальні жалюзі Три і більше колірні';
const OLD_GROUP = 'Три і більше колірні';
function componentFor(sheet, group, label) {
  return sheet === 'вертикальні жалюзі' && group === OLD_GROUP
    ? COMPONENTS.find(item => item.label === label) : undefined;
}
function componentSpecs(item) {
  return { 'Тип комплектуючого': item.type, 'Розмір': item.size, 'Призначення': 'Для вертикальних жалюзі' };
}
module.exports = { COMPONENTS, OLD_NAME, OLD_GROUP, componentFor, componentSpecs };
