import { Pool } from "pg";
import type { IncomingMessage, ServerResponse } from "node:http";

const databaseUrl = process.env.DATABASE_URL;
const pool = databaseUrl
  ? new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 5000 })
  : null;

export default async function healthz(
  _req: IncomingMessage,
  res: ServerResponse,
) {
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");

  try {
    await import("../artifacts/api-server/src/app.js");
  } catch (error) {
    console.error("Express application failed to load", error);
    res.statusCode = 503;
    res.end(JSON.stringify({ status: "api unavailable", reason: "Application startup failed" }));
    return;
  }

  if (!pool) {
    res.statusCode = 503;
    res.end(JSON.stringify({ status: "database unavailable", reason: "DATABASE_URL is missing" }));
    return;
  }

  try {
    await pool.query("select 1");
    res.statusCode = 200;
    res.end(JSON.stringify({ status: "ok" }));
  } catch (error) {
    console.error("Database health check failed", error);
    res.statusCode = 503;
    res.end(JSON.stringify({ status: "database unavailable", reason: "Database connection failed" }));
  }
}
