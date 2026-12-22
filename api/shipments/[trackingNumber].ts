import type { Request, Response } from "express";
import type { IncomingMessage, ServerResponse } from "node:http";

export default async function shipment(req: IncomingMessage, res: ServerResponse) {
  const { default: app } = await import("../../artifacts/api-server/src/app.js");
  const requestUrl = req.url ?? "/";
  const pathname = requestUrl.split("?", 1)[0];
  const queryIndex = requestUrl.indexOf("?");
  const query = queryIndex >= 0 ? requestUrl.slice(queryIndex) : "";

  if (!pathname.startsWith("/api/shipments/")) {
    const queryCode = (req as Request).query.trackingNumber;
    const trackingNumber = Array.isArray(queryCode) ? queryCode[0] : queryCode;
    if (typeof trackingNumber !== "string" || !trackingNumber) {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Invalid tracking number." }));
      return;
    }
    req.url = `/api/shipments/${encodeURIComponent(trackingNumber)}${query}`;
  } else {
    req.url = `${pathname}${query}`;
  }

  return app(req as Request, res as Response);
}
