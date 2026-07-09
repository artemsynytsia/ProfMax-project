import { BrowserRouter } from 'react-router-dom';
import { APIProvider } from '@vis.gl/react-google-maps';
import AppRoutes from './components/routes/AppRoutes';
import './App.css';

function App() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  return (
    <BrowserRouter>
      {/* Ініціалізуємо Google API один раз для всього додатка */}
      <APIProvider apiKey={apiKey}>
        {/* Запускаємо маршрутизатор сторінок */}
        <AppRoutes />
      </APIProvider>
    </BrowserRouter>
  );
}

export default App;