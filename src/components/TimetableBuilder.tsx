import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  findScheduleConflicts,
  generateConflictFreeSchedule,
  normalizeDay,
  toMinutes,
  validateSlot,
  type ScheduleCourse,
  type ScheduleSlot,
} from "../lib/schedule-engine";

type ImportedEntry = { code: string; title: string; day: string; startTime: string; endTime: string; venue: string };
type ImportedTimetable = { entries: ImportedEntry[] } | null;
type Mode = "official" | "manual";
type SavedProfile = { id: string; name: string; entries: ScheduleSlot[]; updated_at: string };

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function escapeCalendarText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function exportCalendar(slots: ScheduleSlot[]) {
  const dayIndex = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const now = new Date();
  const events = slots.map((slot) => {
    const targetDay = dayIndex.indexOf(normalizeDay(slot.day));
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() + ((targetDay - date.getDay() + 7) % 7));
    const start = toMinutes(slot.startTime)!;
    const end = toMinutes(slot.endTime)!;
    if (date.toDateString() === now.toDateString() && start <= now.getHours() * 60 + now.getMinutes()) date.setDate(date.getDate() + 7);
    const stamp = (minutes: number) => {
      const value = new Date(date);
      value.setMinutes(minutes);
      return value.getFullYear().toString().padStart(4, "0")
        + String(value.getMonth() + 1).padStart(2, "0")
        + String(value.getDate()).padStart(2, "0")
        + "T" + String(value.getHours()).padStart(2, "0")
        + String(value.getMinutes()).padStart(2, "0") + "00";
    };
    return [
      "BEGIN:VEVENT",
      "UID:" + slot.id + "@academic-planner",
      "DTSTART:" + stamp(start),
      "DTEND:" + stamp(end),
      "RRULE:FREQ=WEEKLY",
      "SUMMARY:" + escapeCalendarText(slot.code + " - " + slot.title),
      "LOCATION:" + escapeCalendarText(slot.venue),
      "END:VEVENT",
    ].join("\r\n");
  });
  const calendar = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Academic Planner//Timetable//EN", ...events, "END:VCALENDAR"].join("\r\n");
  const url = window.URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-weekly-timetable.ics";
  link.click();
  window.URL.revokeObjectURL(url);
}

