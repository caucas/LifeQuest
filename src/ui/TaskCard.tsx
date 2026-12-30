import { formatShortRussianDate } from '../domain/date';
import type { Task } from '../domain/task';
import { formatTaskTimeInterval } from '../domain/todayView';
import { PRIORITY_BADGE_CLASSES, PRIORITY_LABELS } from './taskPresentation';

export interface TaskCardProps {
  task: Task;
  today: string;
  isCompleted?: boolean;
  isOverdue?: boolean;
  isToggling?: boolean;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}

export function TaskCard({
  task,
  today,
  isCompleted,
  isOverdue = false,
  isToggling = false,
  onToggle,
  onEdit,
}: TaskCardProps) {
  const completed = isCompleted ?? task.isCompleted;
  const timeLabel = formatTaskTimeInterval(task.startTime, task.endTime);
  const overdueDateLabel =
    isOverdue && task.dueDate
      ? formatShortRussianDate(task.dueDate, today)
      : null;

  const containerClasses = completed
    ? 'border-zinc-800/70 bg-zinc-900/45'
    : isOverdue
      ? 'border-rose-500/35 bg-zinc-900/95'
      : 'border-zinc-800 bg-zinc-900/90';

  return (
    <li
      className={`flex items-start gap-1 rounded-2xl border p-1.5 transition-colors ${containerClasses}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={completed}
        aria-label={
          completed
            ? `Снять отметку с задачи «${task.title}»`
            : `Отметить задачу «${task.title}» выполненной`
        }
        disabled={isToggling}
        onClick={() => onToggle(task)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-wait disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors ${
            completed
              ? 'border-emerald-400 bg-emerald-400 text-zinc-950'
              : isOverdue
                ? 'border-rose-400/80 bg-zinc-950/60 text-transparent'
                : 'border-zinc-500 bg-zinc-950/60 text-transparent'
          }`}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="h-4 w-4"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
          </svg>
        </span>
      </button>

      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl py-2 pr-2.5 pl-1 text-left transition hover:bg-zinc-800/45 active:bg-zinc-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <span
          className={`block break-words text-[15px] font-medium leading-snug [overflow-wrap:anywhere] ${
            completed ? 'text-zinc-400 line-through' : 'text-zinc-50'
          }`}
        >
          {task.title}
        </span>

        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          {overdueDateLabel !== null && (
            <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 font-medium text-rose-200">
              <span aria-hidden="true">Просрочено:</span>
              <span>{overdueDateLabel}</span>
            </span>
          )}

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
    </li>
  );
}
