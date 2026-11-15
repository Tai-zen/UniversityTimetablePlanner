import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { updateNotificationPrefsSchema, type NotificationPrefs } from "@companion/shared";
import { exec, query } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/http";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

interface PrefsRow extends RowDataPacket {
  push_enabled: number;
  class_reminders_enabled: number;
  class_lead_minutes: number;
  room_change_alerts: number;
  exam_reminders_enabled: number;
  exam_lead_days: number;
  exam_morning_reminder: number;
}

const toPrefs = (r: PrefsRow): NotificationPrefs => ({
  pushEnabled: !!r.push_enabled,
  classRemindersEnabled: !!r.class_reminders_enabled,
  classLeadMinutes: r.class_lead_minutes,
  roomChangeAlerts: !!r.room_change_alerts,
  examRemindersEnabled: !!r.exam_reminders_enabled,
  examLeadDays: r.exam_lead_days,
  examMorningReminder: !!r.exam_morning_reminder,
});

async function load(userId: number): Promise<NotificationPrefs> {
  // Row is created at registration; recreate with defaults if it's ever missing.
  await exec("INSERT IGNORE INTO notification_preferences (user_id) VALUES (?)", [userId]);
  const [row] = await query<PrefsRow>("SELECT * FROM notification_preferences WHERE user_id = ?", [
    userId,
  ]);
  return toPrefs(row);
}

notificationsRouter.get(
  "/preferences",
  asyncHandler(async (req, res) => {
    res.json(await load(req.userId));
  }),
);

notificationsRouter.put(
  "/preferences",
  asyncHandler(async (req, res) => {
    const patch = updateNotificationPrefsSchema.parse(req.body);
    const next = { ...(await load(req.userId)), ...patch };

    await exec(
      `UPDATE notification_preferences SET push_enabled = ?, class_reminders_enabled = ?, class_lead_minutes = ?,
         room_change_alerts = ?, exam_reminders_enabled = ?, exam_lead_days = ?, exam_morning_reminder = ?
       WHERE user_id = ?`,
      [
        next.pushEnabled,
        next.classRemindersEnabled,
        next.classLeadMinutes,
        next.roomChangeAlerts,
        next.examRemindersEnabled,
        next.examLeadDays,
        next.examMorningReminder,
        req.userId,
      ],
    );
    res.json(next);
  }),
);
