import "dotenv/config";
import express from "express";
import cors from "cors";
import curriculumRoutes from "./routes/curriculum.js";

const app = express();
const allowedOrigins = (process.env.FRONTEND_ORIGIN || "").split(",").map((value) => value.trim()).filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || !allowedOrigins.length || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("This origin is not allowed by the curriculum API CORS policy."));
  },
}));
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "RUN curriculum API" }));
app.use("/api/curriculum", curriculumRoutes);

app.use((error, _req, res, _next) => {
  console.error("API error:", error.message);
  res.status(500).json({ error: "An unexpected API error occurred." });
});

const port = Number(process.env.API_PORT || process.env.PORT || 5000);
app.listen(port, () => console.log(`Curriculum API listening on port ${port}`));
