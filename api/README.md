# Core PHP curriculum API

This API uses PHP 8.3, PDO_PGSQL, cURL and DOM to retrieve curriculum data from the Redeemer's University portal and store the cache in Supabase PostgreSQL.

## Requirements

- PHP 8.3 or newer
- PHP extensions: `curl`, `dom`, `pdo_pgsql`, `mbstring`
- A Supabase project and its PostgreSQL connection credentials
- Node.js and pnpm are used only for the React/Vite frontend

## Supabase database

The migrations are in `api/database/migrations/`. Migration `001_create_curriculum_tables.sql` creates the portal options, curriculum cache and request log tables. Migration `002_create_student_profiles.sql` creates one academic profile per authenticated user with row-level security. Both have been applied to the connected Supabase project. For another environment, run both SQL files in order in the Supabase SQL Editor.

The PHP API uses a private PostgreSQL connection. Do not put database passwords or administrative secrets in React code or any `VITE_*` variable.

## Local development

Copy the root `.env.example` to `.env` and fill in the Supabase database connection values from Supabase **Connect**. Use the Session Pooler connection values if your host is IPv4-only, and keep SSL enabled.

From the repository root, start the API:

```bash
php -S 127.0.0.1:5000 -t api/public api/public/index.php
```

In a second terminal:

```bash
pnpm install
pnpm dev
```

Vite proxies `/api` requests to `http://localhost:5000` during local development.

## Deploy the API to Render

The repository includes a Render Blueprint at the root (`render.yaml`) and a Docker image definition at `api/Dockerfile`.

1. Push this branch to GitHub.
2. In Render, choose **New + → Blueprint**.
3. Connect `Tai-zen/UniversityTimetablePlanner` and select `feature/live-curriculum-retrieval`.
4. Render reads `render.yaml` and builds the PHP API using Docker.
5. Supply the requested environment values:
   - `SUPABASE_DB_HOST`: the Supabase Session Pooler host from **Connect**.
   - `SUPABASE_DB_USER`: the exact pooler username shown by Supabase.
   - `SUPABASE_DB_PASSWORD`: the Supabase database password.
   - `FRONTEND_ORIGIN`: the exact Vercel frontend origin, e.g. `https://your-app.vercel.app`. Add additional origins comma-separated if required.
6. Wait for the Render service to become **Live**. Its health check is `/api/health`.
7. Copy the Render service URL, such as `https://university-timetable-planner-api.onrender.com`.
8. In the Vercel project, add `VITE_API_URL` with that Render URL (no trailing slash), then redeploy the frontend.

Render uses the Dockerfile to install PHP 8.3 and the required extensions. The web server document root is `api/public`. Secrets are entered in Render's environment settings and are not committed to GitHub.

The Blueprint selects Render's Free instance. Free web services can spin down after inactivity and take time to wake; choose a paid instance if you need always-on availability.

## API endpoints

- `GET /api/health`
- `GET /api/curriculum/options`
- `POST /api/curriculum` with JSON `{"programme":"CMP","level":"300"}`
- `POST /api/curriculum/refresh` (admin; send `x-admin-key`)
- `POST /api/curriculum/refresh-options` (admin; send `x-admin-key`)
- `GET /api/curriculum/logs` (admin; send `x-admin-key`)

Curricula are cached for 7 days by default; programme options are cached for 24 hours. A failed portal refresh preserves the last successful record and returns it with `stale: true`. Programme selections are validated against the options read from the university portal. Levels are restricted to exactly `100`, `200`, `300`, `400`, `500` or `600`.

## Scope

This migration covers the live curriculum API and its Supabase cache. Supabase Auth protects student access. Academic profiles are stored in `public.student_profiles`, with RLS policies ensuring each authenticated student can only read or modify their own profile. The class and exam timetable screens may still contain prototype/demo content.
