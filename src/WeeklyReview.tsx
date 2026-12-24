import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { shift } from "./engine";
import { label, form, useApp, Modal } from "./shared";
import { weekSummary } from "./weekly";

export function WeeklyReview({ monday }: { monday: string }) {
  const { s, d, save, notify } = useApp();
  const [start, select] = useState(monday);
  const [editing, edit] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = shift(start, 6);
  const through = end < d ? end : d;
  const week = weekSummary(s, start, through);
  const prior = weekSummary(s, shift(start, -7), shift(through, -7));
  const delta =
    week.percent !== null && prior.percent !== null
      ? week.percent - prior.percent
      : null;
  const goal = s.weeklyGoals?.[start];
  const needed = goal
    ? Math.max(0, Math.ceil((week.planned * goal.percent) / 100) - week.done)
    : 0;
  const future = start > d;
  const past = end < d;
  const span = (date: string) =>
    label(date) +
    " – " +
    label(shift(date, 6), { month: "short", day: "numeric", year: "numeric" });
  async function change(value: typeof goal | null) {
    setBusy(true);
    const ok = await save({ type: "weeklyGoal", week: start, goal: value });
    setBusy(false);
    if (ok) {
      edit(false);
      notify(value ? "Weekly goal saved" : "Weekly goal removed");
    }
  }
  return (
    <div className="panel review">
      <div className="line">
        <h2>Weekly review</h2>
        <div className="inline">
          <button
            aria-label="Previous week"
            onClick={() => select(shift(start, -7))}
            disabled={start <= shift(monday, -7301)}
          >
            <ArrowLeft />
          </button>
          <button
            className="link"
            onClick={() => select(monday)}
            disabled={start === monday}
          >
            This week
          </button>
          <button
            aria-label="Next week"
            onClick={() => select(shift(start, 7))}
            disabled={future}
          >
            <ArrowRight />
          </button>
        </div>
      </div>
      <div className="line">
        <strong>{span(start)}</strong>
        {!past && (
          <button className="outline" onClick={() => edit(true)}>
            {goal ? "Edit goal" : "Set goal"}
          </button>
        )}
        {past && goal && (
          <button className="link" disabled={busy} onClick={() => change(null)}>
            Remove goal
          </button>
        )}
      </div>
      {goal && (
        <p>
          Goal · {goal.percent}% completion
          {goal.focus && <small>{goal.focus}</small>}
        </p>
      )}
      {week.planned === 0 ? (
        <p>No scheduled habits this week.</p>
      ) : (
        <>
          {!future && (
            <>
              <p>
                <strong>
                  {week.percent === null
                    ? "No sessions due yet"
                    : week.percent + "% complete"}
                </strong>{" "}
                · {week.done} / {week.total} check-ins · {week.target} at target
                or higher
              </p>
              {delta !== null && (
                <small>
                  {delta === 0
                    ? "Same completion rate"
                    : (delta > 0 ? "+" : "") +
                      delta +
                      " percentage " +
                      (Math.abs(delta) === 1 ? "point" : "points")}{" "}
                  vs. {label(shift(start, -7))} – {label(shift(through, -7))}
                </small>
              )}
            </>
          )}
          <progress
            aria-label="Completed sessions across the full week"
            value={week.done}
            max={week.planned}
          />
          <div className="line">
            <span>
              {week.done} of {week.planned} this week
            </span>
            {goal && (
              <strong>
                {needed === 0
                  ? "Goal reached"
                  : past
                    ? "Missed by " + needed
                    : needed + " more to goal"}
              </strong>
            )}
          </div>
          {Array.from(week.habits, ([id, row]) => (
            <div className="row" key={id}>
              <span>{row.title}</span>
              <span>
                {row.done} / {row.total}
              </span>
            </div>
          ))}
        </>
      )}
      {editing && (
        <Modal title="Weekly goal" close={() => edit(false)}>
          <p>{span(start)} · All habits</p>
          <form
            onSubmit={(e) => {
              const v = form(e);
              void change({ percent: Number(v("percent")), focus: v("focus") });
            }}
          >
            <label>
              Completion goal (%)
              <input
                type="number"
                required
                min="1"
                max="100"
                name="percent"
                defaultValue={goal?.percent ?? 80}
              />
            </label>
            <label>
              Focus for the week
              <input
                name="focus"
                maxLength={100}
                defaultValue={goal?.focus}
                placeholder="Read after breakfast"
              />
            </label>
            <div className="choices">
              <button className="primary" disabled={busy}>
                Save goal
              </button>
              {goal && (
                <button
                  type="button"
                  onClick={() => change(null)}
                  disabled={busy}
                >
                  Remove goal
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
