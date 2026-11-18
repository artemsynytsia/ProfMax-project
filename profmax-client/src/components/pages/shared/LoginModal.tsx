import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import styles from './Profile.module.css';
import CancelIcon from '../../../assets/icons/cancel.svg?react';
// Той самий значок, що позначає доповнення від клієнта в картках
// заявок: скрізь у застосунку він про те, що людина додає себе або свої
// дані. Намальований на currentColor — колір бере від заголовка.
import PeopleAddIcon from '../../../assets/icons/peopleaddsomething.svg?react';
import DeliveryVan from '../../animations/DeliveryVan';
import LoginForm from './LoginForm';
import { useLanguage } from '../../../context/LanguageContext';
import { useDismissAnimation } from '../../../hooks/useDismissAnimation';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useScrollLock } from '../../../hooks/useScrollLock';
import { useSheetSwipe } from '../../../hooks/useSheetSwipe';
import { useTheme } from '../../../hooks/useTheme';
import type { UserProfile } from '../../../lib/session';

// ============================================================
//  LoginModal — вхід нижнім аркушем НА ТЕЛЕФОНІ
//
//  На великому екрані вхід живе окремою сторінкою (LoginPage): там є
//  місце і для форми, і для машини. На телефоні такої сторінки не
//  треба — людина й так дивиться в один стовпчик, а перехід на нову
//  сторінку відбирає в неї те, що вона робила. Тому тут лишився той
//  самий аркуш, що й був: виїжджає знизу, стягується пальцем, плавно
//  заїжджає назад.
//
//  Сама форма спільна зі сторінкою (LoginForm) — щоб два входи не
//  почали розходитися, як це вже одного разу сталося.
// ============================================================

const COPY = {
  uk: {
    loginTitle: 'Вхід в акаунт',
    chatHint: 'Щоб надіслати повідомлення, потрібен профіль — так менеджер знатиме, кому відповідати.',
    close: 'Закрити',
  },
  en: {
    loginTitle: 'Sign in',
    chatHint: 'You need a profile to send a message — so the manager knows who to reply to.',
    close: 'Close',
  },
} as const;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Чому просять увійти. Без нього вікно звичайне, як у профілі. */
  reason?: 'chat';
  /** Логін працівника, який треба підставити (з перемикача профілів). */
  initialStaffLogin?: string | null;
  onCustomerLogin?: (profile: UserProfile) => void;
  onStaffLogin?: (profile: UserProfile) => void;
}

/**
 * Обгортка лише вирішує, чи вікно є. Вміст монтується заново при
 * кожному відкритті: зсув аркуша після закриття протягуванням, стан
 * анімації й поля форми починаються з чистого.
 */
export default function LoginModal({ open, ...rest }: Props) {
  return open ? <LoginDialog {...rest} /> : null;
}

function LoginDialog({ onClose, reason, initialStaffLogin = null, onCustomerLogin, onStaffLogin }: Omit<Props, 'open'>) {
  const { language } = useLanguage();
  const text = COPY[language];
  const theme = useTheme();
  const isMobile = useIsMobile();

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
        {/* Смуга, за яку аркуш тягнуть униз, щоб закрити. */}
        <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />
        <button type="button" className={styles.closeButton} onClick={requestClose} aria-label={text.close}>
          <CancelIcon className={styles.closeIcon} aria-hidden="true" />
        </button>

        {/* Та сама машина, що на сторінці входу, але дрібно: аркуш —
            про форму, а не про малюнок. */}
        <div className={styles.sheetArt} aria-hidden="true">
          <DeliveryVan width={300} height={137} />
        </div>

        <h2 id="login-modal-title" className={styles.modalTitle}>
          <PeopleAddIcon className={styles.modalTitleIcon} aria-hidden="true" />
          {text.loginTitle}
        </h2>

        {/* Пояснення, чому вікно з'явилося саме зараз: посеред чату вхід
            інакше читається як перешкода, а не як відповідь на кнопку. */}
        {reason === 'chat' && <p className={styles.loginHint}>{text.chatHint}</p>}

        <LoginForm
          initialStaffLogin={initialStaffLogin}
          onCustomerLogin={(profile) => {
            onCustomerLogin?.(profile);
            requestClose();
          }}
          onStaffLogin={onStaffLogin}
        />
      </section>
    </div>,
    document.body,
  );
}
