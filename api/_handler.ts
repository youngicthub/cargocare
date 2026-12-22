import app from "../artifacts/api-server/src/app.js";
import type { Request, Response } from "express";

export function createApiHandler(path: string) {
  return (req: Request, res: Response) => {
    const queryIndex = req.url?.indexOf("?") ?? -1;
    const query = queryIndex >= 0 ? req.url!.slice(queryIndex) : "";
    req.url = `${path}${query}`;
    return app(req, res);
  };
}

export function createShipmentHandler() {
  return (req: Request, res: Response) => {
    const requestUrl = req.url ?? "/";
    const pathname = requestUrl.split("?", 1)[0];
    if (!pathname.startsWith("/api/shipments/")) {
      const queryCode = req.query.trackingNumber;
      const trackingNumber = Array.isArray(queryCode) ? queryCode[0] : queryCode;
      if (typeof trackingNumber !== "string" || !trackingNumber) {
        res.status(400).json({ error: "Invalid tracking number." });
        return;
      }
      const queryIndex = requestUrl.indexOf("?");
      const query = queryIndex >= 0 ? requestUrl.slice(queryIndex) : "";
      req.url = `/api/shipments/${encodeURIComponent(trackingNumber)}${query}`;
    } else if (!pathname.startsWith("/api/")) {
      req.url = `/api${requestUrl}`;
    }
    return app(req, res);
  };
}
