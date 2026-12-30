import { useCallback, useMemo, useState } from 'react';
import {
  groupUpcomingTasksByDate,
  selectAllTasksView,
} from '../domain/allTasksView';
import { formatShortRussianDate } from '../domain/date';
import type { Task } from '../domain/task';
import { formatTaskTimeInterval } from '../domain/todayView';
import { TaskCard } from './TaskCard';
import { PRIORITY_BADGE_CLASSES, PRIORITY_LABELS } from './taskPresentation';

export interface AllTasksTabProps {
  tasks: readonly Task[];
  today: string;
  busyTaskIds: ReadonlySet<string>;
  onToggleOneOff: (taskId: string) => void;
  onEditTask: (task: Task) => void;
  onToggleArchiveDaily: (taskId: string, nextArchived: boolean) => void;
}

interface DailyManageCardProps {
  task: Task;
  isBusy: boolean;
  onEdit: (task: Task) => void;
  onToggleArchive: (taskId: string, nextArchived: boolean) => void;
}

function DailyManageCard({
  task,
  isBusy,
  onEdit,
  onToggleArchive,
}: DailyManageCardProps) {
  const timeLabel = formatTaskTimeInterval(task.startTime, task.endTime);

  const containerClasses = task.isArchived
    ? 'border-zinc-800/70 bg-zinc-900/45'
    : 'border-zinc-800 bg-zinc-900/90';

  return (
    <li
      className={`flex items-start gap-1.5 rounded-2xl border p-1.5 transition-colors ${containerClasses}`}
    >
      <button
        type="button"
        disabled={isBusy}
        onClick={() => onEdit(task)}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl py-2 pr-2 pl-2.5 text-left transition hover:bg-zinc-800/45 active:bg-zinc-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-60"
      >
        <span
          className={`block break-words text-[15px] font-medium leading-snug [overflow-wrap:anywhere] ${
            task.isArchived ? 'text-zinc-400' : 'text-zinc-50'
          }`}
        >
          {task.title}
        </span>

        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          {timeLabel !== null && (
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-medium tabular-nums text-sky-200">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="h-3.5 w-3.5 shrink-0"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="8" cy="8" r="6" />
                <path d="M8 4.8V8l2.2 1.4" />
              </svg>
              <span>{timeLabel}</span>
            </span>
          )}

          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${PRIORITY_BADGE_CLASSES[task.priority]}`}
          >
            {PRIORITY_LABELS[task.priority]}
          </span>
        </span>
      </button>

      <button
        type="button"
        disabled={isBusy}
        onClick={() => onToggleArchive(task.id, !task.isArchived)}
        className={`min-h-11 min-w-11 shrink-0 self-center whitespace-nowrap rounded-xl border px-3 text-xs font-medium transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-60 ${
          task.isArchived
            ? 'border-sky-500/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            : 'border-zinc-700/90 bg-zinc-800/75 text-zinc-200 hover:bg-zinc-800 hover:text-zinc-50'
        }`}
      >
        {task.isArchived ? 'Вернуть' : 'В архив'}
      </button>
    </li>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
        expanded ? 'rotate-180' : ''
      }`}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5.5 7.5L10 12l4.5-4.5" />
    </svg>
  );
}

