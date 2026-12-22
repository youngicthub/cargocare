import type { Request, Response } from "express";
import type { IncomingMessage, ServerResponse } from "node:http";

export default async function healthz(
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    const { default: app } = await import("../artifacts/api-server/src/app.js");
    const requestUrl = req.url ?? "/";
    const queryIndex = requestUrl.indexOf("?");
    const query = queryIndex >= 0 ? requestUrl.slice(queryIndex) : "";
    req.url = `/api/healthz${query}`;
    return app(req as Request, res as Response);
  } catch (error) {
    console.error("Express application failed to load", error);
    res.statusCode = 503;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ status: "api unavailable", reason: "Application startup failed" }));
  }
}
