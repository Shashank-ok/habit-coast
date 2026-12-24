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
  try {
    await mongoose.connect(env.MONGODB_URI!, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8000,
    });
  } catch {
    throw Error(
      "Database connection failed. Check the account settings and network access.",
    );
  }
}
app.disable("x-powered-by");
const authOrigin = enabled ? ["https://" + config.authDomain] : [];
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: prod
      ? {
          directives: {
            "frame-ancestors": ["'none'"],
            "base-uri": ["'none'"],
            "object-src": ["'none'"],
            "form-action": ["'self'"],
            "frame-src": [
              "'self'",
              ...authOrigin,
              "https://accounts.google.com",
            ],
            "script-src": ["'self'", "https://apis.google.com"],
            "connect-src": [
              "'self'",
              "https://identitytoolkit.googleapis.com",
              "https://securetoken.googleapis.com",
              ...authOrigin,
              "https://accounts.google.com",
            ],
            "upgrade-insecure-requests": null,
          },
        }
      : false,
  }),
);
app.use((_req, res, next) => {
  res.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  next();
});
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
  (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
  rateLimit({
    windowMs: 60000,
    limit: 150,
    message: { error: "Too many requests. Try again shortly." },
  }),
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
      const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) return res.status(401).json({ error: "Sign in again." });
      const t = await getAuth().verifyIdToken(token);
      if (!t.email_verified)
        return res
          .status(403)
          .json({ error: "Verify your email and sign in again." });
      res.locals.uid = t.uid;
      res.locals.authTime = t.auth_time;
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
  const zone = typeof req.query.zone === "string" ? req.query.zone : "UTC";
  try {
    if (zone.length > 60) throw new RangeError();
    local(zone);
  } catch {
    return res.status(400).json({ error: "Choose a valid time zone." });
  }
  const doc = await Account.findOneAndUpdate(
    { _id: res.locals.uid },
    { $setOnInsert: { state: fresh(zone) } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  res.json(doc!.state);
});
app.post(
  "/api/state",
  rateLimit({
    windowMs: 60000,
    limit: 60,
    keyGenerator: (_req, res) => res.locals.uid,
    message: { error: "Too many updates. Try again shortly." },
  }),
  express.json({ limit: "4100kb", inflate: false }),
  async (req, res) => {
    const uid = res.locals.uid;
    if (
      !req.is("application/json") ||
      !Number.isSafeInteger(req.body?.rev) ||
      !req.body.command
    )
      return res.status(400).json({ error: "Invalid update." });
    const doc = await Account.findById(uid).lean();
    if (!doc || doc.state.rev !== req.body?.rev)
      return res
        .status(409)
        .json({
          error: "Data changed. Refresh and review the latest version.",
        });
    let next;
    try {
      next = update(doc.state, req.body.command);
    } catch {
      return res
        .status(400)
        .json({ error: "Check the input, dates and goal order." });
    }
    if (!(await save(uid, next)))
      return res.status(409).json({
        error: "Another device updated this account. Refresh and try again.",
      });
    res.json(next);
  },
);
app.delete("/api/state", async (req, res) => {
  const age = Date.now() / 1000 - res.locals.authTime;
  if (!Number.isSafeInteger(res.locals.authTime) || age < -60 || age > 300)
    return res
      .status(401)
      .json({ error: "Please sign out and sign in again before deleting." });
  await Account.deleteOne({ _id: res.locals.uid });
  res.sendStatus(204);
});
app.use("/api", (_, res) => res.sendStatus(404));
app.use(((err, _req, res, _next) => {
  // Keep database/driver details, request contents and identifiers out of responses.
  if (err?.status === 413)
    return res.status(413).json({ error: "Upload too large." });
  if (err?.status === 415)
    return res.status(415).json({ error: "Use uncompressed JSON." });
  if (
    err?.status === 400 ||
    err instanceof z.ZodError ||
    err instanceof RangeError
  )
    return res.status(400).json({ error: "Invalid input." });
  res.status(500).json({ error: "Cannot save right now. Please retry." });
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
            "**/.firebase/**",
            "**/.npmrc",
            "**/*.{key,pfx,p12,log,har}",
            "**/*firebase-adminsdk*.json",
            "**/*serviceAccount*.json",
            "**/application_default_credentials.json",
            "**/firebase.json",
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
