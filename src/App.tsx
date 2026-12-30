import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatShortRussianDate, formatTodayHeading } from './domain/date';
import type { Task } from './domain/task';
import { selectTodayOneOffTasks } from './domain/todayView';
import {
  TaskNotFoundError,
  type TaskRepository,
} from './storage/taskRepository';
import { TaskCard } from './ui/TaskCard';
import { TaskFormSheet, type TaskFormValues } from './ui/TaskFormSheet';
import { formatSystemError } from './ui/taskPresentation';
import { useCurrentLocalDate } from './ui/useCurrentLocalDate';

export interface AppProps {
  repository: TaskRepository;
  /** Текущая локальная дата `YYYY-MM-DD` (по умолчанию вычисляется по часам устройства). */
  today?: string;
}

type SheetState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; task: Task };

const NOTICE_TIMEOUT_MS = 6000;

function formatOffTodayNotice(task: Task, today: string): string | null {
  if (task.dueDate === null) {
    return 'Задача сохранена без даты';
  }
  if (task.dueDate > today) {
    return `Задача сохранена на ${formatShortRussianDate(task.dueDate, today)}`;
  }
  if (task.dueDate < today && task.isCompleted) {
    return `Задача сохранена на ${formatShortRussianDate(task.dueDate, today)}`;
  }
  return null;
}

