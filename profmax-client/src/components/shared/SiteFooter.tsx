import { Link } from 'react-router-dom';
import styles from './SiteFooter.module.css';
import { useLanguage } from '../../context/LanguageContext';
import type { Language } from '../../context/LanguageContext';
import { useVisibleCatalog } from '../pages/customer/catalog/useVisibleCatalog';
import { CATALOG_COPY } from '../pages/customer/catalog/Catalog.copy';
import { CONTACT_PHONE, SHOP_ADDRESS, SHOP_MAPS_URL, SOCIAL_LINKS } from '../../lib/company';
import type { SocialLink } from '../../lib/company';
import { SITE_FOOTER_COPY } from './SiteFooter.copy';
import PhoneIcon from '../../assets/icons/phone.svg?react';
// Не mapMarker.svg: та шпилька намальована для карток заявок, товща й
// витягнута, і поруч із тонкою слухавкою виглядала жирнішою.
import LocationIcon from '../../assets/icons/location.svg?react';
import GlobeIcon from '../../assets/icons/globe.svg?react';
import ChevronIcon from '../../assets/icons/chevron.svg?react';
import TelegramIcon from '../../assets/icons/telegram.svg?react';
import InstagramIcon from '../../assets/icons/instagram.svg?react';
import TikTokIcon from '../../assets/icons/tik-tok.svg?react';

// ============================================================
//  SiteFooter — футер кожної сторінки
//
//  Будова як на великих сайтах: колонки посилань, праворуч за лінією —
//  соцмережі й контакти, а нижче за другою лінією — мова, документи й
//  копірайт. Документи (оферта, політика) стоять окремо внизу, бо їх
//  шукають саме там — і люди, і банк при перевірці сайту.
//
//  Мережа без адреси не показується зовсім (див. SOCIAL_LINKS у
//  lib/company.ts): значок, який нікуди не веде, гірший за відсутній.
// ============================================================

const SOCIAL_ICONS: Record<SocialLink['id'], typeof TelegramIcon> = {
  telegram: TelegramIcon,
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
};

const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'uk', label: 'Українська' },
  { value: 'en', label: 'English' },
];

export default function SiteFooter() {
  const { language, setLanguage } = useLanguage();
  const t = SITE_FOOTER_COPY[language];
  const categoryLabels = CATALOG_COPY[language].categories;
  const categories = useVisibleCatalog();
  const socials = SOCIAL_LINKS.filter((link) => link.href);

  const columns = [
    {
      id: 'company',
      title: t.company,
      links: [
        { to: '/about', label: t.about },
        { to: '/contacts', label: t.contacts },
        { to: '/catalog', label: t.catalog },
      ],
    },
    {
      id: 'customers',
      title: t.customers,
      links: [
        { to: '/payment-delivery', label: t.paymentDelivery },
        { to: '/warranty-returns', label: t.warrantyReturns },
        { to: '/chat', label: t.chat },
      ],
    },
    {
      id: 'catalog',
      title: t.catalogTitle,
      links: categories.map((category) => ({
        to: `/catalog/${category.slug}`,
        label: categoryLabels[category.slug],
      })),
    },
  ];

  return (
    <div className={styles.footer}>
      <div className={styles.grid}>
        {columns.map((column) => (
          <nav key={column.id} className={styles.column} aria-labelledby={`footer-${column.id}`}>
            <h2 id={`footer-${column.id}`} className={styles.heading}>
              {column.title}
            </h2>
            <ul className={styles.list}>
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link className={styles.link} to={link.to}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div className={styles.aside}>
          {socials.length > 0 && (
            <section className={styles.follow} aria-labelledby="footer-follow">
              <h2 id="footer-follow" className={styles.heading}>
                {t.followUs}
              </h2>
              <ul className={styles.socials}>
                {socials.map((link) => {
                  const Icon = SOCIAL_ICONS[link.id];
                  return (
                    <li key={link.id}>
                      <a
                        className={styles.social}
                        href={link.href as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={link.label}
                        title={link.label}
                      >
                        <Icon className={styles.socialIcon} aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-labelledby="footer-reach">
            <h2 id="footer-reach" className={styles.heading}>
              {t.reachUs}
            </h2>
            <ul className={styles.list}>
              <li>
                <a className={styles.contact} href={CONTACT_PHONE.href}>
                  <PhoneIcon className={styles.contactIcon} aria-hidden="true" />
                  <span>
                    {CONTACT_PHONE.display}
                    <span className={styles.person}>{CONTACT_PHONE.name}</span>
                  </span>
                </a>
              </li>
              <li>
                <a
                  className={styles.contact}
                  href={SHOP_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t.openMap}
                >
                  <LocationIcon className={styles.contactIcon} aria-hidden="true" />
                  <span>{SHOP_ADDRESS}</span>
                </a>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <div className={styles.bottom}>
        <label className={styles.language}>
          <GlobeIcon className={styles.languageIcon} aria-hidden="true" />
          <select
            className={styles.languageSelect}
            value={language}
            onChange={(event) => setLanguage(event.target.value as Language)}
            aria-label={t.language}
          >
            {LANGUAGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronIcon className={styles.languageChevron} aria-hidden="true" />
        </label>

        <nav aria-label={t.legal}>
          <ul className={styles.legal}>
            <li>
              <Link className={styles.link} to="/offer">
                {t.offer}
              </Link>
            </li>
            <li>
              <Link className={styles.link} to="/privacy">
                {t.privacy}
              </Link>
            </li>
          </ul>
        </nav>

        <span className={styles.copy}>© 2026 ProfMax. {t.rights}</span>
      </div>
    </div>
  );
}
