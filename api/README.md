# Core PHP curriculum and timetable API

This API uses PHP 8.3, PDO_PGSQL, cURL and DOM to retrieve curriculum data from the Redeemer's University portal, store it in Supabase PostgreSQL, and extract uploaded class/exam timetable documents.

## Requirements

- PHP 8.3 or newer
- PHP extensions: `curl`, `dom`, `pdo_pgsql`, `mbstring`, `zip`
- Server tools: `pdftotext`, `pdftoppm`, `tesseract`
- A Supabase project and its PostgreSQL connection credentials
- Node.js and pnpm are used only for the React/Vite frontend

## Supabase database

The migrations are in `api/database/migrations/`:
- `001_create_curriculum_tables.sql` creates portal options, curriculum cache and request logs.
- `002_create_student_profiles.sql` creates one academic profile per authenticated user.
- `003_create_student_timetable_imports.sql` stores each student's latest extracted class and exam timetable.

Run any migration not yet applied in the Supabase SQL Editor. The PHP API uses a private PostgreSQL connection. Do not put database passwords or administrative secrets in React code or any `VITE_*` variable.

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
2. In Render, select the `feature/live-curriculum-retrieval` branch.
3. Supply the Supabase Session Pooler host, exact pooler username, database password and frontend origin in Render's environment settings.
4. Wait for the Render service to become **Live**. Its health check is `/api/health`.
5. Ensure Vercel's `VITE_API_URL` points to the Render service URL (no trailing slash), then redeploy the frontend.

Render installs PHP 8.3, PDF utilities and Tesseract OCR from the Dockerfile. Secrets are entered in Render's environment settings and are not committed to GitHub.

## API endpoints

- `GET /api/health`
- `GET /api/curriculum/options`
- `POST /api/curriculum` with JSON `{"programme":"CMP","level":"300"}`
- `POST /api/curriculum/refresh` (admin; send `x-admin-key`)
- `POST /api/curriculum/refresh-options` (admin; send `x-admin-key`)
- `GET /api/curriculum/logs` (admin; send `x-admin-key`)
- `GET /api/timetable?type=class|exam` (student access token required)
- `POST /api/timetable/import` as multipart form data with `type` and `file` (student access token required)

A curriculum is saved in Supabase PostgreSQL after its first successful portal retrieval and remains there until explicitly refreshed. Later requests read the saved record; the university portal is not contacted again for that programme and level unless an administrator explicitly triggers a refresh. A failed refresh never overwrites the last successful record.

Timetable imports accept PDF, PNG, JPG, WEBP, DOCX, TXT and CSV files up to 15 MB. PDF text is extracted directly, scanned PDFs and images use Tesseract OCR, and DOCX text/table rows are extracted from the document XML. The extracted text and structured rows are stored against the authenticated student. The parser identifies course codes, course titles, days, dates, times and venues where those fields are present; entries should be reviewed because document layouts and OCR quality vary.

Programme selections are validated against the options read from the university portal. Levels are restricted to exactly `100`, `200`, `300`, `400`, `500` or `600`.
