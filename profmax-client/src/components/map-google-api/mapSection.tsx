/// <reference types="@types/google.maps" />
import React, { useState, useEffect } from 'react';

import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';

import styles from './mapSection.module.css';
import type { ThemeMode  } from '../../type';
import type { UserRole } from '../../type';
import type { OrderStatus } from '../../type';


export interface OrderLocation {
  id: string;
  lat: number;
  lng: number;
  address: string;
  clientName: string;
  status: OrderStatus;
  totalPrice?: number;
}

interface LocationPickResult {
  lat: number;
  lng: number;
  address: string;
}

interface OrderMapProps {
  apiKey: string;
  role: UserRole;
  orders: OrderLocation[];
  theme: ThemeMode; // замінити
  onSelectOrder?: (order: OrderLocation) => void;
  onLocationPick?: (result: LocationPickResult) => void; // Повертає координати ТА адресу
  initialCenter?: { lat: number; lng: number };
}

const DEFAULT_CENTER = { lat: 50.4501, lng: 30.5234 };

// Внутрішній вміст карти, який має доступ до хуків бібліотеки
const MapContent: React.FC<OrderMapProps> = ({
  role,
  orders,
  theme = 'light',
  onSelectOrder,
  onLocationPick,
  initialCenter = DEFAULT_CENTER,
}) => {
  const [selectedOrder, setSelectedOrder] = useState<OrderLocation | null>(null); 
  const [pickedLocation, setPickedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [pickedAddress, setPickedAddress] = useState<string>('');
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false); 

  // Отримуємо доступ до геокодера з бібліотеки Google Maps
  const geocodingLib = useMapsLibrary('geocoding');
  const [geocoder, setGeocoder] = useState<google.maps.Geocoder | null>(null);

  // Ініціалізуємо Geocoder при завантаженні бібліотеки
  useEffect(() => {
    if (geocodingLib) {
      setGeocoder(new geocodingLib.Geocoder());
    }
  }, [geocodingLib]);

  // Функція для зворотного геокодування (координати -> адреса)
  const handleMapClick = (e: any) => {
    if (role !== 'CUSTOMER' || !e.detail.latLng) return;

    const lat = e.detail.latLng.lat;
    const lng = e.detail.latLng.lng;
    const coords = { lat, lng };

    setPickedLocation(coords);

    if (!geocoder) return;

    setIsGeocoding(true);
    geocoder.geocode(
      { location: coords },
      (results, status) => {
        setIsGeocoding(false);
        if (status === 'OK' && results && results[0]) {
          const formattedAddress = results[0].formatted_address;
          setPickedAddress(formattedAddress);

          if (onLocationPick) {
            onLocationPick({ lat, lng, address: formattedAddress });
          }
        } else {
          const fallbackAddress = 'Адресу не визначено';
          setPickedAddress(fallbackAddress);
          if (onLocationPick) {
            onLocationPick({ lat, lng, address: fallbackAddress });
          }
        }
      }
    ); // <-- Ось тут було пропущено виклик закриття geocode()
  };

  const getMarkerColor = (status: OrderLocation['status']) => {
    switch (status) {
      case 'pending':
        return { background: '#FBBC04', glyph: '#B06000' };
      case 'in_progress':
        return { background: '#1A73E8', glyph: '#0D47A1' };
      case 'completed':
        return { background: '#34A853', glyph: '#137333' };
      default:
        return { background: '#EA4335', glyph: '#C5221F' };
    }
  };

  return (
    <Map
      defaultCenter={initialCenter}
      defaultZoom={12}
      mapId="AIzaSyDFG2aivULO82wNAH00l-fHmZGEWuuOfQU"
      colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
      onClick={handleMapClick}
      gestureHandling={'greedy'}
      disableDefaultUI={false}
    >
      {/* КЛІЄНТСЬКИЙ РЕЖИМ: Маркер вибору точки */}
      {role === 'CUSTOMER' && pickedLocation && (
        <AdvancedMarker position={pickedLocation}>
          <Pin background={'#EA4335'} borderColor={'#B31412'} glyphColor={'#FFF'} />
        </AdvancedMarker>
      )}

      {/* КЛІЄНТСЬКИЙ РЕЖИМ: Підказка над обраною точкою */}
      {role === 'CUSTOMER' && pickedLocation && (
        <InfoWindow position={pickedLocation}>
          <div style={{ padding: '6px', maxWidth: '200px', fontSize: '12px' }}>
            <strong>Обране місце доставки:</strong>
            <p style={{ margin: '4px 0 0 0', color: '#555' }}>
              {isGeocoding ? 'Визначення адреси...' : pickedAddress}
            </p>
          </div>
        </InfoWindow>
      )}

      {/* РЕЖИМ МЕНЕДЖЕРА / ЗАМІРНИКА / МОНТАЖНИКА */}
      {role !== 'CUSTOMER' &&
        orders.map((order) => {
          const colors = getMarkerColor(order.status);
          return (
            <AdvancedMarker
              key={order.id}
              position={{ lat: order.lat, lng: order.lng }}
              onClick={() => {
                setSelectedOrder(order);
                if (onSelectOrder) onSelectOrder(order);
              }}
            >
              <Pin background={colors.background} glyphColor={colors.glyph} borderColor={'#FFF'} />
            </AdvancedMarker>
          );
        })}

      {/* Інфо-вікно для існуючих замовлень */}
      {selectedOrder && (
        <InfoWindow
          position={{ lat: selectedOrder.lat, lng: selectedOrder.lng }}
          onCloseClick={() => setSelectedOrder(null)}
        >
          <div style={{ padding: '8px', color: '#1a1a1a', maxWidth: '220px' }}>
            <h4 style={{ margin: '0 0 6px 0', fontSize: '14px' }}>Замовлення #{selectedOrder.id}</h4>
            <p style={{ margin: '0 0 4px 0', fontSize: '12px' }}>
              <strong>Клієнт:</strong> {selectedOrder.clientName}
            </p>
            <p style={{ margin: '0 0 4px 0', fontSize: '12px' }}>
              <strong>Адреса:</strong> {selectedOrder.address}
            </p>
            {selectedOrder.totalPrice !== undefined && (
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#2e7d32', fontWeight: 'bold' }}>
                Сума: {selectedOrder.totalPrice} грн
              </p>
            )}
          </div>
        </InfoWindow>
      )}
    </Map>
  );
};

// Головний компонент-обгортка з APIProvider
export const OrderMap: React.FC<OrderMapProps> = (props) => {
  return (
    <div style={{ width: '100%', height: '500px', borderRadius: '12px', overflow: 'hidden' }}>
      <APIProvider apiKey={props.apiKey}>
        <MapContent {...props} />
      </APIProvider>
    </div>
  );
}; 