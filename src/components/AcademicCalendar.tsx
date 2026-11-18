import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

type EventType = "resumption" | "registration" | "lecture" | "assignment" | "test" | "exam" | "other";
type AcademicEvent = {
  id: string;
  title: string;
  description: string;
  event_type: EventType;
  starts_at: string;
  ends_at: string | null;
  reminder_minutes: number;
};
const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: "resumption", label: "Resumption" },
  { value: "registration", label: "Registration deadline" },
  { value: "lecture", label: "Lecture" },
  { value: "assignment", label: "Assignment" },
  { value: "test", label: "Test" },
  { value: "exam", label: "Examination" },
  { value: "other", label: "Other academic date" },
];
const REMINDERS = [{ value: 0, label: "No reminder" }, { value: 5, label: "5 minutes before" }, { value: 15, label: "15 minutes before" }, { value: 30, label: "30 minutes before" }, { value: 60, label: "1 hour before" }, { value: 1440, label: "1 day before" }, { value: 10080, label: "1 week before" }];
const localDateTime = (date = new Date()) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
};

export default function AcademicCalendar() {
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"
  );
  const [draft, setDraft] = useState({ title: "", description: "", event_type: "other" as EventType, starts_at: localDateTime(), ends_at: "", reminder_minutes: 15 });
  const notified = useRef<Set<string>>(new Set());

  const loadEvents = async () => {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase.from("student_academic_events")
      .select("id, title, description, event_type, starts_at, ends_at, reminder_minutes")
      .order("starts_at", { ascending: true });
    if (loadError) setError(loadError.message);
    else setEvents((data || []) as AcademicEvent[]);
    setLoading(false);
  };

  useEffect(() => { void loadEvents(); }, []);

  useEffect(() => {
    if (permission !== "granted") return;
    const checkReminders = () => {
      const now = Date.now();
      for (const event of events) {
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
  }, [events, permission]);

  const enableNotifications = async () => {
    if (!("Notification" in window)) { setPermission("unsupported"); return; }
    const result = await Notification.requestPermission();
    setPermission(result);
    setNotice(result === "granted" ? "Browser reminders are enabled while the app is open." : "Notification permission was not granted.");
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
      const { error: insertError } = await supabase.from("student_academic_events").insert({
        user_id: user.id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        event_type: draft.event_type,
        starts_at: start.toISOString(),
        ends_at: end?.toISOString() || null,
        reminder_minutes: draft.reminder_minutes,
      });
      if (insertError) throw insertError;
      setDraft({ title: "", description: "", event_type: "other", starts_at: localDateTime(), ends_at: "", reminder_minutes: 15 });
      setNotice("Academic event saved.");
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this academic event.");
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (id: string) => {
    const { error: deleteError } = await supabase.from("student_academic_events").delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else { notified.current.delete(id); setEvents((current) => current.filter((event) => event.id !== id)); }
  };

  return (
    <div className="page-content academic-calendar-page">
      <div className="page-title-row"><div><p className="eyebrow">IMPORTANT DATES</p><h2>Academic calendar</h2><p>Keep resumption, registration deadlines, lectures, assignments, tests and exams in one place.</p></div></div>
      <section className="course-section calendar-form-card">
        <div className="section-title"><div><div><h3>Add an academic event</h3><p>Create a date and choose when you should be reminded.</p></div></div></div>
        <form onSubmit={saveEvent}>
          <div className="calendar-form-grid">
            <label>Event title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Course registration closes" required /></label>
            <label>Event type<select value={draft.event_type} onChange={(e) => setDraft({ ...draft, event_type: e.target.value as EventType })}>{EVENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
            <label>Starts<input type="datetime-local" value={draft.starts_at} onChange={(e) => setDraft({ ...draft, starts_at: e.target.value })} required /></label>
            <label>Ends (optional)<input type="datetime-local" value={draft.ends_at} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })} /></label>
            <label>Reminder<select value={draft.reminder_minutes} onChange={(e) => setDraft({ ...draft, reminder_minutes: Number(e.target.value) })}>{REMINDERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label className="calendar-description">Description<textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={2} placeholder="Add venue, preparation notes or details…" /></label>
          </div>
          <button className="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save academic event"}</button>
        </form>
      </section>
      <div className="calendar-notification-bar">
        <div><strong>Event reminders</strong><p>{permission === "granted" ? "Browser notifications are enabled." : permission === "unsupported" ? "This browser does not support notifications." : "Allow browser notifications to receive reminders while the app is open."}</p></div>
        {permission !== "granted" && permission !== "unsupported" && <button className="secondary" onClick={() => void enableNotifications()}>Enable notifications</button>}
      </div>
      {error && <p className="auth-feedback error" role="alert">{error}</p>}
      {notice && <p className="auth-feedback success" role="status">{notice}</p>}
      <section className="course-section">
        <div className="section-title"><div><div><h3>Your academic dates</h3><p>Events are private to your account and sorted by date.</p></div></div><span>{events.length} events</span></div>
        {loading ? <p>Loading your academic calendar…</p> : events.length ? <div className="academic-event-list">
          {events.map((event) => <article className="academic-event" key={event.id}>
            <div className="academic-event-date"><strong>{new Date(event.starts_at).toLocaleDateString(undefined, { day: "2-digit" })}</strong><span>{new Date(event.starts_at).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span></div>
            <div className="academic-event-main"><span className={"event-type-tag " + event.event_type}>{EVENT_TYPES.find((type) => type.value === event.event_type)?.label || event.event_type}</span><h4>{event.title}</h4>{event.description && <p>{event.description}</p>}<small>{new Date(event.starts_at).toLocaleString()}{event.ends_at ? " – " + new Date(event.ends_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""} · {REMINDERS.find((item) => item.value === event.reminder_minutes)?.label || "Reminder set"}</small></div>
            <button className="text-button danger" onClick={() => void deleteEvent(event.id)}>Delete</button>
          </article>)}
        </div> : <p>No academic events yet. Add your next important date above.</p>}
      </section>
    </div>
  );
}
