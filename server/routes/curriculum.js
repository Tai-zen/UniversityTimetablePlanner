import { Router } from "express";
import crypto from "node:crypto";
import { db, logFailure } from "../db.js";
import { fetchCurriculum, getPortalOptions, validateSelection } from "../curriculumService.js";

const router = Router();

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_API_KEY || "";
  const supplied = req.get("x-admin-key") || "";
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (!expected || expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return res.status(401).json({ error: "Administrator authentication required." });
  }
  next();
}

router.get("/options", async (_req, res) => {
  try {
    res.json(await getPortalOptions());
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

router.post("/", async (req, res) => {
  const { programme, level } = req.body || {};
  if (typeof programme !== "string" || typeof level !== "string" || !programme.trim() || !level.trim()) {
    return res.status(400).json({ error: "programme and level are required." });
  }
  try {
    await validateSelection(programme, level);
    const result = await fetchCurriculum(programme, level);
    res.json(result);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ error: error.message });
    logFailure({ programme, level, errorType: "REQUEST_ERROR", message: error.message });
    res.status(502).json({ error: error.message });
  }
});

router.post("/refresh", requireAdmin, async (req, res) => {
  const { programme, level } = req.body || {};
  if (typeof programme !== "string" || typeof level !== "string" || !programme.trim() || !level.trim()) {
    return res.status(400).json({ error: "programme and level are required." });
  }
  try {
    await validateSelection(programme, level);
    const result = await fetchCurriculum(programme, level, true);
    if (result.stale) return res.status(502).json({ ...result, error: "Refresh failed; the previous cached curriculum was retained." });
    res.json(result);
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message });
  }
});

router.post("/refresh-options", requireAdmin, async (_req, res) => {
  try {
    res.json(await getPortalOptions(true));
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

router.get("/logs", requireAdmin, (_req, res) => {
  const logs = db.prepare("SELECT * FROM request_logs ORDER BY id DESC LIMIT 100").all();
  res.json({ logs });
});

export default router;
