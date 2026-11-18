export type ScheduleSlot = {
  id: string;
  code: string;
  title: string;
  day: string;
  startTime: string;
  endTime: string;
  venue: string;
  source: "official" | "manual";
};

export type ScheduleCourse = {
  code: string;
  title: string;
  options: ScheduleSlot[];
};

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function normalizeDay(value: string): string {
  const day = value.trim().toLowerCase();
  if (!day) return "";
  return DAY_ORDER.find((item) => item.toLowerCase() === day || item.toLowerCase().startsWith(day.slice(0, 3))) || "";
}

export function toMinutes(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = match[3]?.toUpperCase();
  if (minute > 59 || hour > 24 || (meridiem && hour > 12)) return null;
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (!meridiem && hour === 24 && minute === 0) return 1440;
  if (hour > 23) return null;
  return hour * 60 + minute;
}

export function findScheduleConflicts(slots: ScheduleSlot[]): Array<{ first: ScheduleSlot; second: ScheduleSlot }> {
  const conflicts: Array<{ first: ScheduleSlot; second: ScheduleSlot }> = [];
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      const first = slots[i];
      const second = slots[j];
      if (normalizeDay(first.day) !== normalizeDay(second.day)) continue;
      const firstStart = toMinutes(first.startTime);
      const firstEnd = toMinutes(first.endTime);
      const secondStart = toMinutes(second.startTime);
      const secondEnd = toMinutes(second.endTime);
      if ([firstStart, firstEnd, secondStart, secondEnd].some((time) => time === null)) continue;
      if (firstStart! < secondEnd! && secondStart! < firstEnd!) conflicts.push({ first, second });
    }
  }
  return conflicts;
}

export function generateConflictFreeSchedule(courses: ScheduleCourse[]): ScheduleSlot[] | null {
  const ordered = [...courses].sort((a, b) => a.options.length - b.options.length);
  const chosen: ScheduleSlot[] = [];

  const place = (index: number): boolean => {
    if (index === ordered.length) return true;
    const course = ordered[index];
    const options = [...course.options].sort((a, b) =>
      (DAY_ORDER.indexOf(normalizeDay(a.day)) - DAY_ORDER.indexOf(normalizeDay(b.day)))
      || ((toMinutes(a.startTime) ?? 0) - (toMinutes(b.startTime) ?? 0))
    );
    for (const option of options) {
      if (findScheduleConflicts([...chosen, option]).length) continue;
      chosen.push(option);
      if (place(index + 1)) return true;
      chosen.pop();
    }
    return false;
  };

  return place(0) ? [...chosen].sort((a, b) =>
    (DAY_ORDER.indexOf(normalizeDay(a.day)) - DAY_ORDER.indexOf(normalizeDay(b.day)))
    || ((toMinutes(a.startTime) ?? 0) - (toMinutes(b.startTime) ?? 0))
  ) : null;
}

export function validateSlot(slot: ScheduleSlot): string | null {
  if (!slot.code.trim() || !slot.title.trim()) return "Add a course code and title.";
  if (!normalizeDay(slot.day)) return "Choose a valid lecture day.";
  const start = toMinutes(slot.startTime);
  const end = toMinutes(slot.endTime);
  if (start === null || end === null) return "Enter times such as 09:00 AM or 14:30.";
  if (end <= start) return "The end time must be later than the start time.";
  return null;
}
