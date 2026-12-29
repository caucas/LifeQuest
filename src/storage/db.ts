import { Dexie, type DexieOptions, type EntityTable } from 'dexie';
import type { DailyCompletion, Task } from '../domain/task';

export const DEFAULT_DB_NAME = 'lifequest';

/**
 * База IndexedDB приложения. Используется только внутри слоя `src/storage`.
 * Булевы поля не индексируются: IndexedDB не поддерживает boolean-ключи.
 */
export class LifeQuestDB extends Dexie {
  declare tasks: EntityTable<Task, 'id'>;
  declare dailyCompletions: EntityTable<DailyCompletion, 'id'>;

  constructor(name: string = DEFAULT_DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      tasks: 'id, kind, dueDate, createdAt',
      dailyCompletions: 'id, taskId, date',
    });
  }
}
