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

import type { ThemeMode, UserRole, OrderStatus } from '../../type';
import { SHOP_POINT, SHOP_TITLE, SHOP_ADDRESS } from '../../lib/company';
import styles from './mapSection.module.css';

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

export interface OrderMapProps {
  apiKey: string;
  mapId?: string;
  role?: UserRole; // Робимо опціональним (за замовчуванням 'CUSTOMER')
  orders?: OrderLocation[]; // Опціонально (порожній масив за замовчуванням)
  theme?: ThemeMode;
  onSelectOrder?: (order: OrderLocation) => void;
  onLocationPick?: (result: LocationPickResult) => void;
  initialCenter?: { lat: number; lng: number };
  height?: string; 
  width?: string;
}

// Координата, назва й адреса магазину живуть у company.ts для централізації:
// коли знадобляться вдруге (на карті майстра, у скасуванні замовлення),
// дані візьмуться звідти ж і не розійдуться.
const STORE_LOCATION = {
  lat: SHOP_POINT.lat,
  lng: SHOP_POINT.lng,
  title: SHOP_TITLE,
  address: SHOP_ADDRESS,
};

const DEFAULT_CENTER = SHOP_POINT;


const MapContent: React.FC<OrderMapProps> = ({
  mapId = '',
  role = 'CUSTOMER',
  orders = [],
  theme = 'light',
  onSelectOrder,
  onLocationPick,
  initialCenter = DEFAULT_CENTER,
}) => {
  const [selectedOrder, setSelectedOrder] = useState<OrderLocation | null>(null);
  // Закрите за замовчуванням: раніше було true, тому адреса магазину
  // розгорталася при кожному рендері й перекривала саму карту.
  // Тепер видно лише будиночок, а картка з адресою — по кліку.
  const [showStoreInfo, setShowStoreInfo] = useState<boolean>(false);
  const [pickedLocation, setPickedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [pickedAddress, setPickedAddress] = useState<string>('');
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);

  const geocodingLib = useMapsLibrary('geocoding');
  const [geocoder, setGeocoder] = useState<google.maps.Geocoder | null>(null);

  useEffect(() => {
    if (geocodingLib) {
      setGeocoder(new geocodingLib.Geocoder());
    }
  }, [geocodingLib]);

  const handleMapClick = (e: any) => {
    if (role !== 'CUSTOMER' || !e.detail.latLng) return;

    const lat = e.detail.latLng.lat;
    const lng = e.detail.latLng.lng;
    const coords = { lat, lng };

    setPickedLocation(coords);

    if (!geocoder) return;

    setIsGeocoding(true);
    geocoder.geocode({ location: coords }, (results, status) => {
      setIsGeocoding(false);
      const address =
        status === 'OK' && results && results[0]
          ? results[0].formatted_address
          : 'Адресу не визначено';

      setPickedAddress(address);
      if (onLocationPick) {
        onLocationPick({ lat, lng, address });
      }
    });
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
        return { background: '#C8A96E', glyph: '#97783e' };
    }
  };

  return (
    <Map
      defaultCenter={initialCenter}
      defaultZoom={13}
      mapId={mapId}
      colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
      onClick={handleMapClick}
      gestureHandling={'greedy'}
      disableDefaultUI={false}
    >
      {/* 🏢 СТАЛИЙ МАРКЕР МАГАЗИНУ */}
      <AdvancedMarker
        position={{ lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng }}
        onClick={() => setShowStoreInfo((isOpen) => !isOpen)}
        title={STORE_LOCATION.title}
      >
        {/* Той самий будиночок, що й у favicon, але суцільними кольорами:
            бляклий favicon.svg (opacity 0.1-0.5) добре читається як іконка
            вкладки, але губиться на світлій підкладці Google Maps. */}
        <img src="/map-marker.svg" alt={STORE_LOCATION.title} className={styles.storeMarkerIcon} />
      </AdvancedMarker>

      {/* 🏢 ІНФО-ВІКНО МАГАЗИНУ */}
      {showStoreInfo && (
        <InfoWindow
          position={{ lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng }}
          onCloseClick={() => setShowStoreInfo(false)}
        >
          <div style={{ padding: '4px', maxWidth: '200px' }}>
            <strong style={{ color: 'currentColor', fontSize: '13px' }}>{STORE_LOCATION.title}</strong>
            <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#555' }}>
              {STORE_LOCATION.address}
            </p>
          </div>
        </InfoWindow>
      )}

      {/* КЛІЄНТСЬКИЙ РЕЖИМ: Маркер вибору точки */}
      {role === 'CUSTOMER' && pickedLocation && (
        <AdvancedMarker position={pickedLocation}>
          <Pin background={'#EA4335'} borderColor={'#B31412'} glyphColor={'#FFF'} />
        </AdvancedMarker>
      )}

      {/* КЛІЄНТСЬКИЙ РЕЖИМ: Інфо-вікно вибраної адреси */}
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

      {/* МАРКЕРИ ЗАМОВЛЕНЬ (ДЛЯ МЕНЕДЖЕРІВ/ЗАМІРНИКІВ) */}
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
          </div>
        </InfoWindow>
      )}
    </Map>
  );
};

export const OrderMap: React.FC<OrderMapProps> = (props) => {
  return (
    <div
      className={styles.mapFrame}
      style={{ width: props.width || '600px', height: props.height || '300px' }}
    >
      <APIProvider apiKey={props.apiKey}>
        <MapContent {...props} />
      </APIProvider>
    </div>
  );
};
