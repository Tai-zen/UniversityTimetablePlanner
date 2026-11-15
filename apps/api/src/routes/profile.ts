import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { profileSchema, type ProfileInput } from "@companion/shared";
import { exec, query } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { asyncHandler, HttpError } from "../utils/http";

export const profileRouter = Router();
profileRouter.use(requireAuth);

interface ProfileRow extends RowDataPacket {
  department: string;
  programme: string;
  level: number;
  semester: ProfileInput["semester"];
  academic_session: string;
}

export async function getProfile(userId: number): Promise<ProfileInput | null> {
  const [r] = await query<ProfileRow>(
    "SELECT department, programme, level, semester, academic_session FROM profiles WHERE user_id = ?",
    [userId],
  );
  return r
    ? {
        department: r.department,
        programme: r.programme,
        level: r.level,
        semester: r.semester,
        academicSession: r.academic_session,
      }
    : null;
}

profileRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const profile = await getProfile(req.userId);
    if (!profile)
      throw new HttpError(404, "profile_not_set", "Academic profile has not been set up yet");
    res.json(profile);
  }),
);

profileRouter.put(
  "/",
  asyncHandler(async (req, res) => {
    const p = profileSchema.parse(req.body);
    await exec(
      `INSERT INTO profiles (user_id, department, programme, level, semester, academic_session)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE department = VALUES(department), programme = VALUES(programme),
         level = VALUES(level), semester = VALUES(semester), academic_session = VALUES(academic_session)`,
      [req.userId, p.department, p.programme, p.level, p.semester, p.academicSession],
    );
    res.json(p);
  }),
);
