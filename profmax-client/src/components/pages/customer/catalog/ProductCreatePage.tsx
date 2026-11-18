import { useNavigate, useSearchParams } from 'react-router-dom';
import ProductCreateModal from '../../../product/ProductCreateModal';
import { useNotifications } from '../../../../context/NotificationContext';

// ============================================================
//  ProductCreatePage — новий товар окремою сторінкою
//
//  Те саме, що зробили зі входом, заявкою на замір і характеристиками:
//  на великому екрані форма живе сторінкою, а не вікном поверх каталогу.
//  Причина та сама — у вікні широкому екрану нема де розвернутися, і
//  довга форма прокручувалася у вузькій колонці посеред порожнечі.
//
//  На телефоні лишається аркуш: там сторінка забрала б у менеджера місце
//  в каталозі, куди він одразу після збереження й повертається.
//
//  Розділ їде в адресі (?section=doors): менеджер відкриває форму саме
//  тоді, коли побачив, що потрібної позиції в ЦЬОМУ розділі немає.
// ============================================================

export default function ProductCreatePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { notify } = useNotifications();

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/catalog');
  };

  return (
    <ProductCreateModal
      variant="page"
      defaultSection={params.get('section') ?? undefined}
      onClose={goBack}
      onCreated={(product) => {
        notify(`Товар «${product.name}» додано`);
        // Каталог перечитає список сам: повернення сюди — це новий
        // монтаж сторінки, а отже й новий запит до сервера.
      }}
    />
  );
}
