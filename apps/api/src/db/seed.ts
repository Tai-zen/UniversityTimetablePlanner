import { pool } from "./pool";

// Sample curriculum matching the front-end mock data. Replace with the real catalogue.
const DEPARTMENT = "Computer Science";

const courses: [code: string, title: string, units: number, level: number, type: string][] = [
  ["CSC 411", "Artificial Intelligence", 3, 400, "compulsory"],
  ["CSC 413", "Computer Networks", 3, 400, "compulsory"],
  ["CSC 415", "Compiler Construction", 3, 400, "compulsory"],
  ["CSC 419", "Research Methodology", 2, 400, "compulsory"],
  ["CSC 417", "Mobile Application Development", 3, 400, "elective"],
  ["CSC 421", "Cloud Computing", 3, 400, "elective"],
  ["CSC 309", "Human Computer Interaction", 2, 300, "elective"],
];

async function main() {
  for (const [code, title, units, level, type] of courses) {
    await pool.query(
      `INSERT INTO courses (code, title, units, level, department, semester, type)
       VALUES (?, ?, ?, ?, ?, 'first', ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), units = VALUES(units),
         level = VALUES(level), department = VALUES(department), type = VALUES(type)`,
      [code, title, units, level, DEPARTMENT, type],
    );
  }
  console.log(`Seeded ${courses.length} courses.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
