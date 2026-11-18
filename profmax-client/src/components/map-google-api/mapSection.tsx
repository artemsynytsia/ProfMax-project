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

/**
 * Заявка, як її передає картка: координат може ще не бути.
 *
 * Координати в заявку кладе сервер, геокодуючи адресу своїм ключем. Коли
 * той ключ відхилено (або заявка давня), у базі лишається null — і доти
 * карта менеджера й майстра просто не малювалася. Тепер карта сама
 * знаходить адресу браузерним ключем, який працює.
 */
export type OrderInput = Omit<OrderLocation, 'lat' | 'lng'> & {
  lat?: number | null;
  lng?: number | null;
};

interface LocationPickResult {
  lat: number;
  lng: number;
  address: string;
}

export interface OrderMapProps {
  apiKey: string;
  mapId?: string;
  role?: UserRole; // Робимо опціональним (за замовчуванням 'CUSTOMER')
  orders?: OrderInput[]; // Опціонально (порожній масив за замовчуванням)
  theme?: ThemeMode;
  onSelectOrder?: (order: OrderLocation) => void;
  onLocationPick?: (result: LocationPickResult) => void;
  initialCenter?: { lat: number; lng: number };
  height?: string; 
  width?: string;
  /** Що писати, коли адресу не знайшов ніхто — ні сервер, ні карта. */
  emptyText?: string;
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

/**
 * Офіційний спосіб Google повідомити сторінці, що ключ відхилено.
 * У типах @types/google.maps його немає — це глобальна функція, яку
 * бібліотека шукає на window, а не частина її API.
 */
declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}


/**
 * Яку з відповідей геокодера показувати людині.
 *
 * Google віддає ДЕСЯТКИ результатів на один клік — від будинку до
 * країни, — і найперший далеко не завжди найкращий. Ткнувши в точку,
 * де немає будинку (двір, сквер, поле), першим отримуєш plus-code:
 * «7W92+CW Чернівці, Чернівецька область, Україна». Це справжня
 * відповідь Google і формально правильна адреса — але майстер, який
 * поїде за нею на замір, не зрозуміє з неї нічого.
 *
 * Саме через це «карта не працювала»: вона працювала, просто
 * підставляла в поле шифр замість вулиці.
 *
 * Тому беремо найточніше з ЗРОЗУМІЛИХ: спершу будинок, далі вулиця,
 * і лише потім ширші межі. Plus-code відкидаємо на будь-якому рівні.
 */
const ADDRESS_TYPES = [
  'street_address',
  'premise',
  'subpremise',
  'route',
  'intersection',
  'neighborhood',
  'sublocality',
  'locality',
];

function readableAddress(results: google.maps.GeocoderResult[] | null): string | null {
  if (!results?.length) return null;

  const usable = results.filter((r) => !r.types.includes('plus_code'));

  for (const type of ADDRESS_TYPES) {
    const hit = usable.find((r) => r.types.includes(type));
    if (hit) return hit.formatted_address;
  }

  // Жоден тип не збігся — беремо перше, що не шифр. І лише якщо
  // читабельного немає ЗОВСІМ, віддаємо те, що є: краще шифр, ніж
  // порожнє поле, яке людина не зможе виправити, бо не знатиме, що
  // саме не вийшло.
  return usable[0]?.formatted_address ?? results[0].formatted_address;
}

