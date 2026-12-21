import type { NextFunction, Request, Response } from "express";
import { getAdminFromRequest } from "../lib/auth.js";

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      res.status(401).json({ error: "Admin authentication required." });
      return;
    }
    res.locals.admin = admin;
    next();
  } catch (error) {
    req.log.error({ err: error }, "Failed to validate admin session");
    res.status(500).json({ error: "Unable to validate admin session." });
  }
}