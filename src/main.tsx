import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  Globe,
  Menu,
  Moon,
  Pencil,
  Sparkle,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Cloud } from "./cloud";
import { local, stats, update, type Command, type State } from "./engine";

import "@fontsource/jersey-10/latin.css";
import "@fontsource/vt323/latin.css";
import {
  alerts,
  ctx,
  form,
  icons,
  Modal,
  readDemo,
  store,
  tabs,
  useApp,
  type Dialog,
} from "./shared";

import "./style.css";

import { lazy, Suspense } from "react";
import { Coach } from "./Coach";
import { HabitForm, Today } from "./Habits";
import { Preferences } from "./Settings";
const Progress = lazy(() =>
  import("./Reports").then((m) => ({ default: m.Progress })),
);
const Expenses = lazy(() =>
  import("./Reports").then((m) => ({ default: m.Expenses })),
);
function App() {
  const [s, set] = useState(readDemo),
    [clock, tick] = useState(new Date()),
    [cloud, connect] = useState<Cloud>(),
    [online, setOnline] = useState(false),
    [message, notify] = useState(""),
    [modal, show] = useState<Dialog | null>(null);
  const [ready, loaded] = useState(false);
  const [dueMonth, viewMonth] = useState("");
  const [owner, identify] = useState("");
  const [page, jump] = useState(() =>
    Math.max(
      0,
      tabs.findIndex(
        (t) => t.replace(" ", "").toLowerCase() === location.hash.slice(1),
      ),
    ),
  );
  const [small, collapse] = useState(
      () => localStorage.getItem("sidebar") === "collapsed",
    ),
    [drawer, open] = useState(false);
  const busy = useRef(false),
    version = useRef(0);
  const { date: d, time } = local(s.prefs.zone, clock);
  const score = stats(s, d),
    inbox = alerts(s, d, time);
  function go(i: number, month = "") {
    viewMonth(month);
    location.hash = tabs[i].replace(" ", "").toLowerCase();
    jump(i);
    open(false);
    show(null);
    window.scrollTo(0, 0);
  }
  async function loadCloud(c: Cloud, keepPage = false) {
    const who = c.auth.currentUser?.uid;
    const data = await c.load();
    if (!who || c.auth.currentUser?.uid !== who) return;
    identify(who);
    version.current++;
    set(data);
    setOnline(true);
    show(null);
    if (!keepPage) go(0);
  }
  useEffect(() => {
    fetch("/api/config", { signal: AbortSignal.timeout(12000) })
      .then((r) => r.json())
      .then(async (config) => {
        if (!config) return;
        const c = config.local
          ? (await import("./local")).localClient()
          : await (await import("./cloud")).connect(config);
        connect(c);
        if (c.auth.currentUser) await loadCloud(c, true);
      })
      .catch(() => notify("Account unavailable. Showing local demo."))
      .finally(() => loaded(true));
    const hash = () => {
      if (location.hash !== "#expenses") viewMonth("");
      jump(
        Math.max(
          0,
          tabs.findIndex(
            (t) => t.replace(" ", "").toLowerCase() === location.hash.slice(1),
          ),
        ),
      );
      show(null);
      open(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(false);
    };
    window.addEventListener("keydown", esc);
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("keydown", esc);
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  useEffect(() => {
    if (!online || !cloud) return;
    return cloud.auth.onAuthStateChanged((user: { uid: string } | null) => {
      if (user?.uid !== owner) {
        version.current++;
        setOnline(false);
        set(readDemo());
        go(0);
      }
    });
  }, [cloud, owner, online]);
  useEffect(() => {
    document.title = tabs[page] + " · habit";
    document.documentElement.dataset.theme = s.prefs.dark ? "dark" : "light";
  }, [page, s.prefs.dark]);
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => notify(""), 4600);
      return () => clearTimeout(timer);
    }
  }, [message]);
  useEffect(() => {
    const refresh = async () => {
      tick(new Date());
      if (document.hidden || modal || busy.current) return;
      const v = version.current;
      try {
        const next = online ? await cloud!.load() : readDemo();
        if (online && cloud?.auth.currentUser?.uid !== owner) return;
        if (v === version.current && !busy.current)
          set((old) => (next.rev !== old.rev ? next : old));
      } catch {
        notify("Sync paused. Reconnect to refresh.");
      }
    };
    const interval = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [online, modal, cloud]);
  useEffect(() => {
    const p = s.prefs;
    if (
      !ready ||
      !p.push ||
      !inbox.length ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    )
      return;
    if (
      p.quietStart < p.quietEnd
        ? time >= p.quietStart && time < p.quietEnd
        : p.quietStart !== p.quietEnd &&
          (time >= p.quietStart || time < p.quietEnd)
    )
      return;
    const key =
      "notice-" + (online ? cloud?.auth.currentUser?.uid : "demo") + d;
    const keys = inbox.map((i) => i.key).join("|");
    if (localStorage.getItem(key) !== keys)
      try {
        new Notification("habit · You have reminders", {
          tag: "habit-reminders",
        });
        localStorage.setItem(key, keys);
      } catch {}
  }, [s, clock, ready]);
  async function save(command: Command) {
    if (busy.current) return false;
    busy.current = true;
    try {
      let next: State;
      if (online) {
        if (cloud?.auth.currentUser?.uid !== owner)
          throw Error("Account changed. Please refresh.");
        next = await cloud.save(s.rev, command);
        if (cloud.auth.currentUser?.uid !== owner) return false;
      } else {
        if (readDemo().rev !== s.rev)
          throw Error(
            "Another tab made a change. Close this window and refresh.",
          );
        next = update(s, command);
        localStorage.setItem(store, JSON.stringify(next));
      }
      version.current++;
      set(next);
      if (command.type === "log") {
        const diff = stats(next, d).xp - score.xp;
        notify(
          diff > 0 ? "Check-in saved · +" + diff + " XP" : "Check-in updated",
        );
      }
      return true;
    } catch (e) {
      const msg = (e as Error).message;
      notify(
        msg.startsWith("[") ? "Please check all fields and goal order." : msg,
      );
      return false;
    } finally {
      busy.current = false;
    }
  }
  if (!ready) return <section aria-busy="true">Opening habit…</section>;
  const login = () => show({ kind: "login" });
  const toast = message && (
    <div className="toast" role="status">
      {message}
    </div>
  );
  return (
    <ctx.Provider value={{ s, d, save, show, score, go, notify }}>
      <header>
        <button
          className="mobile"
          onClick={() => open(!drawer)}
          aria-label="Menu"
        >
          <Menu />
        </button>
        <div className="mark">
          <Globe />
          <Sparkle />
        </div>
        <a href="#today" className="logo" onClick={() => go(0)}>
          habit
        </a>
        <div className="tools">
          {cloud && !online && (
            <button className="signIn" aria-label="Sign in" onClick={login}>
              <UserRound />
            </button>
          )}
          <button
            aria-label="Switch theme"
            onClick={() =>
              save({ type: "settings", data: { dark: !s.prefs.dark } })
            }
          >
            {s.prefs.dark ? <Sun /> : <Moon />}
          </button>
          <button
            aria-label="Reminders"
            className={inbox.length ? "dot" : ""}
            onClick={() => show({ kind: "alerts" })}
          >
            <Bell />
          </button>
        </div>
      </header>
      <div
        className={
          "shell " + (small ? "small " : "") + (drawer ? "drawer" : "")
        }
      >
        {drawer && (
          <button
            className="scrim"
            onClick={() => open(false)}
            aria-label="Close menu"
          />
        )}
        <aside>
          <button
            className="collapse"
            aria-label={small ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              collapse(!small);
              localStorage.setItem("sidebar", small ? "expanded" : "collapsed");
            }}
          >
            {small ? <ChevronsRight /> : <ChevronsLeft />}
          </button>
          <nav>
            {tabs.map((t, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={t}
                  title={t}
                  aria-current={i === page ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  <span>{t}</span>
                </button>
              );
            })}
          </nav>
          <button
            className="profile"
            onClick={online ? () => go(4) : login}
            title={online ? "Your account" : "Sign in"}
          >
            <UserRound />
            <span>
              {online ? cloud?.auth.currentUser?.email : "Local demo"}
              <small>
                {online
                  ? "Account settings"
                  : cloud
                    ? "Sign in →"
                    : "On this browser"}
              </small>
            </span>
          </button>
        </aside>
        <Suspense fallback={<section>Loading…</section>}>
          <main key={online ? "account" : "demo"}>
            {
              [
                <Today />,
                <Progress />,
                <Expenses key={dueMonth} initialMonth={dueMonth} />,
                <Coach />,
                <Preferences cloud={cloud} online={online} />,
              ][page]
            }
          </main>
        </Suspense>
      </div>
      {modal?.kind === "habit" && <HabitForm dialog={modal} />}
      {modal?.kind === "manage" && (
        <Modal title="Your habits" close={() => show(null)}>
          {s.habits
            .filter((h) => !h.end)
            .map((h) => (
              <button
                className="row"
                key={h.id}
                onClick={() =>
                  show({ kind: "habit", id: h.id, initial: h.versions.at(-1) })
                }
              >
                {h.versions.at(-1)?.title}
                <Pencil />
              </button>
            ))}
          {!s.habits.length && <p>No habits yet.</p>}
          <button className="outline" onClick={() => show({ kind: "habit" })}>
            Add habit
          </button>
          {s.habits.some((h) => h.end) && (
            <details>
              <summary>Archived habits</summary>
              <p>
                Start a new streak with the same routine. Your old history stays
                in Progress.
              </p>
              {s.habits
                .filter((h) => h.end)
                .map((h) => (
                  <button
                    key={h.id}
                    className="row"
                    onClick={() =>
                      show({ kind: "habit", initial: h.versions.at(-1) })
                    }
                  >
                    <span>{h.versions.at(-1)?.title}</span> Restart
                  </button>
                ))}
            </details>
          )}
        </Modal>
      )}
      {modal?.kind === "alerts" && (
        <Modal title="Reminders" close={() => show(null)}>
          {!inbox.length && <p>You're all caught up.</p>}
          {inbox.map((a) => (
            <div className="row" key={a.key}>
              <button
                onClick={() =>
                  a.key.includes(":")
                    ? go(2, a.key.split(":")[1].slice(0, 7))
                    : go(0)
                }
              >
                {a.text}
              </button>
              <button
                aria-label="Dismiss"
                onClick={() => save({ type: "dismiss", key: a.key })}
              >
                <X />
              </button>
            </div>
          ))}
          <button className="outline" onClick={() => go(4)}>
            Notification settings
          </button>
        </Modal>
      )}
      {modal?.kind === "login" && <Login cloud={cloud} load={loadCloud} />}
      {toast}
    </ctx.Provider>
  );
}
function Login({
  cloud,
  load,
}: {
  cloud?: Cloud;
  load: (c: Cloud) => Promise<void>;
}) {
  const { show } = useApp(),
    [mode, change] = useState("Sign in"),
    [status, msg] = useState("");
  async function submit(kind: string, email = "", password = "") {
    if (status === "Connecting…") return;
    try {
      msg("Connecting…");
      const info = await cloud!.login(kind, email, password);
      if (info) msg(info);
      else await load(cloud!);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/popup-closed-by-user") msg("");
      else if (code === "auth/popup-blocked")
        msg("Allow pop-ups to sign in with Google.");
      else if (code === "auth/too-many-requests")
        msg("Please wait a few minutes before trying again.");
      else if (code === "auth/network-request-failed")
        msg("Check your connection and try again.");
      else if (cloud?.local) msg((e as Error).message);
      else msg("Could not complete sign-in. Check your details and try again.");
    }
  }
  return (
    <Modal title={cloud ? mode : "Local demo"} close={() => show(null)}>
      {cloud ? (
        <>
          {cloud.local ? (
            <p>
              Local MongoDB account · Saved on this computer. Use a test
              password of at least 10 characters.
            </p>
          ) : (
            <button className="outline" onClick={() => submit("Google")}>
              Continue with Google
            </button>
          )}
          <form
            onSubmit={(e) => {
              const v = form(e);
              submit(
                mode,
                v("email"),
                String(new FormData(e.currentTarget).get("pass") || ""),
              );
            }}
          >
            <label>
              Email
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
              />
            </label>
            {mode !== "Reset" && (
              <label>
                Password
                <input
                  name="pass"
                  type="password"
                  autoComplete={
                    mode === "Register" ? "new-password" : "current-password"
                  }
                  required
                  minLength={cloud.local ? 10 : 6}
                  maxLength={cloud.local ? 128 : undefined}
                />
              </label>
            )}
            <button className="primary" disabled={status === "Connecting…"}>
              {mode}
            </button>
          </form>
          <div className="line">
            {["Sign in", "Register", "Reset"]
              .filter((i) => i !== mode && !(cloud.local && i === "Reset"))
              .map((i) => (
                <button key={i} onClick={() => change(i)}>
                  {i === "Reset" ? "Forgot password?" : i}
                </button>
              ))}
          </div>
          <p role="status">{status}</p>
        </>
      ) : (
        <p>
          This demo saves changes in this browser. Cloud sign-in needs MongoDB
          and Firebase configuration. Use sample data on a shared device.
        </p>
      )}
    </Modal>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
