import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

// ============================================================
//  useMeasurementRequests — заявки на замір для панелі менеджера
//
//  Ендпоінт /api/manager/orders повертає ВСІ замовлення, а заявкою на
//  замір є ті, у яких заповнена адреса заміру. Фільтруємо тут, а не на
//  сервері: той самий список потрібен і для інших розділів панелі, і
//  роздвоювати запит заради одного прапорця немає сенсу.
// ============================================================

export interface ManagerRequest {
  id: number;
  status: string;
  total_amount: number | string | null;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_avatar: string | null;
  worker_name: string | null;
  employee_id: number | null;
  address: string | null;
  /** Координати з геокодування; null, поки адресу не розпізнано. */
  lat: number | string | null;
  lng: number | string | null;
  scheduled_at: string | null;
  measurement_status: string | null;
  payment_status: string | null;
  payment_system: string | null;
}

export interface ManagerWorker {
  id: number;
  full_name: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  avatar_url: string | null;
  is_busy: boolean;
}

interface Result {
  requests: ManagerRequest[];
  /** Виїзні працівники — ті, кого можна призначити на замір. */
  workers: ManagerWorker[];
  loading: boolean;
  failed: boolean;
  reload: () => void;
}

export function useMeasurementRequests(): Result {
  const [requests, setRequests] = useState<ManagerRequest[]>([]);
  const [workers, setWorkers] = useState<ManagerWorker[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    // Заявки й робітники йдуть разом: без списку робітників кнопка
    // «Призначити» відкривала б порожнє вікно.
    Promise.all([
      apiFetch<ManagerRequest[]>('/api/manager/orders'),
      apiFetch<ManagerWorker[]>('/api/manager/workers'),
    ])
      .then(([rows, staff]) => {
        const list = Array.isArray(rows) ? rows : [];
        setRequests(list.filter((row) => Boolean(row.address)));
        setWorkers(
          (Array.isArray(staff) ? staff : []).filter(
            (person) => person.role === 'measurer_installer' && person.is_active,
          ),
        );
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  return { requests, workers, loading, failed, reload: load };
}
