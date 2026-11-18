import StageTimeline, { type Stage } from "./StageTimeline";

// ============================================================
//  timelines.tsx — перелік етапів для кожної ролі, в одному місці
//
//  Доти масив етапів складався ПРЯМО В РОЗМІТЦІ кожної сторінки:
//  свій у клієнта, свій у майстра, свій у менеджера. Три різні набори
//  в трьох різних файлах, з умовами всередині JSX — і жодного місця,
//  де видно, чим вони відрізняються.
//
//  Через це плуталися саме зв'язки, а не самі етапи. Найдорожчий
//  випадок: клієнтський «Замір» і клієнтський «Монтаж» читали одне й те
//  саме поле, бо в замовлення тоді була рівно одна заявка, — і коли
//  з'явився другий виїзд, обидві крапки почали світитися разом.
//
//  Тепер набори лежать поруч. Правило, яке з цього видно:
//
//    КЛІЄНТ    — одна дорога від заявки до готового вікна. Замір і
//                монтаж тут ЕТАПИ однієї картки: людину цікавить «де
//                моє вікно», а не скільки разів приїде майстер.
//
//    МАЙСТЕР   — один ВИЇЗД. Їх у замовлення буває два, і кожен зі
//                своїм часом, своїм «в дорозі» й своїм завершенням.
//
//    МЕНЕДЖЕР  — одна ЗАЯВКА в роботі: що він має зробити далі.
// ============================================================

/** Що вміє показати таймлайн клієнта. Поля — з GET /api/orders. */
export interface CustomerJourney {
  status: string;
  quoted_goods: number | string | null;
  /** Заявка на замір; null — клієнт назвав розміри сам. */
  measurement_status: string | null;
  /** Заявка на монтаж; null — поки виріб не готовий. */
  installation_status: string | null;
}

/**
 * Шість етапів клієнта.
 *
 * «Майстер у дорозі» — не сьома крапка, а ПІДПИС тієї, що триває.
 * Виїзд трапляється двічі, і окрема крапка після «Заявки» закрилася б
 * після заміру, а на монтажі не сказала б нічого.
 */
export function customerStages(
  order: CustomerJourney,
  copy: {
    stageCreated: string;
    stageMeasure: string;
    stageQuote: string;
    stageProduction: string;
    stageInstall: string;
    stageDone: string;
    stageOnWay: string;
  },
): Stage[] {
  const measuring = order.measurement_status;
  const installing = order.installation_status;

  return [
    { label: copy.stageCreated, done: true },
    {
      // Заміру не буде взагалі, якщо клієнт назвав розміри сам: тоді
      // етап закритий від початку, а не висить вічно відкритим.
      label: measuring === "in_progress" ? copy.stageOnWay : copy.stageMeasure,
      done: measuring === null || measuring === "completed",
    },
    { label: copy.stageQuote, done: order.quoted_goods !== null },
    {
      label: copy.stageProduction,
      done: order.status === "ready" || order.status === "delivered",
    },
    {
      // Монтаж читає СВОЮ заявку. Доти обидві крапки дивилися в одне
      // поле, і «майстер у дорозі» спалахувало одразу на двох.
      label: installing === "in_progress" ? copy.stageOnWay : copy.stageInstall,
      done: installing === "completed",
    },
    { label: copy.stageDone, done: order.status === "delivered" },
  ];
}

/** Один виїзд майстра — замір або монтаж. */
export interface WorkerVisit {
  scheduled_at: string | null;
  /** Статус саме цього виїзду. */
  measurement_status: string | null;
  is_installation: boolean;
  quoted_goods: number | string | null;
}

/**
 * П'ять етапів одного виїзду.
 *
 * «Підтверджено» й «Майстер» сюди не входять: картка існує в майстра
 * САМЕ тому, що заявку підтвердили й призначили на нього — дві крапки
 * були б закриті завжди.
 */
export function workerStages(
  visit: WorkerVisit,
  copy: {
    stageAssigned: string;
    stageScheduled: string;
    stageOnWay: string;
    stageVisitDone: string;
    stageQuote: string;
    stageDone: string;
  },
): Stage[] {
  const done = visit.measurement_status === "completed";
  const onWay = visit.measurement_status === "in_progress";

  return [
    { label: copy.stageAssigned, done: true },
    { label: copy.stageScheduled, done: Boolean(visit.scheduled_at) },
    { label: copy.stageOnWay, done: onWay || done },
    { label: copy.stageVisitDone, done },
    // З монтажу майстер повертається без прорахунку — там ціна вже
    // відома, тож остання крапка означає інше.
    visit.is_installation
      ? { label: copy.stageDone, done }
      : { label: copy.stageQuote, done: visit.quoted_goods !== null },
  ];
}

/** Заявка очима менеджера. */
export interface ManagerJob {
  status: string;
  worker_name: string | null;
  scheduled_at: string | null;
  measurement_status: string | null;
  quoted_goods: number | string | null;
}

/**
 * Шість етапів менеджера — це його власний список справ, а не дорога
 * замовлення. Тому тут є «Підтверджено» й «Майстер», яких немає в
 * клієнта, і немає виробництва, яке він рухає кнопками.
 */
export function managerStages(
  job: ManagerJob,
  copy: {
    stageCreated: string;
    stageConfirmed: string;
    stageWorker: string;
    stageScheduled: string;
    stageDone: string;
    stageQuote: string;
  },
): Stage[] {
  return [
    { label: copy.stageCreated, done: true },
    { label: copy.stageConfirmed, done: job.status !== "new" },
    { label: copy.stageWorker, done: Boolean(job.worker_name) },
    { label: copy.stageScheduled, done: Boolean(job.scheduled_at) },
    { label: copy.stageDone, done: job.measurement_status === "completed" },
    { label: copy.stageQuote, done: job.quoted_goods !== null },
  ];
}

export { StageTimeline };
