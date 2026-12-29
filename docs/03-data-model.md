# Data Model — LifeQuest V1

## Сущности

### `Task`
- `id: string` (UUID)
- `title: string` (обязательно, обрезаются крайние пробелы, длина 1–200)
- `kind: 'one_off' | 'daily'`
- `dueDate: string | null` — дата в формате `YYYY-MM-DD` (используется для `one_off`; `null` = без срока)
- `startTime: string | null` — время начала `HH:mm` (опционально)
- `endTime: string | null` — время окончания `HH:mm` (опционально)
- `priority: 'low' | 'medium' | 'high'` (по умолчанию `'medium'`)
- `isCompleted: boolean` (используется для `one_off`; для `daily` всегда `false`)
- `completedAt: string | null` (ISO-строка, момент выполнения `one_off`)
- `isArchived: boolean` (мягкое скрытие, по умолчанию `false`)
- `createdAt: string` (ISO-строка)
- `updatedAt: string` (ISO-строка)

### `DailyCompletion`
Отдельная таблица отметок выполнения ежедневных задач по дням (нужна для чистого ежедневного сброса и будущей аналитики/RPG-стриков).
- `id: string` — составной ключ `${taskId}_${date}`
- `taskId: string`
- `date: string` — `YYYY-MM-DD`
- `completedAt: string` (ISO-строка)

## Правила валидации
1. `title` после `.trim()` не может быть пустым.
2. Если указано `endTime`, обязательно должно быть указано `startTime`.
3. Если указаны оба времени, `endTime` должно быть строго позже `startTime` (в пределах одних суток).
4. Для `kind === 'daily'` поле `dueDate` всегда сохраняется как `null`.

## Контракт слоя хранения (`src/storage/taskRepository.ts`)
UI работает только с интерфейсом `TaskRepository` (реализация V1 — Dexie/IndexedDB):
- `listTasks(): Promise<Task[]>`
- `createTask(input): Promise<Task>`
- `updateTask(id, patch): Promise<Task>`
- `deleteTask(id): Promise<void>` (удаляет также связанные `DailyCompletion`)
- `toggleOneOffTask(id): Promise<Task>`
- `listDailyCompletionsByDate(date: string): Promise<DailyCompletion[]>`
- `toggleDailyCompletion(taskId: string, date: string): Promise<boolean>`

Точка расширения на V2: методы `toggleOneOffTask` и `toggleDailyCompletion` изолированы, чтобы позже добавить облачную синхронизацию и триггеры RPG без изменений в UI.
