import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { RowDataPacket } from "mysql2/promise";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type AuthResponse,
  type AuthUser,
} from "@companion/shared";
import { isProduction } from "../config/env";
import { exec, isDuplicateEntry, query, withTransaction } from "../db/pool";
import { requireAuth, signToken } from "../middleware/auth";
import { asyncHandler, HttpError } from "../utils/http";

export const authRouter = Router();

authRouter.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  student_id: string | null;
  password_hash: string;
}

const toUser = (r: UserRow): AuthUser => ({
  id: r.id,
  name: r.name,
  email: r.email,
  studentId: r.student_id,
});

// Compared against when the account doesn't exist, so response time doesn't reveal it.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

authRouter.post(
  "/register",
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);

    let userId: number;
    try {
      userId = await withTransaction(async (conn) => {
        const result = await exec(
          "INSERT INTO users (name, email, student_id, password_hash) VALUES (?, ?, ?, ?)",
          [input.name, input.email, input.studentId ?? null, passwordHash],
          conn,
        );
        await exec(
          "INSERT INTO notification_preferences (user_id) VALUES (?)",
          [result.insertId],
          conn,
        );
        return result.insertId;
      });
    } catch (err) {
      if (isDuplicateEntry(err)) {
        throw new HttpError(
          409,
          "account_exists",
          "An account with that email or student ID already exists",
        );
      }
      throw err;
    }

    const body: AuthResponse = {
      token: signToken(userId),
      user: {
        id: userId,
        name: input.name,
        email: input.email,
        studentId: input.studentId ?? null,
      },
    };
    res.status(201).json(body);
  }),
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { identifier, password } = loginSchema.parse(req.body);
    const [user] = await query<UserRow>(
      "SELECT id, name, email, student_id, password_hash FROM users WHERE email = ? OR student_id = ? LIMIT 1",
      [identifier, identifier],
    );

    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok)
      throw new HttpError(401, "invalid_credentials", "Incorrect email/student ID or password");

    const body: AuthResponse = { token: signToken(user.id), user: toUser(user) };
    res.json(body);
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [user] = await query<UserRow>(
      "SELECT id, name, email, student_id, password_hash FROM users WHERE id = ?",
      [req.userId],
    );
    if (!user) throw new HttpError(401, "unauthorized", "Account no longer exists");
    res.json(toUser(user));
  }),
);

authRouter.post(
  "/forgot-password",
  asyncHandler(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const [user] = await query<UserRow>("SELECT id FROM users WHERE email = ?", [email]);

    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      await exec(
        "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))",
        [user.id, sha256(token)],
      );
      // TODO: send by email. Until a mailer is wired up, log it in development only.
      if (!isProduction) console.log(`[dev] Password reset token for ${email}: ${token}`);
    }

    // Same response whether or not the account exists.
    res.status(202).json({ message: "If that email is registered, a reset link has been sent." });
  }),
);

authRouter.post(
  "/reset-password",
  asyncHandler(async (req, res) => {
    const { token, password } = resetPasswordSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(password, 12);

    await withTransaction(async (conn) => {
      // Atomic claim: only one request can flip used_at from NULL.
      const claimed = await exec(
        `UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP()
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
        [sha256(token)],
        conn,
      );
      if (claimed.affectedRows !== 1) {
        throw new HttpError(400, "invalid_token", "This reset link is invalid or has expired");
      }
      const [row] = await query<RowDataPacket>(
        "SELECT user_id FROM password_reset_tokens WHERE token_hash = ?",
        [sha256(token)],
        conn,
      );
      await exec(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        [passwordHash, row.user_id],
        conn,
      );
    });

    res.json({ message: "Password updated. You can now sign in." });
  }),
);
