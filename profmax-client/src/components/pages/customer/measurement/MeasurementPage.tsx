import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styles from '../../shared/AuthPage.module.css';
import BackIcon from '../../../../assets/icons/back.svg?react';
import DeliveryVan from '../../../animations/DeliveryVan';
import MeasurementModal from './MeasurementModal';
import { useLanguage } from '../../../../context/LanguageContext';

// ============================================================
//  MeasurementPage — заявка на замір окремою сторінкою
//
//  Доти заявка була вікном поверх головної. Вікно тримає людину в тому,
//  що вона робила, але тут це заважало: чотири кроки з картою й вибором
//  товарів — сама по собі справа, а на великому екрані половина вікна
//  однаково лишалася порожньою.
//
//  Кроки не переписані: той самий MeasurementModal, лише без оправи
//  вікна (variant="page"). Праворуч — майстер, що везе двері.
// ============================================================

const COPY = {
  uk: { back: 'Назад', caption: 'Замір, виготовлення й монтаж — наші майстри' },
  en: { back: 'Back', caption: 'Measuring, making and fitting — our team' },
} as const;

export default function MeasurementPage() {
  const { language } = useLanguage();
  const text = COPY[language];
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const goBack = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate('/');
  };

  return (
    <section className={styles.page}>
      <div className={styles.grid}>
        <div className={styles.form}>
          <button type="button" className={styles.back} onClick={goBack}>
            <BackIcon className={styles.backIcon} aria-hidden="true" />
            {text.back}
          </button>

          {/* Заголовок і лічильник кроків малює сам майстер заявки. */}
          <MeasurementModal open variant="page" onClose={goBack} />
        </div>

        <div className={styles.art} aria-hidden="true">
          <DeliveryVan className={styles.van} width={520} height={340} />
          <p className={styles.caption}>{text.caption}</p>
        </div>
      </div>
    </section>
  );
}
