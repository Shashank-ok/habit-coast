import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  linkWithPopup,
  deleteUser,
  signOut,
} from "firebase/auth";
import type { Command, State } from "./engine";
export async function connect(config: object) {
  const auth = getAuth(initializeApp(config));
  await auth.authStateReady();
  async function request(method: string, body?: object): Promise<State> {
    const user = auth.currentUser;
    if (!user) throw Error("Sign in again.");
    const token = await user.getIdToken();
    if (auth.currentUser !== user)
      throw Error("Account changed. Refresh and try again.");
    const res = await fetch(
      "/api/state?zone=" +
        encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone),
      {
        method,
        cache: "no-store",
        redirect: "error",
        headers: {
          authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (res.status === 204) return undefined as unknown as State;
    if (auth.currentUser !== user)
      throw Error("Account changed. Refresh and try again.");
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Please try again.");
    return data;
  }
  return {
    local: false,
    auth,
    load: () => request("GET"),
    save: (rev: number, command: Command) => request("POST", { rev, command }),
    async login(kind: string, email: string, password: string) {
      if (kind === "Google")
        await signInWithPopup(auth, new GoogleAuthProvider());
      else if (kind === "Reset") {
        await sendPasswordResetEmail(auth, email);
        return "Check your email for a reset link.";
      } else {
        const { user } = await (
          kind === "Register"
            ? createUserWithEmailAndPassword
            : signInWithEmailAndPassword
        )(auth, email, password);
        if (!user.emailVerified) {
          try {
            await sendEmailVerification(user);
          } finally {
            if (auth.currentUser === user) await signOut(auth);
          }
          return "Verify your email, then sign in.";
        }
      }
    },
    link: () => linkWithPopup(auth.currentUser!, new GoogleAuthProvider()),
    logout: () => signOut(auth),
    async remove() {
      const user = auth.currentUser;
      if (!user) throw Error("Sign in again.");
      await request("DELETE");
      await deleteUser(user);
    },
  };
}
export type Cloud =
  | Awaited<ReturnType<typeof connect>>
  | ReturnType<typeof import("./local").localClient>;
