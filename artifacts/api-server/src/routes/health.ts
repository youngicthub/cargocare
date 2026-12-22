import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { HealthCheckResponse } from "../../../../lib/api-zod/src/index.js";
import { db } from "../../../../lib/db/src/index.js";

const router: IRouter = Router();

router.get("/healthz", async (req, res) => {
  try {
    await db.execute(sql`select 1`);
    res.json(HealthCheckResponse.parse({ status: "ok" }));
  } catch (error) {
    req.log.error({ err: error }, "Database health check failed");
    res.status(503).json({ status: "database unavailable" });
  }
});

export default router;
