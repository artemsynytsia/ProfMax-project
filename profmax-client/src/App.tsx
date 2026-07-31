import { useState } from 'react';
import { OrderMap } from './components/map-google-api/mapSection'; 
import type { UserRole, OrderLocation, LocationPickResult } from './type'; 
import CustomerLayout from './components/layouts/customer/customerLayout';

// --- Координати магазину "ProfMax" (ТЦ Проспект, м. Чернівці) ---
const STORE_LOCATION: OrderLocation = {
  id: 'store-main',
  lat: 48.2721, // Координати ТЦ Проспект
  lng: 25.9392,
  address: 'м. Чернівці, проспект Незалежності, ТЦ Проспект',
  clientName: 'Магазин ProfMax',
  status: 'completed',
};

// --- Фейкові замовлення для панелі менеджера/працівника (м. Чернівці) ---
const MOCK_ORDERS: OrderLocation[] = [
  {
    id: '101',
    lat: 48.2852,
    lng: 25.9351,
    address: 'м. Чернівці, вул. Головна, 120',
    clientName: 'Олексій',
    status: 'pending',
  },
  {
    id: '102',
    lat: 48.2680,
    lng: 25.9510,
    address: 'м. Чернівці, вул. Героїв Майдану, 55',
    clientName: 'Марія',
    status: 'in_progress',
    totalPrice: 4200,
  },
];

export const App = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [role, setRole] = useState<UserRole>('CUSTOMER');
  const [isStoreMode, setIsStoreMode] = useState<boolean>(true); // Перемикач: Головна (Магазин) vs Замовлення
  const [selectedAddress, setSelectedAddress] = useState<string>('');

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  // Початковий центр карти — Чернівці, ТЦ Проспект
  const initialCenter = { lat: 48.2721, lng: 25.9392 };

  // Логіка відображення маркерів:
  // Якщо режим Магазину -> показуємо ТІЛЬКИ магазин
  // Якщо режим Замовлень -> показуємо замовлення (без магазину)
  const activeOrders = isStoreMode ? [STORE_LOCATION] : MOCK_ORDERS;

  return (
    <CustomerLayout/>
    










    /* <div
      style={{
        padding: '32px',
        maxWidth: '1000px',
        margin: '0 auto',
        backgroundColor: theme === 'dark' ? '#18191A' : '#F9F7F4',
        color: theme === 'dark' ? '#E8E6E1' : '#2C2A26',
        minHeight: '100vh',
        transition: 'all 0.3s ease',
      }}
    >
      <header style={{ marginBottom: '24px' }}>
        <h2>Тестування карти ProfMax</h2>

       
        <div style={{ display: 'flex', gap: '16px', marginTop: '16px', flexWrap: 'wrap' }}>
          <div>
            <label style={{ marginRight: '8px' }}>Режим сторінки:</label>
            <select
              value={isStoreMode ? 'store' : 'orders'}
              onChange={(e) => setIsStoreMode(e.target.value === 'store')}
              style={{ padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="store">Головна сторінка (Локація магазину)</option>
              <option value="orders">Панель замовлень</option>
            </select>
          </div>

          <div>
            <label style={{ marginRight: '8px' }}>Тема:</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
              style={{ padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="light">Світла</option>
              <option value="dark">Темна</option>
            </select>
          </div>

          <div>
            <label style={{ marginRight: '8px' }}>Роль:</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              style={{ padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="CUSTOMER">Клієнт</option>
              <option value="MANAGER">Менеджер</option>
              <option value="WORKER">Замірник / Монтажник</option>
            </select>
          </div>
        </div>
      </header>

      <main>
        <OrderMap
          apiKey={apiKey}
          role={role}
          orders={activeOrders}
          theme={theme}
          initialCenter={initialCenter}
          onLocationPick={(result: LocationPickResult) => { // Явно вказано тип
            console.log('Обрано точку клієнтом:', result);
            setSelectedAddress(result.address);
          }}
          onSelectOrder={(order: OrderLocation) => { // Явно вказано тип
            console.log('Вибрано картку:', order);
          }}
        />

        {role === 'CUSTOMER' && !isStoreMode && (
          <div style={{ marginTop: '16px', padding: '12px', border: '1px solid #C8A96E', borderRadius: '8px' }}>
            <strong>Обрана адреса доставки:</strong>{' '}
            {selectedAddress || 'Клікніть на карту, щоб обрати точку'}
          </div>
        )}
      </main>
    </div> */
  );
};

export default App;