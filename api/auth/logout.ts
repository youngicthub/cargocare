import type { Request, Response } from "express";
import type { IncomingMessage, ServerResponse } from "node:http";

export default async function logout(req: IncomingMessage, res: ServerResponse) {
  const { default: app } = await import("../../artifacts/api-server/src/app.js");
  const requestUrl = req.url ?? "/";
  const queryIndex = requestUrl.indexOf("?");
  const query = queryIndex >= 0 ? requestUrl.slice(queryIndex) : "";
  req.url = `/api/auth/logout${query}`;
  return app(req as Request, res as Response);
}
