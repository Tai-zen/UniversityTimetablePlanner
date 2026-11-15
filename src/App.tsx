import { useEffect, useMemo, useState } from "react";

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

type PortalOption = { value: string; label: string };
type CurriculumCourse = {
  code: string; title: string; units: number; level: string;
  semester: string; category: "COMPULSORY" | "ELECTIVE";
};
type CurriculumResponse = {
  programme: string; level: string; courses: CurriculumCourse[];
  updatedAt: string; source: "portal" | "cache"; stale: boolean; warning?: string;
};
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\\/$/, "");
async function curriculumRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/api/curriculum${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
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
  const [fields, setFields] = useState({ name: "", email: "", password: "", confirm: "" });
  const update = (key: keyof typeof fields, value: string) =>
    setFields({ ...fields, [key]: value });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const valid =
      fields.email.trim() &&
      fields.password.length >= 6 &&
      (mode === "signin" || (fields.name.trim() && fields.password === fields.confirm));
    if (valid) setView(mode === "register" ? "setup" : "home");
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
              <input placeholder="you@run.edu.ng" type="email" />
            </label>
            <button className="primary wide" onClick={() => setShowRecovery(false)}>
              Send recovery link <Icon name="arrow" size={18} />
            </button>
            <div className="success-note">
              <Icon name="check" size={18} />
              <span>Reset instructions will be valid for 30 minutes.</span>
            </div>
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
            <span>Email or student ID</span>
            <input
              value={fields.email}
              onChange={(e) => update("email", e.target.value)}
              placeholder="you@run.edu.ng"
            />
            {submitted && !fields.email && <small>Enter your email or student ID.</small>}
          </label>
          <label className={`field ${submitted && fields.password.length < 6 ? "invalid" : ""}`}>
            <span>Password</span>
            <input
              value={fields.password}
              onChange={(e) => update("password", e.target.value)}
              placeholder="At least 6 characters"
              type="password"
            />
            {submitted && fields.password.length < 6 && (
              <small>Password must be at least 6 characters.</small>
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
          <button className="primary wide" type="submit">
            {mode === "register" ? "Create account" : "Sign in"} <Icon name="arrow" size={18} />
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

function SetupScreen({ setView }: { setView: (v: View) => void }) {
  const [step, setStep] = useState(1);
  const [selectedDepartment, setSelectedDepartment] = useState("Computer Science");
  const [programmes, setProgrammes] = useState<PortalOption[]>([]);
  const [levels, setLevels] = useState<PortalOption[]>([]);
  const [programme, setProgramme] = useState("");
  const [level, setLevel] = useState("300");
  const [semester, setSemester] = useState("FIRST SEMESTER");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [optionsWarning, setOptionsWarning] = useState("");

  useEffect(() => {
    curriculumRequest<{ programmes: PortalOption[]; levels: PortalOption[]; stale: boolean; warning?: string }>("/options")
      .then((data) => {
        setProgrammes(data.programmes);
        setLevels(data.levels);
        setProgramme(data.programmes.find((item) => item.value === "CMP")?.value || data.programmes[0]?.value || "");
        setLevel(data.levels.find((item) => item.value === "300")?.value || data.levels[0]?.value || "");
        setOptionsWarning(data.warning || (data.stale ? "Using saved portal options because the portal is unavailable." : ""));
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const departments = ["Computer Science", "Information Technology", "Mass Communication", "Accounting", "Biochemistry", "Political Science", "Nursing Science"];
  const selectedProgramme = programmes.find((item) => item.value === programme);
  const continueToCourses = () => {
    if (!programme || !level) { setError("Select a programme and level first."); return; }
    localStorage.setItem("run-academic-profile", JSON.stringify({
      department: selectedDepartment, programme, programmeLabel: selectedProgramme?.label || programme,
      level, semester,
    }));
    setError("");
    setView("courses");
  };

  return (
    <div className="setup-page">
      <header className="setup-header">
        <Logo />
        <button className="quiet-btn" onClick={() => setView("signin")}>Save & exit</button>
      </header>
      <main className="setup-main">
        <div className="stepper"><span>STEP {step} OF 2</span><div><b className="done" /><b className={step === 2 ? "done" : ""} /></div></div>
        <div className="eyebrow">YOUR ACADEMIC PROFILE</div>
        <h2>{step === 1 ? "What’s your department?" : "Complete your academic profile"}</h2>
        <p>{step === 1 ? "This helps us find the right curriculum for you." : "Programme and level options are loaded directly from the university portal."}</p>
        {step === 1 ? (
          <>
            <div className="selection-grid">
              {departments.map((item) => (
                <button key={item} className={`selection-card ${selectedDepartment === item ? "selected" : ""}`} onClick={() => setSelectedDepartment(item)}>
                  <span className="selection-icon">{item.slice(0, 2).toUpperCase()}</span><strong>{item}</strong>
                  {selectedDepartment === item && <i><Icon name="check" size={14} /></i>}
                </button>
              ))}
            </div>
            <button className="primary setup-next" onClick={() => setStep(2)}>Continue <Icon name="arrow" size={18} /></button>
          </>
        ) : (
          <>
            {loading ? <p>Connecting to the university portal and loading its programme list…</p> : (
              <div className="setup-fields">
                <label className="field"><span>Department</span><div className="select-like">{selectedDepartment}<Icon name="chevron" size={17} /></div></label>
                <label className="field"><span>Programme (from portal)</span>
                  <select value={programme} onChange={(e) => setProgramme(e.target.value)}>
                    {programmes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <div className="field-row">
                  <label className="field"><span>Current level</span><select value={level} onChange={(e) => setLevel(e.target.value)}>{levels.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                  <label className="field"><span>Semester</span><select value={semester} onChange={(e) => setSemester(e.target.value)}><option value="FIRST SEMESTER">First Semester</option><option value="SECOND SEMESTER">Second Semester</option></select></label>
                </div>
              </div>
            )}
            {optionsWarning && <p role="status">{optionsWarning}</p>}
            {error && <p role="alert">{error}</p>}
            <div className="import-note"><span><Icon name="sparkle" /></span><div><strong>{loading ? "Loading portal options" : "Live curriculum lookup"}</strong><p>{loading ? "Please wait while we retrieve supported programmes and levels." : "Your courses will be retrieved when you continue."}</p></div><Icon name="check" className="green" /></div>
            <div className="setup-actions">
              <button className="secondary" onClick={() => setStep(1)}>Back</button>
              <button className="primary" disabled={loading || !programmes.length || !levels.length} onClick={continueToCourses}>Find my courses <Icon name="arrow" size={18} /></button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
function CourseRow({ course, selected, locked, onToggle }: {
  course: CurriculumCourse; selected: boolean; locked?: boolean; onToggle?: () => void;
}) {
  return (
    <div className={`course-row ${selected ? "selected" : ""}`}>
      <button className="course-check" disabled={locked} onClick={onToggle}>
        {locked ? <Icon name="lock" size={14} /> : selected ? <Icon name="check" size={15} /> : null}
      </button>
      <div className="course-abbr">{course.code.split(" ")[0]}<strong>{course.code.split(" ")[1] || ""}</strong></div>
      <div className="course-name"><strong>{course.title}</strong><span>{course.code} · {course.level} Level</span></div>
      <span className="unit-pill">{course.units} units</span>
      <span className={`select-state ${locked ? "locked" : ""}`}>{locked ? "Required" : selected ? "Selected" : "Add"}</span>
    </div>
  );
}

function Courses({ setView }: { setView: (v: View) => void }) {
  const [curriculum, setCurriculum] = useState<CurriculumResponse | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<"select" | "review">("select");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<{ programme: string; programmeLabel: string; level: string; semester: string } | null>(null);

  const loadCurriculum = async (force = false) => {
    try {
      setLoading(true); setError("");
      const saved = localStorage.getItem("run-academic-profile");
      if (!saved) throw new Error("Your academic profile is missing. Please complete setup first.");
      const details = JSON.parse(saved);
      setProfile(details);
      const data = await curriculumRequest<CurriculumResponse>(force ? "/refresh" : "", {
        method: "POST", body: JSON.stringify({ programme: details.programme, level: details.level }),
      });
      setCurriculum(data);
      setSelected((current) => current.length ? current.filter((code) => data.courses.some((course) => course.code === code && course.category === "ELECTIVE")) : []);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load curriculum."); }
    finally { setLoading(false); }
  };

  useEffect(() => { void loadCurriculum(); }, []);

  const courses = curriculum?.courses || [];
  const semesterCourses = courses.filter((course) => course.semester.toUpperCase().includes(profile?.semester || "FIRST"));
  const compulsoryCourses = semesterCourses.filter((course) => course.category === "COMPULSORY");
  const electiveCourses = semesterCourses.filter((course) => course.category === "ELECTIVE");
  const total = [...compulsoryCourses, ...electiveCourses.filter((course) => selected.includes(course.code))]
    .reduce((sum, course) => sum + course.units, 0);
  const toggle = (code: string) => setSelected((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);

  return (
    <div className="page-content courses-page">
      <div className="page-title-row"><div><p className="eyebrow">REDEEMER’S UNIVERSITY · {profile?.semester || "CURRICULUM"}</p><h2>Choose your courses</h2><p>{profile?.programmeLabel || "Programme"} · {profile?.level || ""} Level</p></div><button className="secondary" onClick={() => setView("setup")}><Icon name="edit" size={16} /> Edit profile</button></div>
      <div className="import-status"><span><Icon name={curriculum?.stale ? "clock" : "check"} /></span><div><strong>{loading ? "Retrieving curriculum…" : error ? "Curriculum unavailable" : curriculum?.stale ? "Showing saved curriculum" : "Curriculum retrieved successfully"}</strong><p>{loading ? "Contacting the Redeemer’s University portal." : error || curriculum?.warning || (curriculum ? `Last synced ${new Date(curriculum.updatedAt).toLocaleString()} · Source: ${curriculum.source}` : "No curriculum loaded.")}</p></div><button disabled={loading} onClick={() => void loadCurriculum(true)}>Refresh</button></div>
      {error && <p role="alert">{error}</p>}
      {loading ? <section className="course-section"><p>Loading course list from the university portal…</p></section> : !error && !semesterCourses.length ? <section className="course-section"><p>No courses were returned for this semester and level. Try refreshing or check the academic profile.</p></section> : (
        <>
          <div className="course-tabs"><button className={tab === "select" ? "active" : ""} onClick={() => setTab("select")}>Select courses</button><button className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}>Review selection <span>{compulsoryCourses.length + selected.length}</span></button></div>
          {tab === "select" ? <>
            <section className="course-section"><div className="section-title"><div><span className="required-icon"><Icon name="lock" size={16} /></span><div><h3>Compulsory courses</h3><p>Required for your programme and selected automatically.</p></div></div><span>{compulsoryCourses.length} courses</span></div><div className="course-list">{compulsoryCourses.map((course) => <CourseRow key={course.code} course={course} selected locked />)}</div></section>
            <section className="course-section"><div className="section-title"><div><span className="elective-icon"><Icon name="sparkle" size={16} /></span><div><h3>Elective courses</h3><p>Choose courses that fit your interests and unit limit.</p></div></div><span>{selected.length} selected</span></div><div className="course-list">{electiveCourses.map((course) => <CourseRow key={course.code} course={course} selected={selected.includes(course.code)} onToggle={() => toggle(course.code)} />)}</div></section>
          </> : <section className="review-card"><div className="review-head"><span><Icon name="check" size={24} /></span><div><h3>Your course selection</h3><p>Review your {compulsoryCourses.length + selected.length} courses before continuing.</p></div></div>{[...compulsoryCourses, ...electiveCourses.filter((course) => selected.includes(course.code))].map((course) => <div className="review-line" key={course.code}><span>{course.code}</span><strong>{course.title}</strong><small>{course.units} units</small></div>)}</section>}
          <div className="course-footer"><div><span>TOTAL UNITS</span><strong>{total}</strong><small>Based on the courses selected above</small></div><button className="primary" onClick={() => setView("home")}>Save & continue <Icon name="arrow" size={18} /></button></div>
        </>
      )}
    </div>
  );
}

