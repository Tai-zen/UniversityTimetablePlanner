import type { RequestHandler } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "../utils/http";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId: number;
    }
  }
}

export function signToken(userId: number): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: String(userId),
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next(new HttpError(401, "unauthorized", "Missing bearer token"));
  }
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET);
    const id = Number(typeof payload === "string" ? payload : payload.sub);
    if (!Number.isInteger(id)) throw new Error("bad subject");
    req.userId = id;
    next();
  } catch {
    next(new HttpError(401, "unauthorized", "Invalid or expired token"));
  }
};