const MapContent: React.FC<Omit<OrderMapProps, 'orders'> & { orders?: OrderLocation[] }> = ({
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
      const found = status === 'OK' ? readableAddress(results) : null;
      const address = found ?? 'Адресу не визначено';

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
          {/* Латунний, а не червоний. Стандартний Pin Google має
              власні кольори помилки — на паперовій палітрі ProfMax
              він читався як «щось пішло не так», хоча це просто
              обрана точка. Ті самі --accent-secondary / --btn-text,
              що в решти акцентів застосунку. */}
          <Pin background={'#C8A96E'} borderColor={'#97783E'} glyphColor={'#F5F0E8'} />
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

type Point = { lat: number; lng: number };

function hasPoint(order: OrderInput): boolean {
  return (
    order.lat != null &&
    order.lng != null &&
    Number.isFinite(Number(order.lat)) &&
    Number.isFinite(Number(order.lng))
  );
}

/**
 * Знайдені адреси — одні на всю сторінку.
 *
 * Зберігається сам запит (Promise), а не лише відповідь: у переліку
 * заявок менеджера кілька карток із тією самою адресою відкриваються
 * одночасно, і без цього кожна слала б до Google власний запит.
 */
const pointCache = new globalThis.Map<string, Promise<Point | null>>();

/** Межі Чернівців — щоб «Головна, 100» знаходилась тут, а не в іншому місті. */
const CHERNIVTSI_BOUNDS = { south: 48.2, west: 25.8, north: 48.37, east: 26.06 };

/**
 * Рядок для геокодера.
 *
 * Адреса з карти вже містить місто, а набрана руками часто ні. Той самий
 * прийом, що на сервері, але без безумовного дописування: «Чернівецька
 * область» у селі за містом не має перетворитися на «..., Чернівці».
 */
function geocodeQuery(address: string): string {
  return /черн/i.test(address) ? address : `${address}, Чернівці`;
}

/**
 * Прошарок між ключем і картою: дописує координати, яких бракує.
 *
 * Поки шукає — показує, що шукає, а не порожню карту в центрі міста:
 * карта не в тому місці гірша за відсутню. Не знайшов — пише це прямо.
 */
const ResolvedMapContent: React.FC<OrderMapProps> = ({
  orders = [],
  initialCenter,
  emptyText,
  ...rest
}) => {
  const geocodingLib = useMapsLibrary('geocoding');

  // Картки передають масив заявок щоразу новим, тож залежністю ефекту
  // служить рядок-відбиток, а сам масив читається через ref.
  const key = orders.map((o) => `${o.id}:${o.lat ?? ''}:${o.lng ?? ''}:${o.address}`).join('|');
  const ordersRef = React.useRef(orders);
  useEffect(() => {
    ordersRef.current = orders;
  });

  const [found, setFound] = useState<{ key: string; points: Record<string, Point | null> } | null>(null);

  const missing = orders.filter((o) => !hasPoint(o) && o.address.trim());

  useEffect(() => {
    const lacking = ordersRef.current.filter((o) => !hasPoint(o) && o.address.trim());
    if (!geocodingLib || lacking.length === 0) return;

    let alive = true;
    const geocoder = new geocodingLib.Geocoder();

    Promise.all(
      lacking.map(async (order) => {
        const query = geocodeQuery(order.address);
        let pending = pointCache.get(query);
        if (!pending) {
          pending = geocoder
            .geocode({ address: query, region: 'ua', bounds: CHERNIVTSI_BOUNDS })
            .then(({ results }) => {
              const location = results[0]?.geometry.location;
              return location ? { lat: location.lat(), lng: location.lng() } : null;
            })
            // Невдача теж відповідь: кешуємо null, щоб не питати знову
            // про адресу, якої Google не знає.
            .catch(() => null);
          pointCache.set(query, pending);
        }
        return [order.id, await pending] as const;
      }),
    ).then((pairs) => {
      if (alive) setFound({ key, points: Object.fromEntries(pairs) });
    });

    return () => {
      alive = false;
    };
  }, [geocodingLib, key]);

  const ready = missing.length === 0 || found?.key === key;
  if (!ready) {
    return <div className={styles.mapPending}>Шукаю адресу на карті…</div>;
  }

  const located: OrderLocation[] = orders.flatMap((order) => {
    if (hasPoint(order)) return [{ ...order, lat: Number(order.lat), lng: Number(order.lng) }];
    const point = found?.points[order.id];
    return point ? [{ ...order, lat: point.lat, lng: point.lng }] : [];
  });

  if (orders.length > 0 && located.length === 0) {
    return <div className={styles.mapPending}>{emptyText ?? 'Адресу ще не розпізнано на карті'}</div>;
  }

  const center = initialCenter ?? (located[0] ? { lat: located[0].lat, lng: located[0].lng } : undefined);

  return <MapContent {...rest} orders={located} initialCenter={center} />;
};

/**
 * Чому карта «злітає» — і як це нарешті побачити.
 *
 * Google Maps НЕ кидає виняток, коли відмовляє в ключі. Він малює сіре
 * поле з водяним знаком і пише причину в консоль браузера, а сторінка
 * при цьому вважає, що все гаразд: ErrorBoundary навколо не спрацьовує,
 * бо ловити нема чого. Тому «карта не працює» виглядало однаково при
 * будь-якій причині, і білінг був лише однією з чотирьох.
 *
 * Реальні причини, і білінг серед них найрідший:
 *
 *   1. ОБМЕЖЕННЯ КЛЮЧА ПО ДОМЕНУ. У консолі ключа перелічені HTTP-
 *      referrer'и. Якщо там лише бойовий домен, то з localhost і з
 *      телефона в локальній мережі (http://192.168.x.x:5173) ключ
 *      відхиляється — RefererNotAllowedMapError. Найчастіший випадок,
 *      і саме він виглядає як «то працює, то ні»: на комп'ютері
 *      відкрито з дозволеного адреса, з телефона — з недозволеного.
 *   2. НЕ ВВІМКНЕНІ API. Карті потрібні ДВА: «Maps JavaScript API» і
 *      «Geocoding API» (адресу з кліку розбирає саме він). Увімкнений
 *      лише перший — карта є, вибір адреси мовчки не працює.
 *   3. mapId. AdvancedMarker без нього не малюється взагалі: маркери
 *      зникають, сама карта лишається.
 *   4. Білінг. BillingNotEnabledMapError.
 *
 * Тому тут не «полагоджено карту», а зроблено видимою причину:
 * gm_authFailure — офіційний спосіб Google повідомити сторінці, що
 * ключ відхилено. Замість сірого поля людина бачить, що саме
 * перевірити.
 */
export const OrderMap: React.FC<OrderMapProps> = (props) => {
  const [authFailed, setAuthFailed] = useState(false);

  useEffect(() => {
    // Хук глобальний і один на сторінку — так його оголосив Google.
    // Попередній зберігаємо й повертаємо: на екрані менеджера карт
    // кілька, і кожна ставила б свій, затираючи сусідній.
    const previous = window.gm_authFailure;
    window.gm_authFailure = () => {
      setAuthFailed(true);
      previous?.();
    };
    return () => { window.gm_authFailure = previous; };
  }, []);

  return (
    <div
      className={styles.mapFrame}
      style={{ width: props.width || '600px', height: props.height || '300px' }}
    >
      {authFailed ? (
        <div className={styles.mapAuthError} role="status">
          <p className={styles.mapAuthTitle}>Google не прийняв ключ карти</p>
          <p className={styles.mapAuthText}>
            Перевірте в Google Cloud: обмеження ключа по домену (сюди має входити
            й адреса, з якої відкрито застосунок), увімкнені «Maps JavaScript API»
            та «Geocoding API», і активний білінг. Точну причину пише консоль
            браузера.
          </p>
        </div>
      ) : (
        <APIProvider apiKey={props.apiKey}>
          <ResolvedMapContent {...props} />
        </APIProvider>
      )}
    </div>
  );
};
