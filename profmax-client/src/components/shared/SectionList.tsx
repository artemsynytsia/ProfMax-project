import { useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { useScrollLock } from '../../hooks/useScrollLock';
import styles from "./SectionList.module.css";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useSheetSwipe } from "../../hooks/useSheetSwipe";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";
import CancelIcon from "../../assets/icons/cancel.svg?react";

// ============================================================
//  SectionList — секція зі списком, схованим у вікно
//
//  Механіка одна на дві ролі: кнопка «Показати всі» з лічильником над
//  карткою, РІВНО ОДНА картка на екрані, решта — у вікні-переліку,
//  звідки запис обирається на головну.
//
//  Компонент нічого не знає ні про заявки, ні про виїзди: що малювати
//  рядком і що карткою, вирішує той, хто його вставляє. Саме тому в
//  менеджера всередині RequestCard із його діями, а в майстра
//  WorkerCard зі своїми — і копії розмітки не існує.
// ============================================================

export interface SectionListProps<T> {
  items: T[];
  loading: boolean;
  failed: boolean;
  /** Значок, що називає секцію. */
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  showAllLabel: string;
  allTitle: string;
  emptyLabel: string;
  /**
   * Значок біля тексту порожнього стану. Окремий проп, а не щось
   * жорстко намальоване всередині: секція не знає, чим підписаний її
   * власний порожній стан, — інакше друга роль отримала б чужий
   * значок (годинник заявок там, де мав би бути свій).
   */
  emptyIcon?: ComponentType<SVGProps<SVGSVGElement>>;
  pickHint: string;
  closeLabel: string;
  loadingLabel: string;
  failedLabel: string;
  /** Помилка останньої дії — окремо від помилки завантаження. */
  actionError?: string | null;
  getKey: (item: T) => number | string;
  /** Рядок у вікні-переліку. */
  renderRow: (item: T) => ReactNode;
  /** Те, що видно на головній. */
  renderCard: (item: T) => ReactNode;
  /** Домальовка порожнього стану — персонаж у менеджера. */
  emptyExtra?: ReactNode;
  onOpenChange?: (open: boolean) => void;
}

