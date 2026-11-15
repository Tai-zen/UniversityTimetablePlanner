import { useEffect, useMemo, useState } from "react";
import type { AuthUser, Course, ProfileInput } from "@companion/shared";
import * as api from "./api";

type View =
  | "register"
  | "signin"
  | "setup"
  | "courses"
  | "home"
  | "class"
  | "exam"
  | "notifications"
  | "profile";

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
  | "list";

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

const schedule = [
  {
    day: "MON",
    date: "14",
    time: "9:00 AM",
    end: "11:00 AM",
    code: "CSC 411",
    title: "Artificial Intelligence",
    venue: "LT 2",
    color: "orange",
    lecturer: "Dr. A. Okafor",
  },
  {
    day: "MON",
    date: "14",
    time: "1:00 PM",
    end: "3:00 PM",
    code: "CSC 417",
    title: "Mobile App Development",
    venue: "ICT Lab",
    color: "purple",
    lecturer: "Mrs. T. Adebayo",
  },
  {
    day: "TUE",
    date: "15",
    time: "10:00 AM",
    end: "12:00 PM",
    code: "CSC 413",
    title: "Computer Networks",
    venue: "ETF 04",
    color: "blue",
    lecturer: "Dr. K. Bamidele",
  },
  {
    day: "WED",
    date: "16",
    time: "8:00 AM",
    end: "10:00 AM",
    code: "CSC 419",
    title: "Research Methodology",
    venue: "LT 1",
    color: "green",
    lecturer: "Prof. S. Ola",
  },
  {
    day: "THU",
    date: "17",
    time: "12:00 PM",
    end: "2:00 PM",
    code: "CSC 415",
    title: "Compiler Construction",
    venue: "CSC Lab",
    color: "pink",
    lecturer: "Dr. P. James",
  },
];

