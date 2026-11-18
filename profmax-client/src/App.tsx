import AppRoutes from './components/routes/AppRoutes';
import { NotificationProvider } from './context/NotificationContext';
import { ChatSocketProvider } from './context/ChatSocketContext';
import { CartProvider } from './context/CartContext';
import { PushPrompt } from './components/shared/PushPrompt';
import { LanguageProvider } from './context/LanguageContext';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
// Той самий значок, що в менеджера на кнопці повторного завантаження
// прайсу (ImportModal): кругова стрілка означає «спробувати ще раз».
import ReloadIcon from './assets/icons/reload.svg?react'

const AppCrashFallback = (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      minHeight: '100vh',
      padding: 24,
      textAlign: 'center',
      fontFamily: 'sans-serif',
      color: '#2C2A26',
      background: '#F9F7F4',
    }}
  >
    <h1 style={{ margin: 0, fontSize: 24 }}>Щось пішло не так</h1>
    <p style={{ margin: 0, maxWidth: 420 }}>
      Сталася неочікувана помилка. Спробуйте оновити сторінку.
    </p>
   
    <button
      type="button"
      onClick={() => window.location.reload()}
      style={{
        padding: '10px 24px',
        border: 'none',
        borderRadius: 999,
        background: '#3B4A3F',
        color: '#F9F7F4',
        fontSize: 15,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <ReloadIcon style={{ width: 18, height: 18, flexShrink: 0 }} />
      Оновити сторінку
    </button>
  </div>
);

export const App = () => (
  <ErrorBoundary fallback={AppCrashFallback}>
    <LanguageProvider>
      <NotificationProvider>
        {/* Кошик вище за сокет: тост «перейдіть до Замовлення» шле саме
            він, а notify живе в NotificationProvider. */}
        <CartProvider>
          <ChatSocketProvider>
            {import.meta.env.VITE_LOCAL_TEST === 'true' && <div role="status" style={{ padding: '8px 16px', background: '#edf2ed', color: '#24382a', textAlign: 'center', fontSize: 13 }}>Тестовий сайт · окрема локальна база · бойові замовлення не змінюються</div>}
            <AppRoutes />
            {import.meta.env.VITE_LOCAL_TEST !== 'true' && <PushPrompt />}
          </ChatSocketProvider>
        </CartProvider>
      </NotificationProvider>
    </LanguageProvider>
  </ErrorBoundary>
);

export default App;
