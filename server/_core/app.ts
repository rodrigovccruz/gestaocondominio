import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { rpcPrivacyHeaders } from "./privacy";
import { getSyndicSessionFromRequest } from "../syndic-auth";
import { readReceiptForViewer, safeFileName } from "../receipts";

/** App Express com a API. Usado pelo servidor local e pela função da Vercel. */
export function createApp() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ limit: "4mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res
      .set("Cache-Control", "no-store")
      .type("application/javascript")
      .send(publicPlatformScript());
  });
  app.get("/api/receipt/:id", rpcPrivacyHeaders, async (req, res) => {
    const id = Number(req.params.id);
    if (!/^\d{1,9}$/.test(req.params.id) || !Number.isSafeInteger(id))
      return void res.status(404).end();
    try {
      const session = await getSyndicSessionFromRequest(req).catch(() => null);
      const row = await readReceiptForViewer(id, session?.ownerId ?? null);
      if (!row) return void res.status(404).end();
      res
        .set("Content-Type", row.mime)
        .set("X-Content-Type-Options", "nosniff")
        .set(
          "Content-Disposition",
          `inline; filename="${safeFileName(row.fileName)}"`
        )
        .send(row.data);
    } catch {
      res.status(500).end();
    }
  });
  app.use(
    "/api/trpc",
    rpcPrivacyHeaders,
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  return app;
}
