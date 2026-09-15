import { type FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import styles from './Profile.module.css';
import SignInIcon from '../../../assets/icons/signIn.svg?react';
// Той самий значок, що позначає доповнення від клієнта в картках
// заявок: скрізь у застосунку він про те, що людина додає себе або
// свої дані. Намальований на currentColor — колір бере від заголовка.
import PeopleAddIcon from '../../../assets/icons/peopleaddsomething.svg?react';
import CancelIcon from '../../../assets/icons/cancel.svg?react';
// Замок закритий, поки форма входу співробітника згорнута, і відкритий,
// коли вона розгорнута: іконка показує стан, а не просто позначає розділ.
import StaffIcon from '../../../assets/icons/blocked.svg?react';
import StaffOpenIcon from '../../../assets/icons/unblocked.svg?react';
import ApprovedIcon from '../../../assets/icons/approved.svg?react';
import InfoIcon from '../../../assets/icons/info.svg?react';
import { useLanguage } from '../../../context/LanguageContext';
import { useNotifications } from '../../../context/NotificationContext';
import { useDismissAnimation } from '../../../hooks/useDismissAnimation';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useScrollLock } from '../../../hooks/useScrollLock';
import { useSheetSwipe } from '../../../hooks/useSheetSwipe';
import { useTheme } from '../../../hooks/useTheme';
import { notifyAuthChanged } from '../../../hooks/useUser';
import { apiFetch, ApiError } from '../../../lib/api';
import { isValidName, isValidPhone, loginCustomer } from '../../../lib/customerLogin';
import { rememberProfile } from '../../../lib/knownProfiles';
import { saveStoredProfile, type UserProfile } from '../../../lib/session';

// ============================================================
//  LoginModal — вікно входу, одне на весь застосунок
//
//  Жило всередині ProfilePage. Коли вхід знадобився ще й у чаті, там
//  з'явилася окрема спрощена копія — і за день розійшлася з оригіналом
//  кнопками, полями й кольорами. Тепер вікно одне: профіль і чат
//  відкривають саме його, а чат лише додає рядок пояснення (reason).
//
//  На комп'ютері це вікно посеред екрана, на телефоні — нижній аркуш,
//  що виїжджає знизу й так само плавно заїжджає назад, зокрема коли
//  його стягують пальцем. Стилі — ті самі, що в профілі
//  (Profile.module.css), а токени кольорів вікно несе з собою
//  (.modalTokens): у чаті навколо нього немає сторінки профілю.
// ============================================================

const COPY = {
  uk: {
    loginTitle: 'Вхід в акаунт',
    loginText: 'Вкажіть ім’я та номер телефону, щоб створити або відкрити профіль.',
    chatHint: 'Щоб надіслати повідомлення, потрібен профіль — так менеджер знатиме, кому відповідати.',
    name: "Ім'я",
    nameHint: "Введіть ваше ім'я",
    loginPhone: 'Номер телефону',
    continue: 'Продовжити',
    close: 'Закрити',
    staffLogin: 'Вхід для працівників ProfMax',
    staffLoginField: 'Логін',
    staffLoginHint: 'Ваш робочий логін',
    staffPassword: 'Пароль',
    staffContinue: 'Увійти як співробітник',
    staffSuccess: 'Вхід успішний',
    staffError: 'Помилка',
    nameInvalid: "Введіть коректне ім'я (мінімум 2 літери).",
    phoneInvalid: 'Введіть коректний номер телефону, напр. +380 99 000 00 00.',
    failed: "Не вдалося з'єднатися з сервером.",
    welcomeCustomer: (name: string) => `Вхід виконано успішно. Раді бачити, ${name}!`,
    welcomeStaff: (name: string) => `Вітаємо, ${name}!`,
  },
  en: {
    loginTitle: 'Sign in',
    loginText: 'Enter your name and phone number to create or open your profile.',
    chatHint: 'You need a profile to send a message — so the manager knows who to reply to.',
    name: 'Name',
    nameHint: 'Enter your name',
    loginPhone: 'Phone number',
    continue: 'Continue',
    close: 'Close',
    staffLogin: 'ProfMax staff sign in',
    staffLoginField: 'Login',
    staffLoginHint: 'Your work login',
    staffPassword: 'Password',
    staffContinue: 'Sign in as staff',
    staffSuccess: 'Signed in successfully',
    staffError: 'Error',
    nameInvalid: 'Enter a valid name (at least 2 letters).',
    phoneInvalid: 'Enter a valid phone number, e.g. +380 99 000 00 00.',
    failed: 'Could not reach the server.',
    welcomeCustomer: (name: string) => `Signed in. Welcome, ${name}!`,
    welcomeStaff: (name: string) => `Welcome, ${name}!`,
  },
} as const;

