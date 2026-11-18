import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useScrollLock } from '../../../hooks/useScrollLock';
import styles from './Profile.module.css';
import { apiFetch, ApiError } from '../../../lib/api';
// Значок МАЙСТРА, а не «додати когось»: розділ саме про майстрів, і
// той самий силует стоїть у навігації майстра та в переліку виїздів —
// його впізнають без прочитання підпису.
import WorkerIcon from '../../../assets/icons/worker.svg?react';
import CancelIcon from '../../../assets/icons/cancel.svg?react';
import DeleteIcon from '../../../assets/icons/delete.svg?react';
import BlockedIcon from '../../../assets/icons/blocked.svg?react';
import UnblockedIcon from '../../../assets/icons/unblocked.svg?react';
import InfoIcon from '../../../assets/icons/info.svg?react';
import { PeopleListSkeleton } from '../../shared/Skeletons';

// ============================================================
//  StaffSection — майстри в налаштуваннях менеджера
//
//  Доти завести майстра можна було ЛИШЕ правкою бази руками: ендпоінти
//  POST/PUT /api/manager/workers існували з першого дня, але жоден
//  екран їх не викликав. Через це й пароль новому майстрові видавали
//  тим самим способом — bcrypt-хешем із консолі.
//
//  Розділ живе в налаштуваннях профілю, а не в панелі: майстрів заводять
//  раз на кілька місяців, і місце серед щоденних заявок вони займали б
//  щодня. Видно його лише менеджеру — сервер це теж перевіряє.
//
//  Вимкнути й видалити — РІЗНІ дії, і це не дублювання:
//    вимкнути — доступ закрито, історія лишається з іменем;
//    видалити — запису більше немає. Сервер дозволяє це тільки тоді,
//      коли за людиною нічого не числиться: зовнішні ключі на employee
//      стоять на SET NULL, тож видалення того, хто вже працював, тихо
//      стерло б автора з минулих замовлень.
// ============================================================

export interface Employee {
  id: number;
  full_name: string;
  login?: string | null;
  phone: string | null;
  email?: string | null;
  role: string;
  is_active: boolean;
  is_busy?: boolean;
}

export interface StaffCopy {
  title: string;
  empty: string;
  add: string;
  addTitle: string;
  name: string;
  namePlaceholder: string;
  login: string;
  loginPlaceholder: string;
  phone: string;
  phonePlaceholder: string;
  password: string;
  passwordPlaceholder: string;
  passwordHint: string;
  save: string;
  cancel: string;
  disable: string;
  enable: string;
  remove: string;
  removeTitle: string;
  removeText: (name: string) => string;
  removeConfirm: string;
  roleWorker: string;
  roleManager: string;
  disabled: string;
  added: (name: string) => string;
  invalid: string;
  failed: string;
}

interface Props {
  copy: StaffCopy;
  /** Свій же запис лишається без дій: вимкнути себе нема кому повернути. */
  selfId: number | null;
  onNotify: (message: string) => void;
}

/** Коротший пароль не захищає нічого. */
const MIN_PASSWORD = 6;

