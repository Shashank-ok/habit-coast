import {
  ArrowLeft,
  ArrowRight,
  Flame,
  Pencil,
  Plus,
  Snowflake,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  finances,
  monthStep,
  shift,
  stats,
  weekday,
  type Command,
  type Cost,
} from "./engine";

import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { alerts, form, label, Modal, uid, useApp } from "./shared";
import { History } from "./History";
import { WeeklyReview } from "./WeeklyReview";
import { ExpenseImport } from "./ExpenseImport";
import { download, transactionsCSV } from "./download";
function Progress() {
  const [dateOpen, open] = useState("");
  const { s, d, score, go } = useApp(),
    [filter, set] = useState(""),
    [weeks, range] = useState(4);
  const view = filter
    ? stats({ ...s, habits: s.habits.filter((h) => h.id === filter) }, d)
    : score;
  const monday = shift(d, -((weekday(d) + 6) % 7));
  const data = Array.from({ length: weeks }, (_, i) => {
    const start = shift(monday, (i - weeks + 1) * 7);
    const days = Array.from(
      { length: 7 },
      (_, j) => view.days[shift(start, j)],
    ).filter(Boolean);
    const n = days.reduce((a, b) => a + b.total, 0);
    return {
      name: label(start),
      completion: n
        ? Math.round((days.reduce((a, b) => a + b.done, 0) / n) * 100)
        : null,
      target: n
        ? Math.round((days.reduce((a, b) => a + b.target, 0) / n) * 100)
        : null,
    };
  });
  return (
    <section>
      <div className="line">
        <h1>Progress</h1>
        <select
          aria-label="Filter habit"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">All habits</option>
          {s.habits.map((h) => (
            <option value={h.id} key={h.id}>
              {h.versions.at(-1)?.title}
            </option>
          ))}
        </select>
      </div>
      <div className="metrics">
        <div>
          <Flame /> Best streak
          <b>
            {view.record} {view.record === 1 ? "day" : "days"}
          </b>
        </div>
        <div>
          <Trophy /> Level {score.level}
          <b>{score.xp} XP</b>
        </div>
        <div>
          <Snowflake /> Freezes left<b>{score.bank} / 2</b>
        </div>
      </div>
      {!filter && <WeeklyReview key={monday} monday={monday} />}
      <div className="line">
        <h2>Weekly completion</h2>
        <select
          aria-label="Range"
          value={weeks}
          onChange={(e) => range(+e.target.value)}
        >
          {[4, 8, 12].map((n) => (
            <option value={n} key={n}>
              {n} weeks
            </option>
          ))}
        </select>
      </div>
      <p className="muted">
        All tiers · Target or higher in stripes · Current week through today
      </p>
      <ResponsiveContainer width="100%" height={215}>
        <BarChart data={data}>
          <defs>
            <pattern
              id="stripe"
              patternUnits="userSpaceOnUse"
              width="6"
              height="6"
            >
              <path d="M0 6L6 0" stroke="var(--ink)" strokeWidth="3" />
            </pattern>
          </defs>
          <XAxis dataKey="name" />
          <YAxis domain={[0, 100]} unit="%" />
          <Tooltip />
          <Bar
            isAnimationActive={false}
            dataKey="completion"
            fill="var(--accent)"
            unit="%"
            maxBarSize={60}
          />
          <Bar
            isAnimationActive={false}
            dataKey="target"
            fill="url(#stripe)"
            unit="%"
            maxBarSize={60}
          />
        </BarChart>
      </ResponsiveContainer>
      <details>
        <summary>Weekly values</summary>
        {data.map((p) => (
          <p key={p.name}>
            {p.name} ·{" "}
            {p.completion == null
              ? "No scheduled habits"
              : p.completion + "% completed · " + p.target + "% at target"}
          </p>
        ))}
      </details>
      <div className="line">
        <h2>Last 28 days</h2>
        <button className="outline" onClick={() => open(d)}>
          Edit history
        </button>
      </div>
      <p className="muted">Select a day to edit. ❄ marks a protected streak.</p>
      {dateOpen && (
        <History initial={dateOpen} filter={filter} close={() => open("")} />
      )}
      <div className="heat">
        {Array.from({ length: 28 }, (_, i) => {
          const date = shift(d, i - 27),
            v = view.days[date],
            frozen = filter
              ? score.protectedIds[date]?.includes(filter)
              : score.frozen.includes(date);
          const text =
            date +
            " · " +
            (v?.total ? v.done + "/" + v.total : "Rest") +
            (frozen ? " · freeze" : "");
          return (
            <button
              onClick={() => open(date)}
              key={date}
              title={text}
              aria-label={text}
              style={{
                background: v?.total
                  ? "color-mix(in srgb, var(--accent) " +
                    Math.round((100 * v.done) / v.total) +
                    "%,var(--paper))"
                  : "transparent",
                color:
                  v?.total && v.done / v.total > 0.6
                    ? "var(--paper)"
                    : undefined,
              }}
            >
              {frozen ? "❄" : Number(date.slice(-2))}
            </button>
          );
        })}
      </div>
      <h2>Current streaks</h2>
      {s.habits
        .filter((h) => !h.end && (!filter || filter === h.id))
        .map((h) => (
          <div className="row" key={h.id}>
            {h.versions.at(-1)?.title}
            <b>
              {score.streak[h.id] || 0}{" "}
              {score.streak[h.id] === 1 ? "day" : "days"}
            </b>
          </div>
        ))}
      <h2>Achievements</h2>
      {[
        "First check-in",
        "7 in a row · 50 bonus XP",
        "30 in a row · 150 bonus XP",
        "Level 5",
      ].map((item, i) => (
        <div className="row" key={i}>
          {item}
          <span>
            {[score.xp > 0, ...score.unlocked.slice(1)][i]
              ? "★ Earned"
              : "Locked"}
          </span>
        </div>
      ))}
      <button className="outline" onClick={() => go(4)}>
        Choose scenery →
      </button>
    </section>
  );
}
function Expenses({ initialMonth }: { initialMonth?: string }) {
  const [importing, setImporting] = useState(false);
  const { s, d, save } = useApp(),
    [m, month] = useState(initialMonth || d.slice(0, 7)),
    [query, search] = useState(""),
    [category, choose] = useState(""),
    [sort, order] = useState("Newest"),
    [editing, edit] = useState<{
      mode: string;
      item?: Cost;
      due?: string;
    } | null>(null),
    [err, error] = useState("");
  const f = finances(s, m),
    money = (x: number) =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: s.prefs.currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(x / 100);
  const graph = Array.from({ length: 6 }, (_, i) => {
    const key = monthStep(m, i - 5);
    return {
      name: label(key + "-01", { month: "short" }),
      spent: finances(s, key).spent / 100,
    };
  });
  const cats = new Map<string, number>();
  for (const item of f.items)
    cats.set(item.category, (cats.get(item.category) || 0) + item.amount);
  const filtered = f.items.filter(
    (c) =>
      (!category || category === c.category) &&
      (c.title + " " + c.category)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === "Oldest") filtered.reverse();
  if (sort === "Highest") filtered.sort((a, b) => b.amount - a.amount);
  if (sort === "Lowest") filtered.sort((a, b) => a.amount - b.amount);
  const previous = s.budgets[monthStep(m, -1)];
  const { mode, item, due } = editing || {};
  const budget = mode === "Monthly budget",
    bill = mode === "Monthly bill",
    pay = mode === "Confirm payment";
  async function submit(e: FormEvent<HTMLFormElement>) {
    const v = form(e),
      amount = Math.round(+v("amount") * 100);
    const action: Command = budget
      ? { type: "budget", month: m, amount }
      : pay
        ? { type: "pay", id: item!.id, due: due!, amount, date: v("date") }
        : {
            type: "cost",
            id: item?.id || uid(),
            bill,
            data: {
              title: v("title"),
              category: v("category"),
              amount,
              date: v("date"),
            },
          };
    if (await save(action)) {
      if (!budget) month(v("date").slice(0, 7));
      edit(null);
    } else
      error(
        "Check the amount and date. If another device changed this bill, refresh.",
      );
  }
  const past = alerts(
    { ...s, prefs: { ...s.prefs, alerts: true }, dismissed: [] },
    d,
    "00:00",
  ).filter((a) => a.key.includes(":") && a.key.split(":")[1].slice(0, 7) < m);
  return (
    <section>
      <div className="line">
        <h1>Expenses</h1>
        <button
          className="outline"
          onClick={() => edit({ mode: "Add expense" })}
        >
          <Plus />
          Add expense
        </button>
      </div>
      <div className="line">
        <div className="inline">
          <button
            aria-label="Previous month"
            onClick={() => month(monthStep(m, -1))}
          >
            <ArrowLeft />
          </button>
          {label(m + "-01", { month: "long", year: "numeric" })}
          <button
            aria-label="Next month"
            onClick={() => month(monthStep(m, 1))}
          >
            <ArrowRight />
          </button>
        </div>
        <button
          className="link"
          onClick={() => edit({ mode: "Monthly budget" })}
        >
          {f.budget ? "Edit budget" : "Set budget"}
        </button>
      </div>
      {m !== d.slice(0, 7) && (
        <button className="link" onClick={() => month(d.slice(0, 7))}>
          Back to this month
        </button>
      )}
      <div className="metrics">
        <div>
          Spent<b>{money(f.spent)}</b>
        </div>
        <div>
          Remaining budget<b>{f.budget ? money(f.remaining) : "—"}</b>
        </div>
        <div>
          After bills<b>{f.budget ? money(f.after) : "—"}</b>
        </div>
      </div>
      {!f.budget && !!previous && (
        <button
          className="link"
          onClick={() => save({ type: "budget", amount: previous, month: m })}
        >
          Use last month’s budget · {money(previous)}
        </button>
      )}
      {!!f.budget && (
        <div className="meter">
          <progress
            aria-label="Monthly spending against budget"
            value={Math.min(f.spent, f.budget)}
            max={f.budget}
          />
          {money(f.budget)} budget
        </div>
      )}
      {!!f.budget && (
        <p className="muted">
          {f.after < 0
            ? money(-f.after) + " over budget including unpaid bills"
            : Math.round((100 * (f.spent + f.pending)) / f.budget) +
              "% of budget used or reserved"}
          {m === d.slice(0, 7) && f.after > 0
            ? " · " +
              money(
                Math.floor(
                  f.after /
                    (Number(shift(monthStep(m, 1) + "-01", -1).slice(8)) -
                      Number(d.slice(8)) +
                      1),
                ),
              ) +
              " per day left this month"
            : ""}
        </p>
      )}
      <div className="grid charts">
        <div>
          <h2>By category</h2>
          {!cats.size && "No spending recorded."}
          {Array.from(cats)
            .sort((a, b) => b[1] - a[1])
            .map(([k, n]) => (
              <div key={k}>
                <div className="line">
                  {k}
                  <span>{money(n)}</span>
                </div>
                <progress
                  aria-label={k + " spending"}
                  max={f.spent}
                  value={n}
                />
              </div>
            ))}
        </div>
        <div>
          <h2>Monthly spending</h2>
          <ResponsiveContainer width="100%" height={165}>
            <LineChart data={graph} margin={{ top: 10, right: 15, left: 12 }}>
              <XAxis dataKey="name" />
              <Tooltip formatter={(n) => money(Math.round(Number(n) * 100))} />
              <Line
                isAnimationActive={false}
                dataKey="spent"
                stroke="var(--accent)"
                strokeWidth={3}
              />
            </LineChart>
          </ResponsiveContainer>
          <details>
            <summary>Monthly totals</summary>
            {graph.map((p) => (
              <div key={p.name} className="line">
                <span>{p.name}</span>
                <span>{money(Math.round(p.spent * 100))}</span>
              </div>
            ))}
          </details>
        </div>
      </div>
      <div className="line">
        <h2>Bills · {money(f.pending)} unpaid</h2>
        <button
          className="outline"
          onClick={() => edit({ mode: "Monthly bill" })}
        >
          + Bill
        </button>
      </div>
      {!!past.length && (
        <button
          className="link"
          onClick={() => month(past[0].key.split(":")[1].slice(0, 7))}
        >
          View earlier unpaid bills ({past.length})
        </button>
      )}
      {f.bills.map((b) => (
        <div className="row" key={b.id}>
          <span>
            {b.title}
            <small>
              {b.due < d && !b.paid ? "Overdue" : "Due"} · {b.due}
            </small>
          </span>
          <span>
            {money(s.costs.find((c) => c.link === b.link)?.amount ?? b.amount)}
          </span>
          {b.paid ? (
            "Paid"
          ) : (
            <button
              className="outline"
              onClick={() =>
                edit({ mode: "Confirm payment", item: b, due: b.due })
              }
            >
              Mark paid
            </button>
          )}
          {!b.end && (
            <button
              title="Stop recurrence"
              onClick={() => {
                if (confirm("Stop this bill from today?"))
                  save({ type: "remove", id: b.id });
              }}
            >
              <X />
            </button>
          )}
        </div>
      ))}
      <div className="line">
        <h2>Transactions</h2>
        <button className="outline" onClick={() => setImporting(true)}>
          Import CSV
        </button>
      </div>
      {importing && (
        <ExpenseImport
          money={money}
          finish={(target) => {
            if (target) {
              month(target);
              search("");
              choose("");
              order("Newest");
            }
            setImporting(false);
          }}
        />
      )}
      <input
        type="search"
        aria-label="Search transactions"
        placeholder="Search by name or category"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="choices filters">
        <select
          aria-label="Category filter"
          value={category}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All categories</option>
          {Array.from(new Set(s.costs.map((c) => c.category)))
            .sort()
            .map((c) => (
              <option key={c}>{c}</option>
            ))}
        </select>
        <select
          aria-label="Sort transactions"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Newest", "Oldest", "Highest", "Lowest"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button
          className="outline"
          disabled={!filtered.length}
          onClick={() =>
            download(
              "expenses-" + m + ".csv",
              transactionsCSV(filtered, s.prefs.currency),
              "text/csv;charset=utf-8",
            )
          }
        >
          Export CSV
        </button>
      </div>
      <div className="line">
        <span role="status">
          {filtered.length
            ? filtered.length +
              " shown · " +
              money(filtered.reduce((a, c) => a + c.amount, 0))
            : "No matching transactions"}
        </span>
        {(category || query) && (
          <button
            className="link"
            onClick={() => {
              choose("");
              search("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      {filtered.map((c) => (
        <div className="row" key={c.id}>
          <span>
            {c.title}
            <small>
              {c.category} · {label(c.date)}
              {c.link ? " · Bill" : ""}
            </small>
          </span>
          {money(c.amount)}
          <button
            title="Edit expense"
            onClick={() => edit({ mode: "Edit expense", item: c })}
          >
            <Pencil />
          </button>
          <button
            title="Delete expense"
            onClick={() => {
              if (confirm("Delete expense? A linked bill will become unpaid."))
                save({ type: "remove", id: c.id });
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {editing && (
        <Modal
          title={mode!}
          close={() => {
            edit(null);
            error("");
          }}
        >
          <form onSubmit={submit}>
            {pay && (
              <p>
                {item?.title} · due {due}
              </p>
            )}
            {!budget && !pay && (
              <>
                <label>
                  Name
                  <input name="title" required defaultValue={item?.title} />
                </label>
                <label>
                  Category
                  <input
                    name="category"
                    required
                    defaultValue={item?.category || "Other"}
                    list="categories"
                  />
                </label>
                <datalist id="categories">
                  {[
                    "Food",
                    "Travel",
                    "Utilities",
                    "Shopping",
                    "Learning",
                    "Other",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
              </>
            )}
            <label>
              Amount ({s.prefs.currency})
              <input
                required
                type="number"
                step=".01"
                min=".01"
                name="amount"
                defaultValue={
                  budget
                    ? f.budget
                      ? f.budget / 100
                      : ""
                    : item
                      ? item.amount / 100
                      : ""
                }
              />
            </label>
            {!budget && (
              <label>
                {bill ? "First due date" : pay ? "Date paid" : "Date"}
                <input
                  name="date"
                  type="date"
                  required
                  max={bill ? undefined : d}
                  defaultValue={
                    pay
                      ? d
                      : item?.date || (m === d.slice(0, 7) ? d : m + "-01")
                  }
                />
              </label>
            )}
            {err && <p>{err}</p>}
            <button className="primary">
              {pay ? "Confirm payment" : "Save"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export { Expenses, Progress };