export function AllTasksTab({
  tasks,
  today,
  busyTaskIds,
  onToggleOneOff,
  onEditTask,
  onToggleArchiveDaily,
}: AllTasksTabProps) {
  const [isCompletedOpen, setIsCompletedOpen] = useState(false);
  const [isArchivedDailyOpen, setIsArchivedDailyOpen] = useState(false);

  const { withoutDate, upcoming, completed, activeDaily, archivedDaily } =
    useMemo(() => selectAllTasksView(tasks, today), [tasks, today]);

  const upcomingGroups = useMemo(
    () => groupUpcomingTasksByDate(upcoming),
    [upcoming],
  );

  const handleToggleCard = useCallback(
    (task: Task) => {
      onToggleOneOff(task.id);
    },
    [onToggleOneOff],
  );

  const isEmpty =
    withoutDate.length === 0 &&
    upcoming.length === 0 &&
    completed.length === 0 &&
    activeDaily.length === 0 &&
    archivedDaily.length === 0;

  if (isEmpty) {
    return (
      <section
        aria-label="Пустой список всех задач"
        className="my-auto flex w-full flex-col items-center rounded-3xl border border-zinc-800/90 bg-zinc-900/60 px-6 py-10 text-center"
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
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <path d="M8 9h8M8 13h5" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-zinc-100">
          Здесь пока нет задач
        </h2>
        <p className="mt-2 max-w-[280px] text-sm leading-relaxed text-zinc-400">
          На этой вкладке появятся задачи без даты, предстоящие дела,
          ежедневные привычки и выполненные задачи.
        </p>
      </section>
    );
  }

  const hasDailySection = activeDaily.length > 0 || archivedDaily.length > 0;

  return (
    <div className="w-full min-w-0 space-y-6">
      {withoutDate.length > 0 && (
        <section aria-labelledby="all-without-date-heading">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2
              id="all-without-date-heading"
              className="text-sm font-semibold uppercase tracking-wide text-zinc-300"
            >
              Без даты
            </h2>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
              {withoutDate.length}
            </span>
          </div>
          <ul aria-label="Задачи без даты" className="space-y-2">
            {withoutDate.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                today={today}
                isToggling={busyTaskIds.has(task.id)}
                onToggle={handleToggleCard}
                onEdit={onEditTask}
              />
            ))}
          </ul>
        </section>
      )}

      {upcomingGroups.length > 0 && (
        <section aria-labelledby="all-upcoming-heading">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2
              id="all-upcoming-heading"
              className="text-sm font-semibold uppercase tracking-wide text-zinc-300"
            >
              Предстоящие
            </h2>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
              {upcoming.length}
            </span>
          </div>
          <div className="space-y-4">
            {upcomingGroups.map((group) => {
              const dateLabel = formatShortRussianDate(group.dueDate, today);
              return (
                <div key={group.dueDate}>
                  <h3 className="mb-2 text-xs font-semibold tracking-wide text-sky-300">
                    {dateLabel}
                  </h3>
                  <ul
                    aria-label={`Предстоящие на ${dateLabel}`}
                    className="space-y-2"
                  >
                    {group.tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        today={today}
                        isToggling={busyTaskIds.has(task.id)}
                        onToggle={handleToggleCard}
                        onEdit={onEditTask}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {hasDailySection && (
        <section aria-labelledby="all-daily-heading">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2
              id="all-daily-heading"
              className="text-sm font-semibold uppercase tracking-wide text-zinc-300"
            >
              Ежедневные
            </h2>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
              {activeDaily.length}
            </span>
          </div>

          {activeDaily.length > 0 ? (
            <ul aria-label="Активные ежедневные задачи" className="space-y-2">
              {activeDaily.map((task) => (
                <DailyManageCard
                  key={task.id}
                  task={task}
                  isBusy={busyTaskIds.has(task.id)}
                  onEdit={onEditTask}
                  onToggleArchive={onToggleArchiveDaily}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-400">
              Активных ежедневных задач нет.
            </p>
          )}

          {archivedDaily.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                aria-expanded={isArchivedDailyOpen}
                aria-controls={
                  isArchivedDailyOpen ? 'archived-daily-list' : undefined
                }
                onClick={() => setIsArchivedDailyOpen((prev) => !prev)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 px-3.5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <span className="flex items-center gap-2">
                  <span>Архив ежедневных</span>
                  <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
                    {archivedDaily.length}
                  </span>
                </span>
                <ChevronIcon expanded={isArchivedDailyOpen} />
              </button>

              {isArchivedDailyOpen && (
                <ul
                  id="archived-daily-list"
                  aria-label="Архив ежедневных задач"
                  className="mt-2 space-y-2"
                >
                  {archivedDaily.map((task) => (
                    <DailyManageCard
                      key={task.id}
                      task={task}
                      isBusy={busyTaskIds.has(task.id)}
                      onEdit={onEditTask}
                      onToggleArchive={onToggleArchiveDaily}
                    />
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {completed.length > 0 && (
        <section aria-label="Выполненные разовые задачи">
          <button
            type="button"
            aria-expanded={isCompletedOpen}
            aria-controls={isCompletedOpen ? 'all-completed-list' : undefined}
            onClick={() => setIsCompletedOpen((prev) => !prev)}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/75 px-4 py-2.5 text-left text-sm font-semibold uppercase tracking-wide text-zinc-300 transition hover:bg-zinc-900 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <span className="flex items-center gap-2">
              <span>Выполненные</span>
              <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">
                {completed.length}
              </span>
            </span>
            <ChevronIcon expanded={isCompletedOpen} />
          </button>

          {isCompletedOpen && (
            <ul
              id="all-completed-list"
              aria-label="Выполненные задачи"
              className="mt-2.5 space-y-2"
            >
              {completed.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  today={today}
                  isToggling={busyTaskIds.has(task.id)}
                  onToggle={handleToggleCard}
                  onEdit={onEditTask}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