const navItems: { id: View; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "courses", label: "My Courses", icon: "book" },
  { id: "class", label: "Class Timetable", icon: "calendar" },
  { id: "exam", label: "Exam Timetable", icon: "exam" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "profile", label: "Profile & Settings", icon: "user" },
];

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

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
  onAuthed,
}: {
  mode: "register" | "signin";
  setView: (v: View) => void;
  onAuthed: (user: AuthUser, mode: "register" | "signin") => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [fields, setFields] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoverySent, setRecoverySent] = useState(false);
  const update = (key: keyof typeof fields, value: string) =>
    setFields({ ...fields, [key]: value });
  const minPassword = mode === "register" ? 8 : 1;
  const passwordInvalid = submitted && fields.password.length < minPassword;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError("");
    const valid =
      fields.email.trim() &&
      fields.password.length >= minPassword &&
      (mode === "signin" || (fields.name.trim() && fields.password === fields.confirm));
    if (!valid) return;
    setBusy(true);
    try {
      const user =
        mode === "register"
          ? await api.register(fields.name, fields.email, fields.password)
          : await api.login(fields.email, fields.password);
      onAuthed(user, mode);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const sendRecovery = async () => {
    setError("");
    setBusy(true);
    try {
      await api.forgotPassword(recoveryEmail);
      setRecoverySent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (showRecovery)
    return (
      <div className="auth-page">
        <section className="auth-visual">
          <div className="auth-brand">
            <Logo light />
          </div>
          <div className="visual-copy">
            <div className="float-card mini">
              <Icon name="lock" />
              <span>Secure account recovery</span>
            </div>
            <h1>
              We’ll get you
              <br />
              back on track.
            </h1>
            <p>Enter your school email and we’ll send you a secure reset link.</p>
          </div>
          <div className="orb orb-a" />
          <div className="orb orb-b" />
        </section>
        <section className="auth-form-panel">
          <div className="auth-form">
            <button className="text-back" onClick={() => setShowRecovery(false)}>
              ← Back to sign in
            </button>
            <div className="eyebrow">PASSWORD RECOVERY</div>
            <h2>Reset your password</h2>
            <p className="form-lead">Enter the email connected to your student account.</p>
            <label className="field">
              <span>Email address</span>
              <input
                placeholder="you@run.edu.ng"
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="primary wide"
              disabled={busy || !recoveryEmail.trim()}
              onClick={sendRecovery}
            >
              {busy ? "Sending..." : "Send recovery link"} <Icon name="arrow" size={18} />
            </button>
            {recoverySent && (
              <div className="success-note">
                <Icon name="check" size={18} />
                <span>
                  If that email is registered, a reset link is on its way. It is valid for 30
                  minutes.
                </span>
              </div>
            )}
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
            <span className="float-icon">
              <Icon name="calendar" size={20} />
            </span>
            <div>
              <small>NEXT CLASS</small>
              <strong>Artificial Intelligence</strong>
              <span>9:00 AM · LT 2</span>
            </div>
            <b>12m</b>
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
        <div className="mobile-auth-brand">
          <Logo />
        </div>
        <form className="auth-form" onSubmit={submit}>
          <div className="eyebrow">
            {mode === "register" ? "LET’S GET STARTED" : "WELCOME BACK"}
          </div>
          <h2>{mode === "register" ? "Create your account" : "Sign in to your account"}</h2>
          <p className="form-lead">
            {mode === "register"
              ? "Join other Redeemer’s University students staying organized."
              : "Your courses and timetable are waiting for you."}
          </p>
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
            <span>{mode === "register" ? "Email address" : "Email or student ID"}</span>
            <input
              value={fields.email}
              onChange={(e) => update("email", e.target.value)}
              placeholder="you@run.edu.ng"
            />
            {submitted && !fields.email && <small>Enter your email or student ID.</small>}
          </label>
          <label className={`field ${passwordInvalid ? "invalid" : ""}`}>
            <span>Password</span>
            <input
              value={fields.password}
              onChange={(e) => update("password", e.target.value)}
              placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
              type="password"
            />
            {passwordInvalid && (
              <small>
                {mode === "register"
                  ? "Password must be at least 8 characters."
                  : "Enter your password."}
              </small>
            )}
          </label>
          {mode === "register" && (
            <label
              className={`field ${submitted && fields.password !== fields.confirm ? "invalid" : ""}`}
            >
              <span>Confirm password</span>
              <input
                value={fields.confirm}
                onChange={(e) => update("confirm", e.target.value)}
                placeholder="Enter password again"
                type="password"
              />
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
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary wide" type="submit" disabled={busy}>
            {busy ? "Please wait..." : mode === "register" ? "Create account" : "Sign in"}{" "}
            <Icon name="arrow" size={18} />
          </button>
          <div className="divider">
            <span>or continue with</span>
          </div>
          <button type="button" className="portal-btn">
            <span>R</span> Redeemer’s Student Portal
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

function SetupScreen({
  setView,
  onSaved,
}: {
  setView: (v: View) => void;
  onSaved: (p: ProfileInput) => void;
}) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState({
    department: "Computer Science",
    programme: "B.Sc. Computer Science",
    level: "400 Level",
    semester: "First Semester",
  });
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await api.saveProfile({
        department: selected.department,
        programme: selected.programme,
        level: api.parseLevel(selected.level),
        semester: api.parseSemester(selected.semester),
        academicSession: api.currentSession(),
      });
      onSaved(saved);
      setView("courses");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  const options =
    step === 1
      ? {
          title: "What’s your department?",
          subtitle: "This helps us find the right curriculum for you.",
          key: "department" as const,
          items: [
            "Computer Science",
            "Mass Communication",
            "Accounting",
            "Biochemistry",
            "Political Science",
            "Nursing Science",
          ],
        }
      : {
          title: "Complete your academic profile",
          subtitle: "You can update these choices later in Settings.",
          key: "programme" as const,
          items: [],
        };
  return (
    <div className="setup-page">
      <header className="setup-header">
        <Logo />
        <button className="quiet-btn" onClick={() => setView("signin")}>
          Save & exit
        </button>
      </header>
      <main className="setup-main">
        <div className="stepper">
          <span>STEP {step} OF 2</span>
          <div>
            <b className="done" />
            <b className={step === 2 ? "done" : ""} />
          </div>
        </div>
        <div className="eyebrow">YOUR ACADEMIC PROFILE</div>
        <h2>{options.title}</h2>
        <p>{options.subtitle}</p>
        {step === 1 ? (
          <>
            <div className="search-box">
              <Icon name="search" size={18} />
              <input placeholder="Search departments..." />
            </div>
            <div className="selection-grid">
              {options.items.map((item) => (
                <button
                  key={item}
                  className={`selection-card ${selected.department === item ? "selected" : ""}`}
                  onClick={() => setSelected({ ...selected, department: item })}
                >
                  <span className="selection-icon">{item.slice(0, 2).toUpperCase()}</span>
                  <strong>{item}</strong>
                  {selected.department === item && (
                    <i>
                      <Icon name="check" size={14} />
                    </i>
                  )}
                </button>
              ))}
            </div>
            <button className="primary setup-next" onClick={() => setStep(2)}>
              Continue <Icon name="arrow" size={18} />
            </button>
          </>
        ) : (
          <>
            <div className="setup-fields">
              <label className="field">
                <span>Department</span>
                <div className="select-like">
                  {selected.department}
                  <Icon name="chevron" size={17} />
                </div>
              </label>
              <label className="field">
                <span>Programme</span>
                <select
                  value={selected.programme}
                  onChange={(e) => setSelected({ ...selected, programme: e.target.value })}
                >
                  <option>B.Sc. Computer Science</option>
                  <option>B.Sc. Software Engineering</option>
                </select>
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Current level</span>
                  <select
                    value={selected.level}
                    onChange={(e) => setSelected({ ...selected, level: e.target.value })}
                  >
                    <option>100 Level</option>
                    <option>200 Level</option>
                    <option>300 Level</option>
                    <option>400 Level</option>
                  </select>
                </label>
                <label className="field">
                  <span>Semester</span>
                  <select
                    value={selected.semester}
                    onChange={(e) => setSelected({ ...selected, semester: e.target.value })}
                  >
                    <option>First Semester</option>
                    <option>Second Semester</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="import-note">
              <span>
                <Icon name="sparkle" />
              </span>
              <div>
                <strong>Curriculum import available</strong>
                <p>We found course data for your programme. You’ll review it in the next step.</p>
              </div>
              <Icon name="check" className="green" />
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="setup-actions">
              <button className="secondary" onClick={() => setStep(1)}>
                Back
              </button>
              <button className="primary" onClick={save} disabled={saving}>
                {saving ? "Saving..." : "Find my courses"} <Icon name="arrow" size={18} />
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Sidebar({
  view,
  setView,
  open,
  setOpen,
  user,
  profile,
  onSignOut,
}: {
  view: View;
  setView: (v: View) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  user: AuthUser;
  profile: ProfileInput | null;
  onSignOut: () => void;
}) {
  return (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <div className="sidebar-top">
        <Logo light />
        <button className="mobile-close" onClick={() => setOpen(false)}>
          <Icon name="close" />
        </button>
      </div>
      <div className="semester-chip">
        <span>{profile?.academicSession ?? api.currentSession()}</span>
        <strong>{api.semesterLabel(profile?.semester ?? "first")}</strong>
      </div>
      <nav>
        {navItems.map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            onClick={() => {
              setView(item.id);
              setOpen(false);
            }}
          >
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
            {item.id === "notifications" && <b>3</b>}
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <button onClick={onSignOut}>
          <Icon name="logout" size={18} />
          Sign out
        </button>
        <div className="mini-profile">
          <div className="avatar">{api.initials(user.name)}</div>
          <div>
            <strong>{user.name}</strong>
            <span>{profile ? `${profile.level} Level` : "Profile not set up"}</span>
          </div>
          <Icon name="chevron" size={16} />
        </div>
      </div>
    </aside>
  );
}

function AppHeader({
  title,
  onMenu,
  initials,
}: {
  title: string;
  onMenu: () => void;
  initials: string;
}) {
  return (
    <header className="app-header">
      <button className="menu-button" onClick={onMenu}>
        <Icon name="menu" />
      </button>
      <div>
        <small>REDEEMER’S UNIVERSITY</small>
        <h1>{title}</h1>
      </div>
      <div className="header-tools">
        <button className="icon-button">
          <Icon name="search" />
        </button>
        <button className="icon-button has-dot">
          <Icon name="bell" />
        </button>
        <div className="avatar">{initials}</div>
      </div>
    </header>
  );
}

function Home({ setView, user }: { setView: (v: View) => void; user: AuthUser }) {
  return (
    <div className="page-content home-page">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">MONDAY, 14 OCTOBER</p>
          <h2>
            {greeting()}, {user.name.split(/\s+/)[0]}.
          </h2>
          <p>
            You have <strong>2 classes</strong> today. Here’s what’s ahead.
          </p>
        </div>
        <button className="secondary edit-semester">
          <Icon name="edit" size={17} /> Edit semester
        </button>
      </section>
      <section className="hero-card">
        <div className="next-label">
          <span>UP NEXT</span>
          <b>Starts in 12 min</b>
        </div>
        <div className="hero-course">
          <div className="course-code orange">
            CSC
            <br />
            <strong>411</strong>
          </div>
          <div>
            <span className="course-tag">ARTIFICIAL INTELLIGENCE</span>
            <h3>Knowledge Representation & Reasoning</h3>
            <div className="meta">
              <span>
                <Icon name="clock" size={16} />
                9:00 AM – 11:00 AM
              </span>
              <span>
                <Icon name="pin" size={16} />
                Lecture Theatre 2
              </span>
              <span>
                <Icon name="user" size={16} />
                Dr. A. Okafor
              </span>
            </div>
          </div>
        </div>
        <div className="hero-actions">
          <button className="light-button">View course details</button>
          <button className="white-button">
            I’m on my way <Icon name="arrow" size={17} />
          </button>
        </div>
        <div className="hero-pattern" />
      </section>
      <div className="dashboard-grid">
        <section className="card today-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">TODAY’S SCHEDULE</p>
              <h3>Monday, 14 October</h3>
            </div>
            <button onClick={() => setView("class")}>
              Full timetable <Icon name="arrow" size={15} />
            </button>
          </div>
          <div className="timeline">
            <div className="timeline-item current">
              <div className="time">
                <strong>9:00</strong>
                <span>AM</span>
              </div>
              <i />
              <div className="timeline-info">
                <span className="course-dot orange" />{" "}
                <strong>CSC 411 · Artificial Intelligence</strong>
                <p>Lecture Theatre 2 · 2 hours</p>
              </div>
              <span className="status-pill live">UP NEXT</span>
            </div>
            <div className="timeline-item">
              <div className="time">
                <strong>1:00</strong>
                <span>PM</span>
              </div>
              <i />
              <div className="timeline-info">
                <span className="course-dot purple" />{" "}
                <strong>CSC 417 · Mobile App Development</strong>
                <p>ICT Lab · 2 hours</p>
              </div>
              <span className="status-pill">IN 4 HRS</span>
            </div>
          </div>
          <div className="free-time">
            <span>
              <Icon name="sparkle" size={17} />
            </span>
            <p>
              <strong>You have a 2-hour break</strong> between classes today.
            </p>
          </div>
        </section>
        <aside className="right-stack">
          <section className="card exam-preview">
            <div className="card-heading">
              <div>
                <p className="eyebrow">NEXT EXAM</p>
                <h3>Coming up</h3>
              </div>
              <button onClick={() => setView("exam")}>
                <Icon name="chevron" />
              </button>
            </div>
            <div className="exam-date">
              <span>OCT</span>
              <strong>28</strong>
            </div>
            <div className="exam-info">
              <span>14 DAYS AWAY</span>
              <h4>CSC 411</h4>
              <p>Artificial Intelligence</p>
              <small>
                <Icon name="clock" size={14} /> 9:00 AM · Main Hall
              </small>
            </div>
          </section>
          <section className="quick-actions">
            <p className="eyebrow">QUICK ACTIONS</p>
            <div>
              <button onClick={() => setView("class")}>
                <span>
                  <Icon name="upload" />
                </span>
                <strong>Upload timetable</strong>
                <small>Image or PDF</small>
              </button>
              <button onClick={() => setView("courses")}>
                <span>
                  <Icon name="plus" />
                </span>
                <strong>Edit courses</strong>
                <small>17 units selected</small>
              </button>
            </div>
          </section>
        </aside>
      </div>
      <section className="tip-banner">
        <span>
          <Icon name="bell" />
        </span>
        <div>
          <strong>Never miss a class</strong>
          <p>Turn on reminders and we’ll notify you before every class and exam.</p>
        </div>
        <button onClick={() => setView("notifications")}>Set reminders</button>
      </section>
    </div>
  );
}

function CourseRow({
  course,
  selected,
  locked,
  onToggle,
}: {
  course: Course;
  selected: boolean;
  locked?: boolean;
  onToggle?: () => void;
}) {
  return (
    <div className={`course-row ${selected ? "selected" : ""}`}>
      <button
        className="course-check"
        disabled={locked}
        onClick={onToggle}
        aria-label={
          locked ? `${course.code} is required` : `${selected ? "Remove" : "Add"} ${course.code}`
        }
      >
        {locked ? (
          <Icon name="lock" size={14} />
        ) : selected ? (
          <Icon name="check" size={15} />
        ) : null}
      </button>
      <div className="course-abbr">
        {course.code.split(" ")[0]}
        <strong>{course.code.split(" ")[1]}</strong>
      </div>
      <div className="course-name">
        <strong>{course.title}</strong>
        <span>
          {course.code} · {course.level} Level
        </span>
      </div>
      <span className="unit-pill">{course.units} units</span>
      <span className={`select-state ${locked ? "locked" : ""}`}>
        {locked ? "Required" : selected ? "Selected" : "Add"}
      </span>
    </div>
  );
}

function Courses({
  setView,
  profile,
}: {
  setView: (v: View) => void;
  profile: ProfileInput | null;
}) {
  const [catalogue, setCatalogue] = useState<Course[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<"select" | "review">("select");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.listCourses(), api.myCourses()])
      .then(([all, mine]) => {
        if (cancelled) return;
        setCatalogue(all);
        setSelected(mine.courses.filter((c) => c.type === "elective").map((c) => c.code));
        setError("");
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = () => {
    setStatus("loading");
    setReloadKey((k) => k + 1);
  };
  const compulsory = catalogue.filter((c) => c.type === "compulsory");
  const electives = catalogue.filter((c) => c.type === "elective");
  const chosen = electives.filter((c) => selected.includes(c.code));
  const reviewList = [...compulsory, ...chosen];
  const total = reviewList.reduce((sum, c) => sum + c.units, 0);
  const toggle = (code: string) =>
    setSelected(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await api.saveCourses(selected);
      setView("home");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const titleRow = (
    <div className="page-title-row">
      <div>
        <p className="eyebrow">
          {profile
            ? `${profile.academicSession} · ${profile.semester.toUpperCase()} SEMESTER`
            : "COURSE REGISTRATION"}
        </p>
        <h2>Choose your courses</h2>
        <p>
          {profile
            ? `${profile.department} · ${profile.level} Level`
            : "Academic profile not set up"}
        </p>
      </div>
      <button className="secondary" onClick={() => setView("setup")}>
        <Icon name="edit" size={16} /> Edit profile
      </button>
    </div>
  );

  if (status !== "ready")
    return (
      <div className="page-content courses-page">
        {titleRow}
        {status === "loading" ? (
          <p className="form-lead" role="status">
            Loading your courses...
          </p>
        ) : (
          <div>
            <p className="form-error" role="alert">
              {error}
            </p>
            <button className="secondary" onClick={reload}>
              Try again
            </button>
          </div>
        )}
      </div>
    );

  return (
    <div className="page-content courses-page">
      {titleRow}
      <div className="import-status">
        <span>
          <Icon name="check" />
        </span>
        <div>
          <strong>
            {catalogue.length
              ? `${catalogue.length} courses found for your programme`
              : "No courses found for your programme yet"}
          </strong>
          <p>Courses are matched to your department, level and semester.</p>
        </div>
        <button onClick={reload}>Refresh</button>
      </div>
      <div className="course-tabs">
        <button className={tab === "select" ? "active" : ""} onClick={() => setTab("select")}>
          Select courses
        </button>
        <button className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}>
          Review selection <span>{reviewList.length}</span>
        </button>
      </div>
      {tab === "select" ? (
        <>
          <section className="course-section">
            <div className="section-title">
              <div>
                <span className="required-icon">
                  <Icon name="lock" size={16} />
                </span>
                <div>
                  <h3>Compulsory courses</h3>
                  <p>Required for your programme and selected automatically.</p>
                </div>
              </div>
              <span>{compulsory.length} courses</span>
            </div>
            <div className="course-list">
              {compulsory.map((c) => (
                <CourseRow key={c.code} course={c} selected locked />
              ))}
            </div>
          </section>
          <section className="course-section">
            <div className="section-title">
              <div>
                <span className="elective-icon">
                  <Icon name="sparkle" size={16} />
                </span>
                <div>
                  <h3>Elective courses</h3>
                  <p>Choose courses that fit your interests and unit limit.</p>
                </div>
              </div>
              <span>{chosen.length} selected</span>
            </div>
            <div className="course-list">
              {electives.map((c) => (
                <CourseRow
                  key={c.code}
                  course={c}
                  selected={selected.includes(c.code)}
                  onToggle={() => toggle(c.code)}
                />
              ))}
            </div>
          </section>
          <button className="lower-course">
            <span>
              <Icon name="plus" />
            </span>
            <div>
              <strong>Add a course from a lower level</strong>
              <p>Choose an eligible course from your department.</p>
            </div>
            <Icon name="chevron" />
          </button>
        </>
      ) : (
        <section className="review-card">
          <div className="review-head">
            <span>
              <Icon name="check" size={24} />
            </span>
            <div>
              <h3>Your course selection is ready</h3>
              <p>Review your {reviewList.length} courses before continuing.</p>
            </div>
          </div>
          {reviewList.map((c) => (
            <div className="review-line" key={c.code}>
              <span>{c.code}</span>
              <strong>{c.title}</strong>
              <small>{c.units} units</small>
            </div>
          ))}
        </section>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="course-footer">
        <div>
          <span>TOTAL UNITS</span>
          <strong>{total}</strong>
          <small>Recommended: 15–24 units</small>
        </div>
        <button className="primary" onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save & continue"} <Icon name="arrow" size={18} />
        </button>
      </div>
    </div>
  );
}

function UploadPanel({ type, onComplete }: { type: "class" | "exam"; onComplete: () => void }) {
  const [uploading, setUploading] = useState(false);
  const start = () => {
    setUploading(true);
    window.setTimeout(onComplete, 900);
  };
  return (
    <div className="upload-layout">
      <section className="upload-card">
        <span className="upload-icon">
          <Icon name="upload" size={28} />
        </span>
        <h3>Upload your {type} timetable</h3>
        <p>
          Drop the school timetable here as an image or PDF. We’ll match entries to your selected
          courses.
        </p>
        <button className="primary" onClick={start}>
          {uploading ? "Reading timetable..." : "Choose a file"}
        </button>
        <span className="file-help">PDF, PNG or JPG · Max 10 MB</span>
        {uploading && (
          <div className="progress">
            <i />
            <span>Extracting course details with smart matching...</span>
          </div>
        )}
      </section>
      <aside className="upload-tips">
        <p className="eyebrow">FOR BEST RESULTS</p>
        <div>
          <span>1</span>
          <p>
            <strong>Use a clear copy</strong>Make sure all text is readable and upright.
          </p>
        </div>
        <div>
          <span>2</span>
          <p>
            <strong>Upload the full page</strong>Include all days, times and venue columns.
          </p>
        </div>
        <div>
          <span>3</span>
          <p>
            <strong>Review before saving</strong>You can correct anything we’re unsure about.
          </p>
        </div>
      </aside>
    </div>
  );
}

function ClassTimetable() {
  const [ready, setReady] = useState(true);
  const [review, setReview] = useState(false);
  const [display, setDisplay] = useState<"week" | "list">("week");
  if (!ready)
    return (
      <div className="page-content">
        <div className="page-title-row">
          <div>
            <p className="eyebrow">TIMETABLE IMPORT</p>
            <h2>Build your class timetable</h2>
            <p>Upload the official school timetable and we’ll do the sorting.</p>
          </div>
        </div>
        <UploadPanel type="class" onComplete={() => setReview(true)} />
        {review && <ExtractionReview onDone={() => setReady(true)} />}
      </div>
    );
  return (
    <div className="page-content timetable-page">
      <div className="page-title-row">
        <div>
          <p className="eyebrow">WEEKLY SCHEDULE</p>
          <h2>Class timetable</h2>
          <p>14–18 October 2024 · Week 6</p>
        </div>
        <div className="title-actions">
          <button className="secondary" onClick={() => setReady(false)}>
            <Icon name="upload" size={16} /> Replace timetable
          </button>
          <div className="view-toggle">
            <button
              className={display === "week" ? "active" : ""}
              onClick={() => setDisplay("week")}
            >
              <Icon name="grid" size={17} />
            </button>
            <button
              className={display === "list" ? "active" : ""}
              onClick={() => setDisplay("list")}
            >
              <Icon name="list" size={17} />
            </button>
          </div>
        </div>
      </div>
      <div className="week-nav">
        <button>←</button>
        <strong>This week</strong>
        <button>→</button>
      </div>
      {display === "week" ? (
        <div className="week-grid">
          {["MON 14", "TUE 15", "WED 16", "THU 17", "FRI 18"].map((day, i) => (
            <div className={`day-column ${i === 0 ? "today" : ""}`} key={day}>
              <div className="day-head">
                <span>{day.split(" ")[0]}</span>
                <strong>{day.split(" ")[1]}</strong>
              </div>
              {schedule
                .filter((_, si) => si === i || (i === 0 && si === 1))
                .map((item) => (
                  <div className={`schedule-block ${item.color}`} key={item.code}>
                    <span>{item.time}</span>
                    <strong>{item.code}</strong>
                    <p>{item.title}</p>
                    <small>
                      <Icon name="pin" size={12} /> {item.venue}
                    </small>
                  </div>
                ))}
              {i === 4 && (
                <div className="no-class">
                  No classes
                  <br />
                  <span>Enjoy your day</span>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <ScheduleList />
      )}
      <div className="schedule-key">
        <span>
          <i className="orange" /> Artificial Intelligence
        </span>
        <span>
          <i className="blue" /> Computer Networks
        </span>
        <span>
          <i className="purple" /> Mobile Development
        </span>
        <span>
          <i className="green" /> Research
        </span>
      </div>
    </div>
  );
}

function ScheduleList() {
  return (
    <div className="schedule-list">
      {schedule.map((item) => (
        <div className="schedule-list-row" key={item.code}>
          <div className="list-date">
            <span>{item.day}</span>
            <strong>{item.date}</strong>
          </div>
          <i className={item.color} />
          <div className="list-time">
            <strong>{item.time}</strong>
            <span>{item.end}</span>
          </div>
          <div className="list-course">
            <span>{item.code}</span>
            <strong>{item.title}</strong>
            <small>{item.lecturer}</small>
          </div>
          <div className="list-venue">
            <Icon name="pin" size={16} />
            {item.venue}
          </div>
          <button>
            <Icon name="chevron" size={17} />
          </button>
        </div>
      ))}
    </div>
  );
}

function ExtractionReview({ onDone }: { onDone: () => void }) {
  return (
    <div className="extraction-modal">
      <div className="modal-head">
        <span>
          <Icon name="sparkle" />
        </span>
        <div>
          <p className="eyebrow">EXTRACTION COMPLETE</p>
          <h3>We found 5 matching courses</h3>
        </div>
        <b>92% match</b>
      </div>
      <p>One entry needs your attention before we create your schedule.</p>
      <div className="uncertain-row">
        <span className="warning">!</span>
        <div>
          <strong>CSC 417 · Mobile App Development</strong>
          <p>
            Thursday · <button>Choose a time</button> · ICT Lab
          </p>
        </div>
        <button className="icon-button">
          <Icon name="edit" />
        </button>
      </div>
      <button className="primary wide" onClick={onDone}>
        Confirm and generate timetable
      </button>
    </div>
  );
}

function ExamTimetable() {
  const [ready, setReady] = useState(true);
  const [review, setReview] = useState(false);
  if (!ready)
    return (
      <div className="page-content">
        <div className="page-title-row">
          <div>
            <p className="eyebrow">EXAM TIMETABLE IMPORT</p>
            <h2>Build your exam schedule</h2>
            <p>Upload the official examination timetable to find your papers.</p>
          </div>
        </div>
        <UploadPanel type="exam" onComplete={() => setReview(true)} />
        {review && <ExtractionReview onDone={() => setReady(true)} />}
      </div>
    );
  const exams = [
    {
      date: "28",
      month: "OCT",
      code: "CSC 411",
      title: "Artificial Intelligence",
      time: "9:00 AM – 12:00 PM",
      venue: "Main Hall",
      days: "14 days",
    },
    {
      date: "31",
      month: "OCT",
      code: "CSC 413",
      title: "Computer Networks",
      time: "2:00 PM – 5:00 PM",
      venue: "Multipurpose Hall",
      days: "17 days",
    },
    {
      date: "04",
      month: "NOV",
      code: "CSC 415",
      title: "Compiler Construction",
      time: "9:00 AM – 12:00 PM",
      venue: "Main Hall",
      days: "21 days",
    },
    {
      date: "08",
      month: "NOV",
      code: "CSC 419",
      title: "Research Methodology",
      time: "2:00 PM – 5:00 PM",
      venue: "LT 1",
      days: "25 days",
    },
  ];
  return (
    <div className="page-content exam-page">
      <div className="page-title-row">
        <div>
          <p className="eyebrow">FIRST SEMESTER EXAMS</p>
          <h2>Exam timetable</h2>
          <p>28 October – 8 November 2024 · 4 papers</p>
        </div>
        <button className="secondary" onClick={() => setReady(false)}>
          <Icon name="upload" size={16} /> Replace timetable
        </button>
      </div>
      <div className="exam-alert">
        <span>
          <Icon name="bell" />
        </span>
        <div>
          <strong>Your first exam is in 14 days</strong>
          <p>CSC 411 · Artificial Intelligence · Monday, 28 October at 9:00 AM</p>
        </div>
        <button>Set reminder</button>
      </div>
      <div className="exam-layout">
        <div className="exam-list">
          <div className="list-label">
            <p className="eyebrow">YOUR PAPERS</p>
            <span>4 exams</span>
          </div>
          {exams.map((x, i) => (
            <div className="exam-row" key={x.code}>
              <div className="exam-date large">
                <span>{x.month}</span>
                <strong>{x.date}</strong>
              </div>
              <div className="exam-line" />
              <div className="exam-details">
                <span>{x.code}</span>
                <h3>{x.title}</h3>
                <div>
                  <small>
                    <Icon name="clock" size={15} />
                    {x.time}
                  </small>
                  <small>
                    <Icon name="pin" size={15} />
                    {x.venue}
                  </small>
                </div>
              </div>
              <div className="days-away">
                <strong>{x.days}</strong>
                <span>away</span>
              </div>
              {i === 0 && <b className="next-badge">NEXT</b>}
            </div>
          ))}
        </div>
        <aside className="exam-calendar card">
          <div className="calendar-head">
            <button>←</button>
            <strong>October 2024</strong>
            <button>→</button>
          </div>
          <div className="calendar-grid">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <b key={`${d}${i}`}>{d}</b>
            ))}
            {Array.from({ length: 35 }, (_, i) => i - 1).map((d, i) => (
              <span
                key={i}
                className={
                  d === 28 || d === 31
                    ? "exam-day"
                    : d === 14
                      ? "today-day"
                      : d < 1 || d > 31
                        ? "muted"
                        : ""
                }
              >
                {d > 0 && d <= 31 ? d : ""}
              </span>
            ))}
          </div>
          <div className="calendar-legend">
            <span>
              <i /> Exam day
            </span>
            <span>
              <i /> Today
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}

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
        <div className="notification-examples">
          <div>
            <span className="notif-logo">R</span>
            <p>
              <strong>Class starting soon</strong>
              <b>now</b>
              <span>CSC 411 starts in 15 minutes at Lecture Theatre 2.</span>
            </p>
          </div>
          <div>
            <span className="notif-logo blue">R</span>
            <p>
              <strong>Room change</strong>
              <b>2h</b>
              <span>CSC 413 has moved from LT 1 to ETF 04.</span>
            </p>
          </div>
          <div>
            <span className="notif-logo purple">R</span>
            <p>
              <strong>Exam tomorrow</strong>
              <b>1d</b>
              <span>CSC 411 is tomorrow at 9:00 AM in Main Hall.</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function Profile({
  user,
  profile,
  onSignOut,
}: {
  user: AuthUser;
  profile: ProfileInput | null;
  onSignOut: () => void;
}) {
  return (
    <div className="page-content profile-page">
      <div className="page-title-row">
        <div>
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h2>Profile & settings</h2>
          <p>Manage your student details and preferences.</p>
        </div>
      </div>
      <div className="profile-layout">
        <section className="profile-card">
          <div className="profile-hero">
            <div className="profile-avatar">{api.initials(user.name)}</div>
            <div>
              <h3>{user.name}</h3>
              <p>
                {user.studentId ? `${user.studentId} · ` : ""}
                {user.email}
              </p>
            </div>
            <button className="secondary">
              <Icon name="edit" size={16} /> Edit
            </button>
          </div>
          <div className="detail-grid">
            <div>
              <span>DEPARTMENT</span>
              <strong>{profile?.department ?? "—"}</strong>
            </div>
            <div>
              <span>PROGRAMME</span>
              <strong>{profile?.programme ?? "—"}</strong>
            </div>
            <div>
              <span>CURRENT LEVEL</span>
              <strong>{profile ? `${profile.level} Level` : "—"}</strong>
            </div>
            <div>
              <span>SEMESTER</span>
              <strong>{profile ? api.semesterLabel(profile.semester) : "—"}</strong>
            </div>
          </div>
          <button className="change-academic">
            <Icon name="book" />
            <span>
              <strong>Academic profile</strong>
              <small>Update your programme, level or semester</small>
            </span>
            <Icon name="chevron" />
          </button>
        </section>
        <aside className="account-links">
          <button>
            <Icon name="lock" />
            <span>
              <strong>Password & security</strong>
              <small>Update your password</small>
            </span>
            <Icon name="chevron" />
          </button>
          <button>
            <Icon name="bell" />
            <span>
              <strong>Notification settings</strong>
              <small>Manage your reminders</small>
            </span>
            <Icon name="chevron" />
          </button>
          <button className="danger" onClick={onSignOut}>
            <Icon name="logout" />
            <span>
              <strong>Sign out</strong>
              <small>Sign out of this account</small>
            </span>
          </button>
        </aside>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>("signin");
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<ProfileInput | null>(null);
  const [booting, setBooting] = useState(() => api.tokenStore.get() !== null);
  const title = useMemo(
    () => navItems.find((n) => n.id === view)?.label || "Student Companion",
    [view],
  );

  // Restore the session from a saved token.
  useEffect(() => {
    if (api.tokenStore.get() === null) return;
    let cancelled = false;
    (async () => {
      try {
        const u = await api.me();
        const p = await api.getProfile();
        if (cancelled) return;
        setUser(u);
        setProfile(p);
        setView(p ? "home" : "setup");
      } catch (err) {
        if (err instanceof api.ApiError && err.status === 401) api.tokenStore.clear();
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthed = async (u: AuthUser, mode: "register" | "signin") => {
    setUser(u);
    if (mode === "register") {
      setProfile(null);
      setView("setup");
      return;
    }
    try {
      const p = await api.getProfile();
      setProfile(p);
      setView(p ? "home" : "setup");
    } catch {
      setView("home");
    }
  };

  const signOut = () => {
    api.tokenStore.clear();
    setUser(null);
    setProfile(null);
    setMenuOpen(false);
    setView("signin");
  };

  if (booting)
    return (
      <div className="setup-page">
        <main className="setup-main" role="status">
          <p>Loading...</p>
        </main>
      </div>
    );
  if (!user || view === "register" || view === "signin")
    return (
      <AuthScreen
        mode={view === "register" ? "register" : "signin"}
        setView={setView}
        onAuthed={handleAuthed}
      />
    );
  if (view === "setup") return <SetupScreen setView={setView} onSaved={setProfile} />;
  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        setView={setView}
        open={menuOpen}
        setOpen={setMenuOpen}
        user={user}
        profile={profile}
        onSignOut={signOut}
      />
      {menuOpen && (
        <button
          className="menu-overlay"
          onClick={() => setMenuOpen(false)}
          aria-label="Close menu"
        />
      )}
      <main className="main-area">
        <AppHeader
          title={title}
          onMenu={() => setMenuOpen(true)}
          initials={api.initials(user.name)}
        />
        {view === "home" && <Home setView={setView} user={user} />}
        {view === "courses" && <Courses setView={setView} profile={profile} />}
        {view === "class" && <ClassTimetable />}
        {view === "exam" && <ExamTimetable />}
        {view === "notifications" && <Notifications />}
        {view === "profile" && <Profile user={user} profile={profile} onSignOut={signOut} />}
      </main>
      <nav className="bottom-nav">
        {navItems.slice(0, 5).map((item) => (
          <button
            key={item.id}
            className={view === item.id ? "active" : ""}
            onClick={() => setView(item.id)}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.label.replace(" Timetable", "")}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
