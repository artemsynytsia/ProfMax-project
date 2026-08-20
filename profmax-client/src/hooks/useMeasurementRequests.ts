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
  worker_name: string | null;
  address: string | null;
  scheduled_at: string | null;
  measurement_status: string | null;
  payment_status: string | null;
}

interface Result {
  requests: ManagerRequest[];
  loading: boolean;
  failed: boolean;
  reload: () => void;
}

export function useMeasurementRequests(): Result {
  const [requests, setRequests] = useState<ManagerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<ManagerRequest[]>('/api/manager/orders')
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setRequests(list.filter((row) => Boolean(row.address)));
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  return { requests, loading, failed, reload: load };
}