export default function SectionList<T>({
  items, loading, failed, icon: Icon, showAllLabel, allTitle, emptyLabel,
  emptyIcon: EmptyIcon, pickHint, closeLabel, loadingLabel, failedLabel, actionError,
  getKey, renderRow, renderCard, emptyExtra, onOpenChange,
}: SectionListProps<T>) {
  const [open, setOpen] = useState(false);
  const [pickedKey, setPickedKey] = useState<number | string | null>(null);

  // Поки аркуш «усі» відкритий, сторінка під ним стоїть на місці.
  useScrollLock(open);

  /* На телефоні перелік — нижній аркуш, і закривати його можна
     протягуванням за шапку. Жест вмикається шириною, а не
     наявністю дотику: на комп'ютері вікно стоїть посеред екрана й
     тягнути його нікуди. */
  const isMobile = useIsMobile();
  // Закриття плавне: аркуш доїжджає вниз і лише потім зникає.
  const { closing, requestClose } = useDismissAnimation(() => setListOpen(false), 260);
  const swipe = useSheetSwipe({ onClose: requestClose, enabled: isMobile });

  /** Вікно відкриваємо ТІЛЬКИ через обгортку: сторінці треба знати про
      відкриття, а ефект на стан спрацював би ще й на першому рендері. */
  // Оголошення функцією, а не стрілкою в const: воно підіймається, і
  // плавне закриття вище може на нього посилатися.
  function setListOpen(next: boolean) {
    /* Зсув від попереднього жесту скидаємо на ВІДКРИТТІ, а не на
       закритті: аркуш закривається саме тоді, коли його протягнули
       вниз, і скидання в той момент видно як стрибок назад посеред
       його ж виїзду. */
    if (next) swipe.reset();
    setOpen(next);
    onOpenChange?.(next);
  }

  const shown = items.find((item) => getKey(item) === pickedKey) ?? items[0] ?? null;
  const empty = !loading && !failed && items.length === 0;

  return (
    <>
      {/* Кнопка над карткою, за її межею: вона керує тим, що нижче, і
          всередині картки читалася б як частина самого запису.
          Показуємо від ПЕРШОГО запису — інакше секція з єдиним записом
          лишається без підпису, і незрозуміло, з якого вона списку. */}
      {!loading && !failed && items.length > 0 && (
        <button type="button" className={styles.showAll} onClick={() => setListOpen(true)}>
          <Icon className={styles.showAllIcon} aria-hidden="true" />
          <span>{showAllLabel}</span>
          <span className={styles.showAllCount}>{items.length}</span>
        </button>
      )}

      <section className={styles.card}>
        {/* Значок і текст — один рядок, а не два: .cardHint стилізовано
            саме під пару «іконка + підпис» (flex, gap). emptyExtra —
            це домальовка ПІД цим рядком (персонаж у менеджера), не
            частина його самого. */}
        {empty && (
          <p className={styles.cardHint}>
            {EmptyIcon && (
              <EmptyIcon className={`${styles.cardIcon} ${styles.cardIconStroke}`} aria-hidden="true" />
            )}
            {emptyLabel}
          </p>
        )}
        {empty && emptyExtra}
        {/* Скелетон замість рядка «Завантажуємо…»: він показує форму
            картки, яка приїде, і секція не стрибає на її висоту, щойно
            дані прийдуть. Підпис лишається читалкам — вони цю форму не
            бачать. */}
        {loading && (
          <>
            <span className={styles.srOnly} role="status">{loadingLabel}</span>
            <div className={styles.cardSkeleton} aria-hidden="true">
              <div className={styles.cardSkeletonHead}>
                <span className={styles.skeletonAvatar} />
                <span className={`${styles.skeletonLine} ${styles.skeletonName}`} />
              </div>
              <span className={styles.skeletonLine} />
              <span className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
            </div>
          </>
        )}
        {!loading && failed && <p className={styles.requestsStatus}>{failedLabel}</p>}
        {actionError && (
          <p className={styles.requestsStatus} role="alert">{actionError}</p>
        )}
        {!loading && !failed && shown && renderCard(shown)}
      </section>

      {open && (
        <div
          className={`${styles.allOverlay} ${closing ? styles.allClosing : ""}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) requestClose();
          }}
        >
          <div
            className={styles.allCard}
            role="dialog"
            aria-modal="true"
            aria-label={allTitle}
            {...swipe.sheetProps}
          >
            <header className={styles.allHead} {...swipe.handleProps}>
              <h2 className={styles.allTitle}>
                <Icon className={styles.allTitleIcon} aria-hidden="true" />
                {allTitle}
              </h2>
              {/* Хрестик, а не слово. Підпис «Закрити» стояв поруч із
                  заголовком і читався як другий заголовок, ще й на
                  телефоні відбирав у нього місце. Значок той самий, що
                  в решті вікон застосунку, тож упізнається без
                  прочитання; сам підпис лишається читалкам. */}
              <button
                type="button"
                className={styles.allClose}
                onClick={requestClose}
                aria-label={closeLabel}
                title={closeLabel}
              >
                <CancelIcon className={styles.allCloseIcon} aria-hidden="true" />
              </button>
            </header>
            <p className={styles.allHint}>{pickHint}</p>
            <ul className={styles.allList}>
              {items.map((item) => (
                <li key={getKey(item)}>
                  <button
                    type="button"
                    className={`${styles.allItem} ${
                      shown && getKey(shown) === getKey(item) ? styles.allItemActive : ""
                    }`}
                    onClick={() => {
                      setPickedKey(getKey(item));
                      requestClose();
                    }}
                  >
                    {renderRow(item)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
