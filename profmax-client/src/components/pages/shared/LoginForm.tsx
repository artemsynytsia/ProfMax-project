import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './Profile.module.css';
import SignInIcon from '../../../assets/icons/signIn.svg?react';
// Замок закритий, поки форма входу співробітника згорнута, і відкритий,
// коли вона розгорнута: іконка показує стан, а не просто позначає розділ.
import StaffIcon from '../../../assets/icons/blocked.svg?react';
import StaffOpenIcon from '../../../assets/icons/unblocked.svg?react';
import ApprovedIcon from '../../../assets/icons/approved.svg?react';
import InfoIcon from '../../../assets/icons/info.svg?react';
import { useLanguage } from '../../../context/LanguageContext';
import { useNotifications } from '../../../context/NotificationContext';
import { notifyAuthChanged } from '../../../hooks/useUser';
import { apiFetch, ApiError } from '../../../lib/api';
import { isValidName, isValidPhone, loginCustomer } from '../../../lib/customerLogin';
import { rememberProfile } from '../../../lib/knownProfiles';
import { saveStoredProfile, type UserProfile } from '../../../lib/session';

// ============================================================
//  LoginForm — сам вхід: клієнт за телефоном, працівник за логіном
//
//  Жив усередині вікна входу. Коли вхід став окремою СТОРІНКОЮ, форму
//  винесли сюди: сторінка дає їй оправу (дві колонки, фургон праворуч),
//  а поводиться вона всюди однаково — інакше два входи почали б
//  розходитися, як це вже було з чатом.
// ============================================================

const COPY = {
  uk: {
    loginText: 'Вкажіть ім’я та номер телефону, щоб створити або відкрити профіль.',
    name: "Ім'я",
    nameHint: "Введіть ваше ім'я",
    loginPhone: 'Номер телефону',
    continue: 'Продовжити',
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
    loginText: 'Enter your name and phone number to create or open your profile.',
    name: 'Name',
    nameHint: 'Enter your name',
    loginPhone: 'Phone number',
    continue: 'Continue',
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
  /** Логін працівника, який треба підставити (з перемикача профілів). */
  initialStaffLogin?: string | null;
  /** Клієнт увійшов. Сторінка сама вирішує, куди вести далі. */
  onCustomerLogin?: (profile: UserProfile) => void;
  /** Працівник увійшов — його веде на свою панель сама форма. */
  onStaffLogin?: (profile: UserProfile) => void;
}

export default function LoginForm({ initialStaffLogin = null, onCustomerLogin, onStaffLogin }: Props) {
  const { language } = useLanguage();
  const text = COPY[language];
  const { notify } = useNotifications();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+380');
  const [customerLoginError, setCustomerLoginError] = useState<string | null>(null);
  const [isCustomerLoginPending, setIsCustomerLoginPending] = useState(false);

  const [isStaffFormOpen, setIsStaffFormOpen] = useState(Boolean(initialStaffLogin));
  const [staffLogin, setStaffLogin] = useState(initialStaffLogin ?? '');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffLoginStatus, setStaffLoginStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  // Текст відмови від сервера — показуємо його під формою, бо сама кнопка
  // вміщує лише слово «Помилка», а причина буває різна.
  const [staffLoginError, setStaffLoginError] = useState<string | null>(null);
  const staffPasswordRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  // Логін уже вписано — курсор має стояти в тому єдиному полі, яке
  // лишилося заповнити. Затримка не косметична: поле з'являється в тому
  // ж кадрі, і фокус до нього просто не встиг би дійти.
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

    if (!isValidName(trimmedName)) return setCustomerLoginError(text.nameInvalid);
    if (!isValidPhone(trimmedPhone)) return setCustomerLoginError(text.phoneInvalid);

    setCustomerLoginError(null);
    setIsCustomerLoginPending(true);
    try {
      const profile = await loginCustomer(trimmedName, trimmedPhone);
      notify(text.welcomeCustomer(profile.name ?? trimmedName));
      onCustomerLogin?.(profile);
    } catch (err) {
      setCustomerLoginError(err instanceof ApiError ? err.message : text.failed);
    } finally {
      setIsCustomerLoginPending(false);
    }
  };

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
      // майстра — рішення «кому можна» живе в одному місці.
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
        navigate(res.user.role === 'manager' ? '/manager' : res.user.role === 'worker' ? '/worker' : '/');
      }, 1300);
    } catch (err) {
      setStaffLoginStatus('error');
      setStaffLoginError(err instanceof ApiError ? err.message : text.failed);
      later(() => setStaffLoginStatus('idle'), 1300);
    }
  };

  return (
    <>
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

          {/* Причина відмови: на кнопці вміщується лише слово «Помилка»,
              а знати, що саме не так, — суттєво. */}
          {staffLoginError && (
            <p className={styles.customerLoginErrorMessage} role="alert">
              <InfoIcon className={styles.customerLoginErrorIcon} />
              {staffLoginError}
            </p>
          )}
        </form>
      )}
    </>
  );
}
