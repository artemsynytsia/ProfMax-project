export  type UserRole = 'CUSTOMER' | 'MANAGER' | 'WORKER';
export type OrderStatus = 'pending' | 'in_progress' | 'completed'; //статус "відправлено", не буде стосуватися мапи 
export type ThemeMode = 'light' | 'dark';
export interface OrderLocation {
  id: string;
  lat: number;
  lng: number;
  address: string;
  clientName: string;
  status: OrderStatus;
  totalPrice?: number; 
}

export interface LocationPickResult {
  lat: number;
  lng: number;
  address: string;
}
