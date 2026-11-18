// Pure normalization: no database, filesystem or implicit retail markup.
function normalizeConfigurations(rows, source = {}) {
  const models = new Map();
  for (const row of rows) {
    if (row.subcategory !== 'interior' || !row.specs?.['Модель']) continue;
    const specs = row.specs;
    const model = specs['Модель'];
    const key = `${row.sheet}/${model}`;
    const widths = String(specs['Ширина полотна (мм)'] || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0);
    const height = Number(specs['Висота (мм)']);
    if (!widths.length || !Number.isInteger(height) || height <= 0) throw new Error(`Missing explicit sizes: ${key}`);
    if (!(row.costOriginal > 0) || row.currency !== 'UAH') throw new Error(`Invalid retail price: ${row.sku}`);
    const variantLabel = row.sheet === 'ЩИТОВІ' ? 'Молдинг' : /ДЗЕРКАЛ/.test(model) ? 'Дзеркало' : 'Скло';
    const rawVariant = String(specs['Молдинг'] ?? specs['Скло'] ?? '').trim();
    // Slash in this price list explicitly offers either glass colour at one price.
    const variants = rawVariant.includes(' / ') ? rawVariant.split(' / ').map(v => v.trim()) : [rawVariant];
    const kind = /\/blade$/.test(row.sku) ? 'leaf' : /\/set$/.test(row.sku) ? 'set' : null;
    if (!kind) throw new Error(`Unknown composition: ${row.sku}`);
    let group = models.get(key);
    if (!group) models.set(key, group = { key, model, sheet: row.sheet, variantLabel, prices: [], configurations: [] });
    const priceKey = row.sku;
    group.prices.push({ key: priceKey, price: row.costOriginal, row });
    const composition = kind === 'leaf' ? 'Лише полотно' : `Полотно, коробка 80 мм, ${row.sheet === 'ЩИТОВІ' ? 'лиштва' : 'лиштва з крилом 30 мм'} на одну сторону. Без добору.`;
    for (const variant of variants) for (const width of widths) group.configurations.push({
      priceKey, kind, decor: specs['Декор'], glass: variant, width_mm: width, height_mm: height, composition,
      source: { ...source, sheet: row.sheet, model, sourceRow: row.sourceRow, variantLabel, priceBasis: 'supplier-retail' },
    });
  }
  for (const model of models.values()) {
    const seen = new Set();
    for (const config of model.configurations) {
      const key = JSON.stringify([config.kind, config.decor, config.glass, config.width_mm, config.height_mm]);
      if (seen.has(key)) throw new Error(`Duplicate configuration: ${model.model} ${key}`);
      seen.add(key);
    }
  }
  return [...models.values()];
}
module.exports = { normalizeConfigurations };
