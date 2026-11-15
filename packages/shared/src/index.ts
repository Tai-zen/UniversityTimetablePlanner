import { z } from "zod";

/* ---------- Primitives ---------- */

export const SEMESTERS = ["first", "second"] as const;
export const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
export const COURSE_TYPES = ["compulsory", "elective"] as const;

export const semesterSchema = z.enum(SEMESTERS);
export const daySchema = z.enum(DAYS);

/** 24-hour "HH:MM". */
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM");
/** Calendar date "YYYY-MM-DD". */
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
/** Academic session such as "2024/2025". */
export const sessionSchema = z.string().regex(/^\d{4}\/\d{4}$/, "Use YYYY/YYYY");
export const levelSchema = z.number().int().min(100).max(600);

/* ---------- Auth ---------- */

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(190),
  studentId: z.string().trim().toLowerCase().min(3).max(40).optional(),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  /** Email or student ID. */
  identifier: z.string().trim().toLowerCase().min(3).max(190),
  password: z.string().min(1).max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(190),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(200),
  password: z.string().min(8).max(128),
});

/* ---------- Profile ---------- */

export const profileSchema = z.object({
  department: z.string().trim().min(2).max(120),
  programme: z.string().trim().min(2).max(160),
  level: levelSchema,
  semester: semesterSchema,
  academicSession: sessionSchema,
});

/* ---------- Courses ---------- */

export const courseFilterSchema = z.object({
  department: z.string().trim().min(1).max(120).optional(),
  level: z.coerce.number().int().min(100).max(600).optional(),
  semester: semesterSchema.optional(),
});

export const selectCoursesSchema = z.object({
  /** Course codes to register. Compulsory courses are always included server-side. */
  codes: z.array(z.string().trim().min(3).max(20)).max(60),
});

/* ---------- Timetables ---------- */

const endAfterStart = {
  message: "endTime must be after startTime",
  path: ["endTime"],
};

export const classEntrySchema = z
  .object({
    courseCode: z.string().trim().min(3).max(20),
    day: daySchema,
    startTime: timeSchema,
    endTime: timeSchema,
    venue: z.string().trim().min(1).max(80),
    lecturer: z.string().trim().max(120).optional(),
  })
  .refine((v) => v.endTime > v.startTime, endAfterStart);

export const examEntrySchema = z
  .object({
    courseCode: z.string().trim().min(3).max(20),
    examDate: dateSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    venue: z.string().trim().min(1).max(80),
  })
  .refine((v) => v.endTime > v.startTime, endAfterStart);

export const replaceClassTimetableSchema = z.object({
  entries: z.array(classEntrySchema).max(100),
});

export const replaceExamTimetableSchema = z.object({
  entries: z.array(examEntrySchema).max(60),
});

/* ---------- Notifications ---------- */

export const notificationPrefsSchema = z.object({
  pushEnabled: z.boolean(),
  classRemindersEnabled: z.boolean(),
  classLeadMinutes: z.number().int().min(5).max(180),
  roomChangeAlerts: z.boolean(),
  examRemindersEnabled: z.boolean(),
  examLeadDays: z.number().int().min(0).max(14),
  examMorningReminder: z.boolean(),
});

export const updateNotificationPrefsSchema = notificationPrefsSchema.partial();

/* ---------- Types ---------- */

export type Semester = (typeof SEMESTERS)[number];
export type Day = (typeof DAYS)[number];
export type CourseType = (typeof COURSE_TYPES)[number];

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type ClassEntryInput = z.infer<typeof classEntrySchema>;
export type ExamEntryInput = z.infer<typeof examEntrySchema>;
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  studentId: string | null;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface Course {
  code: string;
  title: string;
  units: number;
  level: number;
  department: string;
  semester: Semester;
  type: CourseType;
}

export interface MyCourses {
  courses: Course[];
  totalUnits: number;
}

export interface ClassEntry extends ClassEntryInput {
  id: number;
  courseTitle: string;
}

export interface ExamEntry extends ExamEntryInput {
  id: number;
  courseTitle: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
