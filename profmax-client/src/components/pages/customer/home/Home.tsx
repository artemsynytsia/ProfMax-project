import "./HomeDesign.css";
import { useState, type MouseEvent } from "react";
import MeasurementModal from "../measurement/MeasurementModal";
import { useIsMobile } from "../../../../hooks/useIsMobile";
import { Link, useNavigate } from "react-router-dom";
import styles from "./Home.module.css";
import NextArrowIcon from "../../../../assets/icons/next.svg?react";
import MapMarkerIcon from "../../../../assets/icons/mapMarker.svg?react";
import CartStepIcon from "../../../../assets/icons/cart.svg?react";
import ChatStepIcon from "../../../../assets/icons/chat.svg?react";
import ProfileStepIcon from "../../../../assets/icons/profile.svg?react";
import {useUser} from "../../../../hooks/useUser";
import photoAreaUrl from "../../../../assets/photoarea/photoarea.png";

import windowPhotoUrl from "../../../../assets/photoarea/windowPhotoAreapng.png";
import ManagerCharacter from "../../../animations/ManagerCharacter";
import { OrderMap }from "../../../map-google-api/mapSection";
import { useTheme } from "../../../../hooks/useTheme";
import { ErrorBoundary } from "../../../shared/ErrorBoundary";
import { useLanguage } from "../../../../context/LanguageContext";
import { HOME_COPY, getGreeting } from "./Home.copy";
import { useVisibleCatalog } from "../catalog/useVisibleCatalog";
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
    const categories = useVisibleCatalog();

    // Клік по дверях чи вікну на фото: спершу обрана частина наближається,
    // а решта малюнка темніє (≈0.5с), і вже тоді сторінка плавно
    // змінюється на каталог (View Transitions). Ctrl/⌘-клік і середня
    // кнопка лишаються звичайним посиланням — відкрити в новій вкладці.
    const [chosenZone, setChosenZone] = useState<string | null>(null);
    const openZone = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      if (chosenZone) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        navigate(to);
        return;
      }
      setChosenZone(to);
      window.setTimeout(() => navigate(to, { viewTransition: true }), 520);
    };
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
        <div className={styles.homePage} data-home-style-preview="modern">
            <div className={styles.heroSection}>
                 <div className={styles.heroTopContent}>
          {/* Лого в героя більше немає: воно стоїть у шапці на кожній
              сторінці, і другий такий самий знак під нею був повтором.
              Привітання лишилося саме й стоїть по центру; ім'я людини
              з'являється в ньому, щойно вона увійшла.

              Розбите на дві частини навмисно: на телефоні вітання й
              питання стоять двома рядками, на ширших екранах читаються
              як один текст. */}
          <div className={styles.headingBlock}>
            <h1 className={styles.title}>
              <span className={styles.greetingLead}>{greeting}</span>{' '}
              {/* Ім'я — окремим шматком ПОРУЧ із вітанням, а не на
                  початку питання: на телефоні «Доброго дня, Артем,» стоїть
                  одним рядком, а довге ім'я, що туди не влізло, саме
                  переноситься рядком нижче. */}
              {user?.name && (
                <>
                  <span className={styles.userName}>{user.name},</span>{' '}
                </>
              )}
              <span className={styles.greetingRest}>{t.greetingQuestion}</span>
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

      {/* Фото клікабельне: люди тиснули саме на двері й вікно, чекаючи
          переходу. Зони — прямокутники видимих дверей і вікна у відсотках
          від файлу (1126×973), тож збігаються з малюнком на будь-якому
          розмірі. На наведенні (і на кліку) загальне фото ледь
          розмивається, а поверх із місця обраної частини виростає
          окремий знімок саме дверей чи вікна. Після кліку сторінка
          плавно змінюється на каталог (View Transitions). */}
      <div
        className={`${styles.heroPhoto} ${styles.photoMap} ${chosenZone ? styles.photoMapChosen : ''} ${!isLoaded ? styles.hidden : ''}`}
      >
        <img
          className={styles.photoImg}
          src={photoAreaUrl}
          alt="Двері та вікно Profmax"
          width={1126}
          height={973}
          decoding="async"
          onLoad={() => setIsLoaded(true)}
        />
        <div className="homeTealDoorOverlay" aria-hidden="true"><img src="/home-design/door-petrol.png" alt="" /></div>
        {categories.some(category => category.slug === "doors") && <Link
          to="/catalog/doors"
          onClick={(event) => openZone(event, '/catalog/doors')}
          className={`${styles.photoZone} ${styles.photoZoneDoor}`}
          aria-label={t.photoDoors}
        />}
        {categories.some(category => category.slug === "windows") && <Link
          to="/catalog/windows"
          onClick={(event) => openZone(event, '/catalog/windows')}
          className={`${styles.photoZone} ${styles.photoZoneWindow}`}
          aria-label={t.photoWindows}
        />}
        <div
          className={`${styles.solo} ${styles.soloDoor} ${chosenZone === '/catalog/doors' ? styles.soloChosen : ''}`}
          aria-hidden="true"
        >
          <span className={styles.soloFrame}>
            <img src="/home-design/door-petrol.png" alt="" decoding="async" />
          </span>
        </div>
        <div
          className={`${styles.solo} ${styles.soloWindow} ${chosenZone === '/catalog/windows' ? styles.soloChosen : ''}`}
          aria-hidden="true"
        >
          <span className={styles.soloFrame}>
            <img src={windowPhotoUrl} alt="" decoding="async" />
          </span>
        </div>
      </div>
    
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

      <div id="how-to-order" className={styles.steps}> 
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