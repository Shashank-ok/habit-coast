import { Check, ChevronDown, Pencil, Plus, Sparkle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Focus } from "./Focus";
import { Art } from "./Art";
import { dailyTip } from "./guidance";
import { base, scheduled, tier, type Plan } from "./engine";
import { form, Modal, uid, useApp, type Dialog } from "./shared";
function Today() {
  const { s, d, show, save, score, go } = useApp(),
    list = scheduled(s, d),
    done = score.days[d]?.done || 0;
  const [active, pick] = useState("");
  const focus =
    list.find((h) => score.missed[h.id]) ||
    list.find((h) => !tier(h, s.logs[d]?.[h.id] || 0));
  return (
    <>
      <section className="today">
        <div className="line">
          <h1>Today</h1>
          <button className="outline" onClick={() => show({ kind: "habit" })}>
            <Plus /> Add habit
          </button>
        </div>
        <div className="meter">
          <progress
            aria-label="Habits completed today"
            max={list.length || 1}
            value={done}
          />
          <span>
            {done} of {list.length} done
          </span>
        </div>
        {!list.length && (
          <p>
            Nothing scheduled today.{" "}
            <button className="link" onClick={() => show({ kind: "manage" })}>
              Manage habits
            </button>
          </p>
        )}
        {list.map((h) => {
          const n = s.logs[d]?.[h.id] || 0,
            t = tier(h, n);
          const log = (value: number) =>
            save({ type: "log", id: h.id, value, date: d }).then((ok) => {
              if (ok) pick("");
            });
          return (
            <div className="habit" key={h.id}>
              <div className="habitline">
                <button
                  className={"box " + (t ? "checked" : "")}
                  role="checkbox"
                  aria-checked={!!t}
                  aria-label={h.title}
                  onClick={() => log(t ? 0 : h.goals[1])}
                >
                  {!!t && <Check strokeWidth={3.6} />}
                </button>
                <button
                  className="habitname"
                  aria-expanded={active === h.id}
                  onClick={() => pick(active === h.id ? "" : h.id)}
                >
                  {h.title}
                  <ChevronDown />
                </button>
              </div>
              {active === h.id && (
                <div className="detail">
                  <div className="line">
                    <span>
                      {score.streak[h.id] || 0} day streak{" "}
                      {t ? "· " + 5 * t + " XP" : ""}
                    </span>
                    <button
                      onClick={() =>
                        show({
                          kind: "habit",
                          id: h.id,
                          initial: s.habits
                            .find((item) => item.id === h.id)
                            ?.versions.at(-1),
                        })
                      }
                    >
                      <Pencil /> Edit
                    </button>
                  </div>
                  {(h.anchor || h.remind) && (
                    <p>
                      {h.anchor} {h.remind && "· " + h.remind}
                    </p>
                  )}
                  {h.prep && <p>Prep · {h.prep}</p>}
                  {score.missed[h.id] && (
                    <p>{h.fallback || "Start again with your minimum."}</p>
                  )}
                  <div className="choices">
                    {h.goals.map((v, i) => (
                      <button
                        key={i}
                        className={t === i + 1 ? "primary" : "outline"}
                        onClick={() => log(v)}
                      >
                        {["Minimum", "Target", "Stretch"][i]} · {v} {h.unit}
                      </button>
                    ))}
                  </div>
                  <form
                    className="choices"
                    onSubmit={(e) => {
                      const v = form(e);
                      log(Number(v("amount")));
                    }}
                  >
                    <label className="inline">
                      Actual {h.unit}
                      <input
                        className="actual"
                        name="amount"
                        type="number"
                        defaultValue={n}
                        required
                        min="0"
                        max="1000000000"
                      />
                    </label>
                    <button className="outline">Log amount</button>
                  </form>
                  {/^min(ute)?s?$/i.test(h.unit) && (
                    <Focus key={d} habit={h} amount={n} log={log} />
                  )}
                </div>
              )}
            </div>
          );
        })}
        <button className="tip" onClick={() => go(3)}>
          <Sparkle />
          <strong>AI tip</strong>
          <span>
            {focus
              ? dailyTip(
                  focus,
                  Boolean(score.missed[focus.id]),
                  s.prefs.memory ? s.notes : {},
                )
              : list.length
                ? "All done. Set out what you need for tomorrow."
                : "Pair a new habit with a routine you already enjoy."}
          </span>
        </button>
      </section>
      <Art scene={s.prefs.scene} dark={s.prefs.dark} />
    </>
  );
}
function HabitForm({ dialog }: { dialog: Extract<Dialog, { kind: "habit" }> }) {
  const { show, save, s, notify } = useApp(),
    h = dialog.initial || base;
  const [error, err] = useState(""),
    [rev] = useState(s.rev);
  const close = () => show(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    const days = new FormData(e.currentTarget).getAll("day").map(Number),
      v = form(e);
    const goals = [
      Number(v("min")),
      Number(v("target")),
      Number(v("max")),
    ] as Plan["goals"];
    if (!days.length || goals[0] >= goals[1] || goals[1] >= goals[2])
      return err("Choose days and set minimum < target < stretch.");
    if (rev !== s.rev) return err("Reopen to review the latest values.");
    const ok = await save({
      type: "habit",
      id: dialog.id || uid(),
      data: {
        title: v("title"),
        unit: v("unit"),
        goals,
        days,
        anchor: v("anchor"),
        prep: v("prep"),
        remind: v("remind"),
        obstacle: v("obstacle"),
        fallback: v("fallback"),
      },
    });
    if (ok) {
      notify("Habit saved");
      close();
    } else err("Could not save. Refresh and review your changes.");
  }
  return (
    <Modal
      title={
        dialog.proposal
          ? "Review suggestion"
          : dialog.id
            ? "Edit habit"
            : "Add habit"
      }
      close={close}
    >
      {!dialog.id && !dialog.initial && (
        <details>
          <summary>Start with a template</summary>
          <div className="choices">
            {templates.map((t) => (
              <button
                className="outline"
                key={t.title}
                onClick={() => show({ kind: "habit", initial: t })}
              >
                {t.title}
              </button>
            ))}
          </div>
        </details>
      )}
      <form key={h.title} onSubmit={submit}>
        <label>
          Habit name
          <input
            name="title"
            required
            maxLength={80}
            defaultValue={h.title}
            placeholder="Read a book"
          />
        </label>
        <fieldset>
          <legend>Repeat on</legend>
          <div className="week">
            {base.days.map((n, i) => (
              <label key={n}>
                <input
                  type="checkbox"
                  name="day"
                  value={n}
                  defaultChecked={h.days.includes(n)}
                />
                <span>{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"][i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid">
          <label>
            Unit
            <input name="unit" required defaultValue={h.unit} />
          </label>
          <label>
            Reminder
            <input name="remind" type="time" defaultValue={h.remind} />
          </label>
        </div>
        <div className="grid three">
          {["min", "target", "max"].map((k, i) => (
            <label key={k}>
              {["Minimum", "Target", "Stretch"][i]}
              <input
                type="number"
                min={1}
                max={999999}
                name={k}
                required
                defaultValue={h.goals[i]}
              />
            </label>
          ))}
        </div>
        <details open={dialog.proposal}>
          <summary>Routine & fallback</summary>
          {(["anchor", "prep", "obstacle", "fallback"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  "Anchor · when and where",
                  "Prepare in advance",
                  "Likely obstacle",
                  "If that happens, I will…",
                ][i]
              }
              <input name={k} maxLength={100} defaultValue={h[k]} />
            </label>
          ))}
        </details>
        {dialog.id && <small>If already logged, changes start tomorrow.</small>}
        {error && <p role="alert">{error}</p>}
        <div className="line">
          {dialog.id && (
            <button
              type="button"
              onClick={async () => {
                if (
                  confirm("Archive this habit and keep its history?") &&
                  (await save({ type: "archive", id: dialog.id! }))
                )
                  close();
              }}
            >
              Archive
            </button>
          )}
          <button className="primary">
            {dialog.proposal ? "Apply change" : "Save habit"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const templates: Plan[] = [
  {
    ...base,
    title: "Evening walk",
    goals: [5, 20, 40],
    anchor: "After dinner",
    prep: "Leave my shoes by the door",
    fallback: "Walk indoors for five minutes",
  },
  {
    ...base,
    title: "Read",
    unit: "pages",
    goals: [1, 10, 20],
    anchor: "After breakfast",
    prep: "Put a book beside my mug",
    fallback: "Read one page",
  },
  {
    ...base,
    title: "Deep work",
    goals: [5, 25, 50],
    days: [1, 2, 3, 4, 5],
    anchor: "After opening my laptop",
    prep: "Close distractions and pick one task",
    fallback: "Work on the first small step for five minutes",
  },
  {
    ...base,
    title: "Journal",
    unit: "lines",
    goals: [1, 5, 10],
    anchor: "Before bed",
    fallback: "Write one sentence about today",
  },
];
export { HabitForm, Today };
