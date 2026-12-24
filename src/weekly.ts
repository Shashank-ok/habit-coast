import { scheduled, shift, tier, type State } from "./engine";

export function weekSummary(s: State, start: string, through: string) {
  const habits = new Map<
    string,
    { title: string; done: number; total: number }
  >();
  let done = 0,
    total = 0,
    target = 0,
    planned = 0;
  for (let i = 0; i < 7; i++) {
    const date = shift(start, i);
    for (const habit of scheduled(s, date)) {
      planned++;
      if (date > through) continue;
      const row = habits.get(habit.id) ?? {
        title: habit.title,
        done: 0,
        total: 0,
      };
      row.title = habit.title;
      row.total++;
      total++;
      const level = tier(habit, s.logs[date]?.[habit.id] ?? 0);
      if (level) {
        row.done++;
        done++;
      }
      if (level >= 2) target++;
      habits.set(habit.id, row);
    }
  }
  return {
    done,
    total,
    target,
    planned,
    percent: total ? Math.round((done * 100) / total) : null,
    habits,
  };
}
