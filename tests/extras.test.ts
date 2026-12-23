import { review } from "../src/guidance";
import { it, expect } from "vitest";
import {
  fresh,
  base,
  stats,
  update,
  sample,
  shift,
  validateBackup,
} from "../src/engine";
import { transactionsCSV } from "../src/download";
const today = "2026-02-14",
  now = new Date(today);
it("replays actual historical schedules and protects only at-risk habits", () => {
  const s = fresh();
  s.habits = ["a", "b"].map((id) => ({
    id,
    versions: [
      { ...base, title: id, from: "2026-02-01" },
      { ...base, title: id, from: today, goals: [5, 10, 30] },
    ],
  }));
  s.logs["2026-02-01"] = { a: 10, b: 2 };
  s.logs["2026-02-02"] = { a: 10 };
  const v = stats(s, today);
  expect(v.protectedIds["2026-02-02"]).toEqual(["b"]);
  const fixed = update(
    s,
    { type: "history", date: "2026-02-02", values: { b: 2 } },
    now,
  );
  const replay = stats(fixed, today);
  expect(replay.frozen).toEqual(["2026-02-03", "2026-02-04"]);
  expect(replay.xp - v.xp).toBe(5);
  for (const date of ["2026-01-31", "2026-02-15"])
    expect(() =>
      update(s, { type: "history", date, values: { b: 2 } }, now),
    ).toThrow();
  expect(() =>
    update(
      s,
      { type: "history", date: today, values: { a: 2, missing: 2 } },
      now,
    ),
  ).toThrow();
});
it("keeps earned scenery after a history correction and recalculates milestone XP", () => {
  const s = fresh();
  s.habits = [
    { id: "a", versions: [{ ...base, title: "Walk", from: shift(today, -6) }] },
  ];
  for (let i = 0; i < 7; i++) s.logs[shift(today, -i)] = { a: 10 };
  const amended = update(
    s,
    { type: "history", date: today, values: { a: 0 } },
    now,
  );
  expect(stats(amended, today).unlocked[1]).toBe(true);
  expect(stats(amended, today).xp).toBe(60);
});
it("round trips demo exports, resets alert permission, and rejects corrupted backups", () => {
  const s = sample("UTC");
  s.prefs.push = true;
  s.rev = 90;
  const original = fresh();
  const restored = update(original, {
    type: "restore",
    data: JSON.parse(JSON.stringify(s)),
  });
  expect(restored.rev).toBe(1);
  expect(restored.prefs.push).toBe(false);
  expect(restored.logs).toEqual(s.logs);
  expect(() =>
    validateBackup({ ...s, bills: [...s.bills, ...s.bills] }),
  ).toThrow();
  expect(() =>
    validateBackup({ ...s, logs: { "0001-01-01": { h0: 3 } } }),
  ).toThrow();
  expect(() =>
    validateBackup({ ...s, costs: [{ ...s.costs[0], link: "bogus" }] }),
  ).toThrow();
  expect(() =>
    validateBackup({ ...s, prefs: { ...s.prefs, zone: "unknown" } }),
  ).toThrow();
});
it("explains recurring weak days using prior weeks, without counting today as a miss", () => {
  const h = {
    id: "h",
    versions: [{ ...base, title: "Run", from: shift(today, -28) }],
  };
  const s = fresh();
  for (let i = 1; i <= 28; i++) if (i % 7) s.logs[shift(today, -i)] = { h: 10 };
  const result = review(h, s.logs, today);
  expect(result.recent).toEqual({ total: 7, completed: 6, targets: 6 });
  expect(result.tip).toContain("Saturday");
  h.versions[0].days = [1, 2, 3, 4, 5];
  expect(review(h, s.logs, today).recent.total).toBe(5);
});
it("escapes CSV punctuation and formula-like text", () => {
  const csv = transactionsCSV(
    [
      {
        id: "a",
        amount: 10,
        title: '=A1,"Hi"',
        category: "+Travel",
        date: today,
      },
    ],
    "USD",
  );
  expect(csv).toContain(`"'=A1,""Hi""","'+Travel","0.10"`);
});
