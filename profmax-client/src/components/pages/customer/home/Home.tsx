import { useState } from "react";
import { Link } from "react-router-dom";
import styles from "./Home.module.css";
import LogoLightIcon from "../../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../../assets/icons/logo-dark.svg?react"
import NextArrowIcon from "../../../../assets/icons/next.svg?react";
import OpenIcon from "../../../../assets/icons/open.svg?react";
import MapMarkerIcon from "../../../../assets/icons/mapMarker.svg?react";
import CartStepIcon from "../../../../assets/icons/cart.svg?react";
import ChatStepIcon from "../../../../assets/icons/chat.svg?react";
import ProfileStepIcon from "../../../../assets/icons/profile.svg?react";
import {useUser} from "../../../../hooks/useUser"; 
import HandymanCharacter from "../../../animations/Handymancharacter";
import ManagerCharacter from "../../../animations/ManagerCharacter";
import ProductsTopSection from "../../../product/Productstopsection";
import { OrderMap }from "../../../map-google-api/mapSection";
import type { Product } from "../../../../type/product";
import { useTheme } from "../../../../hooks/useTheme";
import { ErrorBoundary } from "../../../shared/ErrorBoundary";


<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
</style>

const topProducts: Product[] = [
  {
    id: "window-wds-600",
    name: "Вікно WDS 600",
    badge: "hit",
    imageUrl: "https://picsum.photos/seed/profmax-window/800/560",
    specs: [
      { label: "Профіль", value: "WDS 600" },
      { label: "Склопакет", value: "Двокамерний, 32 мм" },
      { label: "Колір", value: "Білий" },
    ],
    price: 4200,
    priceNote: "від 4 200 грн / м²",
    inStock: true,
    categoryId: "windows",
  },
  {
    id: "door-interior-loft",
    name: "Міжкімнатні двері Loft",
    badge: "new",
    imageUrl: "https://picsum.photos/seed/profmax-door/800/560",
    specs: [
      { label: "Матеріал", value: "МДФ" },
      { label: "Покриття", value: "Екошпон" },
      { label: "Колір", value: "Дуб натуральний" },
    ],
    price: 6850,
    priceNote: "за комплект",
    inStock: true,
    categoryId: "doors",
  },
  {
    id: "roller-blinds-day-night",
    name: "Ролети «День-ніч»",
    badge: "sale",
    imageUrl: "https://picsum.photos/seed/profmax-blinds/800/560",
    specs: [
      { label: "Тип тканини", value: "Зебра" },
      { label: "Керування", value: "Ланцюжкове" },
      { label: "Колір", value: "Світло-сірий" },
    ],
    price: 1190,
    priceNote: "від 1 190 грн / м²",
    inStock: false,
    categoryId: "blinds",
  },
];

function getGreeting(): string {
  const h = new Date().getHours();
  if (h >= 5  && h < 12) return "Доброго ранку,";
  if (h >= 12 && h < 18) return "Доброго дня,";
  if (h >= 18 && h < 23) return "Доброго вечора,";
  return "Доброї ночі,";
}
 
const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '';

 function Home() {

    const { user } = useUser();
    const greeting = getGreeting();
    const theme = useTheme();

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
          <div className={styles.headingBlock}>
            <h1 className={styles.title}>
              {greeting}{' '}
              {user?.name && <span className={styles.userName}>{user.name}, </span>}
              бажаєте щось замовити?
            </h1>
          </div>
        </div>
      

        <div className={styles.heroBottomContent}>
          <div className={styles.heroBottomLeft}>
            <h3 className={styles.subtitle}>
              Від заміру до встановлення — під ключ.{" "}
              Виїзд замірника безкоштовно.
            </h3>
            <div className={styles.ctaRow}>
              <button className={styles.ctaButton} type="button">
                <NextArrowIcon className={styles.nextArrow} />
                <span className={styles.ctaButtonLabel}>Заявка на замір</span>
              </button>
              <Link to="/chat" className={styles.ctaSecondary}>
                Написати нам
                <OpenIcon className={styles.ctaSecondaryIcon} />
              </Link>
            </div>
          </div>
 
          {/* Анімований персонаж */}
          <div className={styles.heroBottomRight}>
            <HandymanCharacter width={260} height={208} />
          </div>
        </div>
       </div>
       {/* Попередження про можливу різницю в ціні прибрано з головної:
           на етапі "просто дивлюсь" воно лише насторожує, а клікнути по
           ньому все одно не можна. Місце цього тексту — крок оформлення
           заявки на замір, де ціна вже стає предметною. */}
       
       <ProductsTopSection products={topProducts} onAddToCart={() => {console.log("Товар додано до кошика");}} />
    
      <div className={styles.steps}> 
        <div className={styles.headerSteps}>
          <h1>Як проходить замовлення ?</h1>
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
        <div className={styles.stepDescription}>Ви додаєте товар до кошику</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <CartStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>
          Оберіть вікна, двері чи ролети в каталозі та натисніть «В кошик» —
          саме ту кнопку з іконкою кошика, яку ви бачите й на товарах вище.
        </p>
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
        <div className={styles.stepDescription}>Натискаєте кнопку “Замовлення на замір</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <NextArrowIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>
          Підтвердіть кошик і натисніть кнопку замовлення (та сама стрілка,
          що й на кнопці «Зробити замовлення» вище) — заявка одразу піде нам.
        </p>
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
        <div className={styles.stepDescription}>З вами зв’язується наш менеджер</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <ChatStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>
          Менеджер зв'яжеться протягом дня — через дзвінок або чат (іконка чату
          в шапці сайту), узгодить зручний час виїзду замірника.
        </p>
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
        <div className={styles.stepDescription}>Після замірів , наш робітник  приїде  до вас та вмонтує ваш товар !</div>
      </div>
      <div className={`${styles.stepFace} ${styles.stepBack}`}>
        <ProfileStepIcon className={styles.stepIcon} />
        <p className={styles.stepBackText}>
          Наш майстер приїде у погоджений час, встановить товар і покаже,
          як за ним доглядати. Статус замовлення завжди видно в кабінеті.
        </p>
      </div>
    </div>
  </div>
 </div>
 </div>
 

       <div className={styles.headerMapContent}>
          <h1>Де ми знаходимося ?</h1>
        </div>
       <div className={styles.mapSection}>
      

        <div className={styles.mapContent}>

          <ManagerCharacter width={300} height={240} />
          <div className={styles.mapAddressRow}>
            <MapMarkerIcon className={styles.mapMarkerIcon} />
            <h2 className={styles.mapTitle}>м. Чернівці , ТЦ Проспект , магазин 140</h2>
          </div>


        </div>
        <div className={styles.mapCoordinates}>

         <ErrorBoundary
           fallback={
             <div className={styles.mapFallback}>
               Мапа тимчасово недоступна. Спробуйте оновити сторінку пізніше.
             </div>
           }
         >
           <OrderMap
              width="100%"
              height="300px"
              initialCenter={{ lat: 48.2693, lng: 25.9244 }}
              apiKey={apiKey}
              mapId={mapId}
              role={user?.role || 'CUSTOMER'}
              theme={theme}
            />
         </ErrorBoundary>
        </div>
  
          
      </div>


      </div>
  );
};
export default Home;