import { describe, it, expect } from "vitest";
import {
  fresh,
  stats,
  update,
  base,
  finances,
  billsFor,
  local,
  shift,
} from "../src/engine.ts";
const date = "2026-01-26",
  day = new Date(date);
const add = (s = fresh(), id = "a") =>
  update(s, { type: "habit", id, data: { ...base, title: "Run" } }, day);
describe("consistency", () => {
  it("credits the highest current tier once and reverses an undo", () => {
    let s = add();
    for (const [value, xp] of [
      [2, 5],
      [10, 10],
      [10, 10],
      [20, 15],
      [0, 0],
    ]) {
      s = update(s, { type: "log", date, id: "a", value }, day);
      expect(stats(s, date).xp).toBe(xp);
    }
  });
  it("shares freezes then resets only affected streaks and refills in February", () => {
    const s = add(add(), "b");
    s.logs[date] = { a: 2, b: 10 };
    s.logs["2026-01-29"] = { a: 10 };
    const v = stats(s, "2026-01-30");
    expect(v.frozen).toEqual(["2026-01-27", "2026-01-28"]);
    expect(v.streak).toEqual({ a: 2, b: 0 });
    expect(v.bank).toBe(0);
    expect(stats(s, "2026-02-01").bank).toBe(2);
  });
  it("rest days never spend freezes", () => {
    const s = add();
    s.habits[0].versions[0].days = [1];
    s.logs[date] = { a: 10 };
    expect(stats(s, "2026-02-02").frozen).toEqual([]);
  });
  it("counts five completions and two frozen days separately", () => {
    const s = add();
    for (const i of [0, 2, 4, 5, 6]) s.logs[shift(date, i)] = { a: 10 };
    const r = stats(s, shift(date, 6));
    expect(r.streak.a).toBe(5);
    expect(r.frozen).toHaveLength(2);
    expect(Object.values(r.days).reduce((a, b) => a + b.done, 0)).toBe(5);
  });
  it("uses calendar days across DST and zones", () => {
    const now = new Date("2026-03-08T04:00:00Z");
    expect(local("America/New_York", now).date).toBe("2026-03-07");
    expect(local("Asia/Kolkata", now).date).toBe("2026-03-08");
  });
  it("rejects malformed or unscheduled check-ins", () => {
    expect(() =>
      update(add(), { type: "log", date, id: "constructor", value: 10 }, day),
    ).toThrow();
    expect(() =>
      update(
        add(),
        { type: "log", date: "2026-01-27", id: "a", value: 10 },
        day,
      ),
    ).toThrow();
  });
});
describe("money", () => {
  it("clamps month ends, confirms a variable bill once and restores it on removal", () => {
    const s = fresh();
    s.budgets["2026-02"] = 2000000;
    s.costs = [
      {
        id: "x",
        title: "x",
        category: "x",
        date: "2026-02-07",
        amount: 800000,
      },
    ];
    s.bills = [100000, 300000].map((amount, i) => ({
      id: "b" + i,
      amount,
      date: "2026-01-31",
      category: "x",
      title: "y",
    }));
    expect(billsFor(s, "2026-03")[0].due).toBe("2026-03-31");
    const cmd = {
      type: "pay",
      id: "b0",
      due: "2026-02-28",
      date: "2026-02-28",
      amount: 90000,
    };
    const now = new Date(cmd.date);
    const next = update(s, cmd, now);
    expect(finances(next, "2026-02")).toMatchObject({
      remaining: 1110000,
      after: 810000,
    });
    expect(() => update(next, cmd, now)).toThrow();
    expect(
      finances(
        update(next, { type: "remove", id: next.costs[1].id }, now),
        "2026-02",
      ).pending,
    ).toBe(400000);
  });
});

import { coachTip, dailyTip } from "../src/guidance";
it("uses each habit's own minimum in reviewed coaching prompts", () => {
  expect(
    coachTip({ ...base, unit: "pages", goals: [1, 10, 20] }, "tired"),
  ).toContain("1 page.");
  expect(
    coachTip({ ...base, unit: "lines", goals: [4, 10, 20] }, "busy"),
  ).toContain("4 lines");
  expect(
    coachTip({ ...base, unit: "glasses", goals: [1, 2, 3] }, "busy"),
  ).toContain("1 glass ");
});
it("bases tips on check-ins and editable memories, independently of expenses", () => {
  const h = { ...base, title: "Walk", fallback: "Take a tiny walk" };
  expect(dailyTip(h, true, {})).toBe(h.fallback);
  expect(dailyTip(h, false, { one: "Walk · tired" })).not.toBe(
    dailyTip(h, false, {}),
  );
  const s = add(),
    before = stats(s, date);
  const next = update(
    s,
    { type: "budget", month: "2026-01", amount: 80000 },
    day,
  );
  expect(stats(next, date)).toEqual(before);
});
