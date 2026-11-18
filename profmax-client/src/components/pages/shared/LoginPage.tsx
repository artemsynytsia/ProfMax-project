import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import styles from './AuthPage.module.css';
import profileStyles from './Profile.module.css';
import BackIcon from '../../../assets/icons/back.svg?react';
import PeopleAddIcon from '../../../assets/icons/peopleaddsomething.svg?react';
import DeliveryVan from '../../animations/DeliveryVan';
import LoginForm from './LoginForm';
import { useLanguage } from '../../../context/LanguageContext';
import { useTheme } from '../../../hooks/useTheme';

// ============================================================
//  LoginPage — вхід окремою сторінкою
//
//  Доти вхід був вікном поверх сторінки. Вікно тримає людину в тому, що
//  вона робила, але саме тут це й заважало: вхід — не крок убік, а
//  окрема справа, і на великому екрані половина вікна однаково лишалася
//  порожньою. Тепер це сторінка: ліворуч форма, праворуч майстер везе
//  двері (див. DeliveryVan).
//
//  Куди повертатися після входу, каже параметр `next`; його ставить той,
//  хто привів сюди (наприклад, чат). Якщо його немає — крок назад в
//  історії, тобто туди ж, звідки прийшли.
// ============================================================

const COPY = {
  uk: {
    title: 'Вхід в акаунт',
    lead: 'Досить імені та номера телефону — так менеджер знатиме, кому відповідати й куди їхати на замір.',
    chatLead: 'Щоб надіслати повідомлення, потрібен профіль — так менеджер знатиме, кому відповідати.',
    back: 'Назад',
    caption: 'Від заміру до встановлення — наші майстри',
  },
  en: {
    title: 'Sign in',
    lead: 'Your name and phone number are enough — so the manager knows who to reply to and where to come.',
    chatLead: 'You need a profile to send a message — so the manager knows who to reply to.',
    back: 'Back',
    caption: 'From measuring to installation — our team',
  },
} as const;

export default function LoginPage() {
  const { language } = useLanguage();
  const text = COPY[language];
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const next = params.get('next');

  // Сторінку відкривають із різних місць, зокрема знизу чату — і без
  // цього вона починалася б там, де стояла попередня.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const goBack = () => {
    if (next) navigate(next, { replace: true });
    else if (location.key !== 'default') navigate(-1);
    else navigate('/');
  };

  return (
    <section className={styles.page}>
      <div className={styles.grid}>
        <div className={`${styles.form} ${profileStyles.modalTokens} ${theme === 'dark' ? profileStyles.dark : ''}`}>
          <button type="button" className={styles.back} onClick={goBack}>
            <BackIcon className={styles.backIcon} aria-hidden="true" />
            {text.back}
          </button>

          <h1 className={styles.title}>
            <PeopleAddIcon className={profileStyles.modalTitleIcon} aria-hidden="true" />
            {text.title}
          </h1>
          {/* Прийшли з чату — пояснюємо саме те, заради чого вхід: той
              самий рядок, що й в аркуші на телефоні. */}
          <p className={styles.lead}>{next?.startsWith('/chat') ? text.chatLead : text.lead}</p>

          <LoginForm
            initialStaffLogin={(location.state as { staffLogin?: string | null } | null)?.staffLogin ?? null}
            onCustomerLogin={() => {
              if (next) navigate(next, { replace: true });
              else navigate('/', { replace: true });
            }}
          />
        </div>

        {/* Малюнок другий у розмітці: для читача екрана він нічого не
            додає, а форма має йти першою. На телефоні його піднімає
            нагору CSS. */}
        <div className={styles.art} aria-hidden="true">
          <DeliveryVan className={styles.van} width={520} height={340} />
          <p className={styles.caption}>{text.caption}</p>
        </div>
      </div>
    </section>
  );
}
