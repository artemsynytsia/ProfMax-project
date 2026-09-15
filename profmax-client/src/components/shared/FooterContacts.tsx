import styles from './FooterContacts.module.css';
import { useLanguage } from '../../context/LanguageContext';
import { CONTACT_PHONE, SOCIAL_LINKS } from '../../lib/company';
import type { SocialLink } from '../../lib/company';
import PhoneIcon from '../../assets/icons/phone.svg?react';
import TelegramIcon from '../../assets/icons/telegram.svg?react';
import InstagramIcon from '../../assets/icons/instagram.svg?react';
import TikTokIcon from '../../assets/icons/tik-tok.svg?react';

// ============================================================
//  FooterContacts — як з нами зв'язатися, внизу кожної сторінки
//
//  Телефон — посиланням tel:, тож на телефоні номер набирається одним
//  дотиком. Соцмережі — невеликими пігулками зі значком і підписом: сам
//  значок без тексту впізнають не всі, а великі кольорові кнопки
//  перетягували б увагу з каталогу на футер.
//
//  Мережа без адреси не показується зовсім (див. SOCIAL_LINKS у
//  lib/company.ts): значок, який нікуди не веде, гірший за відсутній.
// ============================================================

const ICONS: Record<SocialLink['id'], typeof TelegramIcon> = {
  telegram: TelegramIcon,
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
};

export default function FooterContacts() {
  const socials = SOCIAL_LINKS.filter((link) => link.href);
  const { language } = useLanguage();

  return (
    // Окремий розділ із заголовком, а не просто рядок унизу: людина, яка
    // шукає, як зв'язатися, шукає очима саме слово «Контакти».
    <section className={styles.contacts} aria-labelledby="footer-contacts-title">
      <h2 id="footer-contacts-title" className={styles.title}>
        {language === 'en' ? 'Contacts' : 'Контакти'}
      </h2>

      <a className={styles.phone} href={CONTACT_PHONE.href}>
        <PhoneIcon className={styles.phoneIcon} aria-hidden="true" />
        <span className={styles.phoneNumber}>{CONTACT_PHONE.display}</span>
        <span className={styles.person}>{CONTACT_PHONE.name}</span>
      </a>

      {socials.length > 0 && (
        <>
          {/* Лінія ділить «подзвонити» і «написати в соцмережах» — два
              різні способи зв'язку, а не один перелік. */}
          <span className={styles.divider} aria-hidden="true" />

          <nav className={styles.socials} aria-label="Соцмережі">
            {socials.map((link) => {
              const Icon = ICONS[link.id];
              return (
                <a
                  key={link.id}
                  className={styles.social}
                  href={link.href as string}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon className={styles.socialIcon} aria-hidden="true" />
                  <span>{link.label}</span>
                </a>
              );
            })}
          </nav>
        </>
      )}

      <p className={styles.copy}>© 2026 ProfMax. Всі права захищені.</p>
    </section>
  );
}
