import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { useScrollLock } from '../../../hooks/useScrollLock';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import logoDark from '../../../assets/icons/logo-dark.svg';
import logoLight from '../../../assets/icons/logo-light.svg';
import styles from './Profile.module.css';
import type { UserRole } from '../../../type/index';
// Той самий глобус, що біля вибору мови у футері: один знак на одну дію.
import GlobeIcon from '../../../assets/icons/globe.svg?react';
import SignInIcon from '../../../assets/icons/signIn.svg?react';
// Той самий значок, що позначає доповнення від клієнта в картках
// заявок: скрізь у застосунку він про те, що людина додає себе або
// свої дані. Намальований на currentColor — колір бере від заголовка.
import PeopleAddIcon from '../../../assets/icons/peopleaddsomething.svg?react';
// Двері зі стрілкою назовні. У файлі stroke переведено на currentColor:
// зашитий чорний зникав би в темній темі, як це вже було з lookfiles.
import LogOutIcon from '../../../assets/icons/logOut.svg?react';
import CancelIcon from '../../../assets/icons/cancel.svg?react';
import DarkMode from '../../../assets/icons/dark-theme-icon.svg?react';
import LightMode from '../../../assets/icons/light-theme-icon.svg?react';
// Замок закритий, поки форма входу співробітника згорнута, і відкритий,
// коли вона розгорнута: іконка показує стан, а не просто позначає розділ.
import StaffIcon from '../../../assets/icons/blocked.svg?react';
import StaffOpenIcon from '../../../assets/icons/unblocked.svg?react';
import ApprovedIcon from '../../../assets/icons/approved.svg?react';
import InfoIcon from '../../../assets/icons/info.svg?react';
import ChevronIcon from '../../../assets/icons/chevron.svg?react';

import { useNotifications } from '../../../context/NotificationContext';
import { apiFetch, ApiError, API_BASE } from '../../../lib/api';
import { notifyAuthChanged, useUser } from '../../../hooks/useUser';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useSheetSwipe } from '../../../hooks/useSheetSwipe';
import {
  clearStoredProfile,
  readStoredProfile,
  saveStoredProfile,
  type UserProfile,
} from '../../../lib/session';
import { rememberProfile } from '../../../lib/knownProfiles';
import { useLanguage } from '../../../context/LanguageContext';
import { unsubscribeFromPush } from '../../../lib/push';
import NotificationIcon from '../../../assets/icons/notification.svg?react';
import StaffSection from './StaffSection';
import {
  applyTheme,
  readStoredPreference,
  resolveTheme,
  storePreference,
  type ThemePreference,
} from '../../../lib/theme';
import { useTheme } from '../../../hooks/useTheme';
// Шестерня — і для розділу «Налаштування», і для стану теми «Як у
// системі»: обидва про те саме, про налаштування пристрою. Доти під
// «як у системі» стояв manager.svg — силует людини з шестернею, узятий
// лише тому, що свого значка в наборі не було; поруч зі словом «Тема»
// він читався як «менеджер», а не як «як у телефоні».
//
// У файлі був зашитий #1C274C: іконка малювалася темно-синьою в обох
// темах і на темному тлі майже зникала. Переведено на currentColor,
// тож колір тепер бере від того, у що її вставили.
import SettingsIcon from '../../../assets/icons/settings.svg?react';
import DesktopIcon from '../../../assets/icons/desktop.svg?react';
import PhoneIcon from '../../../assets/icons/telephone.svg?react';

/** Наступний стан перемикача: система → світла → темна → система. */
const nextPreference = (current: ThemePreference): ThemePreference =>
  current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system';


// Тип і робота зі сховищем переїхали в lib/session.ts: тими самими
// ключами тепер користується перемикач профілів, а мати два місця, які
// пишуть у 'profmax-profile', — це гарантований розбіг.
export type { UserProfile };

interface ProfileProps {
  user?: UserProfile | null;
  /** The phone remains the first argument to keep the login integration simple. */
  onLoginCustomer?: (phone: string, name: string) => void;
  onLogout?: () => void;
  onUpdateAvatar?: (file: File) => void;
}

type Language = 'uk' | 'en';

const ROLE_LABELS: Record<Language, Record<UserRole, string>> = {
  uk: {
    CUSTOMER: 'Клієнт',
    MANAGER: 'Менеджер',
    WORKER: 'Майстер монтажу',
  },
  en: {
    CUSTOMER: 'Customer',
    MANAGER: 'Manager',
    WORKER: 'Installation specialist',
  },
};

