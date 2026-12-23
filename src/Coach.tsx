import { Bot } from "lucide-react";
import { useState } from "react";
import { type Plan, base, plan, shift } from "./engine";

import tips from "./coaching.json";
import { coachTip, remembered, review } from "./guidance";
import { useApp } from "./shared";
function Coach() {
  const { s, d, score, show, save, go } = useApp(),
    [key, select] = useState(""),
    [topic, ask] = useState(""),
    [reason, answer] = useState<keyof typeof tips>(),
    [note, setNote] = useState("");
  const list = s.habits.filter((h) => plan(h, d)),
    active = list.find((h) => h.id === key) || list[0],
    h = active && plan(active, d);
  const insight = active && review(active, s.logs, d);
  const summary = Array.from(
    { length: 7 },
    (_, i) => score.days[shift(d, i - 7)],
  ).filter(Boolean);
  const done = summary.reduce((a, b) => a + b.done, 0),
    total = summary.reduce((a, b) => a + b.total, 0);
  const memory = s.prefs.memory && h ? remembered(h.title, s.notes) : undefined;
  const picked =
    reason ||
    (Object.keys(tips) as (keyof typeof tips)[]).find((k) =>
      memory?.endsWith(k),
    );
  const changed =
    h && picked
      ? {
          ...h,
          ...(picked === "timing"
            ? { remind: h.remind === "08:00" ? "18:00" : "08:00" }
            : picked === "forgot"
              ? { prep: "Leave a visible cue before bed." }
              : picked === "stretch"
                ? {
                    goals: [
                      h.goals[0],
                      h.goals[1],
                      h.goals[2] + 1,
                    ] as Plan["goals"],
                  }
                : {
                    goals: [
                      1,
                      Math.max(2, h.goals[1] - 1),
                      h.goals[2],
                    ] as Plan["goals"],
                    fallback:
                      "Start with 1 " + h.unit + ". Stop there if needed.",
                  }),
        }
      : null;
  return (
    <section>
      <h1>AI Coach</h1>
      <p className="muted">Guided chat · Habit history and saved notes only</p>
      <div className="panel">
        <h2>Weekly review</h2>
        <p>
          Seven days through yesterday ·{" "}
          {total
            ? done + " of " + total + " scheduled sessions completed."
            : "No scheduled sessions yet."}{" "}
          {total > done
            ? "What made it difficult to show up?"
            : "Ready for a small next step?"}
        </p>
      </div>
      <div className="choices">
        {["I missed a habit", "Adjust my goal", "Review my week"].map((t) => (
          <button
            key={t}
            className={topic === t ? "primary" : "outline"}
            onClick={() => {
              ask(t);
              answer(undefined);
            }}
          >
            {t}
          </button>
        ))}
        <button
          className="outline"
          onClick={() =>
            show({
              kind: "habit",
              proposal: true,
              initial: {
                ...base,
                title: "Read after breakfast",
                anchor: "After breakfast",
                unit: "pages",
                goals: [1, 10, 20],
              },
            })
          }
        >
          Try a new habit
        </button>
      </div>
      {topic &&
        (h ? (
          <>
            <label>
              Choose a habit
              <select
                value={active.id}
                onChange={(e) => {
                  select(e.target.value);
                  answer(undefined);
                  setNote("");
                }}
              >
                {list.map((h) => (
                  <option key={h.id} value={h.id}>
                    {plan(h, d)?.title}
                  </option>
                ))}
              </select>
            </label>
            {insight && (
              <div className="detail">
                <strong>{h.title}</strong>
                <p>
                  Completed {insight.recent.completed} of {insight.recent.total}{" "}
                  · {insight.recent.targets} at target or higher
                </p>
                {insight.prior.total > 0 && (
                  <small>
                    Previous seven days · {insight.prior.completed} of{" "}
                    {insight.prior.total} completed
                  </small>
                )}
                <p>{insight.tip}</p>
              </div>
            )}
            <h2>
              {topic === "Review my week"
                ? "What would help next week?"
                : topic === "Adjust my goal"
                  ? "How does the target feel?"
                  : "What got in the way?"}
            </h2>
            <div className="choices">
              {(Object.keys(tips) as (keyof typeof tips)[]).map((k, i) => (
                <button
                  key={k}
                  className={picked === k ? "primary" : "outline"}
                  onClick={() => answer(k)}
                >
                  {
                    [
                      "Wrong time",
                      "Too tired",
                      "Forgot",
                      "Too busy",
                      "Too easy",
                    ][i]
                  }
                </button>
              ))}
            </div>
            {memory && <small>Remembered · {memory}</small>}
            {changed && picked && (
              <div className="panel" aria-live="polite">
                <Bot />
                <p>{coachTip(h, picked)}</p>
                <p>
                  {picked === "timing"
                    ? "Reminder from " +
                      (h.remind || "off") +
                      " to " +
                      changed.remind
                    : picked === "forgot"
                      ? changed.prep
                      : "Minimum / target / stretch · " +
                        h.goals.join(" / ") +
                        " → " +
                        changed.goals.join(" / ") +
                        " " +
                        h.unit}
                </p>
                <div className="choices">
                  <button
                    className="primary"
                    onClick={() => {
                      show({
                        kind: "habit",
                        proposal: true,
                        id: active.id,
                        initial: changed,
                      });
                      ask("");
                    }}
                  >
                    Review change
                  </button>
                  <button onClick={() => ask("")}>Dismiss</button>
                  {s.prefs.memory && (
                    <button
                      className="outline"
                      onClick={async () => {
                        if (
                          await save({
                            type: "memory",
                            id: active.id,
                            text: h.title + " · " + picked,
                          })
                        )
                          setNote("Saved in Settings → Memory.");
                      }}
                    >
                      Remember this
                    </button>
                  )}
                </div>
                <small>{note}</small>
                {note && (
                  <button
                    onClick={async () => {
                      if (
                        await save({ type: "memory", id: active.id, text: "" })
                      )
                        setNote("");
                    }}
                  >
                    Forget this
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <button onClick={() => go(0)}>Create your first habit →</button>
        ))}
      <details>
        <summary>How suggestions work</summary>
        <p>
          This guide checks up to four weeks of scheduled habits and selects
          tips from a local library drafted with Gemini and reviewed before
          release. Your data stays out of Gemini. You can review changes before
          applying them and edit saved notes in Settings.
        </p>
      </details>
    </section>
  );
}

export { Coach };
