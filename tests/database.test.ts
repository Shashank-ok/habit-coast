import { it, expect } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { Account, save } from "../storage.ts";
import { fresh, update } from "../src/engine.ts";
it.skipIf(!process.env.RUN_MONGO)(
  "isolates owners and accepts only one write for the same revision",
  async () => {
    const db = await MongoMemoryServer.create({
      binary: { version: "8.0.40" },
    });
    try {
      await mongoose.connect(db.getUri());
      const s = fresh();
      await Account.create([
        { _id: "a", state: s },
        { _id: "b", state: s },
      ]);
      const next = update(s, {
        type: "budget",
        month: "2026-01",
        amount: 20000,
      });
      const results = await Promise.all([save("a", next), save("a", next)]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect((await Account.findById("b").lean())!.state.rev).toBe(0);
      expect((await Account.findById("a").lean())!.state.budgets).toEqual(
        next.budgets,
      );
    } finally {
      await mongoose.disconnect();
      await db.stop();
    }
  },
  240000,
);

import { vi } from "vitest";
import { once } from "node:events";
vi.mock("firebase-admin/app", () => ({ initializeApp: () => {} }));
vi.mock("firebase-admin/auth", () => ({
  getAuth: () => ({
    verifyIdToken: async (token: string) => {
      if (!["first", "second", "pending", "old", "missing"].includes(token))
        throw Error("bad test token");
      return {
        uid: token,
        email_verified: token !== "pending",
        auth_time:
          token === "missing"
            ? undefined
            : Math.floor(Date.now() / 1000) - (token === "old" ? 600 : 1),
      };
    },
  }),
}));
it.skipIf(!process.env.RUN_MONGO)(
  "tests Express auth boundary and concurrent API changes against MongoDB with stub identities",
  async () => {
    const db = await MongoMemoryServer.create({
      binary: { version: "8.0.40" },
    });
    try {
      vi.stubEnv("MONGODB_URI", db.getUri());
      for (const name of ["PROJECT_ID", "AUTH_DOMAIN", "API_KEY", "APP_ID"])
        vi.stubEnv("FIREBASE_" + name, "stub");
      const { app } = await import("../server.ts");
      const listener = app.listen(0, "127.0.0.1");
      try {
        await once(listener, "listening");
        const port = (listener.address() as { port: number }).port;
        const health = await fetch("http://127.0.0.1:" + port + "/healthz");
        expect(health.status).toBe(200);
        expect(await health.json()).toEqual({ mode: "cloud", ready: true });
        const origin = "http://127.0.0.1:" + port;
        const config = await fetch(origin + "/api/config");
        expect(Object.keys(await config.json()).sort()).toEqual([
          "apiKey",
          "appId",
          "authDomain",
          "projectId",
        ]);
        expect(config.headers.get("cache-control")).toBe("no-store");
        expect(config.headers.get("x-frame-options")).toBe("DENY");
        expect(config.headers.has("x-powered-by")).toBe(false);
        const state = origin + "/api/state";
        expect(
          (await fetch(state, { headers: { authorization: "first" } })).status,
        ).toBe(401);
        for (const uid of ["missing", "old"]) {
          expect(
            (
              await fetch(state, {
                method: "DELETE",
                headers: { authorization: "Bearer " + uid },
              })
            ).status,
          ).toBe(401);
        }
        const api = (user: string, body?: unknown) =>
          fetch("http://127.0.0.1:" + port + "/api/state", {
            method: body ? "POST" : "GET",
            headers: {
              Authorization: "Bearer " + user,
              "content-type": "application/json",
            },
            body: body ? JSON.stringify(body) : undefined,
          });
        expect((await api("bad")).status).toBe(401);
        expect((await api("pending")).status).toBe(403);
        expect(await Account.countDocuments()).toBe(0);
        expect(await (await api("first")).json()).toEqual(fresh());
        const invalid = await api("first", {
          rev: 0,
          command: { type: "unknown" },
        });
        expect(invalid.status).toBe(400);
        const internal = vi
          .spyOn(Account, "findById")
          .mockImplementationOnce(() => {
            throw Error("private driver message");
          });
        const failed = await api("first", {
          rev: 0,
          command: { type: "clearMemory" },
        });
        internal.mockRestore();
        expect(failed.status).toBe(500);
        expect(await failed.text()).not.toContain("private driver message");
        const body = {
          rev: 0,
          command: { type: "budget", month: "2026-01", amount: 20000 },
        };
        const results = await Promise.all([
          api("first", body),
          api("first", body),
        ]);
        expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
        expect((await (await api("first")).json()).budgets).toEqual({
          "2026-01": 20000,
        });
        expect(await (await api("second")).json()).toEqual(fresh());
        expect(
          (
            await fetch(state, {
              method: "DELETE",
              headers: { authorization: "Bearer first" },
            })
          ).status,
        ).toBe(204);
        expect(await Account.exists({ _id: "first" })).toBeNull();
        expect(await Account.exists({ _id: "second" })).toBeTruthy();
      } finally {
        listener.close();
      }
    } finally {
      vi.unstubAllEnvs();
      await mongoose.disconnect();
      await db.stop();
    }
  },
  240000,
);
