import tips from "./coaching.json";
import {
  plan,
  shift,
  tier,
  weekday,
  type Plan,
  type Habit,
  type State,
} from "./engine";

// Use completed calendar days and the goal that applied on each of them.
export function review(h: Habit, logs: State["logs"], today: string) {
  const buckets = Array.from({ length: 7 }, () => ({ completed: 0, total: 0 }));
  const recent = { completed: 0, total: 0, targets: 0 };
  const prior = { completed: 0, total: 0, targets: 0 };
  for (let i = 1; i <= 28; i++) {
    const date = shift(today, -i);
    const p = plan(h, date);
    if (!p?.days.includes(weekday(date))) continue;
    const t = tier(p, logs[date]?.[h.id] || 0);
    const bucket = buckets[weekday(date)];
    bucket.total++;
    if (t) bucket.completed++;
    if (i <= 14) {
      const week = i <= 7 ? recent : prior;
      week.total++;
      if (t) week.completed++;
      if (t > 1) week.targets++;
    }
  }
  const current = plan(h, today);
  const byDay = buckets
    .map(({ completed, total }, i) => ({
      completed,
      total,
      i,
      rate: (completed + 1) / (total + 2),
    }))
    .filter((b) => b.total >= 3 && current?.days.includes(b.i))
    .sort((a, b) => a.rate - b.rate);
  const weak = byDay[0],
    strong = byDay.at(-1);
  const pattern =
    weak &&
    strong &&
    strong.rate - weak.rate >= 0.25 &&
    weak.total - weak.completed >= 2
      ? weak
      : undefined;
  const day =
    pattern &&
    [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ][pattern.i];
  let tip = "Keep logging to find a weekly pattern.";
  if (pattern)
    tip =
      "Over four weeks you completed " +
      pattern.completed +
      " of " +
      pattern.total +
      " " +
      day +
      " sessions. Try your minimum on " +
      day +
      " and prepare the evening before.";
  else if (recent.total && !recent.completed)
    tip =
      current?.fallback ||
      "Start the next session with your minimum. Pick a cue you already encounter every day.";
  else if (recent.total && recent.targets === recent.total)
    tip =
      "You reached every target this week. Keep this routine steady, or try one stretch session.";
  else if (recent.completed > recent.targets)
    tip =
      "Your minimum helped you show up. Keep that option for days when the full target feels difficult.";
  else if (recent.completed)
    tip =
      "For the next session, set out what you need right after a familiar routine.";
  return { recent, prior, tip };
}

// Only habit fields and notes cross the suggestion boundary.
export function remembered(title: string, notes: Record<string, string>) {
  return Object.values(notes)
    .filter((text) => text.toLowerCase().includes(title.toLowerCase()))
    .at(-1);
}
function minimumLabel(h: Plan) {
  const unit =
    h.goals[0] === 1 &&
    /^(minutes|pages|lines|steps|reps|hours|seconds|glasses|miles|laps)$/i.test(
      h.unit,
    )
      ? h.unit.replace(/(glass)es$|s$/i, "$1")
      : h.unit;
  return h.goals[0] + " " + unit;
}
export function coachTip(h: Plan, reason: keyof typeof tips) {
  return tips[reason].replace("{minimum}", () => minimumLabel(h));
}
export function dailyTip(
  h: Plan,
  missed: boolean,
  notes: Record<string, string>,
) {
  if (missed && h.fallback) return h.fallback;
  const note = remembered(h.title, notes);
  const reason = (Object.keys(tips) as (keyof typeof tips)[]).find((key) =>
    note?.endsWith(key),
  );
  if (reason) return h.title + " · " + coachTip(h, reason);
  if (h.prep && !missed) return h.prep;
  const minimum = minimumLabel(h);
  return h.anchor
    ? h.anchor + ", try " + minimum + " for “" + h.title + "”."
    : "Start with " + minimum + " for “" + h.title + "” today.";
}
