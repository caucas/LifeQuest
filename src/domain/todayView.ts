import type { Task, TaskPriority } from './task';

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function compareStringsAsc(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Сортирует задачи:
 * 1) сначала со временем по возрастанию `startTime`, затем без времени;
 * 2) при совпадении — по приоритету `high → medium → low`;
 * 3) затем по `createdAt` (и по `id` как детерминированный tie-breaker).
 */
function compareByTimePriorityCreatedAt(a: Task, b: Task): number {
  if (a.startTime !== null && b.startTime !== null) {
    const timeDiff = compareStringsAsc(a.startTime, b.startTime);
    if (timeDiff !== 0) {
      return timeDiff;
    }
  } else if (a.startTime !== null) {
    return -1;
  } else if (b.startTime !== null) {
    return 1;
  }

  const priorityDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  const createdDiff = compareStringsAsc(a.createdAt, b.createdAt);
  if (createdDiff !== 0) {
    return createdDiff;
  }

  return compareStringsAsc(a.id, b.id);
}

/**
 * Сортировка для блока «Просроченные»:
 * сначала более старые по `dueDate`, затем по времени, приоритету и `createdAt`.
 */
function compareOverdueTasks(a: Task, b: Task): number {
  const dateA = a.dueDate ?? '';
  const dateB = b.dueDate ?? '';
  const dateDiff = compareStringsAsc(dateA, dateB);
  if (dateDiff !== 0) {
    return dateDiff;
  }
  return compareByTimePriorityCreatedAt(a, b);
}

export interface TodayOneOffView {
  /** Невыполненные разовые задачи с `dueDate < today`. */
  overdue: Task[];
  /** Невыполненные разовые задачи на `today`. */
  todayActive: Task[];
  /** Выполненные разовые задачи на `today` (выносятся вниз списка). */
  todayCompleted: Task[];
  /** Все разовые задачи на `today` в итоговом порядке: активные сверху, выполненные внизу. */
  todayAll: Task[];
}

/**
 * Отбирает неархивные разовые задачи для экрана «Сегодня» и детерминированно сортирует их.
 */
export function selectTodayOneOffTasks(
  tasks: readonly Task[],
  today: string,
): TodayOneOffView {
  const overdue: Task[] = [];
  const todayActive: Task[] = [];
  const todayCompleted: Task[] = [];

  for (const task of tasks) {
    if (task.kind !== 'one_off' || task.isArchived || task.dueDate === null) {
      continue;
    }

    if (task.dueDate < today) {
      if (!task.isCompleted) {
        overdue.push(task);
      }
      continue;
    }

    if (task.dueDate === today) {
      if (task.isCompleted) {
        todayCompleted.push(task);
      } else {
        todayActive.push(task);
      }
    }
  }

  overdue.sort(compareOverdueTasks);
  todayActive.sort(compareByTimePriorityCreatedAt);
  todayCompleted.sort(compareByTimePriorityCreatedAt);

  return {
    overdue,
    todayActive,
    todayCompleted,
    todayAll: [...todayActive, ...todayCompleted],
  };
}

/** Форматирует интервал времени задачи (`09:00–10:30` или `09:00`), либо `null`. */
export function formatTaskTimeInterval(
  startTime: string | null,
  endTime: string | null,
): string | null {
  if (!startTime) {
    return null;
  }
  return endTime ? `${startTime}–${endTime}` : startTime;
}
