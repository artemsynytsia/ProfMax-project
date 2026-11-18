import type { ReactNode } from "react";
import styles from "./StageTimeline.module.css";

// ============================================================
//  StageTimeline — етапи заявки крапками
//
//  Крапки малюють ЕТАПИ, а не збережену історію: окремої таблиці подій
//  у системі немає, і заводити її заради пʼяти станів, які й так видно
//  із самої заявки, було б зайвим. Кожен етап — це питання до наявних
//  полів, а не запис у журналі.
//
//  Через це в таймлайну немає часу «коли саме»: система знає, ЩО
//  сталося, але не знає коли. Вигадана дата гірша за її відсутність.
//
//  Компонент лише МАЛЮЄ. Які саме етапи й чи закриті вони — вирішує
//  той, хто його вставляє: у менеджера й клієнта різні дані під рукою
//  (менеджер бачить статус заявки, клієнт — свій бік), і зшивати їх в
//  один тип означало б тягнути в клієнта поля, яких він не отримує.
// ============================================================

export interface Stage {
  label: string;
  done: boolean;
}

interface Props {
  stages: Stage[];
  /** Читається з екрана замість переліку крапок. */
  label: string;
  /**
   * Що поставити ПОРУЧ зі стрічкою на телефоні. На вузькому екрані
   * крапки стають стовпчиком із короткими підписами, і права
   * половина рядка лишається порожньою — туди й малюється персонаж
   * на сторінці замовлень клієнта.
   *
   * Слот, а не жорстко вставлений персонаж: цей самий таймлайн
   * стоїть у менеджера й майстра, і в них поруч не має бути нічого.
   */
  aside?: ReactNode;
}

export default function StageTimeline({ stages, label, aside }: Props) {
  // Поточний етап — перший НЕзакритий. Саме він світиться, решта
  // попереду лишається тьмяною: інакше з екрана не читається, де саме
  // заявка стоїть зараз.
  const current = stages.findIndex((stage) => !stage.done);

  return (
    <div className={styles.row}>
      <ol className={styles.timeline} aria-label={label}>
        {stages.map((stage, index) => (
          <li
            key={stage.label}
            className={`${styles.stage} ${stage.done ? styles.stageDone : ""} ${
              index === current ? styles.stageCurrent : ""
            }`}
            aria-current={index === current ? "step" : undefined}
          >
            <span className={styles.dot} aria-hidden="true" />
            <span className={styles.label}>{stage.label}</span>
          </li>
        ))}
      </ol>
      {aside && <div className={styles.aside}>{aside}</div>}
    </div>
  );
}
