import { APIProvider, Map as GoogleMap } from '@vis.gl/react-google-maps';
import './App.css';

function App() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;


  const defaultCenter = { lat: 50.4501, lng: 30.5234 };

  return (
    <div className="app-container">
      
      <h2>Мапа ProfMax</h2>
      
      {/* Провайдер, який ініціалізує Google Maps API */}
      <APIProvider apiKey={apiKey}>
        <div style={{ width: '100%', height: '500px', borderRadius: '12px', overflow: 'hidden' }}>
          {/* Використовуємо GoogleMap замінь просто Map */}
          <GoogleMap
            defaultZoom={13}
            defaultCenter={defaultCenter}
            gestureHandling={'greedy'}
            disableDefaultUI={false}
          />
        </div>
      </APIProvider>
    </div>
  );
}

export default App;