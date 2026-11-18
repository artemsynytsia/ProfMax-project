import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useChatSocket } from '../context/ChatSocketContext';
import type { ManagerRequest } from './useManagerRequests';

// ============================================================
//  useWorkerRequests — виїзди, призначені майстрові
//
//  Тип заявки той самий, що в менеджера, і це навмисно: обидві сторони
//  малює один RequestCard. Сервер віддає поля один в одне ім'я — див.
//  GET /api/worker/orders, там заміри й монтажі зведені через COALESCE.
//
//  Робітників тут не буває: майстер нікого не призначає, тож і списку
//  колег йому не потрібно.
// ============================================================

export interface WorkerRequest extends ManagerRequest {
  /**
   * id самої ЗАЯВКИ — заміру або монтажу.
   *
   * Потрібен, бо в одного замовлення тепер буває два виїзди: після
   * виробництва до виконаного заміру додається монтаж. Поле id в
   * обох рядках однакове (це замовлення), і ключувати список ним
   * означало б два React-ключі-близнюки.
   */
  visit_id: number;
  /** Це монтаж, а не замір: на замір їдуть із рулеткою, на монтаж — із
      готовим виробом, і кнопки в картці різні. */
  is_installation: boolean;
  quoted_goods: number | string | null;
  quoted_service: number | string | null;
}

interface Result {
  requests: WorkerRequest[];
  loading: boolean;
  failed: boolean;
  reload: () => void;
}

export function useWorkerRequests(): Result {
  const [requests, setRequests] = useState<WorkerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<WorkerRequest[]>('/api/worker/orders')
      .then((rows) => setRequests(Array.isArray(rows) ? rows : []))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  // Менеджер призначив новий виїзд — список оновлюється сам. Майстер
  // тримає застосунок відкритим в дорозі, і просити його перезавантажити
  // сторінку означало б не сказати нічого.
  const { onRequestsChanged } = useChatSocket();
  useEffect(() => onRequestsChanged(load), [onRequestsChanged, load]);

  return { requests, loading, failed, reload: load };
}
