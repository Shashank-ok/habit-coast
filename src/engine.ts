import { z } from "zod";
const str = z.string().trim().max(100),
  name = str.min(1),
  date = z.iso.date(),
  time = z.union([z.iso.time({ precision: -1 }), z.literal("")]);
const money = z.number().int().positive().max(1e10);
const id = z
  .string()
  .regex(/^[a-z0-9-]{1,50}$/i)
  .refine((x) => !Object.hasOwn(Object.prototype, x));
export const currencies = [
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "PHP",
] as const;
export const scenes = [
  "Antarctica",
  "Pine valley",
  "Moon ridge",
  "Country road",
] as const;
const habit = z
  .object({
    title: name,
    unit: name,
    goals: z.tuple([money, money, money]),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    anchor: str,
    prep: str,
    obstacle: str,
    fallback: str,
    remind: time,
  })
  .refine(
    (h) =>
      h.goals[0] < h.goals[1] &&
      h.goals[1] < h.goals[2] &&
      h.goals[2] <= 999999,
    "Keep the goals in increasing order",
  );
export const cost = z.object({
  title: name,
  amount: money,
  category: name,
  date,
});
export type ExpenseInput = z.infer<typeof cost>;
export function expenseKey(item: ExpenseInput) {
  return JSON.stringify([
    item.date,
    item.amount,
    item.title.toLowerCase(),
    item.category.toLowerCase(),
  ]);
}
const prefs = z.object({
  dark: z.boolean(),
  currency: z.enum(currencies),
  zone: name,
  scene: z.enum(scenes),
  alerts: z.boolean(),
  memory: z.boolean(),
  push: z.boolean(),
  quietStart: time,
  quietEnd: time,
});
const month = z.string().regex(/^\d{4}-(0[1-9]|1[012])$/);
const amountLogged = z.number().int().min(0).max(1e9);
const weekStart = date.refine((day) => weekday(day) === 1);
const weeklyGoal = z.object({
  percent: z.number().int().min(1).max(100),
  focus: str,
});
const snapshot = z.object({
  rev: z.number().int().nonnegative(),
  prefs,
  habits: z
    .array(
      z.object({
        id,
        versions: z.array(habit.safeExtend({ from: date })).min(1),
        end: date.optional(),
      }),
    )
    .max(200),
  logs: z.record(date, z.record(id, amountLogged)),
  costs: z.array(cost.extend({ id, link: z.string().max(61).optional() })),
  bills: z.array(cost.extend({ id, end: date.optional() })).max(200),
  budgets: z.record(month, money),
  weeklyGoals: z.record(weekStart, weeklyGoal).default({}),
  notes: z.record(id, name),
  dismissed: z.array(name).max(150),
  earned: z.array(z.enum(scenes)).max(scenes.length).optional(),
});
export const commands = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("weeklyGoal"),
    week: weekStart,
    goal: weeklyGoal.nullable(),
  }),
  z.object({ type: z.literal("restore"), data: snapshot }),
  z.object({
    type: z.literal("history"),
    date,
    values: z.record(id, amountLogged),
  }),
  z.object({ type: z.literal("habit"), id, data: habit }),
  z.object({ type: z.literal("archive"), id }),
  z.object({
    type: z.literal("log"),
    id,
    date,
    value: z.number().int().min(0).max(1e9),
  }),
  z.object({ type: z.literal("cost"), id, data: cost, bill: z.boolean() }),
  z.object({
    type: z.literal("importExpenses"),
    currency: z.enum(currencies),
    items: z.array(cost.strict()).min(1).max(500),
  }),
  z.object({ type: z.literal("pay"), id, due: date, date, amount: money }),
  z.object({ type: z.literal("remove"), id }),
  z.object({
    type: z.literal("budget"),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[012])$/),
    amount: money,
  }),
  z.object({
    type: z.literal("settings"),
    data: prefs.partial(),
  }),
  z.object({ type: z.literal("memory"), id, text: str }),
  z.object({ type: z.literal("clearMemory") }),
  z.object({ type: z.literal("dismiss"), key: name }),
]);
export type Command = z.input<typeof commands>;
export type Plan = z.infer<typeof habit>;
export type Cost = z.infer<typeof cost> & {
  id: string;
  link?: string;
  end?: string;
};
export type Habit = {
  id: string;
  versions: (Plan & { from: string })[];
  end?: string;
};
export const base: Plan = {
  title: "",
  unit: "minutes",
  goals: [2, 10, 20],
  days: [1, 2, 3, 4, 5, 6, 0],
  anchor: "",
  prep: "",
  obstacle: "",
  fallback: "",
  remind: "",
};
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export function shift(d: string, n: number) {
  return iso(new Date(Date.parse(d) + 86400000 * n));
}
export function monthStep(m: string, n: number) {
  let d = new Date(m + "-01");
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d).slice(0, 7);
}
export const weekday = (d: string) => new Date(d).getUTCDay();
export function local(zone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (k: string) => parts.find((p) => p.type === k)!.value;
  return {
    date: [get("year"), get("month"), get("day")].join("-"),
    time: get("hour") + ":" + get("minute"),
  };
}
export function fresh(zone = "UTC") {
  return {
    rev: 0,
    prefs: {
      zone,
      currency: "INR" as (typeof currencies)[number],
      dark: false,
      scene: "Antarctica" as (typeof scenes)[number],
      memory: true,
      alerts: true,
      push: false,
      quietStart: "22:00",
      quietEnd: "07:00",
    },
    habits: [] as Habit[],
    logs: {} as Record<string, Record<string, number>>,
    costs: [] as Cost[],
    bills: [] as Cost[],
    budgets: {} as Record<string, number>,
    weeklyGoals: {} as Record<string, z.infer<typeof weeklyGoal>>,
    notes: {} as Record<string, string>,
    dismissed: [] as string[],
    earned: [] as (typeof scenes)[number][],
  };
}
export type State = ReturnType<typeof fresh>;
export function plan(h: Habit, d: string) {
  return h.end && h.end <= d
    ? undefined
    : h.versions.findLast((v) => v.from <= d);
}
export function scheduled(s: State, d: string) {
  return s.habits.flatMap((h) => {
    const v = plan(h, d);
    return v?.days.includes(weekday(d)) ? [{ ...v, id: h.id }] : [];
  });
}
export const tier = (v: Plan, n: number) =>
  v.goals.filter((g) => n >= g).length;
