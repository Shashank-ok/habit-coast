import { it, expect } from "vitest";
import { fresh, base, update, validateBackup, stats } from "../src/engine";
import { weekSummary } from "../src/weekly";

const monday = "2026-12-28",
  now = new Date("2026-12-30T12:00Z");
it("uses historical goals, excludes rest days and separates elapsed from planned sessions", () => {
  const s = fresh();
  s.habits.push({
    id: "a",
    versions: [
      {
        ...base,
        title: "Walk",
        from: monday,
        days: [1, 3, 5],
        goals: [1, 2, 3],
      },
      {
        ...base,
        title: "Long walk",
        from: "2026-12-30",
        days: [3, 5],
        goals: [3, 4, 5],
      },
    ],
  });
  s.logs[monday] = { a: 2 };
  s.logs["2026-12-30"] = { a: 1 };
  const week = weekSummary(s, monday, "2026-12-30");
  expect(week).toMatchObject({
    planned: 3,
    total: 2,
    done: 1,
    target: 1,
    percent: 50,
  });
  expect(week.habits.get("a")?.title).toBe("Long walk");
  expect(weekSummary(s, monday, "2026-12-27").percent).toBeNull();
});
it("accepts legacy snapshots and saves goals across the year boundary independently of rewards", () => {
  const legacy = { ...fresh(), weeklyGoals: undefined };
  const s = validateBackup(legacy, now);
  const command = {
    type: "weeklyGoal",
    week: "2027-01-04",
    goal: { percent: 75, focus: "Morning walks" },
  };
  const next = update(s, command, now);
  expect(validateBackup(next, now).weeklyGoals[command.week]).toEqual(
    command.goal,
  );
  expect(stats(s, monday)).toEqual(stats(next, monday));
  expect(update(next, { ...command, goal: null }, now).weeklyGoals).toEqual({});
  for (const week of ["2026-12-27", "2027-01-11"])
    expect(() => update(s, { ...command, week }, now)).toThrow();
});
