import { useState } from "react";
import MeasurementModal from "../measurement/MeasurementModal";
import { useIsMobile } from "../../../../hooks/useIsMobile";
import { Link, useNavigate } from "react-router-dom";
import styles from "./Home.module.css";
import LogoLightIcon from "../../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../../assets/icons/logo-dark.svg?react"
import NextArrowIcon from "../../../../assets/icons/next.svg?react";
import MapMarkerIcon from "../../../../assets/icons/mapMarker.svg?react";
import CartStepIcon from "../../../../assets/icons/cart.svg?react";
import ChatStepIcon from "../../../../assets/icons/chat.svg?react";
import ProfileStepIcon from "../../../../assets/icons/profile.svg?react";
import {useUser} from "../../../../hooks/useUser";
import photoAreaUrl from "../../../../assets/photoarea/photoarea.png";
import ManagerCharacter from "../../../animations/ManagerCharacter";
import { OrderMap }from "../../../map-google-api/mapSection";
import { useTheme } from "../../../../hooks/useTheme";
import { ErrorBoundary } from "../../../shared/ErrorBoundary";
import { useLanguage } from "../../../../context/LanguageContext";
import { HOME_COPY, getGreeting } from "./Home.copy";
import PhotoAreaSkeleton from "./PhotoAreaSkeleton";
import PhotoSection from "./PhotoSection";
import RecommendedSection from "./RecommendedSection";
import { SHOP_POINT } from "../../../../lib/company";




<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
</style>

