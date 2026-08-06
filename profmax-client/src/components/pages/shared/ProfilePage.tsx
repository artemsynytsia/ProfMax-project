import { useEffect, useRef, useState } from 'react';
import styles from './Profile.module.css';
import type { ThemeMode, UserRole } from '../../../type/index';

export interface UserProfile {
  id: string;
  phone: string;
  address: string;
  role: UserRole;
  name?: string;
  avatarUrl?: string;
}

interface ProfileProps {
  user?: UserProfile | null;
  /** Login is intentionally independent of delivery details. */
  onLoginCustomer?: (phone: string) => void;
  onLogout?: () => void;
  onUpdateAvatar?: (file: File) => void;
  onUpdateAddress?: (address: string) => void;
}

type Language = 'uk' | 'en';
type Tab = 'settings' | 'orders';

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
    settings: 'Налаштування',
    orders: 'Замовлення',
    login: 'Увійти',
    logout: 'Вийти з акаунту',
    changePhoto: 'Змінити фото',
    language: 'Мова',
    theme: 'Тема',
    light: 'Світла',
    dark: 'Темна',
    detailsTitle: 'Налаштування профілю',
    detailsText: 'Керуйте адресою, яку буде використано під час оформлення замовлення.',
    phone: 'Номер телефону',
    deliveryAddress: 'Основна адреса',
    addressHint: 'м. Чернівці, вул. Головна, 10, кв. 4',
    saveAddress: 'Зберегти адресу',
    saved: 'Адресу збережено',
    guestSettings: 'Увійдіть в акаунт, щоб додати та зберегти основну адресу.',
    ordersTitle: 'Мої замовлення',
    guestOrders: 'Після входу тут відображатимуться ваші замовлення та їхній статус.',
    ordersEmpty: 'У вас поки немає активних замовлень.',
    loginTitle: 'Вхід в акаунт',
    loginText: 'Вкажіть номер телефону, щоб продовжити.',
    continue: 'Продовжити',
    close: 'Закрити',
    loginPhone: 'Номер телефону',
  },
  en: {
    account: 'My profile',
    guest: 'Guest',
    notSignedIn: 'You are not signed in',
    settings: 'Settings',
    orders: 'Orders',
    login: 'Sign in',
    logout: 'Sign out',
    changePhoto: 'Change photo',
    language: 'Language',
    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    detailsTitle: 'Profile settings',
    detailsText: 'Manage the address that will be used when placing an order.',
    phone: 'Phone number',
    deliveryAddress: 'Primary address',
    addressHint: '10 Holovna St., Apt. 4, Chernivtsi',
    saveAddress: 'Save address',
    saved: 'Address saved',
    guestSettings: 'Sign in to add and save your primary address.',
    ordersTitle: 'My orders',
    guestOrders: 'Your orders and their status will appear here after you sign in.',
    ordersEmpty: 'You do not have any active orders yet.',
    loginTitle: 'Sign in',
    loginText: 'Enter your phone number to continue.',
    continue: 'Continue',
    close: 'Close',
    loginPhone: 'Phone number',
  },
} as const;

const getStoredValue = <T extends string>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  const value = window.localStorage.getItem(key);
  return value === 'uk' || value === 'en' || value === 'light' || value === 'dark'
    ? (value as T)
    : fallback;
};

