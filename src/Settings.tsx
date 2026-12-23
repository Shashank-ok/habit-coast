import { Download, LogOut, Trash2 } from "lucide-react";
import { useState, useRef } from "react";
import type { Cloud } from "./cloud";
import { backup } from "./download";
import {
  currencies,
  fresh,
  sample,
  scenes,
  validateBackup,
  type State,
} from "./engine";

import { Modal, store, uid, useApp, zone } from "./shared";
function Preferences({ cloud, online }: { cloud?: Cloud; online: boolean }) {
  const { s, score, show, save, notify } = useApp(),
    p = s.prefs;
  const change = (data: Partial<typeof p>) => save({ type: "settings", data });
  const file = useRef<HTMLInputElement>(null);
  const [pending, preview] = useState<{ data: State; rev: number } | null>(
    null,
  );
  const [newNote, write] = useState("");
  const zones = Array.from(
    new Set([p.zone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
  );
  async function exit(remove = false) {
    try {
      if (remove) {
        if (!confirm("Permanently delete all account data?")) return;
        await cloud!.remove();
      } else await cloud!.logout();
      location.href = "/";
      location.reload();
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <section>
      <h1>Settings</h1>
      <div className="row">
        <span>
          {online ? cloud?.auth.currentUser?.email : "Local demo"}
          <small>
            {online
              ? cloud?.local
                ? "Local MongoDB account"
                : "Synced account"
              : "Stored only in this browser"}
          </small>
        </span>
        {online ? (
          <button className="outline" onClick={() => exit()}>
            <LogOut />
            Sign out
          </button>
        ) : (
          <button className="outline" onClick={() => show({ kind: "login" })}>
            {cloud ? "Sign in" : "About demo"}
          </button>
        )}
      </div>
      {online && !cloud?.local && (
        <button
          onClick={() =>
            cloud!
              .link()
              .then(() => notify("Google linked"))
              .catch((e) => notify(e.message))
          }
        >
          Link Google account
        </button>
      )}
      <button className="outline" onClick={() => show({ kind: "manage" })}>
        Manage habits
      </button>
      <h2>Appearance</h2>
      <label className="row">
        Dark mode
        <input
          type="checkbox"
          checked={p.dark}
          onChange={() => change({ dark: !p.dark })}
        />
      </label>
      <label>
        Landscape
        <select
          value={p.scene}
          onChange={(e) => change({ scene: e.target.value as typeof p.scene })}
        >
          {scenes.map((v, i) => (
            <option key={v} value={v} disabled={!score.unlocked[i]}>
              {v}
              {score.unlocked[i]
                ? ""
                : " · " + ["", "7 day streak", "30 day streak", "Level 5"][i]}
            </option>
          ))}
        </select>
      </label>
      <div className="grid">
        <label>
          Time zone
          <select
            value={p.zone}
            onChange={(e) => change({ zone: e.target.value })}
          >
            {zones.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Currency
          <select
            value={p.currency}
            onChange={(e) =>
              change({ currency: e.target.value as typeof p.currency })
            }
          >
            {currencies.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <h2>Reminders</h2>
      <label className="row">
        In-app reminders
        <input
          type="checkbox"
          checked={p.alerts}
          onChange={() => change({ alerts: !p.alerts })}
        />
      </label>
      <label className="row">
        Browser alerts while open
        <input
          type="checkbox"
          checked={p.push}
          disabled={!p.alerts}
          onChange={async () => {
            if (
              !p.push &&
              (!("Notification" in window) ||
                (await Notification.requestPermission()) !== "granted")
            )
              notify(
                "Browser alerts unavailable. In-app reminders still work.",
              );
            else change({ push: !p.push });
          }}
        />
      </label>
      <div className="grid">
        {(["quietStart", "quietEnd"] as const).map((k, i) => (
          <label key={k}>
            Quiet hours {i ? "end" : "start"}
            <input
              type="time"
              value={p[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <h2>Coach memory</h2>
      <label className="row">
        Use saved notes
        <input
          type="checkbox"
          checked={p.memory}
          onChange={() => change({ memory: !p.memory })}
        />
      </label>
      <p className="muted">
        The guide recalls notes that mention a habit by name.
      </p>
      {Object.entries(s.notes).map(([id, text]) => (
        <div className="row" key={id + text}>
          <input
            aria-label="Edit memory"
            maxLength={100}
            disabled={!p.memory}
            defaultValue={text}
            onBlur={(e) => {
              if (e.target.value !== text)
                save({ type: "memory", id, text: e.target.value });
            }}
          />
          <button
            aria-label="Forget"
            onClick={() => save({ type: "memory", id, text: "" })}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {p.memory && (
        <form
          className="inline"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save({ type: "memory", id: uid(), text: newNote }))
              write("");
          }}
        >
          <input
            aria-label="New memory"
            placeholder="Add a preference"
            required
            maxLength={100}
            value={newNote}
            onChange={(e) => write(e.target.value)}
          />
          <button className="outline">Save</button>
        </form>
      )}
      <button
        onClick={() => {
          if (confirm("Clear saved memories?")) save({ type: "clearMemory" });
        }}
      >
        Clear all memories
      </button>
      <h2>Your data</h2>
      <div className="choices">
        <button className="outline" onClick={() => backup(s)}>
          <Download />
          Export JSON
        </button>
        <button className="outline" onClick={() => file.current?.click()}>
          Import JSON
        </button>
        <input
          type="file"
          hidden
          aria-label="Import backup"
          ref={file}
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 12000000)
              return notify("File too large. Choose a habit backup.");
            try {
              const data = validateBackup(JSON.parse(await f.text()));
              preview({ data, rev: s.rev });
            } catch {
              notify("Invalid habit backup. Nothing changed.");
            }
          }}
        />
        {pending && (
          <Modal title="Restore backup" close={() => preview(null)}>
            <p>
              Replace{" "}
              {online ? cloud?.auth.currentUser?.email : "this browser’s demo"}{" "}
              with {pending.data.habits.length} habits,{" "}
              {pending.data.costs.length} expenses, {pending.data.bills.length}{" "}
              bills and {Object.keys(pending.data.notes).length} coach notes?
            </p>
            <p>
              {pending.data.prefs.currency} · {pending.data.prefs.zone}. This
              replaces all history, budgets and preferences. Browser alerts will
              be off.
            </p>
            <div className="choices">
              <button className="outline" onClick={() => preview(null)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={async () => {
                  preview(null);
                  if (pending.rev !== s.rev)
                    return notify("Data changed. Review it and retry.");
                  backup(s);
                  if (await save({ type: "restore", data: pending.data }))
                    notify("Backup restored.");
                }}
              >
                Export current & replace
              </button>
            </div>
          </Modal>
        )}
        {online ? (
          <button onClick={() => exit(true)}>Delete account</button>
        ) : (
          ["Start empty", "Reset sample data"].map((t, i) => (
            <button
              className="outline"
              key={t}
              onClick={() => {
                if (confirm("Replace local demo data?")) {
                  localStorage.setItem(
                    store,
                    JSON.stringify(i ? sample(zone) : fresh(zone)),
                  );
                  location.reload();
                }
              }}
            >
              {t}
            </button>
          ))
        )}
      </div>
    </section>
  );
}

export { Preferences };
