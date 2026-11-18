import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

import styles from './ProfileSwitcher.module.css';
import { apiFetch, ApiError, API_BASE } from '../../lib/api';
import { notifyAuthChanged, useUser } from '../../hooks/useUser';
import { saveStoredProfile } from '../../lib/session';
import { openSecret } from '../../lib/secretStore';
import {
  forgetProfile,
  readKnownProfiles,
  rememberProfile,
  subscribeKnownProfiles,
  type KnownProfile,
} from '../../lib/knownProfiles';

// peopleaddsomething — «людина додає себе»; тим самим значком
// позначено вікно входу. Кнопка тут веде саме туди.
import AddProfileIcon from '../../assets/icons/peopleaddsomething.svg?react';
import DeleteIcon from '../../assets/icons/delete.svg?react';
import ProfileIcon from '../../assets/icons/profile.svg?react';
import ManagerIcon from '../../assets/icons/manager.svg?react';
import WorkerIcon from '../../assets/icons/worker.svg?react';
import InfoIcon from '../../assets/icons/info.svg?react';

interface Props {
  /** Коробка пункту, з якого покликали. null — попап закритий. */
  anchor: DOMRect | null;
  onClose: () => void;
}

const ROLE_LABEL: Record<KnownProfile['role'], string> = {
  CUSTOMER: 'Клієнт',
  MANAGER: 'Менеджер',
  WORKER: 'Майстер',
};

const RoleIcon = ({ role, className }: { role: KnownProfile['role']; className: string }) => {
  if (role === 'MANAGER') return <ManagerIcon className={className} aria-hidden="true" />;
  if (role === 'WORKER') return <WorkerIcon className={className} aria-hidden="true" />;
  return <ProfileIcon className={className} aria-hidden="true" />;
};

// Той самий рецепт, що в ProfilePage: сервер віддає лише шлях, а він
// завжди на іншому порту, ніж фронтенд.
const resolveAvatarUrl = (avatarUrl: string | null) =>
  avatarUrl && avatarUrl.startsWith('/') ? `${API_BASE}${avatarUrl}` : avatarUrl || undefined;

/** Куди веде роль після входу. Ті самі маршрути, що в HomeForRole. */
const homeFor = (role: KnownProfile['role']) =>
  role === 'MANAGER' ? '/manager' : role === 'WORKER' ? '/worker' : '/';

const keyOf = (profile: Pick<KnownProfile, 'role' | 'id'>) => `${profile.role}:${profile.id}`;

/** Ширина попапа. Вміст у нього вузький — аватар, роль і хрестик. */
const POPOVER_WIDTH = 210;
const VIEWPORT_MARGIN = 12;
const ANCHOR_GAP = 10;

/**
 * Де стати попапу.
 *
 * Пунктів-джерел два, і вони на протилежних краях екрана: «Профіль» у
 * шапці зверху, він же в нижній навігації знизу. Тому напрямок не
 * зашитий, а рахується: якщо пункт у нижній половині вікна, попап іде
 * НАД ним, інакше під ним. Прив'язуємось до потрібного краю (top або
 * bottom), а не до одного лише top — висоти попапа до відмальовки ми не
 * знаємо, і вгору його інакше не поставити.
 */
function place(anchor: DOMRect) {
  const left = Math.min(
    Math.max(anchor.left + anchor.width / 2 - POPOVER_WIDTH / 2, VIEWPORT_MARGIN),
    window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN,
  );

  const above = anchor.top > window.innerHeight / 2;

  return above
    ? { left, bottom: window.innerHeight - anchor.top + ANCHOR_GAP }
    : { left, top: anchor.bottom + ANCHOR_GAP };
}

/**
 * Попап зі списком профілів цього пристрою.
 *
 * Відкривається утриманням пункту «Профіль» (або правою кнопкою на
 * комп'ютері). Саме попап, а не вікно: це швидка дія над пунктом
 * навігації, як розгортка характеристик у картці товару, — а вікно з
 * підложкою щоразу гасило б усю сторінку заради двох рядків.
 *
 * Тексту в рядку немає навмисно: аватар і роль. Ім'я з телефоном
 * лишаються в підказці та в підписі для читача екрана — щоб попап не
 * перетворювався на другий список контактів.
 *
 * Що він уміє й чого не вміє — див. docs/spec-profile-switcher.md, §3.
 */
