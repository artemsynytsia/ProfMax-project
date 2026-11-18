import type { UserRole } from '../type/index';
import { sealSecret } from './secretStore';

/**
 * Перелік профілів, якими вже входили з ЦЬОГО пристрою.
 *
 * Навіщо: вхід клієнта — це ім'я плюс номер телефону щоразу. Одна
 * людина з двома номерами, розробник із трьома тестовими клієнтами,
 * менеджер, який дивиться застосунок очима замовника, — усі вони
 * набирають ті самі дані по колу. Тут вони лежать готовими.
 *
 * Межі, і вони не формальні (див. docs/spec-profile-switcher.md, §3):
 *
 * — тільки localStorage цього пристрою, нічого не їде на сервер;
 * — ім'я, телефон, аватар, роль, логін співробітника — тобто те, що й
 *   так видно на екрані профілю;
 * — і те, чим входить МАЙСТЕР, у запакованому вигляді (див.
 *   lib/secretStore.ts). Менеджера це не стосується: його вхід
 *   відтворити з пристрою не можна, бо ним блокують клієнтів, стирають
 *   персональні дані й заводять майстрів. Перемикач доводить менеджера
 *   до форми з уписаним логіном — і не далі. Правило тримається у
 *   двох місцях, на записі й на читанні;
 * — вихід з акаунту профіль зі списку НЕ прибирає (інакше перемикач
 *   втрачає сенс) — для цього є окреме «Забути».
 */
export interface KnownProfile {
  id: number;
  role: UserRole;
  name: string;
  /** Клієнт. Ним же й перемикаємося. */
  phone: string | null;
  /** Співробітник. Ним і входимо. */
  login: string | null;
  /**
   * Запакований `sealSecret` рядок для автоматичного входу.
   * Заповнений ЛИШЕ в майстра (`WORKER`) — див. коментар до
   * `rememberProfile`. У менеджера й клієнта завжди null.
   */
  secret: string | null;
  avatarUrl: string | null;
  /** Порядок у списку: найсвіжіший згори. */
  lastUsedAt: number;
}

const STORAGE_KEY = 'profmax-known-profiles';

/**
 * Стеля списку. Шість — це рівно та кількість, яку видно у вікні без
 * прокрутки; далі перемикач перетворюється на другий список контактів,
 * у якому шукати довше, ніж набрати номер.
 */
const LIMIT = 6;

/** Про зміну списку дізнається відкритий перемикач і сусідні вкладки. */
const CHANGED_EVENT = 'profmax-known-profiles-changed';

/**
 * Ключ запису — ПАРА ролі й id, а не сам id.
 *
 * Співробітники й клієнти нумеруються незалежними послідовностями, тож
 * customer #3 і worker #3 — різні люди з однаковим номером. На цьому вже
 * спіймалися в журналі присутності (sockets/presence.js).
 */
const keyOf = (profile: Pick<KnownProfile, 'role' | 'id'>) => `${profile.role}:${profile.id}`;

const isRole = (value: unknown): value is UserRole =>
  value === 'CUSTOMER' || value === 'MANAGER' || value === 'WORKER';

/** Пропускаємо лише те, що можна намалювати рядком списку. */
const parse = (raw: unknown): KnownProfile | null => {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;

  if (typeof value.id !== 'number' || !isRole(value.role)) return null;
  if (typeof value.name !== 'string') return null;

  const phone = typeof value.phone === 'string' ? value.phone : null;
  const login = typeof value.login === 'string' ? value.login : null;

  // Клієнта перемикаємо номером, співробітника впізнаємо логіном. Запис
  // без обох не дає зробити ані першого, ані другого — це просто рядок,
  // по якому нікуди не натиснеш.
  if (!phone && !login) return null;

  return {
    id: value.id,
    role: value.role,
    name: value.name,
    phone,
    login,
    // Менеджерський запис із чужого пристрою або з попередньої версії
    // не має права принести з собою збережений вхід: правило «тільки
    // майстер» тримаємо й на читанні, а не лише на записі.
    secret: value.role === 'WORKER' && typeof value.secret === 'string' ? value.secret : null,
    avatarUrl: typeof value.avatarUrl === 'string' ? value.avatarUrl : null,
    lastUsedAt: typeof value.lastUsedAt === 'number' ? value.lastUsedAt : 0,
  };
};

export function readKnownProfiles(): KnownProfile[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(parse)
      .filter((item): item is KnownProfile => item !== null)
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  } catch {
    // Зіпсований або чужий вміст ключа — не привід валити застосунок.
    return [];
  }
}

function write(profiles: KnownProfile[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles.slice(0, LIMIT)));
  } catch {
    // Приватний режим Safari. Перемикач просто лишиться порожнім.
    return;
  }
  window.dispatchEvent(new CustomEvent(CHANGED_EVENT));
}

/**
 * Запам'ятати профіль або підняти його вгору списку.
 *
 * Викликається при КОЖНОМУ успішному вході — і клієнта, і співробітника.
 * Саме вхід, а не будь-яка поява користувача на екрані: перемикач має
 * пропонувати тих, кого на цьому пристрої свідомо відкривали.
 */
export async function rememberProfile(
  profile: Omit<KnownProfile, 'lastUsedAt' | 'secret'>,
  /**
   * Те, чим майстер входить. Приймається ТІЛЬКИ для ролі `WORKER` — на
   * будь-якій іншій мовчки відкидається, скільки б його не передавали.
   *
   * Межа проходить саме тут, і саме тому. Майстер бачить свої виїзди й
   * пише в чат — втрата його сеансу коштує рівно стільки, скільки
   * коштує чужий погляд у список адрес на день. Менеджер блокує
   * клієнтів, стирає персональні дані й заводить майстрів; його вхід
   * не має відтворюватися з пристрою жодним чином, тож перемикач
   * доводить його до форми з уписаним логіном — не далі.
   */
  credential?: string | null,
): Promise<void> {
  if (typeof window === 'undefined') return;

  const key = keyOf(profile);
  const all = readKnownProfiles();
  const previous = all.find((item) => keyOf(item) === key);
  const rest = all.filter((item) => keyOf(item) !== key);

  const allowed = profile.role === 'WORKER' ? credential : null;

  // Новий рядок пакуємо; якщо його не передали — лишаємо той, що вже
  // був. Інакше вхід через форму (де він є) і будь-яке інше оновлення
  // запису (де його немає) поводилися б по-різному, і профіль час від
  // часу «забував» би те, що вміє.
  const secret = allowed ? await sealSecret(allowed) : (previous?.secret ?? null);

  write([{ ...profile, secret, lastUsedAt: Date.now() }, ...rest]);
}

export function forgetProfile(role: UserRole, id: number) {
  if (typeof window === 'undefined') return;
  write(readKnownProfiles().filter((item) => keyOf(item) !== keyOf({ role, id })));
}

/**
 * Підписка на зміни списку.
 *
 * Дві події, бо джерела зміни два: `storage` — інша вкладка того самого
 * браузера (у своїй він не спрацьовує за специфікацією), CHANGED_EVENT —
 * ця сама вкладка.
 */
export function subscribeKnownProfiles(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) listener();
  };

  window.addEventListener(CHANGED_EVENT, listener);
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener(CHANGED_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}