const COPY = {
  uk: {
    account: 'Мій профіль',
    guest: 'Гість',
    notSignedIn: 'Ви не авторизовані',

    orders: 'Замовлення',
    login: 'Увійти',
    logout: 'Вийти з акаунту',
    changePhoto: 'Змінити фото',
    language: 'Мова',
    theme: 'Тема',
    themeSystem: 'Як у системі',
    light: 'Світла',
    dark: 'Темна',
    detailsTitle: 'Налаштування',
    detailsText: 'Вигляд застосунку, сповіщення й доступ до ваших даних.',
    name: "Ім'я",
    nameHint: "Введіть ваше ім'я",
    appearanceTitle: 'Вигляд',
    privacyTitle: 'Конфіденційність',
    privacyPolicy: 'Політика конфіденційності',
    publicOffer: 'Публічна оферта',
    warrantyReturns: 'Гарантія та повернення',
    staff: {
      title: 'Майстри',
      empty: 'Майстрів ще немає.',
      add: 'Додати майстра',
      addTitle: 'Новий майстер',
      name: 'ПІБ',
      namePlaceholder: 'Іван Ткачук',
      login: 'Логін',
      loginPlaceholder: 'IvanTkachuk',
      phone: 'Номер телефону',
      phonePlaceholder: '+380 (99) 000-00-00',
      password: 'Пароль',
      passwordPlaceholder: 'Придумайте пароль',
      passwordHint: 'Пароль від 6 символів. Продиктуйте його майстрові — змінити пароль зможе тільки менеджер.',
      save: 'Створити майстра',
      cancel: 'Скасувати',
      disable: 'Вимкнути',
      enable: 'Увімкнути',
      remove: 'Видалити',
      removeTitle: 'Видалити майстра?',
      removeText: (name: string) =>
        `Запис «${name}» зникне назовсім. Якщо за ним уже числяться виїзди, система запропонує вимкнути доступ замість видалення — щоб історія не втратила автора.`,
      removeConfirm: 'Так, видалити',
      roleWorker: 'Майстер монтажу',
      roleManager: 'Менеджер',
      disabled: 'доступ вимкнено',
      added: (name: string) => `Майстра ${name} додано`,
      invalid: 'Перевірте ПІБ і логін: ім’я від 2 символів, логін від 3.',
      failed: 'Не вдалося. Спробуйте ще раз.',
    },
    guestSettings: 'Увійдіть в акаунт, щоб бачити тут сповіщення про свої замовлення.',
    ordersTitle: 'Мої замовлення',
    guestOrders: 'Після входу тут відображатимуться ваші замовлення та їхній статус.',
    ordersEmpty: 'У вас поки немає активних замовлень.',
    loginTitle: 'Вхід в акаунт',
    loginText: 'Вкажіть ім’я та номер телефону, щоб створити або відкрити профіль.',
    continue: 'Продовжити',
    close: 'Закрити',
    loginPhone: 'Номер телефону',
    staffLogin: 'Вхід для працівників ProfMax',
    staffLoginTitle: 'Вхід для співробітників',
    staffLoginField: 'Логін',
    staffLoginHint: 'Ваш робочий логін',
    staffPassword: 'Пароль',
    staffContinue: 'Увійти як співробітник',
    staffSuccess: 'Вхід успішний',
    staffError: 'Помилка',
    notificationsTitle: 'Сповіщення',
    notificationsEmpty: 'Сповіщень поки немає.',
    notificationsExpand: 'Показати ще',
    notificationsCollapse: 'Згорнути',
    nameInvalid: "Введіть коректне ім'я (мінімум 2 літери).",
    phoneInvalid: 'Введіть коректний номер телефону, напр. +380 99 000 00 00.',
    logoutConfirmTitle: 'Вийти з акаунту?',
    logoutConfirmText: 'Доведеться увійти знову, щоб побачити свій профіль і замовлення.',
    logoutConfirmAction: 'Так, вийти',
    cancel: 'Скасувати',
  },
  en: {
    account: 'My profile',
    guest: 'Guest',
    notSignedIn: 'You are not signed in',

    orders: 'Orders',
    login: 'Sign in',
    logout: 'Sign out',
    changePhoto: 'Change photo',
    language: 'Language',
    theme: 'Theme',
    themeSystem: 'Match the system',
    light: 'Light',
    dark: 'Dark',
    detailsTitle: 'Settings',
    detailsText: 'App appearance, notifications and access to your data.',
    name: 'Name',
    nameHint: 'Enter your name',
    appearanceTitle: 'Appearance',
    privacyTitle: 'Privacy',
    privacyPolicy: 'Privacy policy',
    publicOffer: 'Public offer',
    warrantyReturns: 'Warranty and returns',
    staff: {
      title: 'Installers',
      empty: 'No installers yet.',
      add: 'Add an installer',
      addTitle: 'New installer',
      name: 'Full name',
      namePlaceholder: 'Ivan Tkachuk',
      login: 'Login',
      loginPlaceholder: 'IvanTkachuk',
      phone: 'Phone number',
      phonePlaceholder: '+380 (99) 000-00-00',
      password: 'Password',
      passwordPlaceholder: 'Choose a password',
      passwordHint: 'At least 6 characters. Pass it on to the installer — only a manager can change it later.',
      save: 'Create installer',
      cancel: 'Cancel',
      disable: 'Disable',
      enable: 'Enable',
      remove: 'Delete',
      removeTitle: 'Delete this installer?',
      removeText: (name: string) =>
        `"${name}" will be gone for good. If they already have visits on record, the system will offer to disable access instead — so the history keeps its author.`,
      removeConfirm: 'Yes, delete',
      roleWorker: 'Installation specialist',
      roleManager: 'Manager',
      disabled: 'access disabled',
      added: (name: string) => `${name} added`,
      invalid: 'Check the name and login: at least 2 and 3 characters.',
      failed: 'That did not work. Please try again.',
    },
    guestSettings: 'Sign in to see notifications about your orders here.',
    ordersTitle: 'My orders',
    guestOrders: 'Your orders and their status will appear here after you sign in.',
    ordersEmpty: 'You do not have any active orders yet.',
    loginTitle: 'Sign in',
    loginText: 'Enter your name and phone number to create or open your profile.',
    continue: 'Continue',
    close: 'Close',
    loginPhone: 'Phone number',
    staffLogin: 'ProfMax staff sign in',
    staffLoginTitle: 'Staff sign in',
    staffLoginField: 'Login',
    staffLoginHint: 'Your work login',
    staffPassword: 'Password',
    staffContinue: 'Sign in as staff',
    staffSuccess: 'Signed in successfully',
    staffError: 'Error',
    notificationsTitle: 'Notifications',
    notificationsEmpty: 'No notifications yet.',
    notificationsExpand: 'Show more',
    notificationsCollapse: 'Collapse',
    nameInvalid: 'Enter a valid name (at least 2 letters).',
    phoneInvalid: 'Enter a valid phone number, e.g. +380 99 000 00 00.',
    logoutConfirmTitle: 'Sign out?',
    logoutConfirmText: "You'll need to sign in again to see your profile and orders.",
    logoutConfirmAction: 'Yes, sign out',
    cancel: 'Cancel',
  },
} as const;

