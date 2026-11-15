import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.CURRICULUM_DB_PATH || path.join(here, "data", "curriculum.sqlite");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS curricula (
    programme TEXT NOT NULL,
    level TEXT NOT NULL,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (programme, level)
  );
  CREATE TABLE IF NOT EXISTS portal_options (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    programmes TEXT NOT NULL,
    levels TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS request_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    programme TEXT,
    level TEXT,
    error_type TEXT NOT NULL,
    error_message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

export function logFailure({ programme = null, level = null, errorType, message }) {
  db.prepare(`
    INSERT INTO request_logs (programme, level, error_type, error_message, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(programme, level, errorType, String(message).slice(0, 1500), new Date().toISOString());
}
