import type {
  ApiErrorBody,
  AuthResponse,
  AuthUser,
  Course,
  MyCourses,
  ProfileInput,
  Semester,
} from "@companion/shared";

// Override with VITE_API_URL when the API is hosted on another origin.
const BASE = import.meta.env.VITE_API_URL ?? "/api/v1";
const TOKEN_KEY = "companion.token";

/** Local storage can throw (private mode, blocked site data), so never let it break the app. */
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* session will last until reload */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["content-type"] = "application/json";
  const token = tokenStore.get();
  if (token) headers.authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "network",
      "Can’t reach the server. Check your connection and try again.",
    );
  }

  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as T | ApiErrorBody | null;

  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    const first = Array.isArray(err?.details)
      ? (err.details[0] as { message?: string } | undefined)?.message
      : undefined;
    throw new ApiError(
      res.status,
      err?.code ?? "error",
      err?.code === "validation_error" && first
        ? first
        : (err?.message ?? `Request failed (${res.status})`),
    );
  }
  return data as T;
}

/* ---------- Auth ---------- */

async function startSession(res: AuthResponse): Promise<AuthUser> {
  tokenStore.set(res.token);
  return res.user;
}

export async function register(name: string, email: string, password: string) {
  return startSession(
    await request<AuthResponse>("/auth/register", {
      method: "POST",
      body: { name, email, password },
    }),
  );
}

export async function login(identifier: string, password: string) {
  return startSession(
    await request<AuthResponse>("/auth/login", { method: "POST", body: { identifier, password } }),
  );
}

export const me = () => request<AuthUser>("/auth/me");

export const forgotPassword = (email: string) =>
  request<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email } });

/* ---------- Profile ---------- */

/** Resolves to null when the user hasn't completed setup yet. */
export async function getProfile(): Promise<ProfileInput | null> {
  try {
    return await request<ProfileInput>("/profile");
  } catch (err) {
    if (err instanceof ApiError && err.code === "profile_not_set") return null;
    throw err;
  }
}

export const saveProfile = (profile: ProfileInput) =>
  request<ProfileInput>("/profile", { method: "PUT", body: profile });

/* ---------- Courses ---------- */

export const listCourses = () => request<Course[]>("/courses");
export const myCourses = () => request<MyCourses>("/courses/mine");
export const saveCourses = (codes: string[]) =>
  request<MyCourses>("/courses/mine", { method: "PUT", body: { codes } });

/* ---------- Helpers ---------- */

/** "400 Level" -> 400 */
export const parseLevel = (label: string) => parseInt(label, 10);

/** "First Semester" -> "first" */
export const parseSemester = (label: string): Semester =>
  label.toLowerCase().startsWith("second") ? "second" : "first";

export const semesterLabel = (s: Semester) =>
  s === "second" ? "Second Semester" : "First Semester";

/** Sessions start around September: Nov 2026 -> "2026/2027", Mar 2027 -> "2026/2027". */
export function currentSession(now = new Date()): string {
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}/${start + 1}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() ||
    "?"
  );
}
