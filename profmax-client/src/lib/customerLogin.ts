import { apiFetch } from './api';
import { saveStoredProfile } from './session';
import type { UserProfile } from './session';
import { rememberProfile } from './knownProfiles';
import { notifyAuthChanged } from '../hooks/useUser';

// ============================================================
//  customerLogin.ts — вхід клієнта за ім'ям і телефоном
//
//  Жив усередині ProfilePage, поки вхід був лише там. Тепер те саме
//  вікно відкривається й у чаті: гість пише повідомлення, і замість
//  переходу на сторінку профілю (де новий відвідувач губився) вхід
//  з'являється просто поверх розмови. Одна функція на обидва місця —
//  щоб вхід із чату не почав колись поводитися інакше, ніж із профілю.
// ============================================================

export const isValidName = (value: string) => /^[a-zA-Zа-яА-ЯіІїЇєЄʼ'\- ]{2,}$/.test(value.trim());
export const isValidPhone = (value: string) => /^\d{12}$/.test(value.replace(/\D/g, ''));

interface RegisteredCustomer {
  id: number;
  first_name?: string | null;
  phone: string;
  address?: string | null;
  avatar_url?: string | null;
}

/**
 * Впізнає (або створює) клієнта за номером і відкриває сесію.
 *
 * Пароля немає — це не повноцінний акаунт, а впізнання за телефоном.
 * Після успіху профіль уже збережено, пристрій його пам'ятає, а решта
 * застосунку дізналася про вхід (notifyAuthChanged).
 */
export async function loginCustomer(name: string, phone: string): Promise<UserProfile> {
  const { user } = await apiFetch<{ user: RegisteredCustomer }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ first_name: name, phone }),
  });

  const profile: UserProfile = {
    id: String(user.id),
    name: user.first_name || name,
    phone: user.phone,
    address: user.address ?? '',
    avatarUrl: user.avatar_url ?? undefined,
    role: 'CUSTOMER',
  };

  saveStoredProfile(profile);
  // Запам'ятовуємо саме при УСПІШНОМУ вході: перемикач має пропонувати
  // тих, кого на цьому пристрої свідомо відкривали.
  void rememberProfile({
    id: user.id,
    role: 'CUSTOMER',
    name: profile.name ?? name,
    phone: profile.phone,
    login: null,
    avatarUrl: user.avatar_url ?? null,
  });
  // Щоб привітання, чат і кошик підхопили людину одразу.
  notifyAuthChanged();

  return profile;
}
