import type { Express } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db.js";
import { users } from "#shared/schema.js";
import { localDevStackEnabled } from "../lib/localDevDatabase.js";
import { isSameAuthOrigin } from "./sameOrigin.js";

/** Created by `npm run dev:db-setup`. */
export const DEV_ADMIN_EMAIL = "admin@skaleclub.test";

/**
 * One-click admin sign-in for the local development database, where the Google
 * Identity project is not configured. The route does not exist anywhere else.
 */
export function registerDevLoginRoute(app: Express) {
  if (!localDevStackEnabled()) return;

  app.post("/api/auth/dev-login", async (req, res) => {
    if (!isSameAuthOrigin(req)) return res.status(403).json({ code: "origin_denied" });
    const [user] = await db.select().from(users).where(eq(users.email, DEV_ADMIN_EMAIL)).limit(1);
    if (!user?.isAdmin) return res.status(503).json({ code: "auth_unavailable" });
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    const sess = req.session as any;
    sess.userId = user.id;
    sess.email = user.email;
    sess.isAdmin = user.isAdmin;
    sess.firstName = user.firstName;
    sess.lastName = user.lastName;
    res.json({ isAdmin: true, email: user.email, firstName: user.firstName, lastName: user.lastName });
  });
}
