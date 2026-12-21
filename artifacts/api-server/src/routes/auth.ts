import { Router, type IRouter } from "express";
import {
  LoginAdminBody,
  LoginAdminResponse,
  GetCurrentAdminResponse,
} from "../../../../lib/api-zod/src/index.js";
import { and, eq, gt } from "drizzle-orm";
import { db, adminSessionsTable, adminsTable } from "../../../../lib/db/src/index.js";
import {
  clearSessionCookie,
  createAdminSession,
  getAdminFromRequest,
  revokeAdminSession,
  setSessionCookie,
  ensureDefaultAdmin,
} from "../lib/auth.js";
import { requireAdmin } from "../middlewares/require-admin.js";
import { verifyPassword } from "../lib/auth.js";

const router: IRouter = Router();

const toSession = (admin: { id: number; username: string }) =>
  ({ user: { id: String(admin.id), username: admin.username } });

router.post("/auth/login", async (req, res) => {
  const parsed = LoginAdminBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your username and password." });
    return;
  }

  try {
    // Vercel functions do not run the standalone server's startup hook.
    await ensureDefaultAdmin();
    const username = parsed.data.username.trim().toLowerCase();
    const [admin] = await db
      .select()
      .from(adminsTable)
      .where(eq(adminsTable.username, username))
      .limit(1);

    if (!admin || !(await verifyPassword(parsed.data.password, admin.passwordHash))) {
      res.status(401).json({ error: "The username or password is incorrect." });
      return;
    }

    const { token } = await createAdminSession(admin.id);
    setSessionCookie(res, token);
    res.json(LoginAdminResponse.parse(toSession(admin)));
  } catch (error) {
    req.log.error({ err: error }, "Failed to log in admin");
    res.status(500).json({ error: "Unable to sign in right now." });
  }
});

router.post("/auth/logout", async (req, res) => {
  try {
    await revokeAdminSession(req.cookies?.cargocare_session);
    clearSessionCookie(res);
    res.status(204).send();
  } catch (error) {
    req.log.error({ err: error }, "Failed to log out admin");
    res.status(500).json({ error: "Unable to sign out right now." });
  }
});

router.get("/auth/me", requireAdmin, (req, res) => {
  res.json(GetCurrentAdminResponse.parse(toSession(res.locals.admin)));
});

export default router;