export function App({ repository, today }: AppProps) {
  const activeToday = useCurrentLocalDate(today);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>({ open: false });
  const [togglingIds, setTogglingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const [reloadCounter, setReloadCounter] = useState(0);

  const togglingRef = useRef<Set<string>>(new Set());

  const handleRetryLoad = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadCounter((count) => count + 1);
  };

  const refreshTasksSilently = useCallback(async () => {
    try {
      const list = await repository.listTasks();
      setTasks(list);
    } catch {
      // Фоновая синхронизация не должна перетирать основную ошибку действия.
    }
  }, [repository]);

  useEffect(() => {
    let cancelled = false;
    repository
      .listTasks()
      .then((list) => {
        if (!cancelled) {
          setTasks(list);
          setLoadError(null);
          setIsLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(
            formatSystemError(
              error,
              'Не удалось загрузить задачи. Попробуйте обновить экран.',
            ),
          );
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [repository, reloadCounter]);

  useEffect(() => {
    if (notice === null) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setNotice(null);
    }, NOTICE_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [notice]);

  const { overdue, todayActive, todayCompleted, todayAll } = useMemo(
    () => selectTodayOneOffTasks(tasks, activeToday),
    [tasks, activeToday],
  );

  const todayHeading = useMemo(
    () => formatTodayHeading(activeToday),
    [activeToday],
  );

  const isEmpty = overdue.length === 0 && todayAll.length === 0;

  const handleOpenCreate = () => {
    setActionError(null);
    setSheet({ open: true, mode: 'create' });
  };

  const handleOpenEdit = (task: Task) => {
    setActionError(null);
    setSheet({ open: true, mode: 'edit', task });
  };

  const handleCloseSheet = useCallback(() => {
    setSheet({ open: false });
  }, []);

  const handleSubmitForm = async (values: TaskFormValues) => {
    if (!sheet.open) {
      return;
    }

    if (sheet.mode === 'create') {
      const created = await repository.createTask({
        title: values.title,
        kind: 'one_off',
        dueDate: values.dueDate,
        startTime: values.startTime,
        endTime: values.endTime,
        priority: values.priority,
      });
      setTasks((prev) => [...prev, created]);
      setActionError(null);
      setNotice(formatOffTodayNotice(created, activeToday));
      setSheet({ open: false });
      return;
    }

    try {
      const previousDueDate = sheet.task.dueDate;
      const updated = await repository.updateTask(sheet.task.id, {
        title: values.title,
        dueDate: values.dueDate,
        startTime: values.startTime,
        endTime: values.endTime,
        priority: values.priority,
      });
      setTasks((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setActionError(null);
      setNotice(
        previousDueDate !== updated.dueDate
          ? formatOffTodayNotice(updated, activeToday)
          : null,
      );
      setSheet({ open: false });
    } catch (error: unknown) {
      if (error instanceof TaskNotFoundError) {
        setSheet({ open: false });
        setNotice(null);
        setActionError(
          formatSystemError(
            error,
            'Не удалось сохранить задачу. Попробуйте ещё раз.',
          ),
        );
        void refreshTasksSilently();
        return;
      }
      throw error;
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    await repository.deleteTask(taskId);
    setTasks((prev) => prev.filter((item) => item.id !== taskId));
    setActionError(null);
    setSheet({ open: false });
  };

  const handleToggleTask = async (task: Task) => {
    if (togglingRef.current.has(task.id)) {
      return;
    }

    togglingRef.current.add(task.id);
    setTogglingIds(new Set(togglingRef.current));
    setActionError(null);

    try {
      const updated = await repository.toggleOneOffTask(task.id);
      setTasks((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (error: unknown) {
      setActionError(
        formatSystemError(
          error,
          'Не удалось обновить статус задачи. Попробуйте ещё раз.',
        ),
      );
      if (error instanceof TaskNotFoundError) {
        void refreshTasksSilently();
      }
    } finally {
      togglingRef.current.delete(task.id);
      setTogglingIds(new Set(togglingRef.current));
    }
  };

  return (
    <div className="min-h-dvh w-full bg-zinc-950 text-zinc-100">
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <header className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            Сегодня
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            {todayHeading}
          </h1>
          {!isLoading && !loadError && todayAll.length > 0 && (
            <p className="mt-1 text-sm text-zinc-400">
              Выполнено {todayCompleted.length} из {todayAll.length}
            </p>
          )}
        </header>

        {actionError !== null && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-2 pr-1.5 pl-3.5 text-sm text-rose-100"
          >
            <span className="min-w-0 flex-1 break-words">{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Скрыть сообщение об ошибке"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-200 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              ×
            </button>
          </div>
        )}

        {notice !== null && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-sky-500/35 bg-sky-500/12 py-1.5 pr-1.5 pl-3.5 text-sm text-sky-100"
          >
            <span className="min-w-0 flex-1 break-words">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Скрыть уведомление"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sky-200 transition hover:bg-sky-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              ×
            </button>
          </div>
        )}

        {isLoading ? (
          <section
            aria-label="Загрузка задач"
            className="flex flex-1 flex-col justify-center py-12 text-center"
          >
            <p className="text-sm text-zinc-400">Загрузка задач…</p>
          </section>
        ) : loadError !== null ? (
          <section
            role="alert"
            className="rounded-2xl border border-rose-500/35 bg-zinc-900/90 p-5 text-center"
          >
            <p className="text-sm text-rose-100">{loadError}</p>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="mt-4 min-h-11 rounded-xl bg-zinc-800 px-5 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              Повторить
            </button>
          </section>
        ) : isEmpty ? (
          <section
            aria-label="Пустой список задач"
            className="my-auto flex flex-col items-center rounded-3xl border border-zinc-800/90 bg-zinc-900/60 px-6 py-10 text-center"
          >
            <div
              aria-hidden="true"
              className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900 text-sky-400"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-6 w-6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 11l3 3L20 6" />
                <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-zinc-100">
              На сегодня задач нет
            </h2>
            <p className="mt-2 max-w-[280px] text-sm leading-relaxed text-zinc-400">
              Нажмите кнопку «+» внизу экрана, чтобы запланировать первую задачу
              на день.
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            {overdue.length > 0 && (
              <section aria-labelledby="overdue-heading">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h2
                    id="overdue-heading"
                    className="text-sm font-semibold uppercase tracking-wide text-rose-300"
                  >
                    Просроченные
                  </h2>
                  <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-rose-200">
                    {overdue.length}
                  </span>
                </div>
                <ul className="space-y-2">
                  {overdue.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      today={activeToday}
                      isOverdue
                      isToggling={togglingIds.has(task.id)}
                      onToggle={handleToggleTask}
                      onEdit={handleOpenEdit}
                    />
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="today-tasks-heading">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2
                  id="today-tasks-heading"
                  className="text-sm font-semibold uppercase tracking-wide text-zinc-300"
                >
                  Задачи на сегодня
                </h2>
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
                  {todayAll.length}
                </span>
              </div>

              {todayAll.length === 0 ? (
                <p className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-4 text-sm text-zinc-400">
                  На сегодня задач нет — можно закрыть просроченные или добавить
                  новую.
                </p>
              ) : (
                <div className="space-y-4">
                  {todayActive.length > 0 && (
                    <ul aria-label="Активные задачи на сегодня" className="space-y-2">
                      {todayActive.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          today={activeToday}
                          isToggling={togglingIds.has(task.id)}
                          onToggle={handleToggleTask}
                          onEdit={handleOpenEdit}
                        />
                      ))}
                    </ul>
                  )}

                  {todayCompleted.length > 0 && (
                    <div
                      className={
                        todayActive.length > 0
                          ? 'border-t border-zinc-800/80 pt-3'
                          : undefined
                      }
                    >
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Выполненные · {todayCompleted.length}
                      </p>
                      <ul
                        aria-label="Выполненные задачи на сегодня"
                        className="space-y-2"
                      >
                        {todayCompleted.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            today={activeToday}
                            isToggling={togglingIds.has(task.id)}
                            onToggle={handleToggleTask}
                            onEdit={handleOpenEdit}
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-[430px] justify-end px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={handleOpenCreate}
          aria-label="Добавить задачу"
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500 text-zinc-950 shadow-lg shadow-sky-950/60 transition hover:bg-sky-400 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-7 w-7"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      {sheet.open && (
        <TaskFormSheet
          key={sheet.mode === 'edit' ? `edit-${sheet.task.id}` : 'create'}
          mode={sheet.mode}
          today={activeToday}
          initialTask={sheet.mode === 'edit' ? sheet.task : undefined}
          onClose={handleCloseSheet}
          onSubmit={handleSubmitForm}
          onDelete={sheet.mode === 'edit' ? handleDeleteTask : undefined}
        />
      )}
    </div>
  );
}
