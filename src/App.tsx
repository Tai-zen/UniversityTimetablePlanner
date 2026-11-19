import { useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import TimetableBuilder from "./components/TimetableBuilder";
import AdminDashboard from "./components/AdminDashboard";
import { findScheduleConflicts, toMinutes, type ScheduleSlot } from "./lib/schedule-engine";

type View =
  | "register"
  | "signin"
  | "reset-password"
  | "setup"
  | "courses"
  | "home"
  | "class"
  | "planner"
  | "exam"
  | "notifications"
  | "profile"
  | "admin";

type PortalOption = { value: string; label: string };
type CurriculumCourse = { code: string; title: string; units: number; level: string; semester: string; category: "COMPULSORY" | "ELECTIVE" };
type CurriculumResponse = { programme: string; level: string; courses: CurriculumCourse[]; updatedAt: string; source: "portal" | "database" | "cache"; stale: boolean; warning?: string };
type StudentAcademicProfile = { faculty: string; department: string; programme: string; programme_label: string; level: string; semester: string };
type TimetableEntry = { code: string; title: string; day: string; date: string; startTime: string; endTime: string; venue: string; rawLine: string };
type TimetableImport = { type: "class" | "exam"; fileName: string; extractedText: string; entries: TimetableEntry[]; updatedAt: string };

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
function cleanEmail(value: string): string {
  return cleanText(value).toLowerCase();
}
function getInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "S";
}

async function timetableRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in to manage your timetable.");
  const headers = new Headers(init?.headers || {});
  headers.set("Authorization", `Bearer ${session.access_token}`);
  if (!(init?.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API_BASE}/api/timetable${path}`, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Unable to process the timetable document.");
  return payload as T;
}

const FACULTY_DICTIONARY: Record<string, string[]> = {
  "Faculty of Basic Medical Sciences": [
    "Biochemistry", "Human Anatomy", "Human Physiology", "Public Health", "Nursing Science", "Physiotherapy", "Medical Laboratory Science",
  ],
  "Faculty of Engineering": [
    "Civil Engineering", "Computer Engineering", "Electrical & Electronic Engineering", "Mechanical Engineering",
  ],
  "Faculty of Built Environment Studies": [
    "Architecture", "Building Technology", "Estate Management", "Quantity Surveying", "Urban & Regional Planning",
  ],
  "Faculty of Humanities": [
    "Christian Religious Studies", "English", "French", "History & International Studies", "Philosophy", "Theatre Arts",
  ],
  "Faculty of Law": ["Law"],
  "Faculty of Management Sciences": [
    "Accounting", "Banking & Finance", "Business Administration", "Public Administration", "Hospitality & Tourism Management", "Insurance", "Marketing", "Transport Management", "Actuarial Science",
  ],
  "Faculty of Natural Sciences": [
    "Environmental Management & Toxicology", "Geology", "Industrial Chemistry", "Industrial Mathematics", "Industrial Mathematics and Computer Science", "Microbiology", "Petroleum Chemistry", "Physics with Electronics", "Statistics", "Statistics & Data Science",
  ],
  "Faculty of Social Sciences": [
    "Economics", "Mass Communication", "Political Science", "Psychology", "Sociology", "Social Work",
  ],
  "Faculty of Computing and Digital Technology": [
    "Computer Science", "Cyber Security", "Information Technology",
  ],
};

const APPROVED_LEVELS = ["100", "200", "300", "400", "500", "600"] as const;

function normalizeAcademicName(value: string): string {
  return value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
}

function findFaculty(department: string): string {
  return Object.entries(FACULTY_DICTIONARY).find(([, departments]) =>
    departments.some((item) => normalizeAcademicName(item) === normalizeAcademicName(department))
  )?.[0] || "";
}

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
async function curriculumRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in to access the curriculum.");
  const response = await fetch(`${API_BASE}/api/curriculum${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...(init?.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Unable to contact the curriculum service.");
  return payload as T;
}

type IconName =
  | "home"
  | "book"
  | "calendar"
  | "exam"
  | "bell"
  | "user"
  | "arrow"
  | "check"
  | "clock"
  | "pin"
  | "upload"
  | "sparkle"
  | "chevron"
  | "search"
  | "lock"
  | "edit"
  | "plus"
  | "logout"
  | "menu"
  | "close"
  | "grid"
  | "list"
  | "eye"
  | "eye-off"
  | "moon"
  | "sun";

const paths: Record<IconName, React.ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9v11h14V9" />
      <path d="M9 20v-7h6v7" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 5.5v15A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </>
  ),
  exam: (
    <>
      <path d="M6 2h9l4 4v16H6z" />
      <path d="M14 2v5h5M9 13h6M9 17h6M9 9h1" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 22a8 8 0 0 1 16 0" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 15v5h16v-5" />
    </>
  ),
  sparkle: (
    <>
      <path d="m12 3 1.3 4.2L17.5 9l-4.2 1.7L12 15l-1.3-4.3L6.5 9l4.2-1.8z" />
      <path d="m19 15 .6 2 1.9.8-1.9.8-.6 1.9-.6-1.9-1.9-.8 1.9-.8z" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  edit: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  logout: (
    <>
      <path d="M10 17l5-5-5-5M15 12H3" />
      <path d="M14 3h7v18h-7" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  grid: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4" cy="6" r="1" />
      <circle cx="4" cy="12" r="1" />
      <circle cx="4" cy="18" r="1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  moon: <path d="M20.9 13A8.5 8.5 0 0 1 11 3.1 8.5 8.5 0 1 0 20.9 13Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  "eye-off": (
    <>
      <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.1 0 2.1-.2 3-.6" />
    </>
  ),
};

function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const navItems: { id: View; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "courses", label: "My Courses", icon: "book" },
  { id: "class", label: "Class Timetable", icon: "calendar" },
  { id: "planner", label: "Timetable Generator", icon: "sparkle" },
  { id: "exam", label: "Exam Timetable", icon: "exam" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "profile", label: "Profile & Settings", icon: "user" },
  { id: "admin", label: "Admin Dashboard", icon: "lock" },
];

function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="logo-wrap">
      <div className="logo-mark">
        <span>R</span>
        <i />
      </div>
      <div className={light ? "logo-text light" : "logo-text"}>
        <strong>Redeemer’s</strong>
        <span>STUDENT COMPANION</span>
      </div>
    </div>
  );
}

