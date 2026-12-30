import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatShortRussianDate } from '../domain/date';
import {
  DEFAULT_TASK_PRIORITY,
  type Task,
  type TaskKind,
  type TaskPriority,
} from '../domain/task';
import {
  TaskValidationError,
  type ValidationField,
} from '../domain/validation';
import { formatSystemError, PRIORITY_OPTIONS } from './taskPresentation';

export interface TaskFormValues {
  title: string;
  kind: TaskKind;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
  priority: TaskPriority;
}

export interface TaskFormSheetProps {
  mode: 'create' | 'edit';
  today: string;
  /** Дата по умолчанию для новой разовой задачи (и при переводе daily → one_off). */
  defaultDate?: string;
  initialTask?: Task;
  onClose: () => void;
  onSubmit: (values: TaskFormValues) => Promise<void>;
  onDelete?: (taskId: string) => Promise<void>;
  onToggleArchive?: (taskId: string, isArchived: boolean) => Promise<void>;
}

type FieldErrors = Partial<Record<ValidationField, string>>;

const TASK_KIND_OPTIONS: readonly { value: TaskKind; label: string }[] = [
  { value: 'one_off', label: 'Разовая' },
  { value: 'daily', label: 'Ежедневная' },
];

const FORM_FIELD_SLOTS: ReadonlySet<ValidationField> = new Set([
  'title',
  'kind',
  'dueDate',
  'startTime',
  'endTime',
  'priority',
]);

function toNullable(value: string): string | null {
  return value.trim() === '' ? null : value;
}

