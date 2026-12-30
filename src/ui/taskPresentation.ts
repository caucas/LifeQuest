import type { TaskPriority } from '../domain/task';
import {
  TaskKindMismatchError,
  TaskNotFoundError,
} from '../storage/taskRepository';

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export const PRIORITY_OPTIONS: readonly {
  value: TaskPriority;
  label: string;
}[] = [
  { value: 'low', label: PRIORITY_LABELS.low },
  { value: 'medium', label: PRIORITY_LABELS.medium },
  { value: 'high', label: PRIORITY_LABELS.high },
];

export const PRIORITY_BADGE_CLASSES: Record<TaskPriority, string> = {
  high: 'border-rose-500/35 bg-rose-500/15 text-rose-200',
  medium: 'border-amber-500/30 bg-amber-500/15 text-amber-200',
  low: 'border-zinc-700 bg-zinc-800/80 text-zinc-300',
};

/**
 * Преобразует системные и доменные ошибки хранилища в понятный русский текст
 * без показа сырого `error.message` или UUID.
 */
export function formatSystemError(
  error: unknown,
  fallbackMessage: string,
): string {
  if (error instanceof TaskNotFoundError) {
    return 'Задача больше не существует. Список обновлён.';
  }
  if (error instanceof TaskKindMismatchError) {
    return 'Это действие недоступно для выбранного типа задачи.';
  }
  return fallbackMessage;
}
