import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useChatSocket } from '../context/ChatSocketContext';

// ============================================================
//  useManagerStats — числа під діаграмою в панелі менеджера
//
//  Доти діаграма була заглушкою: три рівні сектори з «%» замість
//  чисел, бо джерела не існувало взагалі — ні ендпоінта, ні запиту.
//  Тепер його дає GET /api/manager/stats.
//
//  Кожен показник приходить ЧАСТКАМИ, а не одним числом: кругова
//  діаграма показує співвідношення, і метрика без поділу лишила б її
//  суцільним кругом без сенсу.
//
//  Ярлики категорій товару дає база, решту називає інтерфейс — мову
//  знає тільки він.
// ============================================================

export interface StatsSlice {
  label: string;
  value: number;
}

export interface ManagerStats {
  /** Продані штуки за категоріями товару. */
  products: StatsSlice[];
  customers: { registered: number; guests: number };
  requests: { measurements: number; installations: number };
}

interface Result {
  stats: ManagerStats | null;
  loading: boolean;
  failed: boolean;
}

export function useManagerStats(): Result {
  const [stats, setStats] = useState<ManagerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<ManagerStats>('/api/manager/stats')
      .then((data) => setStats(data ?? null))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  // Нова заявка міняє показник «Монтажі та заміри» просто зараз — тією
  // ж подією, що оновлює списки. Інакше діаграма показувала б стан на
  // момент завантаження сторінки.
  const { onRequestsChanged } = useChatSocket();
  useEffect(() => onRequestsChanged(load), [onRequestsChanged, load]);

  return { stats, loading, failed };
}