export function stats(s: State, today: string) {
  const streak: Record<string, number> = {},
    best: Record<string, number> = {},
    frozen: string[] = [],
    protectedIds: Record<string, string[]> = {},
    missed: Record<string, string> = {};
  const days: Record<string, { total: number; done: number; target: number }> =
    {};
  let xp = 0,
    bank = 2,
    bonuses = 0;
  const start = s.habits.reduce(
    (d, h) => (d < h.versions[0].from ? d : h.versions[0].from),
    today,
  );
  for (let d = start; d <= today; d = shift(d, 1)) {
    if (d.endsWith("-01")) bank = 2;
    let done = 0,
      target = 0;
    const list = scheduled(s, d),
      atRisk: string[] = [];
    for (const h of list) {
      const t = tier(h, s.logs[d]?.[h.id] || 0);
      if (t) {
        xp += t * 5;
        done++;
        if (t > 1) target++;
        const n = (streak[h.id] = (streak[h.id] || 0) + 1);
        best[h.id] = Math.max(n, best[h.id] || 0);
        delete missed[h.id];
      } else if (d < today) {
        missed[h.id] = d;
        if (streak[h.id]) atRisk.push(h.id);
      }
    }
    if (atRisk.length) {
      if (bank) {
        bank--;
        frozen.push(d);
        protectedIds[d] = atRisk;
      } else for (const key of atRisk) streak[key] = 0;
    }
    days[d] = { total: list.length, done, target };
  }
  for (const high of Object.values(best))
    bonuses += (high >= 7 ? 50 : 0) + (high >= 30 ? 150 : 0);
  xp += bonuses;
  const record = Math.max(0, ...Object.values(best));
  return {
    streak,
    best,
    record,
    bank,
    frozen,
    protectedIds,
    days,
    xp,
    bonuses,
    level: 1 + Math.floor(xp / 100),
    missed,
    unlocked: [true, record >= 7, record >= 30, xp >= 400].map(
      (yes, i) => yes || !!s.earned?.includes(scenes[i]),
    ),
  };
}
export function billsFor(
  s: State,
  m: string,
  paidLinks = new Set(s.costs.map((c) => c.link)),
) {
  const end = shift(monthStep(m, 1) + "-01", -1);
  return s.bills.flatMap((b) => {
    const due =
      m +
      "-" +
      (b.date.slice(8) < end.slice(8) ? b.date.slice(8) : end.slice(8));
    const link = b.id + ":" + due;
    return due >= b.date && (!b.end || due < b.end)
      ? [{ ...b, due, link, paid: paidLinks.has(link) }]
      : [];
  });
}
export function finances(s: State, m: string) {
  const items = s.costs
    .filter((x) => x.date.startsWith(m))
    .sort((a, b) => b.date.localeCompare(a.date));
  const spent = items.reduce((t, x) => t + x.amount, 0),
    bills = billsFor(s, m);
  const pending = bills.reduce((t, x) => t + (x.paid ? 0 : x.amount), 0);
  const budget = s.budgets[m];
  return {
    spent,
    pending,
    budget,
    remaining: budget - spent,
    after: budget - spent - pending,
    bills,
    items,
  };
}
function guard(ok: unknown, msg = "Invalid request"): asserts ok {
  if (!ok) throw Error(msg);
}
// The revision and notification permission always belong to the destination.
export function validateBackup(input: unknown, now = new Date()): State {
  const parsed = snapshot.parse(input);
  const s: State = { ...parsed, earned: parsed.earned ?? [] };
  const today = local(s.prefs.zone, now).date;
  const floor = shift(today, -7305),
    ceiling = shift(today, 2);
  const ids = new Set<string>();
  for (const h of s.habits) {
    guard(!ids.has(h.id));
    ids.add(h.id);
    let prev = "";
    for (const v of h.versions) {
      guard(v.from >= floor && v.from <= ceiling && v.from > prev);
      prev = v.from;
    }
  }
  for (const [day, row] of Object.entries(s.logs)) {
    guard(day >= floor && day <= shift(today, 1));
    const allowed = new Set(scheduled(s, day).map((h) => h.id));
    for (const [key, value] of Object.entries(row))
      guard(!value || allowed.has(key));
  }
  const tx = new Set<string>(),
    links = new Set<string>();
  const bills = new Map(s.bills.map((b) => [b.id, b]));
  for (const item of [...s.bills, ...s.costs]) {
    guard(
      !tx.has(item.id) && item.date >= floor && item.date <= shift(today, 7305),
    );
    tx.add(item.id);
  }
  for (const c of s.costs) {
    guard(c.date <= shift(today, 1));
    if (c.link !== undefined) {
      const [key, due, ...extra] = c.link.split(":");
      const b = bills.get(key);
      guard(
        !extra.length &&
          b &&
          date.safeParse(due).success &&
          due >= b.date &&
          !links.has(c.link),
      );
      const last = shift(monthStep(due.slice(0, 7), 1) + "-01", -1);
      guard(+due.slice(8) === Math.min(+b.date.slice(8), +last.slice(8)));
      links.add(c.link);
    }
  }
  guard(
    new TextEncoder().encode(JSON.stringify(s)).length <= 4000000,
    "Backup exceeds 4 MB",
  );
  return s;
}
export function update(old: State, input: unknown, now = new Date()): State {
  const a = commands.parse(input),
    s = structuredClone(old),
    d = local(s.prefs.zone, now).date;
  if (["history", "log", "settings", "archive", "habit"].includes(a.type)) {
    const earned = stats(old, d).unlocked;
    s.earned = scenes.filter((_, i) => earned[i]);
  }
  switch (a.type) {
    case "weeklyGoal": {
      const monday = shift(d, -((weekday(d) + 6) % 7));
      guard(
        a.goal === null || a.week === monday || a.week === shift(monday, 7),
      );
      s.weeklyGoals ??= {};
      if (a.goal) s.weeklyGoals[a.week] = a.goal;
      else delete s.weeklyGoals[a.week];
      break;
    }
    case "restore": {
      const restored = validateBackup(a.data, now);
      restored.rev = old.rev + 1;
      restored.prefs.push = false;
      return restored;
    }
    case "history": {
      guard(
        a.date <= d && a.date >= shift(d, -7305),
        "Choose a past or current day",
      );
      const valid = new Set(scheduled(s, a.date).map((h) => h.id));
      for (const [key, value] of Object.entries(a.values)) {
        guard(valid.has(key), "Only scheduled habits can be updated");
        (s.logs[a.date] ??= {})[key] = value;
      }
      break;
    }
    case "habit": {
      const h = s.habits.find((x) => x.id === a.id);
      if (h) {
        guard(!h.end);
        const from = s.logs[d]?.[a.id] ? shift(d, 1) : d;
        h.versions = h.versions.filter((v) => v.from < from);
        h.versions.push({ ...a.data, from });
      } else {
        guard(s.habits.length < 200, "Habit limit reached");
        s.habits.push({ id: a.id, versions: [{ ...a.data, from: d }] });
      }
      break;
    }
    case "archive": {
      const h = s.habits.find((x) => x.id === a.id);
      guard(h);
      h.end = s.logs[d]?.[a.id] ? shift(d, 1) : d;
      break;
    }
    case "log":
      guard(
        a.date === d && scheduled(s, d).some((h) => h.id === a.id),
        "Refresh to see today’s habits",
      );
      (s.logs[d] ??= {})[a.id] = a.value;
      break;
    case "budget":
      s.budgets[a.month] = a.amount;
      break;
    case "importExpenses": {
      guard(a.currency === s.prefs.currency, "Check your currency");
      const seen = new Set(s.costs.map(expenseKey));
      const earliest = shift(d, -3650);
      for (const item of a.items) {
        guard(item.date >= earliest && item.date <= d, "Check the date");
        const key = expenseKey(item);
        guard(!seen.has(key), "Refresh and check duplicate expenses");
        seen.add(key);
        s.costs.push({ ...item, id: crypto.randomUUID() });
      }
      guard(
        new TextEncoder().encode(JSON.stringify(s)).length <= 4000000,
        "Account storage limit reached",
      );
      break;
    }
    case "cost": {
      guard(
        a.data.date >= shift(d, -3650) &&
          a.data.date <= (a.bill ? shift(d, 3650) : d),
        "Check the date",
      );
      guard(!s.bills.some((b) => b.id === a.id));
      guard(!a.bill || s.bills.length < 200, "Bill limit reached");
      const entry = { ...a.data, id: a.id };
      const i = s.costs.findIndex((c) => c.id === a.id);
      if (i >= 0) {
        guard(!a.bill);
        s.costs[i] = { ...s.costs[i], ...entry };
      } else (a.bill ? s.bills : s.costs).push(entry);
      break;
    }
    case "pay": {
      const b = billsFor(s, a.due.slice(0, 7)).find(
        (b) => b.id === a.id && b.due === a.due,
      );
      guard(
        b && !b.paid && a.date >= shift(d, -3650) && a.date <= d,
        "Check bill or payment date",
      );
      s.costs.push({
        id: crypto.randomUUID(),
        title: b.title,
        category: b.category,
        amount: a.amount,
        date: a.date,
        link: b.link,
      });
      break;
    }
    case "remove": {
      const bill = s.bills.find((b) => b.id === a.id);
      if (bill) bill.end = d;
      else s.costs = s.costs.filter((c) => c.id !== a.id);
      break;
    }
    case "settings": {
      if (a.data.currency && a.data.currency !== s.prefs.currency)
        guard(
          !s.costs.length && !s.bills.length && !Object.keys(s.budgets).length,
          "Currency is locked after first financial entry",
        );
      if (a.data.zone) local(a.data.zone, now);
      if (a.data.scene)
        guard(
          stats(s, d).unlocked[scenes.indexOf(a.data.scene)],
          "Scene locked",
        );
      Object.assign(s.prefs, a.data);
      break;
    }
    case "memory":
      if (a.text) {
        guard(s.prefs.memory);
        s.notes[a.id] = a.text;
      } else delete s.notes[a.id];
      break;
    case "clearMemory":
      s.notes = {};
      break;
    case "dismiss":
      s.dismissed = [...s.dismissed.slice(-149), a.key];
  }
  s.rev++;
  return s;
}
export function sample(zone: string) {
  const s = fresh(zone),
    d = local(zone).date;
  const m = d.slice(0, 7);
  s.habits = [
    "Morning walk",
    "Meditate",
    "Read 10 pages",
    "Write in journal",
  ].map((title, i) => ({
    id: "h" + i,
    versions: [
      {
        ...base,
        title,
        from: shift(d, -30),
        unit: ["minutes", "minutes", "pages", "lines"][i],
        goals: [
          [5, 20, 40],
          [1, 10, 15],
          [1, 10, 20],
          [1, 5, 10],
        ][i] as Plan["goals"],
        anchor: [
          "After coffee",
          "After waking",
          "After breakfast",
          "Before bed",
        ][i],
        fallback: i === 2 ? "Read one page on the train" : "",
        remind: ["07:30", "08:00", "19:00", "21:00"][i],
      },
    ],
  }));
  for (let n = 30; n >= 0; n--) {
    const row = (s.logs[shift(d, -n)] = {} as Record<string, number>);
    s.habits.forEach((h, i) => {
      if (n === 0 ? i < 2 : (n + i * 2) % 7 !== 0 && (i !== 2 || n > 2))
        row[h.id] = h.versions[0].goals[(n + i) % 4 === 0 ? 0 : 1];
    });
  }
  s.budgets[m] = 2000000;
  s.costs = ["Groceries", "Train pass", "Books", "Lunch"].map((title, i) => ({
    id: "c" + i,
    title,
    category: ["Food", "Travel", "Learning", "Food"][i],
    amount: [240000, 180000, 95000, 42000][i],
    date: m + "-01",
  }));
  for (let i = 1; i <= 5; i++)
    s.costs.push({
      id: "prev" + i,
      title: "Monthly groceries",
      category: "Food",
      amount: [0, 610000, 345000, 570000, 420000, 320000][i],
      date: monthStep(m, -i) + "-12",
    });
  s.bills = [
    {
      id: "rent",
      title: "Internet",
      amount: 89900,
      category: "Utilities",
      date: m + "-28",
    },
  ];
  return s;
}
