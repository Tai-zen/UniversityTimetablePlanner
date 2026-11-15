# Core PHP curriculum API

This API replaces the previous Node/Express + SQLite service. It uses PHP 8.2+, PDO_PGSQL, cURL and DOM to retrieve curriculum data from the Redeemer's University portal and store the cache in Supabase PostgreSQL.

## Requirements

- PHP 8.2 or newer
- PHP extensions: `curl`, `dom`, `pdo_pgsql`, `mbstring`
- A Supabase project and its PostgreSQL connection credentials
- Node.js and pnpm are still used only for the React/Vite frontend

## 1. Create the Supabase tables

Run the SQL in `api/database/migrations/001_create_curriculum_tables.sql` in the Supabase SQL Editor, or apply it through your database migration workflow.

The migration creates `portal_options`, `curricula` and `request_logs`. It enables RLS and removes direct grants for the browser's `anon` and `authenticated` roles. The PHP service connects from the server using a private PostgreSQL login.

## 2. Configure the PHP API

Copy the root `.env.example` to `.env` and fill in the database connection values from the Supabase dashboard's **Connect** panel.

Use the Session pooler connection values if your PHP host is IPv4-only. A direct database connection is suitable when the host supports the project's network requirements. Keep SSL enabled with `SUPABASE_DB_SSLMODE=require`.

Never put database passwords, an API secret key, or `ADMIN_API_KEY` in a `VITE_*` variable or in frontend code.

## 3. Run locally

From the repository root, start the PHP API:

```bash
php -S 127.0.0.1:5000 -t api/public api/public/index.php
```

In a second terminal, start the frontend:

```bash
pnpm install
pnpm dev
```

Vite proxies `/api` requests to the local PHP server on port 5000.

## Deployment

Deploy the React frontend to Vercel as before. Deploy `api/public` as the document root of a PHP 8.2+ host, with the required PHP extensions enabled. Set the PHP host's environment variables from `.env.example`, and set `VITE_API_URL` in the Vercel frontend build environment to the PHP API's public origin. Set `FRONTEND_ORIGIN` on the PHP host to the exact frontend origin(s), comma-separated.

Vercel continues to host the frontend; this repository does not assume that Vercel's static frontend deployment also runs the PHP API.

## API endpoints

- `GET /api/health`
- `GET /api/curriculum/options`
- `POST /api/curriculum` with JSON `{"programme":"CMP","level":"300"}`
- `POST /api/curriculum/refresh` (admin; send `x-admin-key`)
- `POST /api/curriculum/refresh-options` (admin; send `x-admin-key`)
- `GET /api/curriculum/logs` (admin; send `x-admin-key`)

Cache lifetime defaults to 7 days for curricula and 24 hours for portal options. A failed portal refresh preserves the last successful record and returns it with `stale: true`. Programme and level selections are checked against the options read from the portal, not against a hard-coded course list.

## Important scope note

This migration covers the live curriculum API and its Supabase cache. The existing frontend's sign-in, class timetable and exam timetable screens still contain prototype/demo behavior; this backend migration does not silently present those features as production authentication or saved timetable functionality.
