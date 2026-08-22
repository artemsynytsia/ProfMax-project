import styles from "./RequestTimeline.module.css";
import type { ManagerCopy } from "./Manager.copy";
import type { ManagerRequest } from "../../../hooks/useManagerRequests";

// ============================================================
//  RequestTimeline — етапи заявки крапками
//
//  Крапки малюють ЕТАПИ, а не збережену історію: окремої таблиці подій
//  у системі немає, і заводити її заради п'яти станів, які й так
//  видно з самої заявки, було б зайвим. Кожен етап — це питання до
//  наявних полів, а не запис у журналі.
//
//  Через це в таймлайну немає часу «коли саме»: система знає, ЩО
//  сталося, але не знає коли. Показати вигадану дату гірше, ніж не
//  показати ніякої.
//
//  Оновлюється сам: після кожної дії список перечитується, а сокет
//  request:new / request:updated робить те саме без дії менеджера.
// ============================================================

interface Props {
  request: ManagerRequest;
  copy: ManagerCopy;
}

export default function RequestTimeline({ request, copy }: Props) {
  const stages = [
    // Заявка існує — інакше картки на екрані не було б.
    { label: copy.stageCreated, done: true },
    { label: copy.stageConfirmed, done: request.status !== "new" },
    { label: copy.stageWorker, done: Boolean(request.worker_name) },
    { label: copy.stageScheduled, done: Boolean(request.scheduled_at) },
    { label: copy.stageDone, done: request.measurement_status === "completed" },
  ];

  // Поточний етап — перший НЕзакритий. Саме він світиться, решта
  // попереду лишається тьмяною: інакше з екрана не читається, де саме
  // заявка стоїть зараз.
  const current = stages.findIndex((stage) => !stage.done);

  return (
    <ol className={styles.timeline} aria-label={copy.stagesLabel}>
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
  );
}
