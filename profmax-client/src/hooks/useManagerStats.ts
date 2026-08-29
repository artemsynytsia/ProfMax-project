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

/**
 * Хто зараз у застосунку.
 *
 * Єдиний показник панелі, який не лежить у базі: присутності там просто
 * немає, і жодна таблиця її не пам'ятає. Рахує її сервер у пам'яті
 * процесу (sockets/presence.js), і живе вона рівно стільки, скільки
 * відкрита вкладка.
 *
 * Три частки дають онлайн у сумі — тому показник і лягає на кругову
 * діаграму так само, як решта.
 */
export interface PresenceStats {
  online: number;
  chat: number;
  request: number;
  /** Онлайн, але ні в чаті, ні в заявці — просто дивиться. */
  browsing: number;
  roles: { customer: number; manager: number; worker: number };
}

export interface ManagerStats {
  /** Продані штуки за категоріями товару. */
  products: StatsSlice[];
  customers: { registered: number; guests: number };
  requests: { measurements: number; installations: number };
  /**
   * Необовʼязкове навмисно: сервер старіший за цю збірку поля не
   * віддає, і звернення до presence.chat валило б усю панель білим
   * екраном замість того, щоб показати нулі.
   */
  presence?: PresenceStats;
}

interface Result {
  stats: ManagerStats | null;
  loading: boolean;
  failed: boolean;
  /** Перечитати. Потрібне діям, які міняють самі числа, — наприклад
      видаленню даних клієнта з переліку. */
  reload: () => void;
}

/**
 * @param scope роль, чий ендпоінт питати. Числа однакові — обробник на
 *   сервері спільний (routes/companyStats.js), — але шлях різний, бо
 *   різні перевірки ролі. Майстрові не можна ходити в /api/manager.
 */
export function useManagerStats(scope: 'manager' | 'worker' = 'manager'): Result {
  const [stats, setStats] = useState<ManagerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<ManagerStats>(`/api/${scope}/stats`)
      .then((data) => setStats(data ?? null))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [scope]);

  useEffect(load, [load]);

  // Нова заявка міняє показник «Монтажі та заміри» просто зараз — тією
  // ж подією, що оновлює списки. Інакше діаграма показувала б стан на
  // момент завантаження сторінки.
  const { onRequestsChanged, onPresenceChanged } = useChatSocket();
  useEffect(() => onRequestsChanged(load), [onRequestsChanged, load]);

  // Присутність міняється щоразу, коли хтось відкрив або закрив
  // вкладку. Сервер склеює такі зміни в одну подію на секунду, тож
  // перечитування тут не частіше за раз на секунду навіть у найгучнішу
  // годину — а показник, що оновлюється раз на завантаження сторінки,
  // не був би показником присутності взагалі.
  useEffect(() => onPresenceChanged(load), [onPresenceChanged, load]);

  return { stats, loading, failed, reload: load };
}
