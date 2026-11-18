import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./CustomersModal.module.css";
import { apiFetch, ApiError, API_BASE } from "../../../lib/api";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { useScrollLock } from "../../../hooks/useScrollLock";
import { useSheetSwipe } from "../../../hooks/useSheetSwipe";
import { useDismissAnimation } from "../../../hooks/useDismissAnimation";
import { PeopleListSkeleton } from "../../shared/Skeletons";

import CancelIcon from "../../../assets/icons/cancel.svg?react";
import SearchIcon from "../../../assets/icons/search.svg?react";
import UserIcon from "../../../assets/icons/profile.svg?react";
import BlockedIcon from "../../../assets/icons/blocked.svg?react";
import UnblockedIcon from "../../../assets/icons/unblocked.svg?react";
import DeleteIcon from "../../../assets/icons/delete.svg?react";
import PhoneIcon from "../../../assets/icons/phone.svg?react";

// ============================================================
//  CustomersModal — клієнти й доступ до сервісу
//
//  Відкривається з картки «Клієнти» в статистиці: цифра й люди за нею
//  мають бути в одному місці. Доти ендпоінт GET /api/manager/customers
//  існував, але жоден екран його не викликав — менеджер бачив лише
//  співвідношення «зареєстровані / гості» й нікого поіменно.
//
//  Дві дії, і вони РІЗНІ за наслідками:
//
//    Заблокувати — закрити доступ. Оборотно. Людина є, ми знаємо, хто
//      вона, її замовлення на місці; закритий тільки вхід, чат і нові
//      заявки. Знімається тією ж кнопкою.
//
//    Видалити — стерти персональні дані. НЕОБОРОТНО, і саме тому окреме
//      підтвердження. Замовлення при цьому лишаються: зовнішні ключі на
//      customer стоять на RESTRICT, тобто база фізично не дасть знести
//      людину з історією, а зносити разом із нею замовлення не можна —
//      це виручка й облік. Тому рядок лишається, але порожній.
// ============================================================

export interface ManagerCustomer {
  id: number;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  created_at: string;
  blocked_at: string | null;
  blocked_reason: string | null;
  anonymized_at: string | null;
  is_guest: boolean;
  orders_count: number | string;
  total_spent: number | string | null;
}

export interface CustomersCopy {
  title: string;
  search: string;
  close: string;
  empty: string;
  loading: string;
  guest: string;
  registered: string;
  orders: (count: number) => string;
  block: string;
  unblock: string;
  remove: string;
  blockedBadge: string;
  removedBadge: string;
  blockTitle: string;
  blockText: (name: string) => string;
  blockReason: string;
  blockReasonHint: string;
  blockConfirm: string;
  removeTitle: string;
  removeText: (name: string) => string;
  removeConfirm: string;
  cancel: string;
  failed: string;
  noName: string;
}

interface Props {
  copy: CustomersCopy;
  onClose: () => void;
  /** Показати повідомлення. Тексти складає сторінка — вона знає мову. */
  onNotify: (message: string) => void;
  /** Числа в статистиці міняються від блокування, тож їх перечитують. */
  onChanged: () => void;
}