const SwitcherPopover = ({ anchor, onClose }: { anchor: DOMRect; onClose: () => void }) => {
  const navigate = useNavigate();
  const { user } = useUser();
  const [profiles, setProfiles] = useState<KnownProfile[]>(readKnownProfiles);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const position = useMemo(() => place(anchor), [anchor]);

  // Список міг змінитися в іншій вкладці або тут же — «Забути» пише в
  // те саме сховище.
  useEffect(() => subscribeKnownProfiles(() => setProfiles(readKnownProfiles())), []);

  // Esc, клік повз попап і прокрутка сторінки. Останнє — бо попап
  // прив'язаний до коробки, знятої один раз: сторінка поїде, а він
  // лишиться висіти. Закрити чесніше, ніж тягнути його слідом.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(`.${styles.popover}`)) onClose();
    };

    document.addEventListener('keydown', onKeyDown);
    // capture: клік по кнопці всередині попапа не має його закривати,
    // а от по будь-чому назовні — має, ще до власних обробників.
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  // Себе в списку не показуємо: перемкнутися на того, ким уже є,
  // означає нічого не зробити, а рядок при цьому займає місце.
  const visible = useMemo(() => {
    if (!user) return profiles;
    const current = `${user.role}:${user.id}`;
    return profiles.filter((item) => keyOf(item) !== current);
  }, [profiles, user]);

  const switchToCustomer = useCallback(
    async (profile: KnownProfile) => {
      if (!profile.phone) return;

      setPendingKey(keyOf(profile));
      setError(null);

      try {
        // Той самий запит, що й у формі входу клієнта: пароля тут немає
        // взагалі, тож «перемкнутися» — це просто назватися знову.
        const res = await apiFetch<{
          user: {
            id: number;
            first_name?: string | null;
            phone: string;
            address?: string | null;
            avatar_url?: string | null;
          };
        }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ first_name: profile.name, phone: profile.phone }),
        });

        const next = res.user;
        const name = next.first_name || profile.name;

        saveStoredProfile({
          id: String(next.id),
          name,
          phone: next.phone,
          address: next.address ?? '',
          avatarUrl: next.avatar_url ?? undefined,
          role: 'CUSTOMER',
        });

        rememberProfile({
          id: next.id,
          role: 'CUSTOMER',
          name,
          phone: next.phone,
          login: null,
          avatarUrl: next.avatar_url ?? null,
        });

        notifyAuthChanged();
        onClose();
        navigate(homeFor('CUSTOMER'));
      } catch (err) {
        // Заблокованого клієнта сервер зустрічає 403 із поясненням
        // (routes/customerAccess.js). Проковтнути його не можна:
        // людина натиснула й має зрозуміти, чому нічого не сталося.
        setError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
        setPendingKey(null);
      }
    },
    [navigate, onClose],
  );

  /** Довести до форми входу з уписаним логіном. */
  const openStaffForm = useCallback(
    (login: string | null) => {
      onClose();
      navigate('/profile', { state: { staffLogin: login } });
    },
    [navigate, onClose],
  );

  const switchToStaff = useCallback(
    async (profile: KnownProfile) => {
      if (!profile.login) return;

      // Менеджер сюди не потрапляє ніколи: у нього secret порожній за
      // побудовою (див. rememberProfile). Умова лишається явною, щоб
      // намір читався з цього файлу теж, а не тільки зі сховища.
      const credential = profile.role === 'WORKER' ? await openSecret(profile.secret) : null;

      if (!credential) {
        openStaffForm(profile.login);
        return;
      }

      setPendingKey(keyOf(profile));
      setError(null);

      try {
        const res = await apiFetch<{
          user: {
            id: number;
            first_name?: string | null;
            phone?: string | null;
            login?: string | null;
            avatar_url?: string | null;
            role?: 'customer' | 'manager' | 'worker';
          };
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ login: profile.login, password: credential }),
        });

        const next = res.user;
        // Роль беремо з відповіді, а не з нашого запису: менеджер міг
        // перевести людину з майстрів, і йти тоді треба в інше місце.
        const role = next.role === 'manager' ? 'MANAGER' : 'WORKER';
        const name = next.first_name || profile.name;

        saveStoredProfile({
          id: String(next.id),
          name,
          phone: next.phone ?? '',
          address: '',
          avatarUrl: next.avatar_url ?? undefined,
          role,
        });

        rememberProfile(
          {
            id: next.id,
            role,
            name,
            phone: next.phone ?? null,
            login: next.login ?? profile.login,
            avatarUrl: next.avatar_url ?? null,
          },
          credential,
        );

        notifyAuthChanged();
        onClose();
        navigate(homeFor(role));
      } catch (err) {
        // 401 означає рівно одне: менеджер змінив дані входу майстрові.
        // Помилку тут показувати нема сенсу — ведемо до форми, там
        // людина введе нове, і запис перепишеться сам.
        if (err instanceof ApiError && err.status === 401) {
          openStaffForm(profile.login);
          return;
        }
        setError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
        setPendingKey(null);
      }
    },
    [navigate, onClose, openStaffForm],
  );

  return createPortal(
    <div
      className={styles.popover}
      style={{ ...position, width: POPOVER_WIDTH }}
      role="dialog"
      aria-label="Профілі цього пристрою"
    >
      {error && (
        <p className={styles.error} role="alert">
          <InfoIcon className={styles.errorIcon} aria-hidden="true" />
          {error}
        </p>
      )}

      {visible.length > 0 && (
        <ul className={styles.list}>
          {visible.map((profile) => {
            const key = keyOf(profile);
            const avatar = resolveAvatarUrl(profile.avatarUrl);
            // Ім'я на екрані не показуємо, але лишаємо в підказці й у
            // підписі: читачеві екрана самих «Клієнт, Клієнт» замало,
            // щоб зрозуміти, між ким вибір.
            const who = `${profile.name || 'Без імені'} — ${ROLE_LABEL[profile.role]}`;

            return (
              <li key={key} className={styles.row}>
                <button
                  type="button"
                  className={`${styles.pick} ${pendingKey === key ? styles.pickPending : ''}`}
                  disabled={pendingKey !== null}
                  title={who}
                  aria-label={`Перемкнутися: ${who}`}
                  onClick={() =>
                    profile.role === 'CUSTOMER' ? switchToCustomer(profile) : switchToStaff(profile)
                  }
                >
                  <span className={styles.avatar}>
                    {avatar ? (
                      <img src={avatar} alt="" className={styles.avatarImage} />
                    ) : (
                      <RoleIcon role={profile.role} className={styles.avatarFallback} />
                    )}
                  </span>
                  <span className={styles.role}>{ROLE_LABEL[profile.role]}</span>
                </button>

                <button
                  type="button"
                  className={styles.forget}
                  onClick={() => forgetProfile(profile.role, profile.id)}
                  aria-label={`Забути: ${who}`}
                  title="Забути"
                >
                  <DeleteIcon className={styles.forgetIcon} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* «Додати профіль» стоїть ЗАВЖДИ, а не лише в порожньому списку.
          Доти це був запасний варіант «нема чого показати» — і людина з
          двома збереженими профілями не мала звідси жодного способу
          завести третій, хоча попап відкривають саме заради профілів.

          Під списком, а не над ним: спершу те, що вже є, потім спосіб
          додати ще. Коли профілів немає, кнопка лишається сама — і
          попап читається як запрошення, а не як порожнеча. */}
      <button
        type="button"
        className={styles.addProfile}
        onClick={() => {
          onClose();
          navigate('/profile', { state: { openLogin: true } });
        }}
      >
        <AddProfileIcon className={styles.addProfileIcon} aria-hidden="true" />
        Додати профіль
      </button>
    </div>,
    document.body,
  );
};

export const ProfileSwitcher = ({ anchor, onClose }: Props) =>
  anchor ? <SwitcherPopover anchor={anchor} onClose={onClose} /> : null;

export default ProfileSwitcher;
