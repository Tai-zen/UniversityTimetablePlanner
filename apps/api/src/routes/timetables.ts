import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import {
  replaceClassTimetableSchema,
  replaceExamTimetableSchema,
  type ClassEntry,
  type ExamEntry,
} from "@companion/shared";
import { exec, query, withTransaction } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { asyncHandler, HttpError, toHHMM } from "../utils/http";

export const timetablesRouter = Router();
timetablesRouter.use(requireAuth);

/** Map course code -> id, limited to courses the user has registered. */
async function registeredCourseIds(userId: number, codes: string[]): Promise<Map<string, number>> {
  const unique = [...new Set(codes)];
  if (!unique.length) return new Map();
  const rows = await query<RowDataPacket>(
    `SELECT c.id, c.code FROM user_courses uc JOIN courses c ON c.id = uc.course_id
     WHERE uc.user_id = ? AND c.code IN (?)`,
    [userId, unique],
  );
  const map = new Map<string, number>(rows.map((r) => [r.code as string, r.id as number]));
  const missing = unique.filter((c) => !map.has(c));
  if (missing.length) {
    throw new HttpError(
      400,
      "course_not_registered",
      "These courses are not in your registered courses",
      {
        codes: missing,
      },
    );
  }
  return map;
}

/* ---------- Class timetable ---------- */

interface ClassRow extends RowDataPacket {
  id: number;
  code: string;
  title: string;
  day: ClassEntry["day"];
  start_time: string;
  end_time: string;
  venue: string;
  lecturer: string | null;
}

timetablesRouter.get(
  "/class",
  asyncHandler(async (req, res) => {
    const rows = await query<ClassRow>(
      `SELECT s.id, c.code, c.title, s.day, s.start_time, s.end_time, s.venue, s.lecturer
       FROM class_slots s JOIN courses c ON c.id = s.course_id
       WHERE s.user_id = ?
       ORDER BY FIELD(s.day,'MON','TUE','WED','THU','FRI','SAT'), s.start_time`,
      [req.userId],
    );
    const body: ClassEntry[] = rows.map((r) => ({
      id: r.id,
      courseCode: r.code,
      courseTitle: r.title,
      day: r.day,
      startTime: toHHMM(r.start_time),
      endTime: toHHMM(r.end_time),
      venue: r.venue,
      lecturer: r.lecturer ?? undefined,
    }));
    res.json(body);
  }),
);

/** Replace the whole class timetable. */
timetablesRouter.put(
  "/class",
  asyncHandler(async (req, res) => {
    const { entries } = replaceClassTimetableSchema.parse(req.body);
    const ids = await registeredCourseIds(
      req.userId,
      entries.map((e) => e.courseCode),
    );

    await withTransaction(async (conn) => {
      await exec("DELETE FROM class_slots WHERE user_id = ?", [req.userId], conn);
      if (entries.length) {
        await exec(
          "INSERT INTO class_slots (user_id, course_id, day, start_time, end_time, venue, lecturer) VALUES ?",
          [
            entries.map((e) => [
              req.userId,
              ids.get(e.courseCode),
              e.day,
              e.startTime,
              e.endTime,
              e.venue,
              e.lecturer ?? null,
            ]),
          ],
          conn,
        );
      }
    });

    res.status(204).end();
  }),
);

/* ---------- Exam timetable ---------- */

interface ExamRow extends RowDataPacket {
  id: number;
  code: string;
  title: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  venue: string;
}

timetablesRouter.get(
  "/exams",
  asyncHandler(async (req, res) => {
    const rows = await query<ExamRow>(
      `SELECT e.id, c.code, c.title, e.exam_date, e.start_time, e.end_time, e.venue
       FROM exam_entries e JOIN courses c ON c.id = e.course_id
       WHERE e.user_id = ? ORDER BY e.exam_date, e.start_time`,
      [req.userId],
    );
    const body: ExamEntry[] = rows.map((r) => ({
      id: r.id,
      courseCode: r.code,
      courseTitle: r.title,
      examDate: r.exam_date,
      startTime: toHHMM(r.start_time),
      endTime: toHHMM(r.end_time),
      venue: r.venue,
    }));
    res.json(body);
  }),
);

/** Replace the whole exam timetable. One paper per course. */
timetablesRouter.put(
  "/exams",
  asyncHandler(async (req, res) => {
    const { entries } = replaceExamTimetableSchema.parse(req.body);

    const codes = entries.map((e) => e.courseCode);
    if (new Set(codes).size !== codes.length) {
      throw new HttpError(400, "duplicate_course", "Each course can only have one exam entry");
    }
    const ids = await registeredCourseIds(req.userId, codes);

    await withTransaction(async (conn) => {
      await exec("DELETE FROM exam_entries WHERE user_id = ?", [req.userId], conn);
      if (entries.length) {
        await exec(
          "INSERT INTO exam_entries (user_id, course_id, exam_date, start_time, end_time, venue) VALUES ?",
          [
            entries.map((e) => [
              req.userId,
              ids.get(e.courseCode),
              e.examDate,
              e.startTime,
              e.endTime,
              e.venue,
            ]),
          ],
          conn,
        );
      }
    });

    res.status(204).end();
  }),
);

/* ---------- Upload + extraction (not built yet) ---------- */

for (const kind of ["class", "exams"] as const) {
  timetablesRouter.post(`/${kind}/extract`, (_req, _res, next) => {
    next(new HttpError(501, "not_implemented", "Timetable file extraction is not implemented yet"));
  });
}
