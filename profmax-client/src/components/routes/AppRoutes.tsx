import { Routes, Route, Navigate } from 'react-router-dom';

// Імпортуємо наш Layout
import CustomerLayout from '../layouts/customer/customerLayout';

// Імпортуй свої сторінки, коли вони будуть готові (наприклад, HomePage)
import Home from '../pages/customer/home/Home';
import ChatPage from '../pages/customer/chat/ChatPage';
import CatalogPage from '../pages/customer/catalog/CatalogPage';
import {ProfilePage} from '../pages/shared/ProfilePage';

export default function AppRoutes() {
  return (
    <Routes>
      {/* 
        Головна обгортка для клієнтських сторінок.
        Усі дочірні маршрути усередині цього Route будуть 
        автоматично відображатися всередині <Outlet /> у CustomerLayout!
      */}
      <Route element={<CustomerLayout />}>
        {/* Головна сторінка */}
        <Route path="/" element={<Home />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/profile" element={<ProfilePage/>} />

        {/* Категорія й підрозділ — сегменти шляху, тому посилання на
            /catalog/doors/interior можна надіслати клієнту як є.
            Невідомі слаги сторінка сама зводить на рівень вище. */}
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/catalog/:category" element={<CatalogPage />} />
        <Route path="/catalog/:category/:subcategory" element={<CatalogPage />} />

        {/* Сюди ти зможеш додавати інші сторінки покупця в майбутньому:
        <Route path="/cart" element={<CartPage />} />
        */}
      </Route>

      {/* Дефолтний редірект, якщо сторінку не знайдено */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}