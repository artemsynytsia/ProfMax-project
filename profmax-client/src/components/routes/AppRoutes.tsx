import { Routes, Route, Navigate } from 'react-router-dom';

// Імпортуємо наш Layout
import CustomerLayout from '../layouts/customer/customerLayout';

// Імпортуй свої сторінки, коли вони будуть готові (наприклад, HomePage)
// import HomePage from '../pages/HomePage';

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
        <Route path="/" element={<div>Головна сторінка ProfMax</div>} />
        
        {/* Сюди ти зможеш додавати інші сторінки покупця в майбутньому:
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/cart" element={<CartPage />} /> 
        */}
      </Route>

      {/* Дефолтний редірект, якщо сторінку не знайдено */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}