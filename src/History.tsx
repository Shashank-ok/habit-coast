import { useState } from "react";
import { scheduled, shift, tier, update, stats } from "./engine";
import { Modal, useApp } from "./shared";

export function History({
  initial,
  filter,
  close,
}: {
  initial: string;
  filter: string;
  close: () => void;
}) {
  const { s, d, save, score, notify } = useApp();
  const [day, setDay] = useState(initial),
    [values, setValues] = useState<Record<string, number>>({}),
    [rev] = useState(s.rev),
    [error, setError] = useState("");
  const list = scheduled(s, day).filter((h) => !filter || filter === h.id);
  const action = { type: "history" as const, date: day, values };
  const valid =
    Object.keys(values).length > 0 &&
    Object.values(values).every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 1e9,
    ) &&
    day <= d &&
    day >= shift(d, -7305);
  const next = valid ? stats(update(s, action, new Date()), d) : score;
  return (
    <Modal title="Check-in history" close={close}>
      <label>
        Check-in date
        <input
          type="date"
          value={day}
          min={shift(d, -7305)}
          max={d}
          onChange={(e) => {
            setDay(e.target.value);
            setValues({});
            setError("");
          }}
        />
      </label>
      <p className="muted">
        Use the amount you completed. Enter 0 to clear a check-in.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          if (rev === s.rev && (await save(action))) {
            close();
            notify("History updated · " + next.xp + " XP total");
          } else setError("Could not update. Refresh and review your changes.");
        }}
      >
        {!list.length && <p>No habits scheduled for this selection.</p>}
        {list.map((h) => {
          const value = values[h.id] ?? s.logs[day]?.[h.id] ?? 0;
          const change = (v: number) => setValues({ ...values, [h.id]: v });
          return (
            <div className="pastLog" key={h.id}>
              <label className="line">
                <span>
                  {h.title}
                  <small>
                    {h.unit} · {tier(h, value) * 5} XP
                  </small>
                </span>
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  required
                  value={Number.isNaN(value) ? "" : value}
                  onChange={(e) => change(e.target.valueAsNumber)}
                />
              </label>
              <div className="choices">
                {h.goals.map((n, i) => (
                  <button
                    className={tier(h, value) === i + 1 ? "primary" : "outline"}
                    type="button"
                    key={i}
                    onClick={() => change(n)}
                  >
                    {["Min", "Target", "Stretch"][i]} · {n}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {valid && (
          <div aria-live="polite">
            XP {score.xp} → {next.xp} · Freezes left this month {score.bank} →{" "}
            {next.bank}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={!valid} className="primary">
          Save check-ins
        </button>
      </form>
    </Modal>
  );
}
