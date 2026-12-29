export type TaskKind = 'one_off' | 'daily';

export type TaskPriority = 'low' | 'medium' | 'high';

export const TASK_KINDS: readonly TaskKind[] = ['one_off', 'daily'];

export const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];

export const DEFAULT_TASK_PRIORITY: TaskPriority = 'medium';

export interface Task {
  /** UUID. */
  id: string;
  /** Обязательно, без крайних пробелов, длина 1–200. */
  title: string;
  kind: TaskKind;
  /** `YYYY-MM-DD` для `one_off`; `null` = без срока. Для `daily` всегда `null`. */
  dueDate: string | null;
  /** `HH:mm` или `null`. */
  startTime: string | null;
  /** `HH:mm` или `null`. Требует `startTime` и должно быть строго позже него. */
  endTime: string | null;
  priority: TaskPriority;
  /** Используется для `one_off`; для `daily` всегда `false`. */
  isCompleted: boolean;
  /** ISO-строка момента выполнения `one_off`. */
  completedAt: string | null;
  isArchived: boolean;
  /** ISO-строка. */
  createdAt: string;
  /** ISO-строка. */
  updatedAt: string;
}

export interface DailyCompletion {
  /** Составной ключ `${taskId}_${date}`. */
  id: string;
  taskId: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** ISO-строка. */
  completedAt: string;
}

/** Входные данные для создания задачи. Пустые строки в датах/времени трактуются как `null`. */
export interface CreateTaskInput {
  title: string;
  kind: TaskKind;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  priority?: TaskPriority;
}

/** Патч для обновления задачи. Выполнение меняется только через toggle-методы репозитория. */
export interface UpdateTaskPatch {
  title?: string;
  kind?: TaskKind;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  priority?: TaskPriority;
  isArchived?: boolean;
}

export function makeDailyCompletionId(taskId: string, date: string): string {
  return `${taskId}_${date}`;
}