export const ProfilePage = ({
  user = null,
  onLoginCustomer = () => {},
  onLogout = () => {},
  onUpdateAvatar = () => {},
  onUpdateAddress = () => {},
}: ProfileProps) => {
  const [activeTab, setActiveTab] = useState<Tab>('settings');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [phone, setPhone] = useState('+380');
  const [address, setAddress] = useState<string | null>(null);
  const [isAddressSaved, setIsAddressSaved] = useState(false);
  const [language, setLanguage] = useState<Language>(() =>
    getStoredValue<Language>('profmax-language', 'uk'),
  );
  const [theme, setTheme] = useState<ThemeMode>(() =>
    getStoredValue<ThemeMode>('profmax-theme', 'light'),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isGuest = !user;
  const text = COPY[language];
  const addressValue = address ?? user?.address ?? '';

  useEffect(() => {
    window.localStorage.setItem('profmax-language', language);
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    window.localStorage.setItem('profmax-theme', theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onUpdateAvatar(file);
    event.target.value = '';
  };

  const handleLoginSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phone.trim().length > 5) {
      onLoginCustomer(phone.trim());
      setIsLoginModalOpen(false);
    }
  };

  const handleAddressSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedAddress = addressValue.trim();
    if (!trimmedAddress) return;
    onUpdateAddress(trimmedAddress);
    setAddress(trimmedAddress);
    setIsAddressSaved(true);
  };

  return (
    <section className={`${styles.profilePage} ${theme === 'dark' ? styles.dark : ''}`}>
      <div className={styles.profileShell}>
        <header className={styles.topBar}>
          <div>
            <p className={styles.eyebrow}>ProfMax</p>
            <h1>{text.account}</h1>
          </div>

          <div className={styles.preferences}>
            <label className={styles.preferenceControl}>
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
            <div className={styles.themeControl} aria-label={text.theme}>
              <span>{text.theme}</span>
              <button
                type="button"
                className={theme === 'light' ? styles.selectedTheme : ''}
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
              >
                {text.light}
              </button>
              <button
                type="button"
                className={theme === 'dark' ? styles.selectedTheme : ''}
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
              >
                {text.dark}
              </button>
            </div>
          </div>
        </header>

        <div className={styles.profileCard}>
          <div className={styles.identity}>
            <button
              type="button"
              className={styles.avatarButton}
              onClick={() => !isGuest && fileInputRef.current?.click()}
              disabled={isGuest}
              aria-label={isGuest ? text.guest : text.changePhoto}
            >
              {!isGuest && user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className={styles.avatarImage} />
              ) : (
                <span className={styles.avatarPlaceholder} aria-hidden="true">
                  {isGuest ? '👤' : user?.name?.[0].toUpperCase() || user?.phone.slice(-2)}
                </span>
              )}
              {!isGuest && <span className={styles.avatarHint}>{text.changePhoto}</span>}
            </button>

            {!isGuest && (
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className={styles.hiddenInput}
              />
            )}

            <div className={styles.identityText}>
              <h2>{isGuest ? text.guest : user.name || user.phone}</h2>
              <p>{isGuest ? text.notSignedIn : ROLE_LABELS[language][user.role]}</p>
            </div>
          </div>

          {isGuest ? (
            <button type="button" className={styles.primaryButton} onClick={() => setIsLoginModalOpen(true)}>
              {text.login}
            </button>
          ) : (
            <button type="button" className={styles.secondaryButton} onClick={onLogout}>
              {text.logout}
            </button>
          )}
        </div>

        <nav className={styles.tabs} aria-label={text.account}>
          <button
            type="button"
            className={activeTab === 'settings' ? styles.activeTab : ''}
            onClick={() => setActiveTab('settings')}
          >
            {text.settings}
          </button>
          <button
            type="button"
            className={activeTab === 'orders' ? styles.activeTab : ''}
            onClick={() => setActiveTab('orders')}
          >
            {text.orders}
          </button>
        </nav>

        <main className={styles.contentCard}>
          {activeTab === 'settings' ? (
            <div className={styles.settingsContent}>
              <div className={styles.contentHeading}>
                <h2>{text.detailsTitle}</h2>
                <p>{text.detailsText}</p>
              </div>

              {isGuest ? (
                <p className={styles.emptyState}>{text.guestSettings}</p>
              ) : (
                <form className={styles.addressForm} onSubmit={handleAddressSubmit}>
                  <div className={styles.inputGroup}>
                    <label htmlFor="profile-phone">{text.phone}</label>
                    <input id="profile-phone" value={user.phone} readOnly />
                  </div>
                  <div className={styles.inputGroup}>
                    <label htmlFor="profile-address">{text.deliveryAddress}</label>
                    <input
                      id="profile-address"
                      value={addressValue}
                      onChange={(event) => {
                        setAddress(event.target.value);
                        setIsAddressSaved(false);
                      }}
                      placeholder={text.addressHint}
                      required
                    />
                  </div>
                  <div className={styles.formFooter}>
                    {isAddressSaved && <span className={styles.successMessage}>{text.saved}</span>}
                    <button type="submit" className={styles.primaryButton}>
                      {text.saveAddress}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className={styles.ordersContent}>
              <div className={styles.contentHeading}>
                <h2>{text.ordersTitle}</h2>
              </div>
              <p className={styles.emptyState}>{isGuest ? text.guestOrders : text.ordersEmpty}</p>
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
          >
            <button
              type="button"
              className={styles.closeButton}
              onClick={() => setIsLoginModalOpen(false)}
              aria-label={text.close}
            >
              ×
            </button>
            <h2 id="login-modal-title">{text.loginTitle}</h2>
            <p>{text.loginText}</p>
            <form className={styles.loginForm} onSubmit={handleLoginSubmit}>
              <div className={styles.inputGroup}>
                <label htmlFor="customer-phone">{text.loginPhone}</label>
                <input
                  id="customer-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+380 (99) 000-00-00"
                  autoComplete="tel"
                  required
                />
              </div>
              <button type="submit" className={styles.primaryButton}>
                {text.continue}
              </button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
};

export default ProfilePage;
