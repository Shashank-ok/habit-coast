import type { Command, State } from "./engine";
type Session = { uid: string; email: string; token: string };
export function localClient() {
  const key = "habit-local-session",
    listeners = new Set<(u: Session | null) => void>();
  const auth = {
    currentUser: JSON.parse(
      sessionStorage.getItem(key) || "null",
    ) as Session | null,
    onAuthStateChanged(fn: (u: Session | null) => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
  function clear() {
    sessionStorage.removeItem(key);
    auth.currentUser = null;
    listeners.forEach((fn) => fn(null));
  }
  async function api<T>(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<T> {
    const session = auth.currentUser;
    const res = await fetch("/api/" + path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + session?.token,
      },
      body: JSON.stringify(body),
    });
    if (res.status === 204) return undefined as T;
    const value = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (
        res.status === 401 &&
        path !== "login" &&
        session === auth.currentUser
      )
        clear();
      throw Error(
        value.error ||
          (res.status === 429
            ? "Too many attempts. Wait a minute."
            : "Please try again."),
      );
    }
    return value;
  }
  return {
    local: true,
    auth,
    load: () => api<State>("state", "GET"),
    save: (rev: number, command: Command) =>
      api<State>("state", "POST", { rev, command }),
    async login(
      kind: string,
      email: string,
      password: string,
    ): Promise<string | undefined> {
      const user = await api<Session>("login", "POST", {
        kind,
        email,
        password,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      sessionStorage.setItem(key, JSON.stringify(user));
      auth.currentUser = user;
      return undefined;
    },
    link: async () => {
      throw Error("Google linking requires Firebase.");
    },
    async logout() {
      try {
        await api("logout", "POST");
      } finally {
        clear();
      }
    },
    async remove() {
      await api("state", "DELETE");
      clear();
    },
  };
}
