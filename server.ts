import "dotenv/config";
import { pathToFileURL } from "node:url";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";
import { fresh, local, update } from "./src/engine.ts";
import { Account, save } from "./storage.ts";
const env = process.env,
  prod = process.argv.includes("--production"),
  port = Number(env.PORT || 5173);
export const app = express();
const config = {
  projectId: env.FIREBASE_PROJECT_ID,
  authDomain: env.FIREBASE_AUTH_DOMAIN,
  apiKey: env.FIREBASE_API_KEY,
  appId: env.FIREBASE_APP_ID,
};
const standalone = process.argv.includes("--local");
if (standalone && (!prod || env.RENDER))
  throw Error("Use npm run local on your own machine.");
const enabled =
  !standalone &&
  Boolean(env.MONGODB_URI && Object.values(config).every(Boolean));
// Prevent an incomplete cloud rollout from silently switching existing users to demo storage.
if (
  env.RENDER &&
  !enabled &&
  [env.MONGODB_URI, ...Object.values(config)].some(Boolean)
)
  throw Error(
    "Incomplete cloud configuration. Set MONGODB_URI and all four Firebase web settings together.",
  );
if (enabled) {
  initializeApp({ projectId: config.projectId });
  await mongoose.connect(env.MONGODB_URI!, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
  });
}
app.disable("x-powered-by");
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: prod
      ? {
          directives: {
            "frame-src": [
              "'self'",
              "https://*.firebaseapp.com",
              "https://accounts.google.com",
            ],
            "script-src": ["'self'", "https://apis.google.com"],
            "connect-src": [
              "'self'",
              "https://*.googleapis.com",
              "https://*.firebaseapp.com",
              "https://accounts.google.com",
            ],
            "upgrade-insecure-requests": null,
          },
        }
      : false,
  }),
);
if (env.RENDER) app.set("trust proxy", 1);
app.get("/healthz", (_req, res) => {
  const mode = standalone ? "local" : enabled ? "cloud" : "demo";
  const ready = mode === "demo" || mongoose.connection.readyState === 1;
  res
    .set("Cache-Control", "no-store")
    .status(ready ? 200 : 503)
    .json({ mode, ready });
});
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 150 }),
  (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
);
app.get("/api/config", (_, res) =>
  res.json(standalone ? { local: true } : enabled ? config : null),
);
if (standalone) {
  const { localAccounts } = await import("./localAccounts.ts");
  app.use("/api/login", express.json({ limit: "4kb" }));
  app.use("/api", await localAccounts(port));
} else
  app.use("/api", async (req, res, next) => {
    if (!enabled)
      return res
        .status(503)
        .json({ error: "Cloud accounts are not configured." });
    try {
      const t = await getAuth().verifyIdToken(
        (req.get("authorization") || "").replace(/^Bearer /, ""),
      );
      if (!t.email_verified)
        return res
          .status(403)
          .json({ error: "Verify your email and sign in again." });
      res.locals.uid = t.uid;
    } catch {
      return res.status(401).json({ error: "Sign in again." });
    }
    next();
  });
app.get("/api/state", async (req, res) => {
  if (standalone) {
    const doc = await Account.findById(res.locals.uid).lean();
    if (!doc) return res.status(401).json({ error: "Sign in again." });
    return res.json(doc.state);
  }
  const zone = String(req.query.zone || "UTC").slice(0, 60);
  local(zone);
  const doc = await Account.findOneAndUpdate(
    { _id: res.locals.uid },
    { $setOnInsert: { state: fresh(zone) } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  res.json(doc!.state);
});
app.post("/api/state", express.json({ limit: "4100kb" }), async (req, res) => {
  const uid = res.locals.uid;
  const doc = await Account.findById(uid).lean();
  if (!doc || doc.state.rev !== req.body?.rev)
    return res
      .status(409)
      .json({ error: "Data changed. Refresh and review the latest version." });
  const next = update(doc.state, req.body.command);
  if (!(await save(uid, next)))
    return res.status(409).json({
      error: "Another device updated this account. Refresh and try again.",
    });
  res.json(next);
});
app.delete("/api/state", async (req, res) => {
  const t = await getAuth().verifyIdToken(req.get("authorization")!.slice(7));
  if (Date.now() / 1000 - t.auth_time > 300)
    return res
      .status(401)
      .json({ error: "Please sign out and sign in again before deleting." });
  await Account.deleteOne({ _id: t.uid });
  res.sendStatus(204);
});
app.use("/api", (_, res) => res.sendStatus(404));
app.use(((err, req, res, next) => {
  const message =
    err instanceof z.ZodError
      ? err.issues[0]?.message
      : err.constructor === Error
        ? err.message
        : "Cannot save right now. Please retry.";
  res.status(400).json({ error: message || "Request failed" });
}) as express.ErrorRequestHandler);
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (prod) {
    app.use(express.static("dist"));
    app.get("/{*rest}", (_, res) =>
      res.sendFile("dist/index.html", { root: process.cwd() }),
    );
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        watch: { ignored: ["**/.local/**", "**/test-results/**"] },
        middlewareMode: true,
        fs: {
          deny: [
            "**/.env*",
            "**/.git/**",
            "**/*.pem",
            "**/server.ts",
            "**/storage.ts",
            "**/localAccounts.ts",
            "**/.local/**",
          ],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }
  app.listen(port, env.RENDER ? "0.0.0.0" : "127.0.0.1", () =>
    console.log(
      "habit http://127.0.0.1:" +
        port +
        " " +
        (standalone
          ? "local MongoDB accounts"
          : enabled
            ? "cloud enabled"
            : "local demo"),
    ),
  );
}
