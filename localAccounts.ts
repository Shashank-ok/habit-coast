import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { Account } from "./storage.ts";
import { fresh, local } from "./src/engine.ts";

const secret = () => randomBytes(32).toString("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((ok, fail) =>
    scrypt(
      password,
      salt,
      64,
      { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 },
      (err, key) => (err ? fail(err) : ok(key)),
    ),
  );
}

// Local development only. Persistent data and the random DB password live outside dist.
export async function localAccounts(port: number) {
  const dir = resolve(".local/data");
  await mkdir(dir, { recursive: true });
  const keyPath = resolve(".local/db-password");
  try {
    await writeFile(keyPath, secret(), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const pass = await readFile(keyPath, "utf8");
  const db = await MongoMemoryServer.create({
    binary: { version: "8.0.40", downloadDir: resolve(".local/mongo") },
    instance: { ip: "127.0.0.1", dbPath: dir, storageEngine: "wiredTiger" },
    auth: { enable: true, customRootName: "habitLocal", customRootPwd: pass },
  });
  await mongoose.connect(db.getUri("habit"), {
    user: "habitLocal",
    pass,
    authSource: "admin",
    maxPoolSize: 4,
  });
  await Account.collection.createIndex(
    { "login.email": 1 },
    { unique: true, sparse: true },
  );
  const router = Router(),
    sessions = new Map<
      string,
      { uid: string; email: string; created: number }
    >();
  const cleanup = setInterval(() => {
    for (const [k, v] of sessions)
      if (Date.now() - v.created >= 43200000) sessions.delete(k);
  }, 60000);
  cleanup.unref();
  router.use((req, res, next) => {
    const host = req.get("host");
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(host || "") ||
      (req.method !== "GET" && req.get("origin") !== "http://" + host)
    )
      return res.sendStatus(403);
    next();
  });
  router.post(
    "/login",
    rateLimit({ limit: 12, windowMs: 60000 }),
    async (req, res) => {
      const { kind, email, password, zone } = z
        .object({
          kind: z.enum(["Sign in", "Register"]),
          email: z.email().max(254).toLowerCase(),
          password: z.string().min(10).max(128),
          zone: z.string().max(60),
        })
        .parse(req.body);
      local(zone);
      const doc = await Account.findOne({ "login.email": email })
        .select("+login -state")
        .lean();
      const salt = doc?.login?.salt || secret();
      const key = await derive(password, salt);
      let uid = doc?._id;
      if (kind === "Register") {
        if (doc)
          return res
            .status(409)
            .json({ error: "Email in use. Try signing in." });
        uid = secret();
        await Account.create({
          _id: uid,
          login: { email, salt, hash: key.toString("hex") },
          state: fresh(zone),
        });
      } else if (
        !doc?.login ||
        !timingSafeEqual(key, Buffer.from(doc.login.hash, "hex"))
      ) {
        return res
          .status(401)
          .json({ error: "Check your email and password." });
      }
      const token = secret();
      sessions.set(token, { uid: uid!, email, created: Date.now() });
      res.json({ uid, email, token });
    },
  );
  router.use((req, res, next) => {
    const token =
      req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] || "";
    const user = sessions.get(token);
    if (!user || Date.now() - user.created >= 43200000)
      return res.status(401).json({ error: "Sign in again." });
    res.locals.uid = user.uid;
    res.locals.token = token;
    res.locals.created = user.created;
    next();
  });
  router.post("/logout", (_, res) => {
    sessions.delete(res.locals.token);
    res.sendStatus(204);
  });
  router.delete("/state", async (_, res) => {
    if (Date.now() - res.locals.created > 300000)
      return res.status(403).json({ error: "Sign in again before deleting." });
    await Account.deleteOne({ _id: res.locals.uid });
    for (const [key, session] of sessions)
      if (session.uid === res.locals.uid) sessions.delete(key);
    res.sendStatus(204);
  });
  return router;
}