/* getStoredValue звідси прибрано: він читав тему й мову з localStorage,
   а обидві тепер має своє місце — lib/theme.ts і LanguageContext. */

const isValidName = (value: string) => /^[a-zA-Zа-яА-ЯіІїЇєЄʼ'\- ]{2,}$/.test(value.trim());
const isValidPhone = (value: string) => /^\d{12}$/.test(value.replace(/\D/g, ''));

interface BackendUser {
  id: number;
  first_name?: string | null;
  last_name?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  avatar_url?: string | null;
  /** Приходить лише при вході співробітника. */
  login?: string | null;
  /** Клієнтський /register ролі не повертає — там вона завжди customer. */
  role?: 'customer' | 'manager' | 'worker';
}

// Бекенд повертає лише шлях (/uploads/avatars/...) — він завжди на іншому
// порту, ніж фронтенд, тож без API_BASE картинка просто не завантажиться.
const resolveAvatarUrl = (avatarUrl?: string | null) =>
  avatarUrl && avatarUrl.startsWith('/') ? `${API_BASE}${avatarUrl}` : avatarUrl || undefined;

export const ProfilePage = ({
  user = null,
  onLoginCustomer = () => {},
  onLogout = () => {},
  onUpdateAvatar = () => {},
}: ProfileProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isStaffFormOpen, setIsStaffFormOpen] = useState(false);
  const [staffLogin, setStaffLogin] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffLoginStatus, setStaffLoginStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  // Текст відмови від сервера — показуємо його під формою, бо сама кнопка
  // вміщує лише слово «Помилка», а причина буває різна
  const [staffLoginError, setStaffLoginError] = useState<string | null>(null);
  const [notificationsExpanded, setNotificationsExpanded] = useState(false);
  const [customerLoginError, setCustomerLoginError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+380');
  const [isCustomerLoginPending, setIsCustomerLoginPending] = useState(false);
  const [localUser, setLocalUser] = useState<UserProfile | null>(readStoredProfile);
  // Мова тепер спільна для всього застосунку (LanguageContext), а не
  // локальний стан цієї сторінки — інакше перемикач змінював текст лише тут.
  const { language, setLanguage } = useLanguage();
  // Вибір людини, а не тема на екрані: 'system' означає «як у
  // телефоні», і тема при ньому міняється сама разом з ним.
  const [themePreference, setThemePreference] = useState<ThemePreference>(readStoredPreference);
  // Те, що зараз намальовано. Слухає і вибір, і саму систему — інакше
  // при 'system' сторінка не перемалювалася б, коли телефон о десятій
  // вечора вмикає нічний режим.
  const theme = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const staffPasswordRef = useRef<HTMLInputElement>(null);

  // На телефоні обидва вікна — нижні аркуші, тож обидва мають
  // закриватися протягуванням униз. Хуки окремі: у кожного свій
  // onClose, а зсув одного не має рухати інший.
  const isMobile = useIsMobile();
  const loginSwipe = useSheetSwipe({
    onClose: () => setIsLoginModalOpen(false),
    enabled: isMobile,
  });
  const logoutSwipe = useSheetSwipe({
    onClose: () => setIsLogoutConfirmOpen(false),
    enabled: isMobile,
  });
  const { notify, history: notificationHistory } = useNotifications();
  const { user: session, isLoading: isSessionLoading } = useUser();

  // Хто ви — вирішує сервер, а не localStorage. Раніше тут стояло
  // `user ?? localUser`, де user — проп, якого AppRoutes не передає; тобто
  // сторінка спиралася виключно на власний ключ у сховищі. Достатньо було
  // відкрити застосунок у чистому браузері — і вона показувала «Гість»,
  // хоча кука сесії була справна, а /api/auth/me повертав менеджера.
  //
  // localStorage лишається кешем: він дає ім'я й аватар одразу, поки
  // /api/auth/me ще летить, щоб сторінка не блимала порожнім профілем.
  const sessionUser: UserProfile | null = session
    ? {
        id: String(session.id),
        name: session.name,
        phone: session.phone ?? '',
        address: session.address ?? '',
        avatarUrl: session.avatarUrl ?? undefined,
        role: session.role,
      }
    : null;

  const currentUser = user ?? sessionUser ?? (isSessionLoading ? localUser : null);
  const isGuest = !currentUser;

  // Поки модалка відкрита, сторінка під нею не прокручується. Без цього
  // смуг було дві поруч: власна смуга модалки й смуга самої сторінки,
  // місце під яку зарезервоване завжди (scrollbar-gutter у index.css).
  // Прийшли з перемикача профілів. Він уміє все, крім пароля
  // співробітника, — тому доводить людину сюди й каже, ЧИЙ логін
  // підставити. `openLogin` — той самий шлях для порожнього списку:
  // просто відкрити вікно входу.
  //
  // Стан із історії прибираємо одразу (replace): інакше «назад» і
  // будь-яке повернення на цю сторінку відкривали б вікно знову, вже
  // без причини.
  useEffect(() => {
    const state = location.state as { staffLogin?: string | null; openLogin?: boolean } | null;
    if (!state?.staffLogin && !state?.openLogin) return;

    setIsLoginModalOpen(true);

    if (state.staffLogin) {
      setIsStaffFormOpen(true);
      setStaffLogin(state.staffLogin);
      setStaffPassword('');
    }

    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  // Логін уже вписано — курсор має стояти в тому єдиному полі, яке
  // лишилося заповнити. Затримка — не косметика: поле з'являється в
  // тому ж кадрі, і фокус до нього просто не встиг би дійти.
  useEffect(() => {
    if (!isStaffFormOpen || !staffLogin || staffPassword) return;
    const id = window.setTimeout(() => staffPasswordRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
    // Навмисно лише на розгортання форми: перезапускати фокус на кожну
    // літеру пароля означало б битися з самим користувачем.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaffFormOpen]);

  const isAnyModalOpen = isLoginModalOpen || isLogoutConfirmOpen;
  // Спільний хук: він тримає html і body (на самому body блокування не
  // діє — прокруткою керує html) і рахує вкладені вікна.
  useScrollLock(isAnyModalOpen);
  const text = COPY[language];

  // Збереження мови і document.lang робить LanguageProvider

 useEffect(() => {
  storePreference(themePreference);
  // Атрибут, color-scheme і колір смуги стану — усі три разом, одним
  // місцем (lib/theme.ts). Доти тут стояв лише атрибут, і смуга під
  // годинником у встановленому застосунку лишалася світлою.
  applyTheme(resolveTheme(themePreference));
  window.dispatchEvent(new CustomEvent('themechange'));
}, [themePreference]);

  const updateLocalUser = (nextUser: UserProfile) => {
    setLocalUser(nextUser);
    saveStoredProfile(nextUser);
  };

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !currentUser) return;

    onUpdateAvatar(file);

    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await apiFetch<{ avatar_url: string }>('/api/auth/avatar', {
        method: 'POST',
        body: formData,
      });

      if (localUser) {
        updateLocalUser({ ...localUser, avatarUrl: res.avatar_url });
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Не вдалося завантажити фото.");
    }
  };

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (!isValidName(trimmedName)) {
      setCustomerLoginError(text.nameInvalid);
      return;
    }
    if (!isValidPhone(trimmedPhone)) {
      setCustomerLoginError(text.phoneInvalid);
      return;
    }
    setCustomerLoginError(null);
    setIsCustomerLoginPending(true);

    try {
      // Немає пароля — це не повноцінний акаунт, а лише впізнання клієнта
      // за номером телефону. Той самий запит або створює, або оновлює його.
      const res = await apiFetch<{ user: BackendUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ first_name: trimmedName, phone: trimmedPhone }),
      });
      const backendUser = res.user;

      const profile: UserProfile = {
        id: String(backendUser.id),
        name: backendUser.first_name || trimmedName,
        phone: backendUser.phone,
        address: backendUser.address ?? '',
        avatarUrl: backendUser.avatar_url ?? undefined,
        role: 'CUSTOMER',
      };

      updateLocalUser(profile);
      // Запам'ятовуємо саме тут, при УСПІШНОМУ вході: перемикач має
      // пропонувати тих, кого на цьому пристрої свідомо відкривали, а
      // не будь-кого, чиє ім'я колись побувало в полі.
      rememberProfile({
        id: backendUser.id,
        role: 'CUSTOMER',
        name: profile.name ?? trimmedName,
        phone: profile.phone,
        login: null,
        avatarUrl: backendUser.avatar_url ?? null,
      });
      onLoginCustomer(trimmedPhone, trimmedName);
      setIsLoginModalOpen(false);
      // Щоб привітання на головній підхопило ім'я одразу, без перезавантаження
      notifyAuthChanged();
      notify(`Вхід виконано успішно. Раді бачити, ${profile.name}!`);
    } catch (err) {
      setCustomerLoginError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
    } finally {
      setIsCustomerLoginPending(false);
    }
  };

  // Раніше ця форма нічого не надсилала: вона викликала проп onLoginStaff,
  // якого ніхто не передавав, а заглушка повертала undefined — і код читав
  // усе, крім явного false, як успіх. Тобто вхід «вдавався» з будь-яким
  // паролем, не створюючи сесії. Тепер запит іде на сервер, як і в клієнта.
  const handleStaffLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedLogin = staffLogin.trim();
    if (!trimmedLogin || !staffPassword || staffLoginStatus === 'pending') return;

    setStaffLoginStatus('pending');
    setStaffLoginError(null);

    try {
      const res = await apiFetch<{ user: BackendUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login: trimmedLogin, password: staffPassword }),
      });

      const profile: UserProfile = {
        id: String(res.user.id),
        name: res.user.first_name || trimmedLogin,
        phone: res.user.phone,
        address: '',
        avatarUrl: res.user.avatar_url ?? undefined,
        role: res.user.role === 'manager' ? 'MANAGER' : 'WORKER',
      };

      updateLocalUser(profile);
      // Другий аргумент іде завжди, а бере його rememberProfile лише в
      // майстра — рішення «кому можна» живе в одному місці, а не
      // роздублюється по формах. Менеджер після цього так само
      // побачить себе в перемикачі, але тап по ньому приведе сюди ж, у
      // форму з уписаним логіном.
      rememberProfile(
        {
          id: res.user.id,
          role: profile.role,
          name: profile.name ?? trimmedLogin,
          phone: res.user.phone ?? null,
          login: res.user.login ?? trimmedLogin,
          avatarUrl: res.user.avatar_url ?? null,
        },
        staffPassword,
      );
      setStaffLoginStatus('success');
      notifyAuthChanged();

      // Пауза, щоб встиг прочитатися зелений стан успіху — усталена
      // поведінка цієї форми, лишаємо як було.
      setTimeout(() => {
        setStaffLoginStatus('idle');
        setStaffLogin('');
        setStaffPassword('');
        setIsStaffFormOpen(false);
        setIsLoginModalOpen(false);
        notify(`Вітаємо, ${profile.name}!`);
        // Кожну роль — на її власну сторінку. Майстра доти вело на «/»,
        // бо панелі виїздів ще не існувало; тепер вона є, і на «/» його
        // все одно перекине HomeForRole — зайвий кадр із вітриною.
        navigate(res.user.role === 'manager' ? '/manager' : res.user.role === 'worker' ? '/worker' : '/');
      }, 1300);
    } catch (err) {
      setStaffLoginStatus('error');
      setStaffLoginError(
        err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.",
      );
      setTimeout(() => setStaffLoginStatus('idle'), 1300);
    }
  };


  const handleLogout = async () => {
    // Головне: закрити сесію на сервері. Без цього httpOnly-кука з JWT
    // жила далі, і /api/auth/me продовжував повертати користувача —
    // тому привітання на головній показувало ім'я вже після "виходу".
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Навіть якщо сервер не відповів — локально виходимо, інакше
      // користувач застрягне в акаунті.
    }

    // Прибираємо push-підписку: інакше людина, яка вийшла, продовжувала б
    // отримувати сповіщення про чужі повідомлення.
    unsubscribeFromPush().catch(() => {});

    // Кеш поточного профілю — так. Перелік ВІДОМИХ профілів — ні:
    // інакше перемикач забуває людину рівно тоді, коли вона ним і
    // збиралася скористатися. Для забування є окрема кнопка в самому
    // перемикачі (docs/spec-profile-switcher.md, §3).
    clearStoredProfile();
    setLocalUser(null);
    setIsLogoutConfirmOpen(false);
    notifyAuthChanged();
    onLogout();
  };

  return (
    <section className={`${styles.profilePage} ${theme === 'dark' ? styles.dark : ''}`}>
      <div className={styles.profileShell}>
       <header className={styles.topBar}>
  <div className={styles.preferences}>
    <img
      src={theme === 'dark' ? logoDark : logoLight}
      alt="ProfMax Logo"
      className={styles.logoImage}
    />

  </div>

           <div className={styles.profileCard}>
          <div className={styles.identity}>
            <button
              type="button"
              className={styles.avatarButton}
              onClick={() => !isGuest && fileInputRef.current?.click()}
              disabled={isGuest}
              aria-label={isGuest ? text.guest : text.changePhoto}
            >
                
              {!isGuest && currentUser.avatarUrl ? (
                <img src={resolveAvatarUrl(currentUser.avatarUrl)} alt="" className={styles.avatarImage} />
              ) : (
                <span className={styles.avatarPlaceholder} aria-hidden="true">
                  {isGuest ? '👤' : currentUser?.name?.[0].toUpperCase() || currentUser?.phone.slice(-2)}
                </span>
              )}
              {!isGuest && <span className={styles.avatarHint}>{text.changePhoto}</span>}
            </button>
            
            {!isGuest && (
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
                className={styles.hiddenInput}
              />
            )}
             
            <div className={styles.identityText}>
               
              <p>{text.account}</p>
              <h1>{isGuest ? text.guest : currentUser.name || currentUser.phone}</h1>
              <span>{isGuest ? text.notSignedIn : ROLE_LABELS[language][currentUser.role]}</span>
            </div>
          </div>

          {isGuest ? (
  <button type="button" className={styles.accentButton} onClick={() => setIsLoginModalOpen(true)}>
    <span className={styles.accentButtonIcon}>
    <SignInIcon /> 
    </span>
    <span>{text.login}</span>
  </button>
) : (
  <button type="button" className={styles.secondaryButton} onClick={() => setIsLogoutConfirmOpen(true)}>
    {text.logout}
  </button>
)}

        </div>
        </header>

       

        {/* Підпису «НАЛАШТУВАННЯ» між картками більше немає: сама
            картка починається заголовком «Налаштування», тож напис над
            нею повторював його вдруге — і між двома блоками висів
            самотній рядок ні про що. */}
        <main className={styles.contentCard}>
          {(
            <div className={styles.settingsContent}>
              <div className={styles.contentHeading}>
                {/* Та сама шестерня, що й у стані теми «Як у системі»:
                    розділ і той стан — про одне, про налаштування. */}
                <h2>
                  <SettingsIcon className={styles.contentHeadingIcon} aria-hidden="true" />
                  {text.detailsTitle}
                </h2>
                <p>{text.detailsText}</p>
              </div>

              {/* Вигляд — перша секція картки, і для гостя теж.
                  Мова й тема це і є налаштування, а стояли вони окремим
                  рядком під карткою — тобто поруч із карткою «Налаштування»
                  лежало ще щось, що ними не називалося. Тепер вони
                  всередині, а поруч місце для решти розділів: далі сюди
                  ляже конфіденційність. */}
              <section className={styles.settingsSection}>
                <h3 className={styles.settingsSectionTitle}>{text.appearanceTitle}</h3>

                <div className={styles.preferenceControls}>
                  <label className={styles.preferenceControl}>
                    <GlobeIcon className={styles.languageIcon} aria-hidden="true" />
                    <span>{text.language}</span>
                    <select
                      value={language}
                      onChange={(event) => setLanguage(event.target.value as Language)}
                      aria-label={text.language}
                    >
                      <option value="uk">Українська</option>
                      <option value="en">English</option>
                    </select>
                  </label>

                  {/* Три стани по колу, а не два. «Як у системі» — теж
                      вибір, і саме він стоїть за умовчанням: застосунок,
                      який відкривається світлим о другій ночі, коли весь
                      телефон уже темний, виглядає зламаним. Без третього
                      стану повернутися до нього після ручного перемикання
                      було б неможливо. */}
                  <div className={styles.themeControl} aria-label={text.theme}>
                    <span>{text.theme}</span>
                    <button
                      className={styles.actionBtn}
                      type="button"
                      onClick={() => setThemePreference(nextPreference(themePreference))}
                      title={text.theme}
                    >
                      <span className={styles.themeMode}>
                        {/* «Як у системі» показуємо значком самого
                            пристрою: шестірня тут читалася як «налаштування
                            теми», хоч насправді це вибір «бери з телефона».
                            На комп'ютері значок відповідно інший. */}
                        {themePreference === 'system' ? (
                          isMobile ? (
                            <PhoneIcon />
                          ) : (
                            <DesktopIcon />
                          )
                        ) : themePreference === 'light' ? (
                          <LightMode />
                        ) : (
                          <DarkMode />
                        )}
                      </span>
                      <span>
                        {themePreference === 'system'
                          ? text.themeSystem
                          : themePreference === 'light'
                            ? text.light
                            : text.dark}
                      </span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Майстри — тільки менеджерові. Доти завести майстра
                  можна було ЛИШЕ правкою бази руками: ендпоінти
                  існували з першого дня, але жоден екран їх не
                  викликав. Сервер перевіряє роль сам — це не єдиний
                  замок, а те, що не показує дії, якої однаково не
                  дозволять. */}
              {currentUser?.role === 'MANAGER' && (
                <StaffSection
                  copy={text.staff}
                  selfId={currentUser ? Number(currentUser.id) : null}
                  onNotify={notify}
                />
              )}

              {/* Конфіденційність — документи про те, що відбувається з
                  даними й покупкою. Ті самі сторінки, що у футері: у
                  кабінеті їх шукають саме тут, поруч із налаштуваннями. */}
              <section className={styles.settingsSection}>
                <h3 className={styles.settingsSectionTitle}>{text.privacyTitle}</h3>
                <ul className={styles.settingsLinks}>
                  {[
                    { to: '/privacy', label: text.privacyPolicy },
                    { to: '/offer', label: text.publicOffer },
                    { to: '/warranty-returns', label: text.warrantyReturns },
                  ].map((item) => (
                    <li key={item.to}>
                      <Link className={styles.settingsLink} to={item.to}>
                        <span>{item.label}</span>
                        <ChevronIcon className={styles.settingsLinkChevron} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              {isGuest ? (
                <p className={styles.emptyState}>{text.guestSettings}</p>
              ) : (
                <>
                <section className={styles.notificationsSection}>
                  <h3 className={styles.notificationsTitle}>
                    {text.notificationsTitle}
                  </h3>
                  {notificationHistory.length === 0 ? (
                    <p className={styles.emptyState}>{text.notificationsEmpty}</p>
                  ) : (
                    <ul className={styles.notificationsList}>
                      {(notificationsExpanded ? notificationHistory.slice(0, 5) : notificationHistory.slice(0, 1)).map(
                        (item) => (
                          <li key={item.id} className={styles.notificationItem}>
                            <NotificationIcon className={styles.notificationItemIcon} />
                            <div>
                              <p className={styles.notificationMessage}>{item.message}</p>
                              <span className={styles.notificationTime}>
                                {new Date(item.createdAt).toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                  {notificationHistory.length > 1 && (
                    <button
                      type="button"
                      className={styles.notificationsToggle}
                      onClick={() => setNotificationsExpanded((v) => !v)}
                      aria-expanded={notificationsExpanded}
                    >
                      <span>{notificationsExpanded ? text.notificationsCollapse : text.notificationsExpand}</span>
                      <ChevronIcon
                        className={`${styles.notificationsChevron} ${notificationsExpanded ? styles.notificationsChevronOpen : ''}`}
                      />
                    </button>
                  )}
                </section>

                {/* Форми з адресою й телефоном тут більше немає.
                    Телефон був полем readOnly — тобто просто рядком, який
                    вдавав поле, — а «основна адреса» дублювала ту, що
                    клієнт однаково вводить у самій заявці, разом із
                    картою й підʼїздом. Дві адреси на одну людину
                    означали одне: одна з них завжди застаріла, і яка
                    саме — не знав ніхто. Адресу тепер питають там, де
                    вона потрібна: у формі замовлення. */}
                </>
              )}
            </div>
          )}
        </main>

      </div>

      {isLoginModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsLoginModalOpen(false)} role="presentation">
          <section
            className={styles.modalCard}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-modal-title"
            {...loginSwipe.sheetProps}
          >
            {/* Смуга, за яку аркуш тягнуть униз, щоб закрити. На
                комп'ютері вікно не аркуш, тож стилі її ховають. */}
            <div className={styles.sheetGrab} {...loginSwipe.handleProps} aria-hidden="true" />
            <button
              type="button"
              className={styles.closeButton}
              onClick={() => setIsLoginModalOpen(false)}
              aria-label={text.close}
            >
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>
            {/* Значок поруч із заголовком — той самий peopleaddsomething,
                що позначає доповнення від клієнта в картках заявок:
                скрізь у застосунку він означає «людина додає себе або
                свої дані». На currentColor, тож обидві теми бере від
                заголовка. */}
            <h2 id="login-modal-title" className={styles.modalTitle}>
              <PeopleAddIcon className={styles.modalTitleIcon} aria-hidden="true" />
              {text.loginTitle}
            </h2>
            <div className={`${styles.customerLoginSection} ${isStaffFormOpen ? styles.customerLoginDimmed : ''}`}>
              <p>{text.loginText}</p>
              <form className={styles.loginForm} onSubmit={handleLoginSubmit} inert={isStaffFormOpen}>
                <div className={styles.inputGroup}>
                  <label htmlFor="customer-name">{text.name}</label>
                  <input
                    id="customer-name"
                    type="text"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setCustomerLoginError(null);
                    }}
                    placeholder={text.nameHint}
                    autoComplete="name"
                    required
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label htmlFor="customer-phone">{text.loginPhone}</label>
                  <input
                    id="customer-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      setCustomerLoginError(null);
                    }}
                    placeholder="+380 (99) 000-00-00"
                    autoComplete="tel"
                    required
                  />
                </div>
               {customerLoginError && (
                 <p className={styles.customerLoginErrorMessage}>
                   <InfoIcon className={styles.customerLoginErrorIcon} />
                   {customerLoginError}
                 </p>
               )}
               <button type="submit" className={styles.accentButton} disabled={isCustomerLoginPending}>
                  <span className={styles.accentButtonIcon}>
                  <SignInIcon />
                  </span>
               {isCustomerLoginPending ? '...' : text.continue}
               </button>
              </form>
            </div>

            <button
              type="button"
              className={styles.staffLoginToggle}
              onClick={() => setIsStaffFormOpen((v) => !v)}
              aria-expanded={isStaffFormOpen}
            >
              {isStaffFormOpen ? (
                <StaffOpenIcon className={styles.staffLoginIcon} />
              ) : (
                <StaffIcon className={styles.staffLoginIcon} />
              )}
              {text.staffLogin}
            </button>

            {isStaffFormOpen && (
              <form className={styles.loginForm} onSubmit={handleStaffLoginSubmit}>
                <div className={styles.inputGroup}>
                  <label htmlFor="staff-login">{text.staffLoginField}</label>
                  <input
                    id="staff-login"
                    type="text"
                    value={staffLogin}
                    onChange={(event) => setStaffLogin(event.target.value)}
                    placeholder={text.staffLoginHint}
                    autoComplete="username"
                    required
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label htmlFor="staff-password">{text.staffPassword}</label>
                  <input
                    id="staff-password"
                    ref={staffPasswordRef}
                    type="password"
                    value={staffPassword}
                    onChange={(event) => setStaffPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className={`${styles.staffSubmitButton} ${
                    staffLoginStatus === 'success' ? styles.staffSubmitSuccess : ''
                  } ${staffLoginStatus === 'error' ? styles.staffSubmitError : ''}`}
                  disabled={staffLoginStatus !== 'idle'}
                >
                  <span className={styles.staffSubmitIcon}>
                    {staffLoginStatus === 'success' ? (
                      <ApprovedIcon />
                    ) : staffLoginStatus === 'error' ? (
                      <InfoIcon />
                    ) : (
                      <SignInIcon />
                    )}
                  </span>
                  {staffLoginStatus === 'success'
                    ? text.staffSuccess
                    : staffLoginStatus === 'error'
                      ? text.staffError
                      : text.staffContinue}
                </button>

                {/* Причина відмови: на кнопці вміщується лише слово
                    «Помилка», а знати, що саме не так, — суттєво */}
                {staffLoginError && (
                  <p className={styles.customerLoginErrorMessage} role="alert">
                    <InfoIcon className={styles.customerLoginErrorIcon} />
                    {staffLoginError}
                  </p>
                )}
              </form>
            )}
          </section>
        </div>
      )}

      {isLogoutConfirmOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsLogoutConfirmOpen(false)} role="presentation">
          <section
            className={`${styles.modalCard} ${styles.modalCardCompact}`}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            {...logoutSwipe.sheetProps}
          >
            <div className={styles.sheetGrab} {...logoutSwipe.handleProps} aria-hidden="true" />
            <button
              type="button"
              className={styles.closeButton}
              onClick={() => setIsLogoutConfirmOpen(false)}
              aria-label={text.close}
            >
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>
            {/* Значок поруч із питанням — так само, як у вікні входу.
                Два вікна про одне й те саме (вхід і вихід) не мають
                виглядати як різні за родом. */}
            <h2 id="logout-confirm-title" className={styles.modalTitle}>
              <LogOutIcon className={`${styles.modalTitleIcon} ${styles.modalTitleIconSquare}`} aria-hidden="true" />
              {text.logoutConfirmTitle}
            </h2>
            <p>{text.logoutConfirmText}</p>
            <div className={styles.formFooter}>
              <button type="button" className={styles.secondaryButton} onClick={() => setIsLogoutConfirmOpen(false)}>
                {text.cancel}
              </button>
              <button type="button" className={styles.accentButton} onClick={handleLogout}>
                {text.logoutConfirmAction}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
};

export default ProfilePage;