export default function StaffSection({ copy, selfId, onNotify }: Props) {
  const [staff, setStaff] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<Employee | null>(null);

  const [fullName, setFullName] = useState('');
  const [login, setLogin] = useState('');
  const [phone, setPhone] = useState('+380');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    apiFetch<Employee[]>('/api/manager/workers')
      .then((rows) => setStaff(Array.isArray(rows) ? rows : []))
      .catch(() => setStaff([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  // Поки відкрито вікно, сторінка під ним не прокручується — той самий
  // прийом, що у вікні входу поруч.
  const anyModalOpen = addOpen || confirmRemove !== null;
  // Спільний хук: він тримає html і body (на самому body блокування не
  // діє — прокруткою керує html) і рахує вкладені вікна.
  useScrollLock(anyModalOpen);

  const resetForm = () => {
    setFullName('');
    setLogin('');
    setPhone('+380');
    setPassword('');
    setFormError(null);
  };

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    // Перевіряємо тут же, а не покладаємось на відповідь сервера: він
    // скаже те саме, але після походу в мережу.
    if (fullName.trim().length < 2 || login.trim().length < 3) {
      setFormError(copy.invalid);
      return;
    }
    if (password.trim().length < MIN_PASSWORD) {
      setFormError(copy.passwordHint);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await apiFetch('/api/manager/workers', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          login: login.trim(),
          phone: phone.trim(),
          password: password.trim(),
          role: 'measurer_installer',
        }),
      });
      const created = fullName.trim();
      setAddOpen(false);
      resetForm();
      load();
      onNotify(copy.added(created));
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : copy.failed);
    } finally {
      setSaving(false);
    }
  };

  /**
   * Вимкнути або ввімкнути доступ.
   *
   * Решта полів їде як є: PUT на сервері перезаписує запис цілком, і
   * не надіслати їх означало б стерти телефон разом із перемиканням.
   */
  const toggleActive = async (person: Employee) => {
    setBusyId(person.id);
    try {
      await apiFetch(`/api/manager/workers/${person.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          full_name: person.full_name,
          phone: person.phone,
          email: person.email ?? null,
          is_active: !person.is_active,
        }),
      });
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : copy.failed);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (person: Employee) => {
    setBusyId(person.id);
    try {
      await apiFetch(`/api/manager/workers/${person.id}`, { method: 'DELETE' });
      setConfirmRemove(null);
      load();
    } catch (err) {
      // Відмова сервера тут змістовна: «за ним уже числиться робота».
      // Показуємо саме її, а не «не вдалося».
      setConfirmRemove(null);
      onNotify(err instanceof ApiError ? err.message : copy.failed);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className={styles.settingsSection}>
      <h3 className={styles.settingsSectionTitle}>{copy.title}</h3>

      {/* Доти тут було просто null: розділ стояв порожнім, поки список
          їхав, і виглядав як зламаний. Заглушка показує, що саме тут
          зʼявиться. */}
      {loading ? (
        <PeopleListSkeleton count={3} />
      ) : staff.length === 0 ? (
        <p className={styles.emptyState}>{copy.empty}</p>
      ) : (
        <ul className={styles.staffList}>
          {staff.map((person) => (
            <li
              key={person.id}
              className={`${styles.staffRow} ${person.is_active ? '' : styles.staffRowOff}`}
            >
              <div className={styles.staffWho}>
                <span className={styles.staffName}>{person.full_name}</span>
                <span className={styles.staffMeta}>
                  {person.role === 'manager' ? copy.roleManager : copy.roleWorker}
                  {person.login ? ` · ${person.login}` : ''}
                  {person.is_active ? '' : ` · ${copy.disabled}`}
                </span>
              </div>

              {/* Над собою дій немає: вимкнений менеджер не має кому
                  повернути собі доступ. */}
              {person.id !== selfId && (
                <div className={styles.staffActions}>
                  <button
                    type="button"
                    className={styles.staffAction}
                    disabled={busyId === person.id}
                    onClick={() => void toggleActive(person)}
                  >
                    {person.is_active ? (
                      <BlockedIcon className={styles.staffActionIcon} aria-hidden="true" />
                    ) : (
                      <UnblockedIcon className={styles.staffActionIcon} aria-hidden="true" />
                    )}
                    {person.is_active ? copy.disable : copy.enable}
                  </button>

                  <button
                    type="button"
                    className={`${styles.staffAction} ${styles.staffActionDanger}`}
                    disabled={busyId === person.id}
                    onClick={() => setConfirmRemove(person)}
                  >
                    <DeleteIcon className={styles.staffActionIcon} aria-hidden="true" />
                    {copy.remove}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className={styles.staffAdd}
        onClick={() => { resetForm(); setAddOpen(true); }}
      >
        <WorkerIcon className={styles.staffAddIcon} aria-hidden="true" />
        {copy.add}
      </button>

      {/* Вікно додавання — тими самими стилями, що вхід в акаунт: обидва
          просять ім'я, телефон і пароль, і два різні вигляди однієї
          форми читалися б як два різні застосунки. */}
      {addOpen && (
        <div className={styles.modalOverlay} onClick={() => setAddOpen(false)} role="presentation">
          <section
            className={styles.modalCard}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-add-title"
          >
            <button
              type="button"
              className={styles.closeButton}
              onClick={() => setAddOpen(false)}
              aria-label={copy.cancel}
            >
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>

            <h2 id="staff-add-title" className={styles.modalTitle}>
              <WorkerIcon className={`${styles.modalTitleIcon} ${styles.modalTitleIconSquare}`} aria-hidden="true" />
              {copy.addTitle}
            </h2>

            <form className={styles.loginForm} onSubmit={handleAdd}>
              <div className={styles.inputGroup}>
                <label htmlFor="staff-name">{copy.name}</label>
                <input
                  id="staff-name"
                  value={fullName}
                  onChange={(event) => { setFullName(event.target.value); setFormError(null); }}
                  placeholder={copy.namePlaceholder}
                  autoComplete="off"
                  required
                />
              </div>

              <div className={styles.inputGroup}>
                <label htmlFor="staff-new-login">{copy.login}</label>
                <input
                  id="staff-new-login"
                  value={login}
                  onChange={(event) => { setLogin(event.target.value); setFormError(null); }}
                  placeholder={copy.loginPlaceholder}
                  autoComplete="off"
                  required
                />
              </div>

              <div className={styles.inputGroup}>
                <label htmlFor="staff-new-phone">{copy.phone}</label>
                <input
                  id="staff-new-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => { setPhone(event.target.value); setFormError(null); }}
                  placeholder={copy.phonePlaceholder}
                  autoComplete="off"
                  required
                />
              </div>

              <div className={styles.inputGroup}>
                <label htmlFor="staff-new-password">{copy.password}</label>
                {/* type="text", а не password: пароль тут ПРИДУМУЄ
                    менеджер і одразу диктує його майстрові — крапки
                    замість символів заважали б саме тому, для чого поле
                    й існує. */}
                <input
                  id="staff-new-password"
                  type="text"
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setFormError(null); }}
                  placeholder={copy.passwordPlaceholder}
                  autoComplete="off"
                  required
                />
              </div>

              <p className={styles.staffHint}>{copy.passwordHint}</p>

              {formError && (
                <p className={styles.customerLoginErrorMessage} role="alert">
                  <InfoIcon className={styles.customerLoginErrorIcon} />
                  {formError}
                </p>
              )}

              <button type="submit" className={styles.accentButton} disabled={saving}>
                <span className={styles.accentButtonIcon}>
                  <WorkerIcon />
                </span>
                {saving ? '...' : copy.save}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Підтвердження видалення — те саме вікно, що й вихід з акаунту:
          обидва питають «точно?» про дію, яку не відкотити. */}
      {confirmRemove && (
        <div className={styles.modalOverlay} onClick={() => setConfirmRemove(null)} role="presentation">
          <section
            className={styles.modalCard}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-remove-title"
          >
            <button
              type="button"
              className={styles.closeButton}
              onClick={() => setConfirmRemove(null)}
              aria-label={copy.cancel}
            >
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>

            <h2 id="staff-remove-title">{copy.removeTitle}</h2>
            <p>{copy.removeText(confirmRemove.full_name)}</p>

            <div className={styles.formFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => setConfirmRemove(null)}
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                className={styles.accentButton}
                disabled={busyId === confirmRemove.id}
                onClick={() => void remove(confirmRemove)}
              >
                {copy.removeConfirm}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
