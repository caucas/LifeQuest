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

function compareStringsDesc(a: string, b: string): number {
  return compareStringsAsc(b, a);
}

/**
 * Сортирует задачи:
 * 1) сначала со временем по возрастанию `startTime`, затем без времени;
 * 2) при совпадении — по приоритету `high → medium → low`;
 * 3) затем по `createdAt` и `id` как детерминированный tie-breaker.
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
 * Сортировка для блока «Предстоящие»:
 * по возрастанию `dueDate`, затем по `startTime`, приоритету и `createdAt`.
 */
function compareUpcomingTasks(a: Task, b: Task): number {
  const dateA = a.dueDate ?? '';
  const dateB = b.dueDate ?? '';
  const dateDiff = compareStringsAsc(dateA, dateB);
  if (dateDiff !== 0) {
    return dateDiff;
  }
  return compareByTimePriorityCreatedAt(a, b);
}

/**
 * Сортировка для блока «Выполненные»:
 * от недавно выполненных к старым по `completedAt` (fallback `updatedAt`),
 * при совпадении — по `updatedAt` (убыв.), `createdAt` (убыв.) и `id` (возр.).
 */
function compareCompletedTasks(a: Task, b: Task): number {
  const completedStampA = a.completedAt ?? a.updatedAt;
  const completedStampB = b.completedAt ?? b.updatedAt;
  const completedDiff = compareStringsDesc(completedStampA, completedStampB);
  if (completedDiff !== 0) {
    return completedDiff;
  }

  const updatedDiff = compareStringsDesc(a.updatedAt, b.updatedAt);
  if (updatedDiff !== 0) {
    return updatedDiff;
  }

  const createdDiff = compareStringsDesc(a.createdAt, b.createdAt);
  if (createdDiff !== 0) {
    return createdDiff;
  }

  return compareStringsAsc(a.id, b.id);
}

export interface AllTasksView {
  /** Активные (невыполненные, неархивные) разовые задачи с `dueDate === null`. */
  withoutDate: Task[];
  /** Активные разовые задачи с `dueDate > today`. */
  upcoming: Task[];
  /** Выполненные неархивные разовые задачи (от недавно выполненных к старым). */
  completed: Task[];
  /** Активные (неархивные) ежедневные задачи. */
  activeDaily: Task[];
  /** Архивные ежедневные задачи. */
  archivedDaily: Task[];
}

export interface UpcomingDateGroup {
  dueDate: string;
  tasks: Task[];
}

/**
 * Распределяет задачи по секциям вкладки «Все задачи» и детерминированно сортирует каждую группу.
 */
export function selectAllTasksView(
  tasks: readonly Task[],
  today: string,
): AllTasksView {
  const withoutDate: Task[] = [];
  const upcoming: Task[] = [];
  const completed: Task[] = [];
  const activeDaily: Task[] = [];
  const archivedDaily: Task[] = [];

  for (const task of tasks) {
    if (task.kind === 'daily') {
      if (task.isArchived) {
        archivedDaily.push(task);
      } else {
        activeDaily.push(task);
      }
      continue;
    }

    if (task.isArchived) {
      continue;
    }

    if (task.isCompleted) {
      completed.push(task);
      continue;
    }

    if (task.dueDate === null) {
      withoutDate.push(task);
      continue;
    }

    if (task.dueDate > today) {
      upcoming.push(task);
    }
  }

  withoutDate.sort(compareByTimePriorityCreatedAt);
  upcoming.sort(compareUpcomingTasks);
  completed.sort(compareCompletedTasks);
  activeDaily.sort(compareByTimePriorityCreatedAt);
  archivedDaily.sort(compareByTimePriorityCreatedAt);

  return {
    withoutDate,
    upcoming,
    completed,
    activeDaily,
    archivedDaily,
  };
}

/**
 * Группирует уже отсортированные предстоящие задачи по `dueDate` с сохранением порядка внутри дня.
 */
export function groupUpcomingTasksByDate(
  upcoming: readonly Task[],
): UpcomingDateGroup[] {
  const groups: UpcomingDateGroup[] = [];
  let currentGroup: UpcomingDateGroup | null = null;

  for (const task of upcoming) {
    if (task.dueDate === null) {
      continue;
    }
    if (currentGroup !== null && currentGroup.dueDate === task.dueDate) {
      currentGroup.tasks.push(task);
    } else {
      currentGroup = { dueDate: task.dueDate, tasks: [task] };
      groups.push(currentGroup);
    }
  }

  return groups;
}
