# Curriculum retrieval API

This service retrieves course curricula from the Redeemer's University student portal, caches successful results in SQLite, and serves the last saved copy when the portal is unavailable.

## Run locally

1. Install the root project dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set a long, private `ADMIN_API_KEY`.
3. Start the API in one terminal: `npm run server`.
4. Start the frontend in another terminal: `npm run dev`.

The Vite development server proxies `/api` requests to `http://localhost:5000`. For a separate frontend deployment, set `VITE_API_URL` to the deployed API origin.

## Endpoints

- `GET /api/health`
- `GET /api/curriculum/options`
- `POST /api/curriculum` with JSON `{ "programme": "CMP", "level": "300" }`
- `POST /api/curriculum/refresh` (admin; send `x-admin-key`)
- `POST /api/curriculum/refresh-options` (admin; send `x-admin-key`)
- `GET /api/curriculum/logs` (admin; send `x-admin-key`)

Cache duration and SQLite path can be configured with the environment variables in `.env.example`.

The API reads programme and level values from the portal itself rather than assuming that every combination is supported. A failed refresh never replaces a previously saved curriculum. If the portal is unavailable, the API returns the last saved copy with `stale: true`.
