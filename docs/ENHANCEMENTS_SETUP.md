# Timetable enhancements setup

All changes in this set are on `feature/timetable-enhancements`. The `main` branch is not modified.

## Database migrations

The calendar and saved timetable profiles use two new Supabase tables. Apply these SQL files to the Supabase project configured by the app's `VITE_SUPABASE_URL`:

1. `api/database/migrations/004_create_student_academic_events.sql`
2. `api/database/migrations/005_create_student_timetable_profiles.sql`

Run each file in order using the Supabase SQL Editor. Both tables enable row-level security and restrict records to the signed-in owner. Explicit grants are included because newly created public-schema tables are not automatically exposed through the Data API on newer Supabase projects.

Do not run these migrations against a different Supabase project. Confirm the project URL in the deployment environment first.

## Implemented behavior

- **Timetable generation:** official uploaded class timetable entries can be selected and arranged; manual mode accepts multiple candidate slots for each course and searches for a non-overlapping combination.
- **Conflict detection:** overlapping times are detected in the generator and when timetable edits are saved. Uploaded timetables display a warning when overlapping entries are found.
- **Academic calendar:** the authenticated `/api/academic-calendar` endpoint fetches and parses the current 2026/2027 calendar directly from https://run.edu.ng/academic-calendar/. The frontend displays the returned semester rows and a curriculum-style retrieval status with source and last-sync time. Students can still add, edit and delete their own events independently. The Reload control requests the university page again; official events are read-only and are not stored in each student's account.
- **Reminders:** browser notifications are scheduled while the app is open. Browser notification permission is required. This version does not yet deliver server-pushed reminders while the app is fully closed.
- **Timetable profiles:** generated arrangements can be saved under a name, loaded later and compared with the current arrangement.
- **Export:** generated schedules can be downloaded as recurring weekly calendar events (`.ics`) or printed / saved as PDF.
- **PWA:** the app has a web app manifest and service worker for installation and offline app-shell loading. Authenticated data and API requests still require a network connection.
- **Analytics:** the dashboard shows selected course count, total course units and weekly lecture hours calculated from the uploaded class timetable.
- **Curriculum synchronization:** cached programme options are refreshed at most daily and cached curricula are checked against the university portal every six hours. If the portal is unavailable, the last saved copy is retained and marked stale.

## Deployment note

The PHP API change in `api/src/CurriculumService.php` must be deployed with the frontend. The PWA service worker and manifest are served from the frontend deployment. The calendar and timetable-profile tables must exist before those two features can save or load records.
