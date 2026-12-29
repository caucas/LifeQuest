import {
  makeDailyCompletionId,
  type CreateTaskInput,
  type DailyCompletion,
  type Task,
  type UpdateTaskPatch,
} from '../domain/task';
import {
  assertValidDateString,
  assertValidTaskFields,
} from '../domain/validation';
import { LifeQuestDB } from './db';
import {
  TaskKindMismatchError,
  TaskNotFoundError,
  type TaskRepository,
} from './taskRepository';

function generateFallbackUuid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // RFC 4122 v4: версия 4 и вариант 10xx.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function defaultGenerateId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return generateFallbackUuid();
}

export interface DexieTaskRepositoryOptions {
  /** Источник текущего времени (для детерминированных тестов). */
  now?: () => Date;
  /** Генератор id задач (по умолчанию `crypto.randomUUID` с фолбэком на `crypto.getRandomValues`). */
  generateId?: () => string;
}

/** Реализация `TaskRepository` V1 поверх IndexedDB (Dexie). */
export class DexieTaskRepository implements TaskRepository {
  private readonly db: LifeQuestDB;
  private readonly now: () => Date;
  private readonly generateId: () => string;

  constructor(
    db: LifeQuestDB = new LifeQuestDB(),
    options: DexieTaskRepositoryOptions = {},
  ) {
    this.db = db;
    this.now = options.now ?? (() => new Date());
    this.generateId = options.generateId ?? defaultGenerateId;
  }

  private timestamp(): string {
    return this.now().toISOString();
  }

  async listTasks(): Promise<Task[]> {
    return this.db.tasks.orderBy('createdAt').toArray();
  }

  async createTask(input: CreateTaskInput): Promise<Task> {
    const fields = assertValidTaskFields(input);
    const timestamp = this.timestamp();
    const task: Task = {
      id: this.generateId(),
      ...fields,
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.db.tasks.add(task);
    return task;
  }

  async updateTask(id: string, patch: UpdateTaskPatch): Promise<Task> {
    const { tasks, dailyCompletions } = this.db;
    return this.db.transaction('rw', tasks, dailyCompletions, async () => {
      const existing = await tasks.get(id);
      if (!existing) {
        throw new TaskNotFoundError(id);
      }

      const fields = assertValidTaskFields({
        title: patch.title ?? existing.title,
        kind: patch.kind ?? existing.kind,
        dueDate: patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
        startTime:
          patch.startTime !== undefined ? patch.startTime : existing.startTime,
        endTime: patch.endTime !== undefined ? patch.endTime : existing.endTime,
        priority: patch.priority ?? existing.priority,
      });

      const isDaily = fields.kind === 'daily';
      const updated: Task = {
        ...existing,
        ...fields,
        isCompleted: isDaily ? false : existing.isCompleted,
        completedAt: isDaily ? null : existing.completedAt,
        isArchived: patch.isArchived ?? existing.isArchived,
        updatedAt: this.timestamp(),
      };

      await tasks.put(updated);

      if (existing.kind === 'daily' && fields.kind === 'one_off') {
        await dailyCompletions.where('taskId').equals(id).delete();
      }

      return updated;
    });
  }

  async deleteTask(id: string): Promise<void> {
    const { tasks, dailyCompletions } = this.db;
    await this.db.transaction('rw', tasks, dailyCompletions, async () => {
      await dailyCompletions.where('taskId').equals(id).delete();
      await tasks.delete(id);
    });
  }

  async toggleOneOffTask(id: string): Promise<Task> {
    const { tasks } = this.db;
    return this.db.transaction('rw', tasks, async () => {
      const existing = await tasks.get(id);
      if (!existing) {
        throw new TaskNotFoundError(id);
      }
      if (existing.kind !== 'one_off') {
        throw new TaskKindMismatchError(id, 'one_off', existing.kind);
      }

      const timestamp = this.timestamp();
      const isCompleted = !existing.isCompleted;
      const updated: Task = {
        ...existing,
        isCompleted,
        completedAt: isCompleted ? timestamp : null,
        updatedAt: timestamp,
      };
      await tasks.put(updated);
      return updated;
    });
  }

  async listDailyCompletionsByDate(date: string): Promise<DailyCompletion[]> {
    assertValidDateString(date);
    return this.db.dailyCompletions.where('date').equals(date).toArray();
  }

  async toggleDailyCompletion(taskId: string, date: string): Promise<boolean> {
    assertValidDateString(date);
    const { tasks, dailyCompletions } = this.db;
    return this.db.transaction('rw', tasks, dailyCompletions, async () => {
      const task = await tasks.get(taskId);
      if (!task) {
        throw new TaskNotFoundError(taskId);
      }
      if (task.kind !== 'daily') {
        throw new TaskKindMismatchError(taskId, 'daily', task.kind);
      }

      const id = makeDailyCompletionId(taskId, date);
      const existing = await dailyCompletions.get(id);
      if (existing) {
        await dailyCompletions.delete(id);
        return false;
      }

      await dailyCompletions.add({
        id,
        taskId,
        date,
        completedAt: this.timestamp(),
      });
      return true;
    });
  }
}
