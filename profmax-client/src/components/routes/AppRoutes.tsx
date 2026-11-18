import NsdModel from '../pages/customer/catalog/NsdModel';
import { lazy, Suspense } from 'react';
const WindowsCatalog = lazy(() => import('../pages/customer/catalog/WindowsCatalog'));
import ShuttersShowroom from '../pages/customer/catalog/ShuttersShowroom';
import { Routes, Route, Navigate } from 'react-router-dom';

// Імпортуємо наш Layout
import RoleLayout from '../layouts/RoleLayout';

// Імпортуй свої сторінки, коли вони будуть готові (наприклад, HomePage)
import HomeForRole from './HomeForRole';
import ChatPage from '../pages/customer/chat/ChatPage';
import CatalogPage from '../pages/customer/catalog/CatalogPage';
import VPorteCollection from '../pages/customer/catalog/VPorteCollection';
import GrandPreview from '../pages/customer/catalog/GrandPreview';
import OrdersPage from '../pages/customer/orders/OrdersPage';
import {ProfilePage} from '../pages/shared/ProfilePage';
import ManagerLayout from '../layouts/manager/managerLayout';
import ManagerHome from '../pages/manager/ManagerHome';
import WorkerLayout from '../layouts/worker/workerLayout';
import WorkerHome from '../pages/worker/WorkerHome';
import RequireRole from './RequireRole';
import InfoPage from '../pages/info/InfoPage';
import LoginPage from '../pages/shared/LoginPage';
import MeasurementPage from '../pages/customer/measurement/MeasurementPage';
import ProductPage from '../pages/customer/catalog/ProductPage';
import ProductCreatePage from '../pages/customer/catalog/ProductCreatePage';
import { INFO_SLUGS } from '../pages/info/info.content';

export default function AppRoutes() {
  return (
    <Routes>
      {/* 
        Головна обгортка для клієнтських сторінок.
        Усі дочірні маршрути усередині цього Route будуть 
        автоматично відображатися всередині <Outlet /> у CustomerLayout!
      */}
      <Route element={<RoleLayout />}>
        {/* Головна сторінка */}
        {/* Не Home напряму: менеджера з «/» ведемо в його панель — див.
            HomeForRole. Саме тут PWA і показувала йому вітрину. */}
        <Route path="/" element={<HomeForRole />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/profile" element={<ProfilePage/>} />

        {/* Категорія й підрозділ — сегменти шляху, тому посилання на
            /catalog/doors/interior можна надіслати клієнту як є.
            Невідомі слаги сторінка сама зводить на рівень вище. */}
        <Route path="/catalog/shutters" element={<ShuttersShowroom />} />
        <Route path="/catalog/shutters/all" element={<Navigate to="/catalog/shutters" replace />} />
        <Route path="/catalog/shutters/day-night" element={<Navigate to="/catalog/shutters?type=day-night#fabrics" replace />} />
        <Route path="/catalog/shutters/roller" element={<Navigate to="/catalog/shutters?type=roller#fabrics" replace />} />
        <Route path="/catalog/shutters/blackout" element={<Navigate to="/catalog/shutters?type=blackout#fabrics" replace />} />
        <Route path="/catalog/shutters/screen" element={<Navigate to="/catalog/shutters?type=screen#fabrics" replace />} />
        <Route path="/catalog/shutters/protective" element={<Navigate to="/catalog/shutters?type=screen#fabrics" replace />} />
        <Route path="/catalog/shutters/blinds" element={<Navigate to="/catalog/shutters" replace />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/catalog/collections/vporte" element={<VPorteCollection />} />
        <Route path="/catalog/collections/nsd" element={<NsdModel />} />
        <Route path="/catalog/collections/grand" element={<GrandPreview />} />
        <Route path="/catalog/windows/*" element={<Suspense fallback={<p role="status">ProfMax…</p>}><WindowsCatalog /></Suspense>} />
        <Route path="/catalog/:category" element={<CatalogPage />} />
        <Route path="/catalog/:category/:subcategory" element={<CatalogPage />} />

        {/* «Замовлення» в шапці й нижній панелі ведуть саме сюди. Доти
            маршрут стояв закоментованим, і обидва посилання мовчки
            зводили на головну через catch-all наприкінці. */}
        <Route path="/cart" element={<OrdersPage />} />

        {/* Про компанію й документи для покупця: «Про нас», контакти,
            оплата, гарантія, оферта, політика. Посилання — у футері. */}
        {INFO_SLUGS.map((slug) => (
          <Route key={slug} path={`/${slug}`} element={<InfoPage slug={slug} />} />
        ))}
      </Route>

      {/* Вхід і заявка на замір — окремі сторінки БЕЗ оболонки: ні
          шапки, ні футера, ні нижньої навігації. На них людина робить
          одну справу, і решта застосунку навколо тільки відвертає увагу.
          На телефоні сюди не ведуть — там лишилися нижні аркуші. */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/measurement" element={<MeasurementPage />} />
      {/* Характеристики товару — теж окрема сторінка. На телефоні картка
          відкриває аркуш, тож сюди ведуть лише великі екрани. */}
      <Route path="/product/:id" element={<ProductPage />} />
      {/* Форма нового товару — теж сторінка, і теж лише на великому
          екрані: на телефоні менеджер дістає той самий аркуш. */}
      <Route element={<RequireRole role="MANAGER" />}>
        <Route path="/catalog-new" element={<ProductCreatePage />} />
      </Route>

      {/* Панель менеджера. RequireRole тримає гостя й чужу роль назовні,
          але поки летить /api/auth/me — показує скелетон, а не редірект:
          інакше менеджера викидало б звідси при кожному оновленні. */}
      <Route element={<RequireRole role="MANAGER" />}>
        <Route element={<ManagerLayout />}>
          <Route path="/manager" element={<ManagerHome />} />
        </Route>
      </Route>

      {/* Виїзди майстра. Захист той самий, що в панелі менеджера:
          поки летить /api/auth/me, RequireRole показує скелетон, а не
          редірект — інакше майстра викидало б звідси при кожному
          оновленні сторінки. */}
      <Route element={<RequireRole role="WORKER" />}>
        <Route element={<WorkerLayout />}>
          <Route path="/worker" element={<WorkerHome />} />
        </Route>
      </Route>

      {/* Дефолтний редірект, якщо сторінку не знайдено */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