export default function CustomersModal({ copy, onClose, onNotify, onChanged }: Props) {
  const isMobile = useIsMobile();
  /* Аркуш закривається протягуванням за шапку — тією самою механікою,
     що заявка на замір і переліки заявок. */
  // Закриття плавне: усередині закриваємо тільки через requestClose.
  const { closing, requestClose } = useDismissAnimation(onClose, 260);
  const swipe = useSheetSwipe({ onClose: requestClose, enabled: isMobile });
  const [rows, setRows] = useState<ManagerCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  // Підтвердження окремим станом на кожну дію: обидві незворотні
  // по-різному, і одне вікно «ви впевнені?» на двох означало б, що
  // людина не бачить, ЩО саме підтверджує.
  const [confirmBlock, setConfirmBlock] = useState<ManagerCustomer | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<ManagerCustomer | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    apiFetch<ManagerCustomer[]>("/api/manager/customers")
      .then((data) => setRows(Array.isArray(data) ? data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Esc закриває ВЕРХНІЙ шар: підтвердження, а не весь перелік.
      if (confirmBlock) setConfirmBlock(null);
      else if (confirmRemove) setConfirmRemove(null);
      else requestClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmBlock, confirmRemove, onClose]);

  // Блокування прокрутки — спільним хуком: він тримає html і body
  // (на самому body воно не діє: прокруткою керує html) і рахує
  // вкладені вікна, щоб верхнє не розблоковувало сторінку за нижнє.
  useScrollLock(true);

  const nameOf = (person: ManagerCustomer) =>
    [person.first_name, person.last_name].filter(Boolean).join(" ").trim() ||
    person.phone ||
    copy.noName;

  /** Пошук на клієнті: список у невеликій конторі — це сотні рядків,
      а не тисячі, і похід на сервер по кожній літері дорожчий за нього. */
  const visible = rows.filter((person) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [person.first_name, person.last_name, person.phone, person.email]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });

  const setBlocked = async (person: ManagerCustomer, blocked: boolean) => {
    setBusyId(person.id);
    try {
      await apiFetch(`/api/manager/customers/${person.id}/block`, {
        method: "PATCH",
        body: JSON.stringify({ blocked, reason: blocked ? reason.trim() : "" }),
      });
      setConfirmBlock(null);
      setReason("");
      load();
      onChanged();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : copy.failed);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (person: ManagerCustomer) => {
    setBusyId(person.id);
    try {
      await apiFetch(`/api/manager/customers/${person.id}`, { method: "DELETE" });
      setConfirmRemove(null);
      load();
      onChanged();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : copy.failed);
    } finally {
      setBusyId(null);
    }
  };

  return createPortal(
    // На телефоні це ОКРЕМИЙ ЕКРАН, а не вікно поверх сторінки.
    //
    // Причина не в естетиці: усередині є ще два шари підтвердження, і
    // кожен додає власну підложку. Три затемнення одне на одному
    // перетворювали панель під ними на чорний прямокутник, і людина
    // переставала розуміти, де вона. Той самий прийом, що в пошуку й у
    // сповіщеннях: на вузькому екрані шар займає його цілком, а назад
    // веде стрілка, як у каталозі.
    <div
      className={`${isMobile ? styles.screen : styles.overlay} ${closing ? styles.closing : ''}`}
      role="presentation"
      onClick={requestClose}
    >
      <section
        className={isMobile ? styles.sheetFull : styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={copy.title}
        onClick={(event) => event.stopPropagation()}
        {...(isMobile ? swipe.sheetProps : {})}
      >
        <header className={styles.head} {...(isMobile ? swipe.handleProps : {})}>
          <h2 className={styles.title}>{copy.title}</h2>
          {/* Хрестик тепер і на телефоні. Стрілка «назад» тут була, поки
              це був окремий екран; в аркуші вона обіцяла б повернення на
              попередній екран, а насправді просто закриває шар. */}
          <button type="button" className={styles.close} onClick={requestClose} aria-label={copy.close}>
            <CancelIcon className={styles.closeIcon} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.search}>
          <SearchIcon className={styles.searchIcon} aria-hidden="true" />
          <input
            className={styles.searchInput}
            type="search"
            value={query}
            placeholder={copy.search}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {/* Скелетон, а не рядок «Завантажуємо…»: він показує форму
            того, що приїде, і список не стрибає, коли рядок тексту
            заміщується десятком карток. */}
        {loading ? (
          <div className={styles.loadingList}>
            <PeopleListSkeleton count={6} rowClassName={styles.rowSkeleton} />
          </div>
        ) : visible.length === 0 ? (
          <p className={styles.note}>{copy.empty}</p>
        ) : (
          <ul className={styles.list}>
            {visible.map((person) => {
              const removed = Boolean(person.anonymized_at);
              const blocked = Boolean(person.blocked_at);
              return (
                <li
                  key={person.id}
                  className={`${styles.row} ${blocked ? styles.rowOff : ""}`}
                >
                  {person.avatar_url ? (
                    <img
                      className={styles.avatar}
                      src={`${API_BASE}${person.avatar_url}`}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <span className={styles.avatar} aria-hidden="true">
                      <UserIcon className={styles.avatarIcon} />
                    </span>
                  )}

                  <div className={styles.who}>
                    <span className={styles.name}>
                      {nameOf(person)}
                      {/* Позначка стоїть біля імені, а не в кінці рядка:
                          саме ім'я й читають першим, і стан людини має
                          бути видно там само. */}
                      {removed && <span className={styles.badgeRemoved}>{copy.removedBadge}</span>}
                      {!removed && blocked && (
                        <span className={styles.badgeBlocked}>{copy.blockedBadge}</span>
                      )}
                    </span>

                    <span className={styles.meta}>
                      {person.is_guest ? copy.guest : copy.registered}
                      {" · "}
                      {copy.orders(Number(person.orders_count) || 0)}
                      {person.phone && (
                        <>
                          {" · "}
                          <PhoneIcon className={styles.metaIcon} aria-hidden="true" />
                          {person.phone}
                        </>
                      )}
                    </span>

                    {person.blocked_reason && (
                      <span className={styles.reason}>{person.blocked_reason}</span>
                    )}
                  </div>

                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.action}
                      disabled={busyId === person.id || removed}
                      onClick={() => {
                        if (blocked) void setBlocked(person, false);
                        else {
                          setReason("");
                          setConfirmBlock(person);
                        }
                      }}
                    >
                      {blocked ? (
                        <UnblockedIcon className={styles.actionIcon} aria-hidden="true" />
                      ) : (
                        <BlockedIcon className={styles.actionIcon} aria-hidden="true" />
                      )}
                      {blocked ? copy.unblock : copy.block}
                    </button>

                    <button
                      type="button"
                      className={`${styles.action} ${styles.actionDanger}`}
                      disabled={busyId === person.id || removed}
                      onClick={() => setConfirmRemove(person)}
                    >
                      <DeleteIcon className={styles.actionIcon} aria-hidden="true" />
                      {copy.remove}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Підтвердження блокування. Причину питаємо тут, а не після:
          вона їде разом із самою дією й потім видно її в рядку — інакше
          через місяць ніхто не згадає, за що саме закрили доступ. */}
      {confirmBlock && (
        <div
          className={styles.confirmOverlay}
          role="presentation"
          onClick={() => setConfirmBlock(null)}
        >
          <section
            className={styles.confirm}
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className={styles.confirmTitle}>{copy.blockTitle}</h3>
            <p className={styles.confirmText}>{copy.blockText(nameOf(confirmBlock))}</p>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>{copy.blockReason}</span>
              <input
                className={styles.input}
                value={reason}
                placeholder={copy.blockReasonHint}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>

            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.action}
                onClick={() => setConfirmBlock(null)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className={`${styles.action} ${styles.actionDanger}`}
                disabled={busyId === confirmBlock.id}
                onClick={() => void setBlocked(confirmBlock, true)}
              >
                <BlockedIcon className={styles.actionIcon} aria-hidden="true" />
                {copy.blockConfirm}
              </button>
            </div>
          </section>
        </div>
      )}

      {confirmRemove && (
        <div
          className={styles.confirmOverlay}
          role="presentation"
          onClick={() => setConfirmRemove(null)}
        >
          <section
            className={styles.confirm}
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className={styles.confirmTitle}>{copy.removeTitle}</h3>
            <p className={styles.confirmText}>{copy.removeText(nameOf(confirmRemove))}</p>

            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.action}
                onClick={() => setConfirmRemove(null)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className={`${styles.action} ${styles.actionDanger}`}
                disabled={busyId === confirmRemove.id}
                onClick={() => void remove(confirmRemove)}
              >
                <DeleteIcon className={styles.actionIcon} aria-hidden="true" />
                {copy.removeConfirm}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>,
    document.body,
  );
}
