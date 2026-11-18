import catalog from '../data/vporte.json';
import type { Product } from '../type/product';

// Namespaced display IDs never enter /product/:id or the order API.
// VPorte uses its own preliminary configuration until database SKUs are assigned.
export function vporteLink(id: string) {
  return id.startsWith('vporte:') ? '/catalog/collections/vporte?model='+encodeURIComponent(id.slice(7)) : '/product/'+id;
}
export function vporteProducts(query = ''): Product[] {
  const normalize = (text: string) => text.toLowerCase().replace('оnda','onda');
  return catalog.products.filter(model => normalize('VPorte '+model.name).includes(normalize(query.trim()))).map(model => ({
    id: 'vporte:'+model.slug, name: model.name, imageUrl: model.image, imagePath: model.image,
    price: model.price, currency: 'UAH', priceNote: 'за полотно', inStock: false,
    categoryId: 'doors', subcategoryId: 'interior', previewOnly: true,
    specs: [{label:'Виробник',value:'VPorte'},{label:'Тип покриття',value:'Фарбування RAL / NCS'},{label:'Матеріал',value:'Масив'},{label:'Ціна за',value:'полотно'}],
  }));
}
