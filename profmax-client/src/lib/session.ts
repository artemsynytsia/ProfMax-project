import type { UserRole } from '../type/index';

/**
 * Кеш поточного профілю в localStorage.
 *
 * Жив усередині ProfilePage, поки читав його ТІЛЬКИ ProfilePage. Тепер
 * тими самими ключами користується перемикач профілів: після зміни
 * сесії кеш має описувати нову людину, інакше перше перемальовування
 * після перезавантаження покаже ім'я й аватар попередньої.
 *
 * Це саме кеш, а не джерело істини. Хто ви — вирішує сервер
 * (`/api/auth/me` через `useUser`); тут лежить лише те, що можна
 * намалювати одразу, поки відповідь летить.
 */
export interface UserProfile {
  id: string;
  phone: string;
  address: string;
  role: UserRole;
  name?: string;
  avatarUrl?: string;
}

export const PROFILE_STORAGE_KEY = 'profmax-profile';

/** Другий, старіший ключ. Формат інший, читачі теж — тому обидва. */
const LEGACY_USER_KEY = 'currentUser';

export const readStoredProfile = (): UserProfile | null => {
  if (typeof window === 'undefined') return null;

  try {
    const value = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!value) return null;

    const profile = JSON.parse(value) as Partial<UserProfile>;
    const isValidRole =
      profile.role === 'CUSTOMER' || profile.role === 'MANAGER' || profile.role === 'WORKER';

    if (!profile.id || !profile.phone || !isValidRole) return null;

    return {
      id: profile.id,
      phone: profile.phone,
      address: profile.address ?? '',
      role: profile.role ?? 'CUSTOMER',
      name: profile.name,
      avatarUrl: profile.avatarUrl,
    };
  } catch {
    return null;
  }
};

export const saveStoredProfile = (profile: UserProfile) => {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    // Синхронізуємо з ключем "currentUser", який читає useUser() — щоб інші
    // сторінки (наприклад привітання на головній) знали реального юзера.
    window.localStorage.setItem(
      LEGACY_USER_KEY,
      JSON.stringify({
        id: profile.id,
        name: profile.name ?? '',
        role: profile.role,
        phone: profile.phone,
        address: profile.address,
      }),
    );
  } catch {
    // Приватний режим Safari кидає QuotaExceededError на будь-який
    // запис. Кеш — не критичний шлях: без нього сторінка просто
    // почекає на відповідь сервера.
  }
};

export const clearStoredProfile = () => {
  try {
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    /* див. коментар у saveStoredProfile */
  }
};
