const express = require("express");
const httpLogger = require("pino-http");
const { authController } = require("./controllers/auth");
const { contentController } = require("./controllers/content");
const { health } = require("./controllers/health.ts");
const authRoutes = require("./routes/AuthRoutes");
const contentRoutes = require("./routes/ContentRoutes");
const publicRoutes = require("./routes/PublicRoutes");
const { errorHandler, fail } = require("./routes/http");
const cors = require("cors");

function createApp(services) {
  const app = express();
  const auth = authController(services);
  const content = contentController(services);

  app.use(httpLogger({ genReqId: () => crypto.randomUUID(), autoLogging: false, wrapSerializers: false, serializers: {
    req: req => ({ id: req.id, method: req.method })
  } }));
  const publicCors = { origin: "*", methods: ["GET", "HEAD"], exposedHeaders: ["ETag"] };
  const adminCors = { origin: services.config.origins ?? [], credentials: true, exposedHeaders: ["ETag"] };
  app.use(cors((req, done) => {
    const homepage = /^\/api\/v1\/public\/pages\/home(?:\/design)?\/?$/.test(req.path);
    done(null, homepage || req.path.startsWith("/api/v1/public/vehicles") ? publicCors : adminCors);
  }));
  app.use(express.json({ limit: "1mb" }));
  if (process.env.RENDER === "true") app.set("trust proxy", 1);
  app.use(["/api/v1/content", "/api/v1/auth"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/api/v1/health", health);
  app.use("/api/v1/auth", authRoutes(auth));
  app.use("/api/v1/public", publicRoutes(content));
  app.use("/api/v1/content", contentRoutes(content, auth.authenticate));

  app.use(() => fail(404, "NOT_FOUND", "Route not found"));
  app.use(errorHandler);
  return app;
}

function start(services) {
  const port = process.env.PORT || 3000;
  return createApp(services).listen(port, () => {
    console.log("Server is running on http://localhost:" + port);
  });
}

module.exports = { createApp, start };

if (require.main === module) {
  const { z } = require("zod");
  const { database } = require("./db");
  const originUrl = z.url({ protocol: /^https?$/ });
  const env = z.object({
    DATABASE_URL: z.url(),
    JWT_SECRET: z.string().min(32),
    SITE_ORIGIN: originUrl,
    ADMIN_ORIGINS: z.string().optional(),
  }).parse({
    ...process.env,
    SITE_ORIGIN: process.env.NODE_ENV === "production"
      ? process.env.RENDER_EXTERNAL_URL || process.env.SITE_ORIGIN
      : process.env.SITE_ORIGIN || "http://localhost:3000",
  });
  const config = {
    origins: [env.SITE_ORIGIN, ...(env.ADMIN_ORIGINS ?? "").split(",")]
      .map(value => value.trim()).filter(Boolean)
      .map(value => new URL(originUrl.parse(value)).origin),
    production: process.env.NODE_ENV === "production",
    issuer: "sparelab-cms",
    keyId: "primary",
    keys: new Map([["primary", new TextEncoder().encode(env.JWT_SECRET)]]),
  };
  start({ ...database(env.DATABASE_URL, console), config });
}
