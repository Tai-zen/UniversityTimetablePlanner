import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middleware/error";
import { authRouter } from "./routes/auth";
import { coursesRouter } from "./routes/courses";
import { healthRouter } from "./routes/health";
import { notificationsRouter } from "./routes/notifications";
import { profileRouter } from "./routes/profile";
import { timetablesRouter } from "./routes/timetables";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()) }));
  app.use(express.json({ limit: "100kb" }));

  const api = express.Router();
  api.use("/health", healthRouter);
  api.use("/auth", authRouter);
  api.use("/profile", profileRouter);
  api.use("/courses", coursesRouter);
  api.use("/timetables", timetablesRouter);
  api.use("/notifications", notificationsRouter);
  app.use("/api/v1", api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
