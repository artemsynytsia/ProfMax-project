import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import styles from './LoginSheet.module.css';
import { useLanguage } from '../../context/LanguageContext';
import { useNotifications } from '../../context/NotificationContext';
import { useDismissAnimation } from '../../hooks/useDismissAnimation';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useSheetSwipe } from '../../hooks/useSheetSwipe';
import { ApiError } from '../../lib/api';
import { isValidName, isValidPhone, loginCustomer } from '../../lib/customerLogin';
import type { UserProfile } from '../../lib/session';
import CancelIcon from '../../assets/icons/cancel.svg?react';

// ============================================================
//  LoginSheet — вхід клієнта поверх поточної сторінки
//
//  Відкривається, коли гість хоче зробити те, для чого потрібен
//  профіль, — зараз це повідомлення в чаті. Доти людину перекидало на
//  сторінку профілю, і новий відвідувач не розумів, куди там клікати.
//
//  На комп'ютері це вікно посеред екрана, на телефоні — нижній аркуш,
//  що виїжджає знизу й так само плавно заїжджає назад (зокрема коли
//  його тягнуть пальцем униз). Вхід співробітника тут навмисно не
//  дублюється: він рідкісний і лишається на сторінці профілю.
// ============================================================

const COPY = {
  uk: {
    title: 'Увійдіть, щоб написати',
    hint: 'Щоб надіслати повідомлення, потрібен профіль — так менеджер знатиме, кому відповідати. Достатньо імені й телефону.',
    name: 'Ваше ім’я',
    nameHint: 'Наприклад, Олена',
    phone: 'Номер телефону',
    submit: 'Увійти й надіслати',
    pending: 'Входимо…',
    close: 'Закрити',
    staff: 'Працюєте в ProfMax?',
    staffLink: 'Вхід для працівників',
    nameInvalid: 'Вкажіть ім’я (щонайменше 2 літери).',
    phoneInvalid: 'Вкажіть номер повністю, наприклад +380 99 000 00 00.',
    failed: 'Не вдалося з’єднатися з сервером.',
    welcome: (name: string) => `Вхід виконано. Раді бачити, ${name}!`,
  },
  en: {
    title: 'Sign in to send a message',
    hint: 'You need a profile to send a message — so the manager knows who to reply to. Your name and phone number are enough.',
    name: 'Your name',
    nameHint: 'e.g. Olena',
    phone: 'Phone number',
    submit: 'Sign in and send',
    pending: 'Signing in…',
    close: 'Close',
    staff: 'Work at ProfMax?',
    staffLink: 'Staff sign in',
    nameInvalid: 'Enter your name (at least 2 letters).',
    phoneInvalid: 'Enter the full number, e.g. +380 99 000 00 00.',
    failed: 'Could not reach the server.',
    welcome: (name: string) => `Signed in. Welcome, ${name}!`,
  },
} as const;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Вхід удався. Вікно закривається саме. */
  onSuccess: (profile: UserProfile) => void;
}

/**
 * Обгортка лише вирішує, чи вікно є. Сам вміст — окремий компонент, що
 * монтується заново при кожному відкритті: так зсув аркуша після
 * закриття протягуванням, стан анімації й поля форми починаються з
 * чистого, і скидати їх руками не треба.
 */
export default function LoginSheet({ open, ...rest }: Props) {
  return open ? <LoginDialog {...rest} /> : null;
}

function LoginDialog({ onClose, onSuccess }: Omit<Props, 'open'>) {
  const { language } = useLanguage();
  const t = COPY[language];
  const { notify } = useNotifications();
  const isMobile = useIsMobile();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const { closing, requestClose } = useDismissAnimation(onClose, 260);
  const swipe = useSheetSwipe({ onClose: requestClose, enabled: isMobile });

  useScrollLock(true);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!isValidName(trimmedName)) return setError(t.nameInvalid);
    if (!isValidPhone(trimmedPhone)) return setError(t.phoneInvalid);

    setError(null);
    setPending(true);
    try {
      const profile = await loginCustomer(trimmedName, trimmedPhone);
      notify(t.welcome(profile.name ?? trimmedName));
      onSuccess(profile);
      requestClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.failed);
    } finally {
      setPending(false);
    }
  };

  return createPortal(
    <div
      className={`${styles.overlay} ${closing ? styles.closing : ''}`}
      onClick={requestClose}
      role="presentation"
    >
      <section
        className={styles.card}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-sheet-title"
        {...swipe.sheetProps}
      >
        {/* Смуга, за яку аркуш тягнуть униз. На комп'ютері схована. */}
        <div className={styles.grab} {...swipe.handleProps} aria-hidden="true" />

        <button type="button" className={styles.close} onClick={requestClose} aria-label={t.close}>
          <CancelIcon className={styles.closeIcon} aria-hidden="true" />
        </button>

        <h2 id="login-sheet-title" className={styles.title}>
          {t.title}
        </h2>
        <p className={styles.hint}>{t.hint}</p>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <label className={styles.field}>
            <span>{t.name}</span>
            <input
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder={t.nameHint}
              autoComplete="name"
              required
            />
          </label>
          <label className={styles.field}>
            <span>{t.phone}</span>
            <input
              type="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                setError(null);
              }}
              placeholder="+380 (99) 000-00-00"
              autoComplete="tel"
              inputMode="tel"
              required
            />
          </label>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <button type="submit" className={styles.submit} disabled={pending}>
            {pending ? t.pending : t.submit}
          </button>
        </form>

        <p className={styles.staff}>
          {t.staff}{' '}
          <Link to="/profile" state={{ openLogin: true }} className={styles.staffLink}>
            {t.staffLink}
          </Link>
        </p>
      </section>
    </div>,
    document.body,
  );
}
