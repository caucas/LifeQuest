import { shiftLocalDate } from '../domain/date';
import { isValidDateString } from '../domain/validation';

export interface DaySwitcherProps {
  today: string;
  selectedDate: string;
  onSelectDate: (nextDate: string) => void;
}

export function DaySwitcher({
  today,
  selectedDate,
  onSelectDate,
}: DaySwitcherProps) {
  const yesterday = shiftLocalDate(today, -1);
  const tomorrow = shiftLocalDate(today, 1);

  const quickOptions = [
    { label: 'Вчера', date: yesterday },
    { label: 'Сегодня', date: today },
    { label: 'Завтра', date: tomorrow },
  ] as const;

  return (
    <div
      aria-label="Переключение дня"
      className="mt-4 space-y-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-2"
    >
      <div className="grid grid-cols-3 gap-1.5">
        {quickOptions.map((option) => {
          const isActive = selectedDate === option.date;
          return (
            <button
              key={option.label}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectDate(option.date)}
              className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isActive
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:bg-zinc-800/80 hover:text-zinc-100'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Предыдущий день"
          onClick={() => onSelectDate(shiftLocalDate(selectedDate, -1))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/60 text-zinc-200 transition hover:bg-zinc-800 hover:text-zinc-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="h-5 w-5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12.5 5l-5 5 5 5" />
          </svg>
        </button>

        <input
          type="date"
          aria-label="Выбрать дату"
          value={selectedDate}
          onChange={(event) => {
            const value = event.target.value;
            if (isValidDateString(value)) {
              onSelectDate(value);
            }
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-center text-base font-medium tabular-nums text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
        />

        <button
          type="button"
          aria-label="Следующий день"
          onClick={() => onSelectDate(shiftLocalDate(selectedDate, 1))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/60 text-zinc-200 transition hover:bg-zinc-800 hover:text-zinc-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="h-5 w-5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7.5 5l5 5-5 5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
