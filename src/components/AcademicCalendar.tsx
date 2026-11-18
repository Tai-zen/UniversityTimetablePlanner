import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

type EventType = "resumption" | "registration" | "lecture" | "assignment" | "test" | "exam" | "other";
type PersonalEvent = {
  id: string;
  title: string;
  description: string;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  reminder_minutes: number;
};
type OfficialEvent = {
  id: string;
  title: string;
  semester: string;
  dateLabel: string;
  startsAt: string;
  endsAt: string;
  eventType: EventType;
};
type OfficialCalendar = {
  events: OfficialEvent[];
  updatedAt: string;
  source: "portal" | "cache";
  stale: boolean;
  warning?: string;
  sourceUrl: string;
};
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const RUN_CALENDAR_URL = "https://run.edu.ng/academic-calendar/";
const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: "resumption", label: "Resumption" },
  { value: "registration", label: "Registration deadline" },
  { value: "lecture", label: "Lecture period" },
  { value: "assignment", label: "Assignment" },
  { value: "test", label: "Test" },
  { value: "exam", label: "Examination" },
  { value: "other", label: "Other academic date" },
];
const REMINDERS = [
  { value: 0, label: "No reminder" }, { value: 5, label: "5 minutes before" },
  { value: 15, label: "15 minutes before" }, { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" }, { value: 1440, label: "1 day before" },
  { value: 10080, label: "1 week before" },
];
const localDateTime = (date = new Date()) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
};
const formatDateRange = (start: string, end?: string | null) => {
  const first = new Date(start);
  const last = end ? new Date(end) : first;
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  if (first.toDateString() === last.toDateString()) return first.toLocaleDateString(undefined, options);
  return first.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " – " + last.toLocaleDateString(undefined, options);
};