interface StaffUser {
  id: number;
  first_name?: string | null;
  phone: string;
  avatar_url?: string | null;
  login?: string | null;
  role?: 'customer' | 'manager' | 'worker';
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Чому просять увійти. Без нього вікно звичайне, як у профілі. */
  reason?: 'chat';
  /** Логін співробітника, який треба підставити (з перемикача профілів). */
  initialStaffLogin?: string | null;
  onCustomerLogin?: (profile: UserProfile) => void;
  onStaffLogin?: (profile: UserProfile) => void;
}

/**
 * Обгортка лише вирішує, чи вікно є. Вміст монтується заново при кожному
 * відкритті: зсув аркуша після закриття протягуванням, стан анімації й
 * поля форми починаються з чистого, і скидати їх руками не треба.
 */
export default function LoginModal({ open, ...rest }: Props) {
  return open ? <LoginDialog {...rest} /> : null;
}

function LoginDialog({
  onClose,
  reason,
  initialStaffLogin = null,
  onCustomerLogin,
  onStaffLogin,
}: Omit<Props, 'open'>) {
  const { language } = useLanguage();
  const text = COPY[language];
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useIsMobile();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+380');
  const [customerLoginError, setCustomerLoginError] = useState<string | null>(null);
  const [isCustomerLoginPending, setIsCustomerLoginPending] = useState(false);

  const [isStaffFormOpen, setIsStaffFormOpen] = useState(Boolean(initialStaffLogin));
  const [staffLogin, setStaffLogin] = useState(initialStaffLogin ?? '');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffLoginStatus, setStaffLoginStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  // Текст відмови від сервера — показуємо його під формою, бо сама кнопка
  // вміщує лише слово «Помилка», а причина буває різна
  const [staffLoginError, setStaffLoginError] = useState<string | null>(null);
  const staffPasswordRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<number[]>([]);

  const { closing, requestClose } = useDismissAnimation(onClose, 240);
  const swipe = useSheetSwipe({ onClose: requestClose, enabled: isMobile });
  useScrollLock(true);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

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

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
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
      const profile = await loginCustomer(trimmedName, trimmedPhone);
      onCustomerLogin?.(profile);
      notify(text.welcomeCustomer(profile.name ?? trimmedName));
      requestClose();
    } catch (err) {
      setCustomerLoginError(err instanceof ApiError ? err.message : text.failed);
    } finally {
      setIsCustomerLoginPending(false);
    }
  };

  // Раніше ця форма нічого не надсилала: вона викликала проп onLoginStaff,
  // якого ніхто не передавав, а заглушка повертала undefined — і код читав
  // усе, крім явного false, як успіх. Тепер запит іде на сервер, як і в клієнта.
  const handleStaffLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedLogin = staffLogin.trim();
    if (!trimmedLogin || !staffPassword || staffLoginStatus === 'pending') return;

    setStaffLoginStatus('pending');
    setStaffLoginError(null);

    try {
      const res = await apiFetch<{ user: StaffUser }>('/api/auth/login', {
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

      saveStoredProfile(profile);
      onStaffLogin?.(profile);
      // Другий аргумент іде завжди, а бере його rememberProfile лише в
      // майстра — рішення «кому можна» живе в одному місці, а не
      // роздублюється по формах.
      void rememberProfile(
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

      // Пауза, щоб встиг прочитатися зелений стан успіху. Далі кожну
      // роль — на її власну сторінку.
      later(() => {
        notify(text.welcomeStaff(profile.name ?? trimmedLogin));
        onClose();
        navigate(res.user.role === 'manager' ? '/manager' : res.user.role === 'worker' ? '/worker' : '/');
      }, 1300);
    } catch (err) {
      setStaffLoginStatus('error');
      setStaffLoginError(err instanceof ApiError ? err.message : text.failed);
      later(() => setStaffLoginStatus('idle'), 1300);
    }
  };

  return createPortal(
    <div
      className={`${styles.modalOverlay} ${styles.modalTokens} ${theme === 'dark' ? styles.dark : ''} ${
        closing ? styles.modalClosing : ''
      }`}
      onClick={requestClose}
      role="presentation"
    >
      <section
        className={styles.modalCard}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        {...swipe.sheetProps}
      >
        {/* Смуга, за яку аркуш тягнуть униз, щоб закрити. На
            комп'ютері вікно не аркуш, тож стилі її ховають. */}
        <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />
        <button type="button" className={styles.closeButton} onClick={requestClose} aria-label={text.close}>
          <CancelIcon className={styles.closeIcon} aria-hidden="true" />
        </button>

        <h2 id="login-modal-title" className={styles.modalTitle}>
          <PeopleAddIcon className={styles.modalTitleIcon} aria-hidden="true" />
          {text.loginTitle}
        </h2>

        {/* Пояснення, чому вікно з'явилося саме зараз. Без нього вхід
            посеред чату виглядав би як перешкода, а не як відповідь на
            натиснуту кнопку «надіслати». */}
        {reason === 'chat' && <p className={styles.loginHint}>{text.chatHint}</p>}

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
    </div>,
    document.body,
  );
}
