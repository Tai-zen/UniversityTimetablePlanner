import axios from "axios";
import * as cheerio from "cheerio";
import { db, logFailure } from "./db.js";

const PORTAL_URL = "https://reg.run.edu.ng/curikulum.php";
const CACHE_DAYS = Number(process.env.CURRICULUM_CACHE_DAYS || 7);
const OPTIONS_HOURS = Number(process.env.PROGRAMME_OPTIONS_CACHE_HOURS || 24);
const http = axios.create({
  timeout: 25000,
  maxRedirects: 5,
  headers: {
    "User-Agent": "RedeemersUniversityTimetablePlanner/1.0 (curriculum lookup)",
    Accept: "text/html,application/xhtml+xml",
  },
});

function isFresh(timestamp, maxAgeMs) {
  return Date.now() - new Date(timestamp).getTime() < maxAgeMs;
}

function readCachedOptions() {
  const row = db.prepare("SELECT * FROM portal_options WHERE id = 1").get();
  if (!row) return null;
  try {
    return {
      programmes: JSON.parse(row.programmes),
      levels: JSON.parse(row.levels),
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

function saveOptions(programmes, levels) {
  const updatedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO portal_options (id, programmes, levels, updated_at)
    VALUES (1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      programmes = excluded.programmes,
      levels = excluded.levels,
      updated_at = excluded.updated_at
  `).run(JSON.stringify(programmes), JSON.stringify(levels), updatedAt);
  return { programmes, levels, updatedAt };
}

async function requestPortalPage() {
  const response = await http.get(PORTAL_URL);
  if (typeof response.data !== "string" || !response.data.includes("<")) {
    throw new Error("The university portal did not return an HTML page.");
  }
  return { html: response.data, cookies: response.headers["set-cookie"] || [] };
}

function readSelectOptions($, selector) {
  return $(selector).find("option").map((_, option) => ({
    value: String($(option).attr("value") || "").trim(),
    label: $(option).text().replace(/\s+/g, " ").trim(),
  })).get().filter((option) => option.value && option.label);
}

export async function getPortalOptions(force = false) {
  const cached = readCachedOptions();
  if (!force && cached && isFresh(cached.updatedAt, OPTIONS_HOURS * 60 * 60 * 1000)) {
    return { ...cached, source: "cache", stale: false };
  }

  try {
    const { html } = await requestPortalPage();
    const $ = cheerio.load(html);
    const programmes = readSelectOptions($, 'select[name="lstProgrammes"], #lstProgrammes');
    const levels = readSelectOptions($, 'select[name="lstLevels"], #lstLevels');
    if (!programmes.length || !levels.length) {
      throw new Error("Could not find the programme and level selectors in the portal HTML.");
    }
    const saved = saveOptions(programmes, levels);
    return { ...saved, source: "portal", stale: false };
  } catch (error) {
    logFailure({ errorType: "OPTIONS_FETCH", message: error.message });
    if (cached) return { ...cached, source: "cache", stale: true, warning: "The portal is unavailable; saved programme options are being used." };
    throw new Error("Unable to retrieve programme options from the university portal, and no cached options are available.");
  }
}

export function parseCurriculum(html, programme, level) {
  const $ = cheerio.load(html);
  const courses = [];
  let semester = "FIRST SEMESTER";
  let category = "COMPULSORY";

  $("tr").each((_, row) => {
    const $row = $(row);
    const rowText = $row.text().replace(/\s+/g, " ").trim().toUpperCase();

    if (rowText.includes("FIRST SEMESTER")) semester = "FIRST SEMESTER";
    if (rowText.includes("SECOND SEMESTER")) semester = "SECOND SEMESTER";
    if (rowText.includes("COMPULSORY COURSES")) category = "COMPULSORY";
    if (rowText.includes("ELECTIVE COURSES")) category = "ELECTIVE";

    if (!$row.hasClass("tn")) return;
    const cells = $row.find("td").map((__, cell) => $(cell).text().replace(/\s+/g, " ").trim()).get();
    if (cells.length < 4) return;

    const codeIndex = cells.findIndex((cell) => /^[A-Z]{2,8}\s*\d{3,4}[A-Z]?$/i.test(cell));
    if (codeIndex < 0) return;

    const code = cells[codeIndex].replace(/\s+/g, " ").toUpperCase();
    const title = cells[codeIndex + 1] || "";
    const unitsText = cells[codeIndex + 2] || "";
    const unitsMatch = unitsText.match(/\d+(?:\.\d+)?/);
    const units = unitsMatch ? Number(unitsMatch[0]) : 0;
    if (!title) return;

    courses.push({
      code,
      title,
      units,
      level: String(level),
      semester,
      category,
    });
  });

  const unique = [...new Map(courses.map((course) => [
    `${course.semester}|${course.code}`, course,
  ])).values()];

  if (!unique.length) {
    throw new Error("The portal response contained no recognizable course rows. Its page structure may have changed.");
  }
  return { programme, level: String(level), courses: unique };
}

function readCachedCurriculum(programme, level) {
  const row = db.prepare("SELECT * FROM curricula WHERE programme = ? AND level = ?").get(programme, String(level));
  if (!row) return null;
  try {
    return { ...JSON.parse(row.data), updatedAt: row.updated_at };
  } catch {
    return null;
  }
}

function saveCurriculum(programme, level, data) {
  const updatedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO curricula (programme, level, data, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(programme, level) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).run(programme, String(level), JSON.stringify(data), updatedAt);
  return { ...data, updatedAt };
}

export async function validateSelection(programme, level) {
  const options = await getPortalOptions();
  const validProgramme = options.programmes.some((item) => item.value === programme);
  const validLevel = options.levels.some((item) => item.value === String(level));
  if (!validProgramme || !validLevel) {
    const error = new Error("The selected programme or level is not supported by the university portal.");
    error.status = 400;
    throw error;
  }
  return options;
}

export async function fetchCurriculum(programme, level, force = false) {
  const cached = readCachedCurriculum(programme, level);
  if (!force && cached && isFresh(cached.updatedAt, CACHE_DAYS * 24 * 60 * 60 * 1000)) {
    return { ...cached, source: "cache", stale: false };
  }

  try {
    const { html, cookies } = await requestPortalPage();
    const form = new URLSearchParams({
      hid_show_curriculum: "1111",
      lstProgrammes: programme,
      lstLevels: String(level),
    });
    const response = await http.post(PORTAL_URL, form.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(cookies.length ? { Cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") } : {}),
        Referer: PORTAL_URL,
        Origin: "https://reg.run.edu.ng",
      },
    });
    if (typeof response.data !== "string" || !response.data.includes("<")) {
      throw new Error("The curriculum request did not return HTML.");
    }
    const parsed = parseCurriculum(response.data, programme, level);
    const saved = saveCurriculum(programme, level, parsed);
    return { ...saved, source: "portal", stale: false };
  } catch (error) {
    logFailure({
      programme,
      level,
      errorType: error.message?.includes("recognizable course rows") ? "PARSE_ERROR" : "CURRICULUM_FETCH",
      message: error.message,
    });
    if (cached) {
      return {
        ...cached,
        source: "cache",
        stale: true,
        warning: "The university portal could not be reached. This is the last successfully saved curriculum.",
      };
    }
    throw new Error("Unable to retrieve this curriculum from the university portal, and no cached copy exists.");
  }
}
