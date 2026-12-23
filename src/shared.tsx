import {
  Bot,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Coins,
  Settings,
  X,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  billsFor,
  monthStep,
  sample,
  scheduled,
  stats,
  tier,
  type Command,
  type Plan,
  type State,
} from "./engine";

const uid = () => crypto.randomUUID();
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const tabs = ["Today", "Progress", "Expenses", "AI Coach", "Settings"];
const icons = [CalendarDays, ChartNoAxesColumnIncreasing, Coins, Bot, Settings];
const store = "habit-demo-v1";
function readDemo(): State {
  const raw = localStorage.getItem(store);
  if (raw) return JSON.parse(raw);
  const initial = sample(zone);
  localStorage.setItem(store, JSON.stringify(initial));
  return initial;
}
function label(
  d: string,
  opt: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) {
  return new Date(d).toLocaleDateString("en-US", { ...opt, timeZone: "UTC" });
}
function form(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const data = new FormData(e.currentTarget);
  return (key: string) => String(data.get(key) ?? "").trim();
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <div className="line">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
type Dialog =
  | { kind: "habit"; id?: string; initial?: Plan; proposal?: boolean }
  | { kind: "alerts" | "login" | "manage" };
type Ctx = {
  s: State;
  d: string;
  save: (a: Command) => Promise<boolean>;
  show: (v: Dialog | null) => void;
  score: ReturnType<typeof stats>;
  go: (i: number) => void;
  notify: (msg: string) => void;
};
const ctx = createContext<Ctx>(null!);
const useApp = () => useContext(ctx);
function alerts(s: State, d: string, time: string) {
  if (!s.prefs.alerts) return [];
  const a = scheduled(s, d)
    .filter(
      (h) => h.remind && h.remind <= time && !tier(h, s.logs[d]?.[h.id] || 0),
    )
    .map((h) => ({ key: d + h.id, text: h.title + " · " + h.remind }));
  const months = new Set<string>();
  for (const b of s.bills) {
    let m = b.date.slice(0, 7);
    while (m <= d.slice(0, 7) && (!b.end || m <= b.end.slice(0, 7))) {
      months.add(m);
      m = monthStep(m, 1);
    }
  }
  const paidLinks = new Set(s.costs.map((c) => c.link));
  for (const m of months)
    for (const b of billsFor(s, m, paidLinks))
      if (!b.paid && b.due <= d)
        a.push({ key: b.link, text: b.title + " · due " + b.due });
  return a.filter((x) => !s.dismissed.includes(x.key));
}

export {
  alerts,
  ctx,
  form,
  icons,
  label,
  Modal,
  readDemo,
  store,
  tabs,
  uid,
  useApp,
  zone,
  type Dialog,
};
