import { Routes, Route, Navigate } from 'react-router-dom';

// Імпортуй свої лейаути та сторінки, коли вони будуть готові
// import CustomerLayout from '../layouts/customerLayout';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Твої майбутні маршрути */}
      <Route path="/" element={<div>Головна сторінка ProfMax</div>} />
      
      {/* Дефолтний редірект, якщо сторінку не знайдено */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}