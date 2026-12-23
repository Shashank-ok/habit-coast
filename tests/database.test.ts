import { it, expect } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { Account, save } from "../storage.ts";
import { fresh, update } from "../src/engine.ts";
it.skipIf(!process.env.RUN_MONGO)(
  "isolates owners and accepts only one write for the same revision",
  async () => {
    const db = await MongoMemoryServer.create({
      binary: { version: "8.0.12" },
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
      if (!["first", "second"].includes(token)) throw Error("bad test token");
      return { uid: token, email_verified: true };
    },
  }),
}));
it.skipIf(!process.env.RUN_MONGO)(
  "tests Express auth boundary and concurrent API changes against MongoDB with stub identities",
  async () => {
    const db = await MongoMemoryServer.create({
      binary: { version: "8.0.12" },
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
        expect(await (await api("first")).json()).toEqual(fresh());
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
