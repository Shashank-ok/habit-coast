import { useEffect, useState } from "react";
import type { Plan } from "./engine";
export function Focus({
  habit,
  amount,
  log,
}: {
  habit: Plan;
  amount: number;
  log: (n: number) => void;
}) {
  const [minutes, setMinutes] = useState(Math.min(180, habit.goals[1]));
  const [deadline, setDeadline] = useState(0),
    [left, setLeft] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    function tick() {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) setDeadline(0);
    }
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadline]);
  const [started, start] = useState(false);
  const display = (n: number) => String(n).padStart(2, "0");
  return (
    <details>
      <summary>
        Focus timer
        {started
          ? " · " + display(Math.floor(left / 60)) + ":" + display(left % 60)
          : ""}
      </summary>
      <small>Keep this habit open. Only confirmed minutes count.</small>
      {!started ? (
        <form
          className="choices"
          onSubmit={(e) => {
            e.preventDefault();
            start(true);
            setLeft(minutes * 60);
            setDeadline(Date.now() + minutes * 60000);
          }}
        >
          <label className="inline">
            Minutes
            <input
              className="actual"
              type="number"
              min={1}
              max={180}
              required
              value={minutes || ""}
              onChange={(e) => setMinutes(+e.target.value)}
            />
          </label>
          <button className="outline">Start timer</button>
        </form>
      ) : (
        <div className="choices">
          {left > 0 ? (
            <button
              className="outline"
              onClick={() =>
                setDeadline(deadline ? 0 : Date.now() + left * 1000)
              }
            >
              {deadline ? "Pause" : "Resume"}
            </button>
          ) : (
            <>
              <span role="status">Session complete</span>
              <button className="primary" onClick={() => log(amount + minutes)}>
                Add {minutes} min to today
              </button>
            </>
          )}
          <button
            onClick={() => {
              start(false);
              setDeadline(0);
            }}
          >
            Reset timer
          </button>
        </div>
      )}
    </details>
  );
}
