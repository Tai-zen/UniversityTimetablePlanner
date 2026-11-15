import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import {
  courseFilterSchema,
  selectCoursesSchema,
  type Course,
  type MyCourses,
} from "@companion/shared";
import { exec, query, withTransaction } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { asyncHandler, HttpError } from "../utils/http";
import { getProfile } from "./profile";

export const coursesRouter = Router();
coursesRouter.use(requireAuth);

interface CourseRow extends RowDataPacket {
  id: number;
  code: string;
  title: string;
  units: number;
  level: number;
  department: string;
  semester: Course["semester"];
  type: Course["type"];
}

const toCourse = (r: CourseRow): Course => ({
  code: r.code,
  title: r.title,
  units: r.units,
  level: r.level,
  department: r.department,
  semester: r.semester,
  type: r.type,
});

const COLS = "c.id, c.code, c.title, c.units, c.level, c.department, c.semester, c.type";

async function loadMine(userId: number): Promise<MyCourses> {
  const rows = await query<CourseRow>(
    `SELECT ${COLS} FROM user_courses uc JOIN courses c ON c.id = uc.course_id
     WHERE uc.user_id = ? ORDER BY c.code`,
    [userId],
  );
  return { courses: rows.map(toCourse), totalUnits: rows.reduce((s, r) => s + r.units, 0) };
}

/** Catalogue. Filters default to the signed-in user's profile when omitted. */
coursesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const filters = courseFilterSchema.parse(req.query);
    const profile = await getProfile(req.userId);
    const department = filters.department ?? profile?.department;
    const level = filters.level ?? profile?.level;
    const semester = filters.semester ?? profile?.semester;

    const where: string[] = [];
    const params: unknown[] = [];
    if (department) (where.push("c.department = ?"), params.push(department));
    if (level) (where.push("c.level = ?"), params.push(level));
    if (semester) (where.push("c.semester = ?"), params.push(semester));

    const rows = await query<CourseRow>(
      `SELECT ${COLS} FROM courses c ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY c.type, c.code`,
      params,
    );
    res.json(rows.map(toCourse));
  }),
);

coursesRouter.get(
  "/mine",
  asyncHandler(async (req, res) => {
    res.json(await loadMine(req.userId));
  }),
);

/** Replace the user's registered courses. Compulsory courses for their profile are always included. */
coursesRouter.put(
  "/mine",
  asyncHandler(async (req, res) => {
    const { codes } = selectCoursesSchema.parse(req.body);
    const profile = await getProfile(req.userId);
    if (!profile) throw new HttpError(409, "profile_not_set", "Set up your academic profile first");

    const compulsory = await query<CourseRow>(
      `SELECT ${COLS} FROM courses c
       WHERE c.department = ? AND c.level = ? AND c.semester = ? AND c.type = 'compulsory'`,
      [profile.department, profile.level, profile.semester],
    );

    const requested = [...new Set(codes)];
    const chosen = requested.length
      ? await query<CourseRow>(`SELECT ${COLS} FROM courses c WHERE c.code IN (?)`, [requested])
      : [];

    const unknown = requested.filter((c) => !chosen.some((r) => r.code === c));
    if (unknown.length) {
      throw new HttpError(400, "unknown_courses", "Some course codes do not exist", {
        codes: unknown,
      });
    }

    const ids = [...new Set([...compulsory, ...chosen].map((r) => r.id))];

    await withTransaction(async (conn) => {
      await exec("DELETE FROM user_courses WHERE user_id = ?", [req.userId], conn);
      if (ids.length) {
        await exec(
          "INSERT INTO user_courses (user_id, course_id) VALUES ?",
          [ids.map((id) => [req.userId, id])],
          conn,
        );
      }
    });

    res.json(await loadMine(req.userId));
  }),
);