export default function AcademicCalendar() {
  const [official, setOfficial] = useState<OfficialCalendar | null>(null);
  const [personalEvents, setPersonalEvents] = useState<PersonalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    title: "", description: "", event_type: "other" as EventType,
    starts_at: localDateTime(), ends_at: "", reminder_minutes: 15,
  });
  const notified = useRef<Set<string>>(new Set());

  const loadCalendar = async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const [{ data: { session }, error: sessionError }, personalResult] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from("student_academic_events")
          .select("id, title, description, event_type, starts_at, ends_at, reminder_minutes")
          .order("starts_at", { ascending: true }),
      ]);
      if (sessionError) throw sessionError;
      if (personalResult.error) throw personalResult.error;
      if (!session) throw new Error("Please sign in to view your academic calendar.");
      const response = await fetch(API_BASE + "/api/academic-calendar", {
        headers: { Authorization: "Bearer " + session.access_token },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to retrieve the university academic calendar.");
      setOfficial(payload as OfficialCalendar);
      setPersonalEvents((personalResult.data || []) as PersonalEvent[]);
      setNotice(showRefresh ? "University academic calendar refreshed." : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retrieve the academic calendar.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { void loadCalendar(); }, []);

  useEffect(() => {
    if (permission !== "granted") return;
    const checkReminders = () => {
      const now = Date.now();
      for (const event of personalEvents) {
        if (!event.reminder_minutes || notified.current.has(event.id)) continue;
        const dueAt = new Date(event.starts_at).getTime() - event.reminder_minutes * 60000;
        if (now >= dueAt && now < new Date(event.starts_at).getTime()) {
          new Notification(event.title, {
            body: event.description || EVENT_TYPES.find((type) => type.value === event.event_type)?.label || "Upcoming academic event",
            tag: event.id,
          });
          notified.current.add(event.id);
        }
      }
    };
    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [personalEvents, permission]);

  const enableNotifications = async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    const result = await Notification.requestPermission();
    setPermission(result);
    setNotice(result === "granted" ? "Browser reminders are enabled while the app is open." : "Notification permission was not granted.");
  };

  const resetDraft = () => {
    setEditingId(null);
    setDraft({ title: "", description: "", event_type: "other", starts_at: localDateTime(), ends_at: "", reminder_minutes: 15 });
  };

  const saveEvent = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!draft.title.trim()) { setError("Enter an event title."); return; }
    const start = new Date(draft.starts_at);
    const end = draft.ends_at ? new Date(draft.ends_at) : null;
    if (Number.isNaN(start.getTime()) || (end && end < start)) { setError("Check the event date and end time."); return; }
    setSaving(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Your session has expired. Please sign in again.");
      const values = {
        user_id: user.id, title: draft.title.trim(), description: draft.description.trim(),
        event_type: draft.event_type, starts_at: start.toISOString(),
        ends_at: end?.toISOString() || null, reminder_minutes: draft.reminder_minutes,
      };
      const result = editingId
        ? await supabase.from("student_academic_events").update(values).eq("id", editingId)
        : await supabase.from("student_academic_events").insert(values);
      if (result.error) throw result.error;
      notified.current.delete(editingId || "");
      resetDraft();
      setNotice(editingId ? "Academic event updated." : "Academic event added.");
      const { data, error: reloadError } = await supabase.from("student_academic_events")
        .select("id, title, description, event_type, starts_at, ends_at, reminder_minutes")
        .order("starts_at", { ascending: true });
      if (reloadError) throw reloadError;
      setPersonalEvents((data || []) as PersonalEvent[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this academic event.");
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (event: PersonalEvent) => {
    setEditingId(event.id);
    setDraft({
      title: event.title, description: event.description, event_type: event.event_type,
      starts_at: localDateTime(new Date(event.starts_at)),
      ends_at: event.ends_at ? localDateTime(new Date(event.ends_at)) : "",
      reminder_minutes: event.reminder_minutes,
    });
    document.getElementById("academic-event-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const deleteEvent = async (id: string) => {
    const { error: deleteError } = await supabase.from("student_academic_events").delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else { notified.current.delete(id); setPersonalEvents((current) => current.filter((event) => event.id !== id)); }
  };

  const renderOfficialRows = (semester: string) => {
    const rows = official?.events.filter((event) => event.semester === semester) || [];
    return (
      <section className="course-section" key={semester}>
        <div className="section-title"><div><div><h3>{semester === "FIRST SEMESTER" ? "First semester" : "Second semester"}</h3><p>Published dates retrieved from Redeemer’s University.</p></div></div><span>{rows.length} dates</span></div>
        {rows.length ? <div className="course-list">
          {rows.map((event, index) => <article className="academic-event curriculum-calendar-row" key={event.id}>
            <div className="academic-event-date"><strong>{String(index + 1).padStart(2, "0")}</strong><span>{semester === "FIRST SEMESTER" ? "1st sem" : "2nd sem"}</span></div>
            <div className="academic-event-main"><span className={"event-type-tag " + event.eventType}>OFFICIAL UNIVERSITY DATE</span><h4>{event.title}</h4><small>{event.dateLabel || formatDateRange(event.startsAt, event.endsAt)}</small></div>
            <span className="curriculum-calendar-date">{formatDateRange(event.startsAt, event.endsAt)}</span>
          </article>)}
        </div> : <p>No official dates were returned for this semester.</p>}
      </section>
    );
  };

  return (
    <div className="page-content academic-calendar-page">
      <div className="page-title-row"><div><p className="eyebrow">REDEEMER’S UNIVERSITY · 2026/2027</p><h2>Academic calendar</h2><p>Official university dates, with space for your own academic events.</p></div></div>

      <div className="import-status">
        <span>{loading || refreshing ? "◌" : official?.stale ? "◷" : official ? "✓" : "!"}</span>
        <div><strong>{loading ? "Retrieving academic calendar…" : error && !official ? "Academic calendar unavailable" : official?.stale ? "Showing saved academic calendar" : "Academic calendar retrieved successfully"}</strong>
          <p>{loading ? "Connecting to the Redeemer’s University website…" : error || official?.warning || (official ? "Last synced " + new Date(official.updatedAt).toLocaleString() + " · Source: university portal" : "No university calendar loaded.")}</p></div>
        <button disabled={loading || refreshing} onClick={() => void loadCalendar(true)}>{refreshing ? "Reloading…" : "Reload"}</button>
      </div>
      {error && <p className="auth-feedback error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback success" role="status">{notice}</p>}
      {official && <p className="calendar-source-link"><a href={official.sourceUrl || RUN_CALENDAR_URL} target="_blank" rel="noreferrer">Open the official university calendar ↗</a></p>}

      {official && <>{renderOfficialRows("FIRST SEMESTER")}{renderOfficialRows("SECOND SEMESTER")}</>}

      <section className="course-section calendar-form-card" id="academic-event-form">
        <div className="section-title"><div><div><h3>{editingId ? "Edit your academic event" : "Add a personal academic event"}</h3><p>Add your own deadline, class, test, assignment or reminder.</p></div></div></div>
        <form onSubmit={saveEvent}>
          <div className="calendar-form-grid">
            <label>Event title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Departmental test" required /></label>
            <label>Event type<select value={draft.event_type} onChange={(e) => setDraft({ ...draft, event_type: e.target.value as EventType })}>{EVENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
            <label>Starts<input type="datetime-local" value={draft.starts_at} onChange={(e) => setDraft({ ...draft, starts_at: e.target.value })} required /></label>
            <label>Ends (optional)<input type="datetime-local" value={draft.ends_at} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })} /></label>
            <label>Reminder<select value={draft.reminder_minutes} onChange={(e) => setDraft({ ...draft, reminder_minutes: Number(e.target.value) })}>{REMINDERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label className="calendar-description">Description<textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={2} placeholder="Add venue, preparation notes or details…" /></label>
          </div>
          <div className="calendar-form-actions"><button className="primary" type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Update event" : "Add event"}</button>{editingId && <button className="secondary" type="button" onClick={resetDraft}>Cancel edit</button>}</div>
        </form>
      </section>

      <div className="calendar-notification-bar">
        <div><strong>Event reminders</strong><p>{permission === "granted" ? "Browser notifications are enabled." : permission === "unsupported" ? "This browser does not support notifications." : "Allow browser notifications to receive reminders while the app is open."}</p></div>
        {permission !== "granted" && permission !== "unsupported" && <button className="secondary" onClick={() => void enableNotifications()}>Enable notifications</button>}
      </div>
      <section className="course-section">
        <div className="section-title"><div><div><h3>Your personal academic events</h3><p>These are separate from the official university calendar and can be edited or deleted.</p></div></div><span>{personalEvents.length} events</span></div>
        {personalEvents.length ? <div className="academic-event-list">
          {personalEvents.map((event) => <article className="academic-event" key={event.id}>
            <div className="academic-event-date"><strong>{new Date(event.starts_at).toLocaleDateString(undefined, { day: "2-digit" })}</strong><span>{new Date(event.starts_at).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span></div>
            <div className="academic-event-main"><span className={"event-type-tag " + event.event_type}>{EVENT_TYPES.find((type) => type.value === event.event_type)?.label || event.event_type}</span><h4>{event.title}</h4>{event.description && <p>{event.description}</p>}<small>{new Date(event.starts_at).toLocaleString()}{event.ends_at ? " – " + new Date(event.ends_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""} · {REMINDERS.find((item) => item.value === event.reminder_minutes)?.label || "Reminder set"}</small></div>
            <div className="academic-event-actions"><button className="text-button" onClick={() => startEditing(event)}>Edit</button><button className="text-button danger" onClick={() => void deleteEvent(event.id)}>Delete</button></div>
          </article>)}
        </div> : <p>No personal events yet. Add one using the form above.</p>}
      </section>
    </div>
  );
}