export function TaskFormSheet({
  mode,
  today,
  defaultDate,
  initialTask,
  onClose,
  onSubmit,
  onDelete,
  onToggleArchive,
}: TaskFormSheetProps) {
  const resolvedDefaultDate = defaultDate ?? today;

  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [kind, setKind] = useState<TaskKind>(initialTask?.kind ?? 'one_off');
  const [dueDate, setDueDate] = useState(
    mode === 'edit'
      ? initialTask?.kind === 'daily'
        ? resolvedDefaultDate
        : (initialTask?.dueDate ?? '')
      : resolvedDefaultDate,
  );
  const [startTime, setStartTime] = useState(initialTask?.startTime ?? '');
  const [endTime, setEndTime] = useState(initialTask?.endTime ?? '');
  const [priority, setPriority] = useState<TaskPriority>(
    initialTask?.priority ?? DEFAULT_TASK_PRIORITY,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    'save' | 'delete' | 'archive' | null
  >(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const inFlightRef = useRef(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const isBusy = pendingAction !== null;
  const isDaily = kind === 'daily';
  const showDailyToOneOffWarning =
    mode === 'edit' && initialTask?.kind === 'daily' && kind === 'one_off';
  const canToggleArchive =
    mode === 'edit' &&
    initialTask !== undefined &&
    initialTask.kind === 'daily' &&
    kind === 'daily' &&
    onToggleArchive !== undefined;

  useEffect(() => {
    titleInputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !inFlightRef.current) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const clearFieldError = (...fields: ValidationField[]) => {
    setFieldErrors((prev) => {
      let changed = false;
      const next: FieldErrors = { ...prev };
      for (const field of fields) {
        if (next[field] !== undefined) {
          delete next[field];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const handleSelectKind = (nextKind: TaskKind) => {
    setKind(nextKind);
    clearFieldError('kind', 'dueDate');
  };

  const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    setPendingAction('save');
    setFieldErrors({});
    setFormError(null);

    try {
      await onSubmit({
        title,
        kind,
        dueDate: kind === 'daily' ? null : toNullable(dueDate),
        startTime: toNullable(startTime),
        endTime: toNullable(endTime),
        priority,
      });
    } catch (error: unknown) {
      if (error instanceof TaskValidationError) {
        const nextErrors: FieldErrors = {};
        const unmatchedMessages: string[] = [];
        for (const issue of error.issues) {
          if (FORM_FIELD_SLOTS.has(issue.field)) {
            if (nextErrors[issue.field] === undefined) {
              nextErrors[issue.field] = issue.message;
            }
          } else {
            unmatchedMessages.push(issue.message);
          }
        }
        setFieldErrors(nextErrors);
        if (unmatchedMessages.length > 0) {
          setFormError(unmatchedMessages.join(' '));
        } else if (Object.keys(nextErrors).length === 0) {
          setFormError('Проверьте корректность заполненных полей.');
        }
      } else {
        setFormError(
          formatSystemError(
            error,
            'Не удалось сохранить задачу. Попробуйте ещё раз.',
          ),
        );
      }
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialTask || !onDelete || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    setPendingAction('delete');
    setFormError(null);

    try {
      await onDelete(initialTask.id);
    } catch (error: unknown) {
      setFormError(
        formatSystemError(
          error,
          'Не удалось удалить задачу. Попробуйте ещё раз.',
        ),
      );
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const handleToggleArchive = async () => {
    if (!initialTask || !onToggleArchive || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    setPendingAction('archive');
    setFormError(null);

    try {
      await onToggleArchive(initialTask.id, !initialTask.isArchived);
    } catch (error: unknown) {
      setFormError(
        formatSystemError(
          error,
          initialTask.isArchived
            ? 'Не удалось вернуть задачу из архива. Попробуйте ещё раз.'
            : 'Не удалось перенести задачу в архив. Попробуйте ещё раз.',
        ),
      );
    } finally {
      inFlightRef.current = false;
      setPendingAction(null);
    }
  };

  const viewingToday = resolvedDefaultDate === today;
  const dueDateHint = isDaily
    ? null
    : dueDate === ''
      ? viewingToday
        ? 'Задача сохранится без даты и не отобразится в списке «Сегодня».'
        : 'Задача сохранится без даты и не отобразится на выбранном дне.'
      : dueDate === resolvedDefaultDate
        ? null
        : viewingToday &&
            dueDate < today &&
            !(
              mode === 'edit' &&
              initialTask?.kind === 'one_off' &&
              initialTask.isCompleted
            )
          ? 'Задача попадёт в блок «Просроченные».'
          : `Задача сохранится на ${formatShortRussianDate(dueDate, today)} и не отобразится ${
              viewingToday ? 'на экране «Сегодня»' : 'на выбранном дне'
            }.`;

  const hasEditActions =
    mode === 'edit' &&
    initialTask !== undefined &&
    (onDelete !== undefined || canToggleArchive);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !inFlightRef.current) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-title"
        className="flex max-h-[92dvh] w-full max-w-[430px] flex-col rounded-t-3xl border-x border-t border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3">
          <h2
            id="task-form-title"
            className="text-lg font-semibold text-zinc-50"
          >
            {mode === 'create' ? 'Новая задача' : 'Редактирование задачи'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Закрыть"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              className="h-5 w-5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleFormSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
            {formError !== null && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-100"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="task-title"
                className="mb-1.5 block text-sm font-medium text-zinc-200"
              >
                Название
              </label>
              <input
                ref={titleInputRef}
                id="task-title"
                name="title"
                type="text"
                autoComplete="off"
                placeholder={
                  isDaily
                    ? 'Например, выпить стакан воды'
                    : 'Например, подготовить отчёт'
                }
                value={title}
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={
                  fieldErrors.title ? 'task-title-error' : undefined
                }
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearFieldError('title');
                }}
                className={`min-h-11 w-full rounded-xl border bg-zinc-900 px-3.5 py-2.5 text-base text-zinc-50 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60 ${
                  fieldErrors.title ? 'border-rose-500' : 'border-zinc-700'
                }`}
              />
              {fieldErrors.title && (
                <p
                  id="task-title-error"
                  role="alert"
                  className="mt-1.5 text-xs text-rose-300"
                >
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <fieldset disabled={isBusy}>
              <legend className="mb-1.5 block text-sm font-medium text-zinc-200">
                Тип задачи
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {TASK_KIND_OPTIONS.map((option) => {
                  const selected = kind === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectKind(option.value)}
                      className={`min-h-11 rounded-xl border px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.kind && (
                <p role="alert" className="mt-1.5 text-xs text-rose-300">
                  {fieldErrors.kind}
                </p>
              )}
              {showDailyToOneOffWarning && (
                <p className="mt-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
                  При переводе в разовую история ежедневных отметок будет
                  очищена.
                </p>
              )}
            </fieldset>

            {!isDaily && (
              <div>
                <label
                  htmlFor="task-due-date"
                  className="mb-1.5 block text-sm font-medium text-zinc-200"
                >
                  Дата
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="task-due-date"
                    name="dueDate"
                    type="date"
                    value={dueDate}
                    disabled={isBusy}
                    aria-invalid={Boolean(fieldErrors.dueDate)}
                    aria-describedby={
                      fieldErrors.dueDate ? 'task-due-date-error' : undefined
                    }
                    onChange={(event) => {
                      setDueDate(event.target.value);
                      clearFieldError('dueDate');
                    }}
                    className={`min-h-11 min-w-0 flex-1 rounded-xl border bg-zinc-900 px-3 py-2 text-base text-zinc-50 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60 ${
                      fieldErrors.dueDate ? 'border-rose-500' : 'border-zinc-700'
                    }`}
                  />
                  {dueDate !== '' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Очистить дату"
                      onClick={() => {
                        setDueDate('');
                        clearFieldError('dueDate');
                      }}
                      className="min-h-11 shrink-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                    >
                      Очистить
                    </button>
                  )}
                  {dueDate !== today && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setDueDate(today);
                        clearFieldError('dueDate');
                      }}
                      className="min-h-11 shrink-0 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 text-sm font-medium text-sky-200 transition hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                    >
                      Сегодня
                    </button>
                  )}
                </div>
                {fieldErrors.dueDate ? (
                  <p
                    id="task-due-date-error"
                    role="alert"
                    className="mt-1.5 text-xs text-rose-300"
                  >
                    {fieldErrors.dueDate}
                  </p>
                ) : (
                  dueDateHint !== null && (
                    <p className="mt-1.5 text-xs text-zinc-400">{dueDateHint}</p>
                  )
                )}
              </div>
            )}

            <div>
              <div className="grid grid-cols-2 items-start gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor="task-start-time"
                    className="mb-1.5 block text-sm font-medium text-zinc-200"
                  >
                    Время начала
                  </label>
                  <input
                    id="task-start-time"
                    name="startTime"
                    type="time"
                    value={startTime}
                    disabled={isBusy}
                    aria-invalid={Boolean(fieldErrors.startTime)}
                    aria-describedby={
                      fieldErrors.startTime
                        ? 'task-start-time-error'
                        : undefined
                    }
                    onChange={(event) => {
                      setStartTime(event.target.value);
                      clearFieldError('startTime', 'endTime');
                    }}
                    className={`min-h-11 w-full rounded-xl border bg-zinc-900 px-3 py-2 text-base tabular-nums text-zinc-50 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60 ${
                      fieldErrors.startTime
                        ? 'border-rose-500'
                        : 'border-zinc-700'
                    }`}
                  />
                  {startTime !== '' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Очистить время начала"
                      onClick={() => {
                        setStartTime('');
                        clearFieldError('startTime', 'endTime');
                      }}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                    >
                      Очистить начало
                    </button>
                  )}
                  {fieldErrors.startTime && (
                    <p
                      id="task-start-time-error"
                      role="alert"
                      className="mt-1.5 text-xs text-rose-300"
                    >
                      {fieldErrors.startTime}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="task-end-time"
                    className="mb-1.5 block text-sm font-medium text-zinc-200"
                  >
                    Время окончания
                  </label>
                  <input
                    id="task-end-time"
                    name="endTime"
                    type="time"
                    value={endTime}
                    disabled={isBusy}
                    aria-invalid={Boolean(fieldErrors.endTime)}
                    aria-describedby={
                      fieldErrors.endTime ? 'task-end-time-error' : undefined
                    }
                    onChange={(event) => {
                      setEndTime(event.target.value);
                      clearFieldError('endTime');
                    }}
                    className={`min-h-11 w-full rounded-xl border bg-zinc-900 px-3 py-2 text-base tabular-nums text-zinc-50 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60 ${
                      fieldErrors.endTime
                        ? 'border-rose-500'
                        : 'border-zinc-700'
                    }`}
                  />
                  {endTime !== '' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Очистить время окончания"
                      onClick={() => {
                        setEndTime('');
                        clearFieldError('endTime');
                      }}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/80 px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                    >
                      Очистить окончание
                    </button>
                  )}
                  {fieldErrors.endTime && (
                    <p
                      id="task-end-time-error"
                      role="alert"
                      className="mt-1.5 text-xs text-rose-300"
                    >
                      {fieldErrors.endTime}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <fieldset disabled={isBusy}>
              <legend className="mb-1.5 block text-sm font-medium text-zinc-200">
                Приоритет
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {PRIORITY_OPTIONS.map((option) => {
                  const selected = priority === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setPriority(option.value);
                        clearFieldError('priority');
                      }}
                      className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50 ${
                        selected
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.priority && (
                <p role="alert" className="mt-1.5 text-xs text-rose-300">
                  {fieldErrors.priority}
                </p>
              )}
            </fieldset>

            {hasEditActions && (
              <div className="border-t border-zinc-800/80 pt-3">
                {confirmingDelete && onDelete ? (
                  <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5">
                    <p className="text-sm text-rose-100">
                      Удалить задачу? Это действие нельзя отменить.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmingDelete(false)}
                        className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleConfirmDelete}
                        className="min-h-11 rounded-xl bg-rose-500 px-3 text-sm font-semibold text-zinc-950 transition hover:bg-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50"
                      >
                        {pendingAction === 'delete'
                          ? 'Удаление…'
                          : 'Подтвердить удаление'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={
                      canToggleArchive && onDelete
                        ? 'grid grid-cols-2 gap-2'
                        : undefined
                    }
                  >
                    {canToggleArchive && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleToggleArchive}
                        className="min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium leading-tight text-zinc-200 transition hover:bg-zinc-800 hover:text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50"
                      >
                        {pendingAction === 'archive'
                          ? initialTask.isArchived
                            ? 'Восстановление…'
                            : 'Архивация…'
                          : initialTask.isArchived
                            ? 'Вернуть из архива'
                            : 'В архив'}
                      </button>
                    )}

                    {onDelete && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmingDelete(true)}
                        className="min-h-11 w-full rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-sm font-medium text-rose-200 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-50"
                      >
                        Удалить
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-zinc-800/80 bg-zinc-950 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="submit"
              disabled={isBusy}
              className="min-h-12 w-full rounded-2xl bg-sky-500 px-4 text-base font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:cursor-wait disabled:opacity-60"
            >
              {pendingAction === 'save' ? 'Сохранение…' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