const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '';


 function Home() {

    const navigate = useNavigate();
    const { user } = useUser();
    const { language } = useLanguage();
    const t = HOME_COPY[language];
    const greeting = getGreeting(t);
    const theme = useTheme();
    const [isLoaded, setIsLoaded] = useState(false);
    // Вікно заявки лишилося ТІЛЬКИ для телефона.
    const [isMeasurementOpen, setIsMeasurementOpen] = useState(false);
    const isMobile = useIsMobile();
    const [flippedSteps, setFlippedSteps] = useState<Set<number>>(new Set());
    const toggleStep = (id: number) => {
      setFlippedSteps((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    };

    return (
        <div className={styles.homePage}>
            <div className={styles.heroSection}>
                 <div className={styles.heroTopContent}>
           <div className={styles.logoRow}>
            {theme === 'dark' ? (
              <LogoDarkIcon className={styles.logo} />
            ) : (
              <LogoLightIcon className={styles.logo} />
            )}
          </div>
          {/* Привітання розбите на дві частини навмисно: на телефоні перша
              стоїть у рядку з лого, а друга переходить на свій рядок.
              На ширших екранах вони знову читаються як один текст. */}
          <div className={styles.headingBlock}>
            <h1 className={styles.title}>
              <span className={styles.greetingLead}>{greeting}</span>{' '}
              <span className={styles.greetingRest}>
                {user?.name && <span className={styles.userName}>{user.name}, </span>}
                {t.greetingQuestion}
              </span>
            </h1>
          </div>
        </div>
      

        <div className={styles.heroBottomContent}>
          <div className={styles.heroBottomLeft}>
            <h3 className={styles.subtitle}>
              <span className={styles.subtitleLead}>{t.subtitleLead}</span>
              <span className={styles.subtitleRest}>{t.subtitleRest}</span>
            </h3>
            <div className={styles.ctaRow}>
              <button
                className={styles.ctaButton}
                type="button"
                onClick={() => (isMobile ? setIsMeasurementOpen(true) : navigate('/measurement'))}
              >
                <span className={styles.ctaButtonLabel}>{t.ctaPrimary}</span>
              </button>
              <Link to="/chat" className={styles.ctaSecondary}>
                {t.ctaSecondary}
              </Link>
            </div>
          </div>
 
          {/* Двері та вікно — головний візуал секції */}
      
            {/* width/height — СПРАВЖНІ розміри файлу, а не бажані на екрані:
                вони лише резервують місце, щоб сторінка не стрибала при
                завантаженні картинки. Показний розмір задає CSS. При
                оголошених 600×500 зображення стискалося по горизонталі
                приблизно на 4%, бо файл має співвідношення 1126×973. */}
            <div className={styles.heroBottomRight}>
     
      {!isLoaded && <PhotoAreaSkeleton />}

      <img
        className={`${styles.heroPhoto} ${!isLoaded ? styles.hidden : ''}`}
        src={photoAreaUrl}
        alt="Двері та вікно Profmax"
        width={1126}
        height={973}
        decoding="async"
        onLoad={() => setIsLoaded(true)}
      />
    
          </div>
        </div>
       </div>
       {/* Попередження про можливу різницю в ціні прибрано з головної:
           на етапі "просто дивлюсь" воно лише насторожує, а клікнути по
           ньому все одно не можна. Місце цього тексту — крок оформлення
           заявки на замір, де ціна вже стає предметною. */}
       
       {/* Тут стояв ряд із трьох карток товару (ProductsTopSection).
           Прибраний разом із самим компонентом: товари в ньому були
           зашиті в код і брали картинки з picsum.photos, тобто головна
           показувала випадкові чужі знімки замість вікон і дверей.
           Каталог для перегляду товарів уже є, а цю «вітрину трьох»
           ніхто не наповнював. */}
       {/* Ряд за попередніми пошуками — рівно на місці колишньої
           вітрини з трьох зашитих у код товарів. Різниця в тому, що цей
           ряд збирається з того, що людина шукала сама, і зникає
           зовсім, якщо історії ще немає. */}
       <RecommendedSection />

       <PhotoSection />

      <div className={styles.steps}> 
        <div className={styles.headerSteps}>
          <h1>{t.stepsTitle}</h1>
        </div>

       <div className={styles.stepsContent}>
        <div
          className={`${styles.step} ${flippedSteps.has(1) ? styles.stepFlipped : ''}`}
          onClick={() => toggleStep(1)}
          role="button"
          tabIndex={0}
        >
    <div className={styles.stepInner}>
      <div className={`${styles.stepFace} ${styles.stepFront}`}>
        <div className={styles.stepNumber}>01</div>
        <div className={styles.stepDescription}>{t.step1Front}</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <CartStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>{t.step1Back}</p>
      </div>
    </div>
  </div>

  <div
    className={`${styles.step} ${flippedSteps.has(2) ? styles.stepFlipped : ''}`}
    onClick={() => toggleStep(2)}
    role="button"
    tabIndex={0}
  >
    <div className={styles.stepInner}>
      <div className={`${styles.stepFace} ${styles.stepFront}`}>
        <div className={styles.stepNumber}>02</div>
        <div className={styles.stepDescription}>{t.step2Front}</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <NextArrowIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>{t.step2Back}</p>
      </div>
    </div>
  </div>

        <div
          className={`${styles.step} ${flippedSteps.has(3) ? styles.stepFlipped : ''}`}
          onClick={() => toggleStep(3)}
          role="button"
          tabIndex={0}
        >
    <div className={styles.stepInner}>
      <div className={`${styles.stepFace} ${styles.stepFront}`}>
        <div className={styles.stepNumber}>03</div>
        <div className={styles.stepDescription}>{t.step3Front}</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <ChatStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>{t.step3Back}</p>
      </div>
    </div>
  </div>

  <div
    className={`${styles.step} ${flippedSteps.has(4) ? styles.stepFlipped : ''}`}
    onClick={() => toggleStep(4)}
    role="button"
    tabIndex={0}
  >
    <div className={styles.stepInner}>
      <div className={`${styles.stepFace} ${styles.stepFront}`}>
        <div className={styles.stepNumber}>04</div>
        <div className={styles.stepDescription}>{t.step4Front}</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <ProfileStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>{t.step4Back}</p>
      </div>
    </div>
  </div>
 </div>
 </div>
 

       <div className={styles.headerMapContent}>
          <h1>{t.mapTitle}</h1>
        </div>
       <div className={styles.mapSection}>
      

        <div className={styles.mapContent}>

          <ManagerCharacter width={300} height={240} />
          <div className={styles.mapAddressRow}>
            <MapMarkerIcon className={styles.mapMarkerIcon} />
            <h2 className={styles.mapTitle}>{t.mapAddress}</h2>
          </div>


        </div>
        <div className={styles.mapCoordinates}>

         <ErrorBoundary
           fallback={
             <div className={styles.mapFallback}>{t.mapUnavailable}</div>
           }
         >
           <OrderMap
              width="100%"
              height="300px"
              initialCenter={SHOP_POINT}
              apiKey={apiKey}
              mapId={mapId}
              role={user?.role || 'CUSTOMER'}
              theme={theme}
            />
         </ErrorBoundary>
        </div>


      </div>


      <MeasurementModal
        open={isMeasurementOpen}
        onClose={() => setIsMeasurementOpen(false)}
      />

      </div>
  );
};
export default Home;