export default function TimetableBuilder() {
  const [mode, setMode] = useState<Mode>("official");
  const [official, setOfficial] = useState<ImportedTimetable>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [manualSlots, setManualSlots] = useState<ScheduleSlot[]>([]);
  const [generated, setGenerated] = useState<ScheduleSlot[] | null>(null);
  const [message, setMessage] = useState("");
  const [profileName, setProfileName] = useState("");
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [profileError, setProfileError] = useState("");
  const [draft, setDraft] = useState({ code: "", title: "", day: "Monday", startTime: "09:00 AM", endTime: "10:00 AM", venue: "" });

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Please sign in to build your timetable.");
        const response = await fetch(`${API_BASE}/api/timetable?type=class`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Could not load your official timetable.");
        if (active) {
          const timetable = payload.import as ImportedTimetable;
          setOfficial(timetable);
          setSelectedCodes((timetable?.entries || []).map((entry) => entry.code).filter(Boolean));
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load your official timetable.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  const officialCourses = useMemo<ScheduleCourse[]>(() => {
    return (official?.entries || []).flatMap((entry, index) => {
      const code = entry.code.trim().toUpperCase();
      if (!code || !selectedCodes.includes(code)) return [];
      const slot: ScheduleSlot = {
        id: `official-${index}`, code, title: entry.title || code,
        day: normalizeDay(entry.day), startTime: entry.startTime,
        endTime: entry.endTime, venue: entry.venue || "", source: "official",
      };
      return [{ code: `${code}-session-${index}`, title: slot.title, options: [slot] }];
    });
  }, [official, selectedCodes]);

  const manualCourses = useMemo<ScheduleCourse[]>(() => {
    const grouped = new Map<string, ScheduleCourse>();
    for (const slot of manualSlots) {
      const current = grouped.get(slot.code) || { code: slot.code, title: slot.title, options: [] };
      current.options.push(slot);
      grouped.set(slot.code, current);
    }
    return [...grouped.values()];
  }, [manualSlots]);

  const courses = mode === "official" ? officialCourses : manualCourses;
  const invalidOptions = courses.flatMap((course) => course.options.filter((slot) => validateSlot(slot)).map((slot) => ({ slot, reason: validateSlot(slot)! })));
  const conflicts = generated ? findScheduleConflicts(generated) : [];

  useEffect(() => {
    let active = true;
    supabase.from("student_timetable_profiles").select("id, name, entries, updated_at").order("updated_at", { ascending: false })
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) setProfileError(loadError.message);
        else setSavedProfiles((data || []) as SavedProfile[]);
      });
    return () => { active = false; };
  }, []);

  const saveProfile = async () => {
    if (!generated?.length) return;
    if (!profileName.trim()) { setProfileError("Give this timetable profile a name first."); return; }
    const conflicts = findScheduleConflicts(generated);
    if (conflicts.length) { setProfileError("Resolve timetable conflicts before saving this profile."); return; }
    setProfileError("");
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) { setProfileError(userError?.message || "Please sign in again."); return; }
    const { data, error: saveError } = await supabase.from("student_timetable_profiles").upsert({
      user_id: user.id, name: profileName.trim(), entries: generated,
    }, { onConflict: "user_id,name" }).select("id, name, entries, updated_at").single();
    if (saveError) { setProfileError(saveError.message); return; }
    setSavedProfiles((current) => [data as SavedProfile, ...current.filter((item) => item.id !== data.id)]);
    setSelectedProfileId(data.id);
    setMessage("Timetable profile saved.");
  };

  const loadSavedProfile = () => {
    const profile = savedProfiles.find((item) => item.id === selectedProfileId);
    if (!profile) return;
    const entries = Array.isArray(profile.entries) ? profile.entries : [];
    const conflicts = findScheduleConflicts(entries);
    if (conflicts.length) { setProfileError("This saved profile contains overlapping entries."); return; }
    setGenerated(entries);
    setProfileError("");
    setMessage("Loaded " + profile.name + ".");
  };

  const compareSavedProfile = () => {
    const profile = savedProfiles.find((item) => item.id === selectedProfileId);
    if (!profile || !generated) return;
    const previous = Array.isArray(profile.entries) ? profile.entries : [];
    const previousSummary = previous.map((item) => item.code + " " + item.day + " " + item.startTime + "–" + item.endTime).sort();
    const currentSummary = generated.map((item) => item.code + " " + item.day + " " + item.startTime + "–" + item.endTime).sort();
    const added = currentSummary.filter((item) => !previousSummary.includes(item));
    const removed = previousSummary.filter((item) => !currentSummary.includes(item));
    setMessage("Compared with " + profile.name + ": " + added.length + " added slot(s), " + removed.length + " removed slot(s).");
  };

  const addManualSlot = () => {
    const slot: ScheduleSlot = { ...draft, id: `manual-${Date.now()}`, source: "manual" };
    const validation = validateSlot(slot);
    if (validation) { setMessage(validation); return; }
    setManualSlots((current) => [...current, slot]);
    setDraft((current) => ({ ...current, venue: "" }));
    setGenerated(null);
    setMessage("");
  };

  const generate = () => {
    setMessage("");
    setGenerated(null);
    if (!courses.length) { setMessage(mode === "official" ? "Upload your official class timetable first, then select the courses to arrange." : "Add at least one course and its possible lecture slot."); return; }
    if (invalidOptions.length) { setMessage(`Fix the incomplete or invalid time/day details for ${invalidOptions.length} slot(s) before generating.`); return; }
    const result = generateConflictFreeSchedule(courses);
    if (!result) { setMessage("No conflict-free arrangement exists for these course slots. Add alternative times or remove an unavailable option."); return; }
    setGenerated(result);
    setMessage(`Generated a conflict-free timetable for ${result.length} course(s).`);
  };

  const toggleOfficialCourse = (code: string) => {
    setSelectedCodes((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code]);
    setGenerated(null);
  };

  return (
    <div className="page-content builder-page">
      <div className="page-title-row">
        <div><p className="eyebrow">SMART SCHEDULING</p><h2>Timetable generator</h2><p>Build a weekly plan from your university timetable or enter your own possible lecture slots.</p></div>
      </div>
      <div className="builder-mode-tabs" role="tablist" aria-label="Scheduling source">
        <button className={mode === "official" ? "active" : ""} onClick={() => { setMode("official"); setGenerated(null); }}>Official timetable</button>
        <button className={mode === "manual" ? "active" : ""} onClick={() => { setMode("manual"); setGenerated(null); }}>Manual alternatives</button>
      </div>

      {mode === "official" ? (
        <section className="course-section builder-panel">
          <div className="section-title"><div><div><h3>Choose courses from your uploaded timetable</h3><p>Each selected course uses its official lecture day, time and venue.</p></div></div><span>{officialCourses.length} selected</span></div>
          {loading ? <p>Loading your uploaded timetable…</p> : official?.entries.length ? (
            <div className="builder-course-list">
              {official.entries.map((entry, index) => {
                const code = entry.code.trim().toUpperCase();
                if (!code) return null;
                const checked = selectedCodes.includes(code);
                return <label className="builder-course-option" key={`${code}-${index}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleOfficialCourse(code)} />
                  <span><strong>{code} · {entry.title || "Course title unavailable"}</strong><small>{entry.day || "Day missing"} · {entry.startTime || "Time missing"}–{entry.endTime || "Time missing"} · {entry.venue || "Venue not specified"}</small></span>
                </label>;
              })}
            </div>
          ) : <p>No official class timetable is saved yet. Upload one from the Class Timetable page, or use Manual alternatives.</p>}
        </section>
      ) : (
        <section className="course-section builder-panel">
          <div className="section-title"><div><div><h3>Enter possible lecture slots</h3><p>Add multiple options for the same course. The generator will choose a conflict-free combination.</p></div></div><span>{manualCourses.length} courses · {manualSlots.length} options</span></div>
          <div className="builder-form-grid">
            <label>Course code<input value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} placeholder="CSC 301" /></label>
            <label>Course title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Data Structures" /></label>
            <label>Day<select value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })}>{DAYS.map((day) => <option key={day}>{day}</option>)}</select></label>
            <label>Start time<input value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} placeholder="09:00 AM" /></label>
            <label>End time<input value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} placeholder="10:00 AM" /></label>
            <label>Venue<input value={draft.venue} onChange={(e) => setDraft({ ...draft, venue: e.target.value })} placeholder="Lecture theatre" /></label>
          </div>
          <button className="secondary" onClick={addManualSlot}>Add possible slot</button>
          {manualSlots.length > 0 && <div className="builder-course-list">{manualSlots.map((slot) => <div className="builder-course-option" key={slot.id}><span><strong>{slot.code} · {slot.title}</strong><small>{slot.day} · {slot.startTime}–{slot.endTime} · {slot.venue || "Venue not specified"}</small></span><button className="text-button danger" onClick={() => { setManualSlots((current) => current.filter((item) => item.id !== slot.id)); setGenerated(null); }}>Remove</button></div>)}</div>}
        </section>
      )}

      {error && <p className="auth-feedback error" role="alert">{error}</p>}
      {message && <p className={message.startsWith("Generated") ? "auth-feedback success" : "auth-feedback error"} role="status">{message}</p>}
      <div className="builder-actions"><button className="primary" onClick={generate} disabled={loading && mode === "official"}>Generate weekly timetable</button></div>
      {generated && <section className="course-section builder-result">
        <div className="section-title"><div><div><h3>Your generated weekly timetable</h3><p>One non-overlapping lecture slot is selected for each course.</p></div></div><span>{generated.length} courses</span></div>
        <div className="builder-export-actions"><button className="secondary" onClick={() => exportCalendar(generated)}>Export calendar (.ics)</button><button className="secondary" onClick={() => window.print()}>Print / save as PDF</button></div>
        <div className="builder-profile-tools">
          <label>Save this arrangement<input value={profileName} onChange={(event) => setProfileName(event.target.value)} placeholder="e.g. Semester option A" /></label>
          <button className="secondary" onClick={() => void saveProfile()}>Save profile</button>
          <label>Saved profiles<select value={selectedProfileId} onChange={(event) => setSelectedProfileId(event.target.value)}><option value="">Choose a profile</option>{savedProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>
          <button className="secondary" disabled={!selectedProfileId} onClick={loadSavedProfile}>Load profile</button>
          <button className="secondary" disabled={!selectedProfileId} onClick={compareSavedProfile}>Compare</button>
        </div>
        {profileError && <p className="auth-feedback error" role="alert">{profileError}</p>}
        <div className="builder-schedule-grid">
          {DAYS.map((day) => <div className="builder-day" key={day}><h4>{day}</h4>{generated.filter((slot) => normalizeDay(slot.day) === day).map((slot) => <article className="builder-event" key={slot.id}><strong>{slot.code}</strong><span>{slot.title}</span><small>{slot.startTime}–{slot.endTime}</small><small>{slot.venue || "Venue not specified"}</small></article>)}</div>)}
        </div>
        {conflicts.length > 0 && <p className="auth-feedback error">Conflicts detected in this arrangement.</p>}
      </section>}
    </div>
  );
}