function AuthScreen({
  mode,
  setView,
}: {
  mode: "register" | "signin";
  setView: (v: View) => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fields, setFields] = useState({ name: "", email: "", password: "", confirm: "" });
  const update = (key: keyof typeof fields, value: string) =>
    setFields({ ...fields, [key]: value });
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setAuthError("");
    setAuthMessage("");
    if (!fields.email.trim() || fields.password.length < 6) return;
    if (mode === "register" && (!fields.name.trim() || fields.password !== fields.confirm)) return;
    setBusy(true);
    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail(fields.email),
          password: fields.password,
          options: {
            data: { full_name: cleanText(fields.name) },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (data.session) setView("setup");
        else setAuthMessage("Account created. Check your email for the confirmation link, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail(fields.email),
          password: fields.password,
        });
        if (error) throw error;
      }
    } catch (error) {
      const authFailure = error as { status?: number; code?: string; message?: string };
      if (authFailure.status === 429 || authFailure.code === "over_email_send_rate_limit") {
        setAuthError("Supabase has temporarily limited new sign-up emails. Please wait before trying again. If this continues, configure a custom SMTP provider in Supabase so registration emails can be sent reliably.");
      } else {
        setAuthError(error instanceof Error ? error.message : "Authentication failed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (showRecovery)
    return (
      <div className="auth-page">
        <section className="auth-visual">
          <div className="auth-brand"><Logo light /></div>
          <div className="visual-copy">
            <div className="float-card mini"><Icon name="lock" /><span>Secure account recovery</span></div>
            <h1>We’ll get you<br />back on track.</h1>
            <p>Enter your account email and Supabase will send you a secure password reset link.</p>
          </div>
          <div className="orb orb-a" /><div className="orb orb-b" />
        </section>
        <section className="auth-form-panel">
          <div className="auth-form">
            <button type="button" className="text-back" onClick={() => { setShowRecovery(false); setAuthError(""); setAuthMessage(""); }}>
              ← Back to sign in
            </button>
            <div className="eyebrow">PASSWORD RECOVERY</div>
            <h2>Reset your password</h2>
            <p className="form-lead">We’ll email you a one-time link to choose a new password.</p>
            <label className="field">
              <span>Email address</span>
              <input value={fields.email} onChange={(e) => update("email", e.target.value)} placeholder="you@run.edu.ng" type="email" autoComplete="email" />
            </label>
            {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
            {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
            <button type="button" className="primary wide" disabled={busy || !fields.email.trim()} onClick={async () => {
              setAuthError(""); setAuthMessage(""); setBusy(true);
              try {
                const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(fields.email), {
                  redirectTo: window.location.origin,
                });
                if (error) throw error;
                setAuthMessage("If an account exists for that email, a password reset link has been sent. Check your inbox.");
              } catch (error) {
                setAuthError(error instanceof Error ? error.message : "Unable to send the reset email. Please try again.");
              } finally {
                setBusy(false);
              }
            }}>
              {busy ? "Sending…" : "Send recovery link"} <Icon name="arrow" size={18} />
            </button>
          </div>
        </section>
      </div>
    );

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <div className="auth-brand">
          <Logo light />
        </div>
        <div className="visual-copy">
          <div className="float-card">
            <span className="float-icon"><Icon name="calendar" size={20} /></span>
            <div><small>STUDENT COMPANION</small><strong>Your academic life, organized</strong><span>Courses · Timetables · Reminders</span></div>
          </div>
          <h1>
            Your semester,
            <br />
            <em>beautifully</em> organized.
          </h1>
          <p>Courses, schedules and reminders — everything you need to stay one step ahead.</p>
          <div className="dots">
            <b />
            <span />
            <span />
          </div>
        </div>
        <div className="orb orb-a" />
        <div className="orb orb-b" />
        <div className="grid-art" />
      </section>
      <section className="auth-form-panel">
        <form className="auth-form" onSubmit={submit}>
          <div className="mobile-auth-brand">
            <Logo />
          </div>
          <div className="eyebrow">
            {mode === "register" ? "LET’S GET STARTED" : "WELCOME BACK"}
          </div>
          <h2>{mode === "register" ? "Create your account" : "Sign in to your account"}</h2>
          <p className="form-lead">
            {mode === "register"
              ? "Join other Redeemer’s University students staying organized."
              : "Your courses and timetable are waiting for you."}
          </p>
          {authError && <p className="auth-feedback error" role="alert">{authError}</p>}
          {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
          {mode === "register" && (
            <label className={`field ${submitted && !fields.name ? "invalid" : ""}`}>
              <span>Full name</span>
              <input
                value={fields.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. Oluwatobi Adebayo"
              />
              {submitted && !fields.name && <small>Please enter your full name.</small>}
            </label>
          )}
          <label className={`field ${submitted && !fields.email ? "invalid" : ""}`}>
            <span>Email address</span>
            <input
              value={fields.email}
              onChange={(e) => update("email", e.target.value)}
              placeholder="you@run.edu.ng"
              type="email"
              autoComplete="email"
            />
            {submitted && !fields.email && <small>Enter your email or student ID.</small>}
          </label>
          <label className={`field ${submitted && fields.password.length < 6 ? "invalid" : ""}`}>
            <span>Password</span>
            <div className="password-input-wrap">
              <input
                value={fields.password}
                onChange={(e) => update("password", e.target.value)}
                placeholder="At least 6 characters"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
              />
              <button type="button" className="password-visibility-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
                <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
              </button>
            </div>
            {submitted && fields.password.length < 6 && (
              <small>Password must be at least 6 characters.</small>
            )}
          </label>
          {mode === "register" && (
            <label
              className={`field ${submitted && fields.password !== fields.confirm ? "invalid" : ""}`}
            >
              <span>Confirm password</span>
              <div className="password-input-wrap">
                <input
                  value={fields.confirm}
                  onChange={(e) => update("confirm", e.target.value)}
                  placeholder="Enter password again"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                />
                <button type="button" className="password-visibility-toggle" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"} aria-pressed={showConfirmPassword}>
                  <Icon name={showConfirmPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
              {submitted && fields.password !== fields.confirm && (
                <small>Passwords do not match.</small>
              )}
            </label>
          )}
          {mode === "signin" && (
            <button type="button" className="forgot" onClick={() => setShowRecovery(true)}>
              Forgot password?
            </button>
          )}
          <button className="primary wide" type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"} <Icon name="arrow" size={18} />
          </button>
          <p className="switch-auth">
            {mode === "register" ? "Already have an account?" : "New to Student Companion?"}{" "}
            <button
              type="button"
              onClick={() => setView(mode === "register" ? "signin" : "register")}
            >
              {mode === "register" ? "Sign in" : "Create account"}
            </button>
          </p>
        </form>
      </section>
    </div>
  );
}


function PasswordResetScreen({ onComplete }: { onComplete: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage("Your password has been updated successfully.");
      window.setTimeout(onComplete, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <div className="auth-brand"><Logo light /></div>
        <div className="visual-copy">
          <div className="float-card mini"><Icon name="lock" /><span>Secure account recovery</span></div>
          <h1>A fresh start,<br /><em>one secure step.</em></h1>
          <p>Choose a new password to secure your Student Companion account.</p>
        </div>
        <div className="orb orb-a" /><div className="orb orb-b" />
      </section>
      <section className="auth-form-panel">
        <form className="auth-form" onSubmit={submit}>
          <div className="eyebrow">PASSWORD RECOVERY</div>
          <h2>Choose a new password</h2>
          <p className="form-lead">Use at least 6 characters.</p>
          <label className="field">
            <span>New password</span>
            <div className="password-input-wrap">
              <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="password-visibility-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
                <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
              </button>
            </div>
          </label>
          <label className="field">
            <span>Confirm new password</span>
            <div className="password-input-wrap">
              <input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              <button type="button" className="password-visibility-toggle" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"} aria-pressed={showConfirmPassword}>
                <Icon name={showConfirmPassword ? "eye-off" : "eye"} size={18} />
              </button>
            </div>
          </label>
          {error && <p className="auth-feedback error" role="alert">{error}</p>}
          {message && <p className="auth-feedback success" role="status">{message}</p>}
          <button className="primary wide" type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"} <Icon name="arrow" size={18} /></button>
        </form>
      </section>
    </div>
  );
}

function SetupScreen({ setView, userId, onSignOut, onProfileSaved }: { setView: (v: View) => void; userId: string; onSignOut: () => void; onProfileSaved: (profile: StudentAcademicProfile) => void }) {
  const [department, setDepartment] = useState("");
  const [faculty, setFaculty] = useState("");
  const [programmes, setProgrammes] = useState<PortalOption[]>([]);
  const [programmeName, setProgrammeName] = useState("");
  const [programme, setProgramme] = useState("");
  const [level, setLevel] = useState("");
  const [semester, setSemester] = useState("FIRST SEMESTER");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      curriculumRequest<{programmes:PortalOption[];stale:boolean;warning?:string}>("/options"),
      supabase.from("student_profiles").select("faculty, department, programme, programme_label, level, semester").eq("user_id", userId).maybeSingle(),
    ]).then(([optionsResult, profileResult]) => {
      if (!active) return;
      setProgrammes(optionsResult.programmes);
      setWarning(optionsResult.warning || (optionsResult.stale ? "Using saved portal options because the portal is unavailable." : ""));
      if (profileResult.error) throw profileResult.error;
      const saved = profileResult.data;
      if (saved) {
        setFaculty(saved.faculty);
        setDepartment(saved.department);
        setProgramme(saved.programme);
        setProgrammeName(
          allAcademicProgrammes.find((item) =>
            normalizeAcademicName(item) === normalizeAcademicName(saved.department)
            || normalizeAcademicName(saved.programme_label).includes(normalizeAcademicName(item))
            || normalizeAcademicName(item).includes(normalizeAcademicName(saved.programme_label))
          ) || ""
        );
        setLevel(saved.level);
        setSemester(saved.semester);
      }
    }).catch((err: Error) => {
      if (active) setError(err.message || "Unable to load your academic profile.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  const allAcademicProgrammes = Object.values(FACULTY_DICTIONARY).flat();
  const allDepartments = allAcademicProgrammes;
  const programmeMatches = allAcademicProgrammes
    .filter((name) => !department || normalizeAcademicName(name) === normalizeAcademicName(department))
    .map((name) => ({
      name,
      portalOption: programmes.find((item) => {
        const portalName = normalizeAcademicName(item.label);
        const dictionaryName = normalizeAcademicName(name);
        return portalName === dictionaryName
          || portalName.includes(dictionaryName)
          || dictionaryName.includes(portalName);
      }),
    }))
    .filter((item): item is { name: string; portalOption: PortalOption } => Boolean(item.portalOption));
  const selectedProgramme = programmeMatches.find((item) => item.name === programmeName);
  const matchingProgramme = selectedProgramme?.portalOption;
  const handleDepartmentChange = (value: string) => {
    const cleanedValue = cleanText(value);
    setDepartment(cleanedValue);
    const nextFaculty = findFaculty(cleanedValue);
    setFaculty(nextFaculty);
    setProgramme("");
    setProgrammeName("");
    const match = programmes.find((item) =>
      normalizeAcademicName(item.label) === normalizeAcademicName(cleanedValue)
      || normalizeAcademicName(item.label).includes(normalizeAcademicName(cleanedValue))
      || normalizeAcademicName(cleanedValue).includes(normalizeAcademicName(item.label))
    );
    if (match) {
      const dictionaryMatch = allAcademicProgrammes.find((item) =>
        normalizeAcademicName(match.label).includes(normalizeAcademicName(item))
        || normalizeAcademicName(item).includes(normalizeAcademicName(match.label))
      );
      setProgramme(match.value);
      setProgrammeName(dictionaryMatch || "");
    }
  };
  const handleProgrammeChange = (value: string) => {
    const cleanedValue = cleanText(value);
    setProgrammeName(cleanedValue);
    const match = programmeMatches.find((item) =>
      normalizeAcademicName(item.name) === normalizeAcademicName(cleanedValue)
    );
    setProgramme(match?.portalOption.value || "");
  };

  const saveProfile = async () => {
    setError("");
    if (!cleanText(department) || !faculty) {
      setError("Choose a department from the faculty dictionary.");
      return;
    }
    if (!selectedProgramme || selectedProgramme.portalOption.value !== programme) {
      setError("Choose a programme from the academic programme dictionary that matches the university portal.");
      return;
    }
    if (!/^(100|200|300|400|500|600)$/.test(level)) {
      setError("Level must be exactly 100, 200, 300, 400, 500 or 600.");
      return;
    }
    setSaving(true);
    try {
      const selectedProgramme = programmes.find((item) => item.value === programme)!;
      const { error: saveError } = await supabase.from("student_profiles").upsert({
        user_id: userId,
        faculty,
        department: cleanText(department),
        programme: cleanText(programme),
        programme_label: cleanText(selectedProgramme.label),
        level: cleanText(level),
        semester: cleanText(semester).toUpperCase(),
      }, { onConflict: "user_id" });
      if (saveError) throw saveError;
      onProfileSaved({ faculty, department: cleanText(department), programme: cleanText(programme), programme_label: cleanText(selectedProgramme.label), level: cleanText(level), semester: cleanText(semester).toUpperCase() });
      setView("courses");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save your academic profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="setup-page">
      <header className="setup-header"><Logo /><button className="quiet-btn" onClick={onSignOut}>Sign out</button></header>
      <main className="setup-main">
        <div className="eyebrow">YOUR ACADEMIC PROFILE</div>
        <h2>Set up your academic profile</h2>
        <p>Your faculty, department, programme and level are saved securely to your account.</p>
        {loading ? <p>Loading your profile and university programmes…</p> : <div className="setup-fields">
          <label className="field">
            <span>Department (type or select)</span>
            <select value={department} onChange={(event) => handleDepartmentChange(event.target.value)}>
              <option value="">Select your department</option>
              {allDepartments.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Faculty</span>
            <input value={faculty} readOnly placeholder="Faculty is detected from your department" />
          </label>
          <label className="field">
            <span>Programme (type or select)</span>
            <select value={programmeName} onChange={(event) => handleProgrammeChange(event.target.value)} disabled={!department || !programmeMatches.length}>
              <option value="">Select your programme</option>
              {programmeMatches.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
            {matchingProgramme
              ? <small>Matched to the university portal programme: {matchingProgramme.label}.</small>
              : <small>Select a programme listed in the academic dictionary.</small>}
          </label>
          <div className="field-row">
            <label className="field">
              <span>Current level (3 digits)</span>
              <input
                value={level}
                onChange={(event) => setLevel(event.target.value.replace(/\D/g, "").slice(0, 3))}
                onBlur={() => { if (level && !APPROVED_LEVELS.includes(level as typeof APPROVED_LEVELS[number])) setError("Enter only 100, 200, 300, 400, 500 or 600."); }}
                inputMode="numeric"
                pattern="(100|200|300|400|500|600)"
                maxLength={3}
                placeholder="e.g. 300"
              />
              <small>Only 100, 200, 300, 400, 500 or 600 are accepted.</small>
            </label>
            <label className="field"><span>Semester</span><select value={semester} onChange={(event) => setSemester(event.target.value)}><option value="FIRST SEMESTER">First Semester</option><option value="SECOND SEMESTER">Second Semester</option></select></label>
          </div>
        </div>}
        {warning && <p role="status">{warning}</p>}
        {error && <p role="alert" className="auth-feedback error">{error}</p>}
        <div className="import-note"><span><Icon name="sparkle" /></span><div><strong>Your profile is linked to your account</strong><p>You can sign in on another device and keep the same academic details.</p></div><Icon name="check" className="green" /></div>
        <div className="setup-actions">
          <button className="secondary" onClick={onSignOut}>Sign out</button>
          <button className="primary" disabled={loading || saving || !programmes.length} onClick={saveProfile}>{saving ? "Saving…" : "Save & find my courses"} <Icon name="arrow" size={18} /></button>
        </div>
      </main>
    </div>
  );
}

function Sidebar({
  view,
  setView,
  open,
  setOpen,
  onSignOut,
  displayName,
  initials,
  profile,
  isAdmin,
}: {
  view: View;
  setView: (v: View) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  onSignOut: () => void;
  displayName: string;
  initials: string;
  profile: StudentAcademicProfile | null;
  isAdmin: boolean;
}) {
  return (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <div className="sidebar-top">
        <Logo light />
        <button className="mobile-close" onClick={() => setOpen(false)}><Icon name="close" /></button>
      </div>
      <div className="semester-chip"><span>ACADEMIC PROFILE</span><strong>{profile?.semester || "Semester not set"}</strong></div>
      <nav>
        {navItems.filter((item) => item.id !== "admin" || isAdmin).map((item) => (
          <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => { setView(item.id); setOpen(false); }}>
            <Icon name={item.icon} size={19} /><span>{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <button onClick={onSignOut}><Icon name="logout" size={18} />Sign out</button>
        <div className="mini-profile">
          <div className="avatar">{initials}</div>
          <div><strong>{displayName}</strong><span>{profile ? `${profile.department} · ${profile.level} Level` : "Student account"}</span></div>
          <Icon name="chevron" size={16} />
        </div>
      </div>
    </aside>
  );
}

function AppHeader({ title, onMenu, initials }: { title: string; onMenu: () => void; initials: string }) {
  return (
    <header className="app-header">
      <button className="menu-button" onClick={onMenu}><Icon name="menu" /></button>
      <div className="app-header-brand">
        <svg className="app-header-logo" viewBox="0 0 40 40" role="img" aria-label="Academic Planner logo">
          <rect x="1" y="1" width="38" height="38" rx="12" fill="#173f2d" />
          <path d="M11 10h11.5a6.5 6.5 0 0 1 0 13H16v7h-5V10Z" fill="none" stroke="#d9ef9a" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M21 25h8M25 21v8" stroke="#d9ef9a" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <div><small>{title.toUpperCase()} · REDEEMER’S UNIVERSITY</small><h1>Academic Planner</h1><span className="app-header-tagline">Courses · Class &amp; Exam Timetables</span></div>
      </div>
      <div className="header-tools">
        <button className="icon-button"><Icon name="search" /></button>
        <button className="icon-button"><Icon name="bell" /></button>
        <div className="avatar">{initials}</div>
      </div>
    </header>
  );
}

type UpcomingTimetableItem = {
  kind: "class" | "exam";
  entry: TimetableEntry;
  startsAt: Date;
};

function parseTimetableDate(value: string, day: string, time: string, recurring: boolean): Date | null {
  const now = new Date();
  const clock = time.match(/(\\d{1,2})(?::(\\d{2}))?\\s*(AM|PM)?/i);
  let hours = clock ? Number(clock[1]) : 9;
  const minutes = clock?.[2] ? Number(clock[2]) : 0;
  const meridiem = clock?.[3]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  const dateText = value.trim();
  if (dateText) {
    const cleaned = dateText.replace(/^(MON|TUE|WED|THU|FRI|SAT|SUN)(DAY)?,?\\s*/i, "").trim();
    let parsed: Date | null = null;
    const monthFirst = cleaned.match(/^(JANUARY|JAN|FEBRUARY|FEB|MARCH|MAR|APRIL|APR|MAY|JUNE|JUN|JULY|JUL|AUGUST|AUG|SEPTEMBER|SEP|OCTOBER|OCT|NOVEMBER|NOV|DECEMBER|DEC)\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?$/i);
    const dayFirst = cleaned.match(/^(\\d{1,2})\\s+(JANUARY|JAN|FEBRUARY|FEB|MARCH|MAR|APRIL|APR|MAY|JUNE|JUN|JULY|JUL|AUGUST|AUG|SEPTEMBER|SEP|OCTOBER|OCT|NOVEMBER|NOV|DECEMBER|DEC)(?:,?\\s+(\\d{4}))?$/i);
    const numeric = cleaned.match(/^(\\d{1,2})[\\/. -](\\d{1,2})(?:[\\/. -](\\d{2,4}))?$/);
    if (monthFirst || dayFirst) {
      const monthNames = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
      const monthText = (monthFirst?.[1] || dayFirst?.[2] || "").slice(0,3).toUpperCase();
      const month = monthNames.indexOf(monthText);
      const dateNumber = Number(monthFirst?.[2] || dayFirst?.[1]);
      const yearText = monthFirst?.[3] || dayFirst?.[3];
      let year = yearText ? Number(yearText) : now.getFullYear();
      parsed = new Date(year, month, dateNumber, hours, minutes);
      if (!yearText && parsed.getTime() < now.getTime() - 60_000) parsed.setFullYear(year + 1);
    } else if (numeric) {
      const first = Number(numeric[1]), second = Number(numeric[2]);
      const yearText = numeric[3];
      const year = yearText ? (Number(yearText) < 100 ? 2000 + Number(yearText) : Number(yearText)) : now.getFullYear();
      parsed = new Date(year, second - 1, first, hours, minutes);
      if (!yearText && parsed.getTime() < now.getTime() - 60_000) parsed.setFullYear(year + 1);
    } else {
      const native = new Date(cleaned);
      if (!Number.isNaN(native.getTime())) parsed = new Date(native.getFullYear(), native.getMonth(), native.getDate(), hours, minutes);
    }
    if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
  }

  if (!recurring || !day) return null;
  const dayNames = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  const target = dayNames.indexOf(day.toLowerCase());
  if (target < 0) return null;
  const result = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
  let offset = (target - result.getDay() + 7) % 7;
  if (offset === 0 && result.getTime() < now.getTime()) offset = 7;
  result.setDate(result.getDate() + offset);
  return result;
}

function getUpcomingTimetableItems(classImport: TimetableImport | null, examImport: TimetableImport | null): UpcomingTimetableItem[] {
  const now = new Date();
  const items: UpcomingTimetableItem[] = [];
  for (const [kind, timetable] of [["class", classImport], ["exam", examImport]] as const) {
    for (const entry of timetable?.entries || []) {
      const startsAt = parseTimetableDate(entry.date, entry.day, entry.startTime, kind === "class");
      if (startsAt && startsAt.getTime() >= now.getTime() - 60_000) items.push({ kind, entry, startsAt });
    }
  }
  return items.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, 6);
}

function formatUpcomingDate(date: Date): string {
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

function Home({ setView, displayName, profile }: { setView: (v: View) => void; displayName: string; profile: StudentAcademicProfile | null }) {
  const [courseCount, setCourseCount] = useState<number | null>(null);
  const [weeklyLectureHours, setWeeklyLectureHours] = useState<number | null>(null);
  const [savedCoursesPreview, setSavedCoursesPreview] = useState<CurriculumCourse[]>([]);
  const [classImport, setClassImport] = useState<TimetableImport | null>(null);
  const [examImport, setExamImport] = useState<TimetableImport | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setDashboardLoading(true);
      setDashboardError("");
      try {
        const [classResult, examResult] = await Promise.all([
          timetableRequest<{ import: TimetableImport | null }>("?type=class"),
          timetableRequest<{ import: TimetableImport | null }>("?type=exam"),
        ]);
        const { data: selection, error: selectionError } = await supabase
          .from("student_course_selections")
          .select("selected_electives")
          .eq("programme", profile?.programme || "")
          .eq("level", profile?.level || "")
          .eq("semester", profile?.semester || "")
          .maybeSingle();
        if (selectionError) throw selectionError;

        let count = 0;
        let preview: CurriculumCourse[] = [];
        if (profile?.programme && profile.level && profile.semester) {
          const curriculum = await curriculumRequest<CurriculumResponse>("", {
            method: "POST",
            body: JSON.stringify({ programme: profile.programme, level: profile.level }),
          });
          const semesterCourses = curriculum.courses.filter((course) =>
            course.semester.toUpperCase().includes(profile.semester.toUpperCase())
          );
          const electives = Array.isArray(selection?.selected_electives) ? selection.selected_electives : [];
          preview = semesterCourses.filter((course) =>
            course.category === "COMPULSORY" || (course.category === "ELECTIVE" && electives.includes(course.code))
          );
          count = preview.length;
        }
        if (!active) return;
        setCourseCount(count);
        setSavedCoursesPreview(preview);
        setClassImport(classResult.import);
        setExamImport(examResult.import);
        const lectureMinutes = (classResult.import?.entries || []).reduce((total, entry) => {
          const start = toMinutes(entry.startTime);
          const end = toMinutes(entry.endTime);
          return start !== null && end !== null && end > start ? total + end - start : total;
        }, 0);
        setWeeklyLectureHours(lectureMinutes / 60);
      } catch (err) {
        if (active) setDashboardError(err instanceof Error ? err.message : "Some dashboard information could not be loaded.");
      } finally {
        if (active) setDashboardLoading(false);
      }
    };
    void loadDashboard();
    return () => { active = false; };
  }, [profile?.programme, profile?.level, profile?.semester]);

  const upcomingItems = getUpcomingTimetableItems(classImport, examImport);

  return (
    <div className="page-content home-page">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">YOUR STUDENT COMPANION</p>
          <h2>Welcome, {displayName}.</h2>
          <p>{profile ? `${profile.programme_label} · ${profile.level} Level · ${profile.semester}` : "Your academic details will appear here once your profile is complete."}</p>
        </div>
        <button className="secondary edit-semester" onClick={() => setView("setup")}><Icon name="edit" size={17} /> Edit academic profile</button>
      </section>
      <section className="analytics-strip" aria-label="Academic analytics">
        <article><span>SELECTED COURSES</span><strong>{dashboardLoading ? "—" : courseCount ?? 0}</strong><small>Courses this semester</small></article>
        <article><span>TOTAL COURSE UNITS</span><strong>{dashboardLoading ? "—" : savedCoursesPreview.reduce((sum, course) => sum + course.units, 0)}</strong><small>Selected academic units</small></article>
        <article><span>WEEKLY LECTURE HOURS</span><strong>{dashboardLoading || weeklyLectureHours === null ? "—" : weeklyLectureHours.toFixed(1)}</strong><small>Based on uploaded class timetable</small></article>
      </section>
      <section className="hero-card">
        <div className="next-label"><span>YOUR TIMETABLE</span><b>{classImport || examImport ? "Your schedules are saved" : "Ready when you are"}</b></div>
        <div className="hero-course">
          <div className="course-code orange"><Icon name="calendar" size={28} /></div>
          <div className="hero-next-event">
            <span className="course-tag">{upcomingItems.length ? `NEXT ${upcomingItems[0].kind.toUpperCase()}` : "PERSONAL TIMETABLE"}</span>
            {upcomingItems.length ? <>
              <h3>{upcomingItems[0].entry.code}{upcomingItems[0].entry.title ? ` · ${upcomingItems[0].entry.title}` : ""}</h3>
              <div className="meta"><span>{formatUpcomingDate(upcomingItems[0].startsAt)} · {upcomingItems[0].startsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{upcomingItems[0].entry.endTime ? ` – ${upcomingItems[0].entry.endTime}` : ""}</span></div>
              <div className="meta"><span>{upcomingItems[0].entry.venue || "Venue not specified"}</span></div>
            </> : <><h3>{classImport || examImport ? "Your uploaded timetable is ready" : "Build your real class and exam timetable"}</h3><div className="meta"><span>Upload a PDF, image or Word document</span></div></>}
          </div>
        </div>
        <div className="hero-actions">
          <button className="light-button" onClick={() => setView("class")}>{classImport ? "View class timetable" : "Upload class timetable"}</button>
          <button className="white-button" onClick={() => setView("exam")}>{examImport ? "View exam timetable" : "Upload exam timetable"} <Icon name="arrow" size={17} /></button>
        </div>
        <div className="hero-pattern" />
      </section>
      {dashboardError && <p className="auth-feedback error" role="alert">{dashboardError}</p>}
      <div className="dashboard-grid">
        <section className="card today-card">
          <div className="card-heading"><div><p className="eyebrow">YOUR COURSES</p><h3>Saved course selection</h3></div><button onClick={() => setView("courses")}>View courses <Icon name="arrow" size={15} /></button></div>
          <p>{dashboardLoading ? "Loading your saved courses…" : courseCount === null ? "Your saved course information is currently unavailable." : `You have ${courseCount} courses saved for this semester.`}</p>
          {!dashboardLoading && savedCoursesPreview.length > 0 && <div className="dashboard-course-preview">
            {savedCoursesPreview.slice(0, 5).map((course) => <div className="dashboard-course-chip" key={course.code}>
              <strong>{course.code}</strong><span>{course.title}</span><small>{course.units} units</small>
            </div>)}
            {savedCoursesPreview.length > 5 && <p className="dashboard-course-more">+{savedCoursesPreview.length - 5} more saved courses</p>}
          </div>}
          <button className="secondary" onClick={() => setView("courses")}>Open my courses</button>
        </section>
        <aside className="right-stack">
          <section className="card exam-preview">
            <div className="card-heading"><div><p className="eyebrow">CLASS TIMETABLE</p><h3>{classImport ? `${classImport.entries.length} saved entries` : "No timetable uploaded"}</h3></div></div>
            <p>{classImport ? `Last updated ${new Date(classImport.updatedAt).toLocaleDateString()} · ${classImport.fileName}` : "Upload your official class timetable to see your course schedule here."}</p>
            <button className="secondary" onClick={() => setView("class")}>{classImport ? "View class timetable" : "Upload class timetable"} <Icon name="chevron" /></button>
          </section>
          <section className="quick-actions">
            <p className="eyebrow">EXAM TIMETABLE</p>
            {examImport ? <>
              <div><strong>{examImport.entries.length} of your saved courses scheduled</strong><small>{examImport.fileName}</small></div>
              <button className="secondary" onClick={() => setView("exam")}>View exam timetable <Icon name="chevron" /></button>
            </> : <>
              <p>No exam timetable uploaded yet.</p>
              <button className="secondary" onClick={() => setView("exam")}>Upload exam timetable <Icon name="chevron" /></button>
            </>}
          </section>
        </aside>
      </div>
      <section className="course-section upcoming-section">
        <div className="section-title">
          <div><div><h3>Upcoming classes & exams</h3><p>Your next scheduled activities, in date and time order.</p></div></div>
          <span>{upcomingItems.length} upcoming</span>
        </div>
        {dashboardLoading ? <p>Loading your upcoming schedule…</p> : upcomingItems.length ? (
          <div className="upcoming-list">
            {upcomingItems.map(({ kind, entry, startsAt }, index) => (
              <button className="upcoming-item" key={`${kind}-${entry.code}-${startsAt.toISOString()}-${index}`} onClick={() => setView(kind)}>
                <span className={`upcoming-kind ${kind}`}>{kind === "exam" ? "EXAM" : "CLASS"}</span>
                <span className="upcoming-main"><strong>{entry.code}{entry.title ? ` · ${entry.title}` : ""}</strong><small>{formatUpcomingDate(startsAt)} · {startsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{entry.endTime ? ` – ${entry.endTime}` : ""}</small></span>
                <span className="upcoming-venue">{entry.venue || "Venue not specified"}</span>
                <Icon name="chevron" size={17}/>
              </button>
            ))}
          </div>
        ) : <p>{classImport || examImport ? "No future classes or exams could be identified from your saved timetable entries." : "Upload your class or exam timetable to see upcoming activities here."}</p>}
      </section>
      <section className="tip-banner"><span><Icon name="bell" /></span><div><strong>Keep your timetable up to date</strong><p>Replace an uploaded document whenever your department publishes a revised schedule.</p></div><button onClick={() => setView("notifications")}>Notification settings</button></section>
    </div>
  );
}

function CourseRow({ course, selected, locked, onToggle }: { course: CurriculumCourse; selected: boolean; locked?: boolean; onToggle?: () => void }) {
  return <div className={`course-row ${selected ? "selected" : ""}`}>
    <button className="course-check" disabled={locked} onClick={onToggle}>{locked ? <Icon name="lock" size={14} /> : selected ? <Icon name="check" size={15} /> : null}</button>
    <div className="course-abbr">{course.code.split(" ")[0]}<strong>{course.code.split(" ")[1] || ""}</strong></div>
    <div className="course-name"><strong>{course.title}</strong><span>{course.code} · {course.level} Level</span></div>
    <span className="unit-pill">{course.units} units</span><span className={`select-state ${locked ? "locked" : ""}`}>{locked ? "Required" : selected ? "Selected" : "Add"}</span>
  </div>;
}

function Courses({ setView }: { setView: (v: View) => void }) {
  const [curriculum, setCurriculum] = useState<CurriculumResponse | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<"select" | "review">("select");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [profile, setProfile] = useState<{programme:string;programmeLabel:string;level:string;semester:string}|null>(null);

  const loadCurriculum = async () => {
    try {
      setLoading(true);
      setError("");
      setSaveMessage("");
      const { data: details, error: profileError } = await supabase.from("student_profiles")
        .select("programme, programme_label, level, semester").maybeSingle();
      if (profileError) throw profileError;
      if (!details) { setView("setup"); return; }
      setProfile(details);
      const [curriculumData, savedSelection] = await Promise.all([
        curriculumRequest<CurriculumResponse>("", {
          method: "POST",
          body: JSON.stringify({ programme: details.programme, level: details.level }),
        }),
        supabase.from("student_course_selections").select("selected_electives")
          .eq("programme", details.programme).eq("level", details.level)
          .eq("semester", details.semester).maybeSingle(),
      ]);
      if (savedSelection.error) throw savedSelection.error;
      setCurriculum(curriculumData);
      const semesterCourses = curriculumData.courses.filter((course) => course.semester.toUpperCase().includes(details.semester));
      const validElectives = new Set(semesterCourses.filter((course) => course.category === "ELECTIVE").map((course) => course.code));
      setSelected((savedSelection.data?.selected_electives || []).filter((code: string) => validElectives.has(code)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load curriculum or your saved course selection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadCurriculum(); }, []);

  const courses = curriculum?.courses || [];
  const semesterCourses = courses.filter((course) => course.semester.toUpperCase().includes(profile?.semester || "FIRST"));
  const compulsoryCourses = semesterCourses.filter((course) => course.category === "COMPULSORY");
  const electiveCourses = semesterCourses.filter((course) => course.category === "ELECTIVE");
  const total = [...compulsoryCourses, ...electiveCourses.filter((course) => selected.includes(course.code))]
    .reduce((sum, course) => sum + course.units, 0);
  const toggle = (code: string) => {
    setSaveMessage("");
    setSelected((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
  };

  const saveSelection = async () => {
    if (!profile) return;
    setSaving(true);
    setError("");
    setSaveMessage("");
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Your session has expired. Please sign in again.");
      const { error: saveError } = await supabase.from("student_course_selections").upsert({
        user_id: user.id,
        programme: profile.programme,
        level: profile.level,
        semester: profile.semester,
        selected_electives: selected,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,programme,level,semester" });
      if (saveError) throw saveError;
      setSaveMessage("Your course selection has been saved. It will be here when you return.");
      setView("home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your course selection could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return <div className="page-content courses-page">
    <div className="page-title-row"><div><p className="eyebrow">REDEEMER’S UNIVERSITY · {profile?.semester || "CURRICULUM"}</p><h2>Choose your courses</h2><p>{profile?.programmeLabel || "Programme"} · {profile?.level || ""} Level</p></div><button className="secondary" onClick={()=>setView("setup")}><Icon name="edit" size={16}/> Edit profile</button></div>
    <div className="import-status"><span><Icon name={curriculum?.stale ? "clock" : "check"}/></span><div><strong>{loading?"Retrieving curriculum…":error?"Curriculum unavailable":curriculum?.stale?"Showing saved curriculum":"Curriculum retrieved successfully"}</strong><p>{loading?"Loading your saved course list…":error||curriculum?.warning||(curriculum?"Last synced " + new Date(curriculum.updatedAt).toLocaleString() + " · Source: " + curriculum.source:"No curriculum loaded.")}</p></div><button disabled={loading} onClick={()=>void loadCurriculum()}>Reload</button></div>
    {error && <p className="auth-feedback error" role="alert">{error}</p>}
    {loading ? <section className="course-section"><p>Loading your saved course list…</p></section> : !error && !semesterCourses.length ? <section className="course-section"><p>No courses were returned for this semester and level. Try reloading or check the academic profile.</p></section> : !error && <>
      <div className="course-tabs"><button className={tab==="select"?"active":""} onClick={()=>setTab("select")}>Select courses</button><button className={tab==="review"?"active":""} onClick={()=>setTab("review")}>Review selection <span>{compulsoryCourses.length+selected.length}</span></button></div>
      {tab==="select" ? <>
        <section className="course-section"><div className="section-title"><div><span className="required-icon"><Icon name="lock" size={16}/></span><div><h3>Compulsory courses</h3><p>Required for your programme and selected automatically.</p></div></div><span>{compulsoryCourses.length} courses</span></div><div className="course-list">{compulsoryCourses.map((course)=><CourseRow key={course.code} course={course} selected locked/>)}</div></section>
        <section className="course-section"><div className="section-title"><div><span className="elective-icon"><Icon name="sparkle" size={16}/></span><div><h3>Elective courses</h3><p>Choose courses that fit your interests and unit limit.</p></div></div><span>{selected.length} selected</span></div><div className="course-list">{electiveCourses.map((course)=><CourseRow key={course.code} course={course} selected={selected.includes(course.code)} onToggle={()=>toggle(course.code)}/>)}</div></section>
      </> : <section className="review-card"><div className="review-head"><span><Icon name="check" size={24}/></span><div><h3>Your course selection</h3><p>Review your {compulsoryCourses.length+selected.length} courses before saving.</p></div></div>{[...compulsoryCourses,...electiveCourses.filter((course)=>selected.includes(course.code))].map((course)=><div className="review-line" key={course.code}><span>{course.code}</span><strong>{course.title}</strong><small>{course.units} units</small></div>)}</section>}
      {saveMessage && <p className="auth-feedback success" role="status">{saveMessage}</p>}
      <div className="course-footer"><div><span>TOTAL UNITS</span><strong>{total}</strong><small>Based on the courses selected above</small></div><button className="primary" disabled={saving} onClick={()=>void saveSelection()}>{saving?"Saving…":"Save & continue"} <Icon name="arrow" size={18}/></button></div>
    </>}
  </div>;
}

function UploadPanel({ type, onComplete }: { type: "class" | "exam"; onComplete: (data: TimetableImport) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    if (!file) { setError("Choose a PDF, image or Word document first."); return; }
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("type", type);
      form.append("file", file);
      const result = await timetableRequest<{ import: TimetableImport }>("/import", { method: "POST", body: form });
      onComplete(result.import);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The timetable could not be extracted.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="upload-layout">
      <section className="upload-card">
        <span className="upload-icon"><Icon name="upload" size={28} /></span>
        <h3>Upload your {type} timetable</h3>
        <p>Choose the official timetable. We’ll extract its text, identify course rows and save the result to your account.</p>
        <input ref={inputRef} className="file-input" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.csv,application/pdf,image/png,image/jpeg,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => { setFile(event.target.files?.[0] || null); setError(""); }} />
        <button type="button" className="secondary" onClick={() => inputRef.current?.click()}>Choose a file</button>
        {file && <p className="selected-file">{file.name}</p>}
        <button type="button" className="primary" disabled={uploading || !file} onClick={() => void start()}>{uploading ? "Extracting and saving…" : "Extract timetable"}</button>
        <span className="file-help">PDF, PNG, JPG, WEBP, DOCX, TXT or CSV · Max 15 MB</span>
        {error && <p className="auth-feedback error" role="alert">{error}</p>}
        {uploading && <div className="progress"><i /><span>Reading document and identifying timetable entries…</span></div>}
      </section>
      <aside className="upload-tips">
        <p className="eyebrow">FOR BEST RESULTS</p>
        <div><span>1</span><p><strong>Use a clear copy</strong>Make sure the page is readable and upright.</p></div>
        <div><span>2</span><p><strong>Include the full table</strong>Course codes, days, times and venues help improve extraction.</p></div>
        <div><span>3</span><p><strong>Review the extracted rows</strong>OCR can make mistakes, especially on blurry images.</p></div>
      </aside>
    </div>
  );
}

function TimetableTable({ data }: { data: TimetableImport }) {
  const conflicts = findScheduleConflicts(data.entries.map((entry, index): ScheduleSlot => ({
    id: `saved-${index}`, code: entry.code, title: entry.title, day: entry.day,
    startTime: entry.startTime, endTime: entry.endTime, venue: entry.venue, source: "official",
  })));
  return (
    <section className="course-section timetable-results">
      <div className="section-title"><div><div><h3>Extracted timetable</h3><p>{data.entries.length} rows extracted from {data.fileName}</p></div></div><span>Saved to your account</span></div>
      {conflicts.length > 0 && <p className="auth-feedback error" role="alert">This timetable contains {conflicts.length} overlapping lecture pair(s). Review the conflicting rows before relying on this schedule.</p>}
      <div className="table-scroll">
        <table className="extracted-table">
          <thead><tr><th>Course code</th><th>Course title</th><th>Day</th><th>Date</th><th>Start</th><th>End</th><th>Venue</th></tr></thead>
          <tbody>{data.entries.map((entry, index) => <tr key={`${entry.code}-${index}`}><td><strong>{entry.code || "—"}</strong></td><td>{entry.title || "—"}</td><td>{entry.day || "—"}</td><td>{entry.date || "—"}</td><td>{entry.startTime || "—"}</td><td>{entry.endTime || "—"}</td><td>{entry.venue || "—"}</td></tr>)}</tbody>
        </table>
      </div>
      <details className="extracted-source"><summary>View extracted source text</summary><pre>{data.extractedText}</pre></details>
    </section>
  );
}

function TimetablePage({ type }: { type: "class" | "exam" }) {
  const [saved, setSaved] = useState<TimetableImport | null>(null);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editedText, setEditedText] = useState("");
  const [editedEntries, setEditedEntries] = useState<TimetableEntry[]>([]);
  const [savingEdits, setSavingEdits] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadSaved = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await timetableRequest<{ import: TimetableImport | null }>(`?type=${type}`);
      setSaved(result.import);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your saved timetable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadSaved(); }, [type]);

  const beginEditing = () => {
    if (!saved) return;
    setEditedText(saved.extractedText);
    setEditedEntries(saved.entries.map((entry) => ({ ...entry })));
    setEditing(true);
    setError("");
  };

  const updateEntry = (index: number, field: keyof TimetableEntry, value: string) => {
    setEditedEntries((current) => current.map((entry, i) => i === index ? { ...entry, [field]: value } : entry));
  };

  const addEntry = () => setEditedEntries((current) => [...current, {
    code: "", title: "", day: "", date: "", startTime: "", endTime: "", venue: "", rawLine: "",
  }]);

  const removeEntry = (index: number) => setEditedEntries((current) => current.filter((_, i) => i !== index));

  const saveEdits = async () => {
    if (!saved) return;
    const validEntries = editedEntries.filter((entry) => entry.code.trim());
    if (!validEntries.length) { setError("Add at least one course row before saving."); return; }
    const conflicts = findScheduleConflicts(validEntries.map((entry, index): ScheduleSlot => ({
      id: `edited-${index}`, code: entry.code, title: entry.title, day: entry.day,
      startTime: entry.startTime, endTime: entry.endTime, venue: entry.venue, source: "official",
    })));
    if (conflicts.length) {
      const first = conflicts[0];
      setError(`Cannot save: ${first.first.code} overlaps with ${first.second.code} on ${first.first.day}. Resolve all ${conflicts.length} conflict(s) first.`);
      return;
    }
    setSavingEdits(true);
    setError("");
    try {
      const result = await timetableRequest<{ import: TimetableImport }>("/edit", {
        method: "POST",
        body: JSON.stringify({ type, extractedText: cleanText(editedText), entries: validEntries.map((entry) => ({
          ...entry, code: cleanText(entry.code).toUpperCase(), title: cleanText(entry.title),
          day: cleanText(entry.day), date: cleanText(entry.date), startTime: cleanText(entry.startTime),
          endTime: cleanText(entry.endTime), venue: cleanText(entry.venue), rawLine: cleanText(entry.rawLine),
        })) }),
      });
      setSaved(result.import);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your timetable edits could not be saved.");
    } finally {
      setSavingEdits(false);
    }
  };

  const deleteSaved = async () => {
    if (!saved || !window.confirm("Delete the uploaded " + type + " timetable? This cannot be undone.")) return;
    setDeleting(true);
    setError("");
    try {
      await timetableRequest<{ message: string }>("?type=" + type, { method: "DELETE" });
      setSaved(null);
      setShowUpload(true);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The timetable could not be deleted.");
    } finally {
      setDeleting(false);
    }
  };

  const heading = type === "class" ? "Class timetable" : "Exam timetable";
  if (loading) return <div className="page-content"><p>Loading your saved {type} timetable…</p></div>;

  if (showUpload || !saved) {
    return (
      <div className="page-content">
        <div className="page-title-row"><div><p className="eyebrow">TIMETABLE IMPORT</p><h2>Build your {heading.toLowerCase()}</h2><p>Upload a PDF, image or Word document. The extracted entries will be saved to your account.</p></div></div>
        {error && <p className="auth-feedback error" role="alert">{error}</p>}
        <UploadPanel type={type} onComplete={(data) => { setSaved(data); setShowUpload(false); setEditing(false); setError(""); }} />
        {saved && <button className="secondary" onClick={() => setShowUpload(false)}>Back to saved timetable</button>}
      </div>
    );
  }

  return (
    <div className={`page-content ${type === "exam" ? "exam-page" : "timetable-page"}`}>
      <div className="page-title-row"><div><p className="eyebrow">SAVED TO YOUR ACCOUNT</p><h2>{heading}</h2><p>Last updated {new Date(saved.updatedAt).toLocaleString()} · {saved.fileName}</p></div></div>
      {error && <p className="auth-feedback error" role="alert">{error}</p>}
      {editing ? (
        <section className="course-section timetable-editor">
          <div className="section-title"><div><div><h3>Review and edit extracted timetable</h3><p>Correct the scanned text or update individual course details, then save your changes.</p></div></div><span>{editedEntries.length} rows</span></div>
          <label className="editor-source-label">Scanned / extracted source text</label>
          <textarea className="editor-source-text" value={editedText} onChange={(event) => setEditedText(event.target.value)} rows={8} placeholder="Edit the scanned text here…" />
          <div className="editor-table-wrap">
            <table className="extracted-table editor-table">
              <thead><tr><th>Course code</th><th>Course title</th><th>Day</th><th>Date</th><th>Start</th><th>End</th><th>Venue</th><th></th></tr></thead>
              <tbody>{editedEntries.map((entry, index) => <tr key={index}>
                {(["code", "title", "day", "date", "startTime", "endTime", "venue"] as const).map((field) => <td key={field}><input aria-label={field} value={entry[field]} onChange={(event) => updateEntry(index, field, event.target.value)} /></td>)}
                <td><button className="text-button danger" onClick={() => removeEntry(index)} aria-label="Remove row">Remove</button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="editor-actions"><button className="secondary" onClick={addEntry}>Add course row</button><span /><button className="secondary" onClick={() => setEditing(false)} disabled={savingEdits}>Cancel</button><button className="primary" onClick={() => void saveEdits()} disabled={savingEdits}>{savingEdits ? "Saving changes…" : "Save timetable changes"}</button></div>
        </section>
      ) : <TimetableTable data={saved} />}
      <div className="timetable-actions timetable-management-actions" aria-label="Timetable management">
        {!editing && <button className="secondary" onClick={beginEditing}><Icon name="edit" size={16} /> Edit extracted timetable</button>}
        <button className="secondary" onClick={() => { setEditing(false); setShowUpload(true); }}><Icon name="upload" size={16} /> Replace timetable</button>
        <button className="secondary danger" disabled={deleting} onClick={() => void deleteSaved()}>{deleting ? "Deleting…" : "Delete timetable"}</button>
      </div>
    </div>
  );
}

function ClassTimetable() { return <TimetablePage type="class" />; }
function ExamTimetable() { return <TimetablePage type="exam" />; }

function Notifications() {
  const [enabled, setEnabled] = useState(true);
  const [classTime, setClassTime] = useState("15 minutes before");
  const [examTime, setExamTime] = useState("1 day before");
  return (
    <div className="page-content notifications-page">
      <div className="page-title-row">
        <div>
          <p className="eyebrow">STAY IN THE LOOP</p>
          <h2>Notifications</h2>
          <p>Control how and when you receive reminders.</p>
        </div>
      </div>
      <div className={`permission-card ${enabled ? "enabled" : ""}`}>
        <span>
          <Icon name="bell" size={25} />
        </span>
        <div>
          <strong>Push notifications are {enabled ? "enabled" : "turned off"}</strong>
          <p>
            {enabled
              ? "You’ll receive reminders even when the app is closed."
              : "Enable notifications so you never miss an update."}
          </p>
        </div>
        <button className={`toggle ${enabled ? "on" : ""}`} onClick={() => setEnabled(!enabled)}>
          <i />
        </button>
      </div>
      <div className="settings-grid">
        <section className="settings-card">
          <div className="settings-head">
            <span className="orange-soft">
              <Icon name="calendar" />
            </span>
            <div>
              <h3>Class reminders</h3>
              <p>Get a heads-up before each class.</p>
            </div>
            <button className="toggle on">
              <i />
            </button>
          </div>
          <label>
            <span>Remind me</span>
            <select value={classTime} onChange={(e) => setClassTime(e.target.value)}>
              <option>15 minutes before</option>
              <option>30 minutes before</option>
              <option>1 hour before</option>
            </select>
          </label>
          <label className="check-setting">
            <span>
              <i>
                <Icon name="check" size={13} />
              </i>
              <div>
                <strong>Room change alerts</strong>
                <small>Notify me when a class venue changes.</small>
              </div>
            </span>
          </label>
        </section>
        <section className="settings-card">
          <div className="settings-head">
            <span className="purple-soft">
              <Icon name="exam" />
            </span>
            <div>
              <h3>Exam reminders</h3>
              <p>Stay prepared for upcoming papers.</p>
            </div>
            <button className="toggle on">
              <i />
            </button>
          </div>
          <label>
            <span>First reminder</span>
            <select value={examTime} onChange={(e) => setExamTime(e.target.value)}>
              <option>1 day before</option>
              <option>3 days before</option>
              <option>1 week before</option>
            </select>
          </label>
          <label className="check-setting">
            <span>
              <i>
                <Icon name="check" size={13} />
              </i>
              <div>
                <strong>Morning-of reminder</strong>
                <small>Send an extra reminder at 7:00 AM.</small>
              </div>
            </span>
          </label>
        </section>
      </div>
      <section className="preview-section">
        <div className="section-title">
          <div>
            <div>
              <h3>Notification previews</h3>
              <p>Here’s what your reminders will look like.</p>
            </div>
          </div>
        </div>
        <div className="notification-examples"><p>Your class and exam reminders will appear here after you upload your timetable. No sample notifications are shown.</p></div>
      </section>
    </div>
  );
}

function Profile({ setView, onSignOut, displayName, email, initials, profile, darkMode, onToggleDarkMode }: {
  setView: (v: View) => void;
  onSignOut: () => void;
  displayName: string;
  email: string;
  initials: string;
  profile: StudentAcademicProfile | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}) {
  return (
    <div className="page-content profile-page">
      <div className="page-title-row"><div><p className="eyebrow">YOUR ACCOUNT</p><h2>Profile & settings</h2><p>Your details are taken from the account you signed up with.</p></div></div>
      <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-hero">
            <div className="profile-avatar">{initials}</div>
            <div><h3>{displayName}</h3><p>{email || "Email not available"}</p></div>
            <button className="secondary" onClick={() => setView("setup")}><Icon name="edit" size={16} /> Edit</button>
          </div>
          <div className="detail-grid">
            <div><span>FACULTY</span><strong>{profile?.faculty || "Not set"}</strong></div>
            <div><span>DEPARTMENT</span><strong>{profile?.department || "Not set"}</strong></div>
            <div><span>PROGRAMME</span><strong>{profile?.programme_label || "Not set"}</strong></div>
            <div><span>CURRENT LEVEL</span><strong>{profile?.level ? `${profile.level} Level` : "Not set"}</strong></div>
            <div><span>SEMESTER</span><strong>{profile?.semester || "Not set"}</strong></div>
          </div>
          <button className="change-academic" onClick={() => setView("setup")}><Icon name="book" /><span><strong>Academic profile</strong><small>Update your programme, level or semester</small></span><Icon name="chevron" /></button>
        </section>
        <aside className="account-links">
          <section className="theme-setting-card">
            <div className="theme-setting-icon"><Icon name={darkMode ? "moon" : "sun"} /></div>
            <div className="theme-setting-copy"><strong>Dark theme</strong><small>{darkMode ? "Dark appearance is enabled" : "Use a darker appearance across the app"}</small></div>
            <button type="button" className={`theme-switch ${darkMode ? "enabled" : ""}`} role="switch" aria-checked={darkMode} aria-label="Toggle dark theme" onClick={onToggleDarkMode}><span /></button>
          </section>
          <button onClick={() => setView("notifications")}><Icon name="bell" /><span><strong>Notification settings</strong><small>Manage your reminders</small></span><Icon name="chevron" /></button>
          <button className="danger" onClick={onSignOut}><Icon name="logout" /><span><strong>Sign out</strong><small>Sign out of this account</small></span></button>
        </aside>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>("signin");
  const [menuOpen, setMenuOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [academicProfile, setAcademicProfile] = useState<StudentAcademicProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const isAdmin = session?.user.app_metadata?.role === "admin";
  const [darkMode, setDarkMode] = useState(() => window.localStorage.getItem("academic-planner-theme") === "dark");

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    window.localStorage.setItem("academic-planner-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((current) => !current);

  useEffect(() => {
    let alive = true;
    const applySession = async (nextSession: Session | null, event?: string) => {
      if (!alive) return;
      setSession(nextSession);
      if (!nextSession) {
        setAcademicProfile(null);
        setView("signin");
        setAuthLoading(false);
        return;
      }
      if (event === "PASSWORD_RECOVERY") {
        setView("reset-password");
        setAuthLoading(false);
        return;
      }
      if (nextSession.user.app_metadata?.role === "admin") {
        setAcademicProfile(null);
        setView("admin");
        setAuthLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase.from("student_profiles").select("faculty, department, programme, programme_label, level, semester").eq("user_id", nextSession.user.id).maybeSingle();
        if (error) throw error;
        if (alive) { setAcademicProfile(data); setView(data ? "home" : "setup"); }
      } catch {
        if (alive) { setAcademicProfile(null); setView("setup"); }
      } finally {
        if (alive) setAuthLoading(false);
      }
    };
    supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      applySession(nextSession, event);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setAcademicProfile(null);
    setView("signin");
  };
  const title = useMemo(
    () => navItems.find((n) => n.id === view)?.label || "Academic Planner",
    [view],
  );
  const displayName = String(session?.user.user_metadata?.full_name || session?.user.email?.split("@")[0] || "Student");
  const initials = getInitials(displayName);

  if (authLoading) return <div className="auth-loading">Checking your secure session…</div>;
  if (!session) return <AuthScreen mode={view === "register" ? "register" : "signin"} setView={setView} />;
  if (view === "reset-password") return <PasswordResetScreen onComplete={() => {
    void supabase.from("student_profiles").select("user_id").eq("user_id", session.user.id).maybeSingle()
      .then(({ data, error }) => setView(!error && data ? "home" : "setup"));
  }} />;
  if (isAdmin) return <div className="admin-shell"><AdminDashboard onSignOut={signOut} /></div>;
  if (view === "setup") return <SetupScreen setView={setView} userId={session.user.id} onSignOut={signOut} onProfileSaved={setAcademicProfile} />;

  return (
    <div className="app-shell">
      <Sidebar view={view} setView={setView} onSignOut={signOut} open={menuOpen} setOpen={setMenuOpen} displayName={displayName} initials={initials} profile={academicProfile} isAdmin={isAdmin} />
      {menuOpen && (
        <button className="menu-overlay" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
      )}
      <main className="main-area">
        <AppHeader title={title} onMenu={() => setMenuOpen(true)} initials={initials} />
        {view === "home" && <Home setView={setView} displayName={displayName} profile={academicProfile} />}
        {view === "courses" && <Courses setView={setView} />}
        {view === "class" && <ClassTimetable />}
        {view === "planner" && <TimetableBuilder />}
        {view === "exam" && <ExamTimetable />}
        {view === "notifications" && <Notifications />}
        {view === "admin" && isAdmin && <AdminDashboard />}
        {view === "profile" && <Profile setView={setView} onSignOut={signOut} displayName={displayName} email={session.user.email || ""} initials={initials} profile={academicProfile} darkMode={darkMode} onToggleDarkMode={toggleDarkMode} />}
      </main>
      <nav className="bottom-nav">
        {navItems.filter((item) => item.id !== "admin" || isAdmin).slice(0, 5).map((item) => (
          <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>
            <Icon name={item.icon} size={20} />
            <span>{item.label.replace(" Timetable", "")}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
