import dotenv from "dotenv";
dotenv.config();

import app from "./app";
import cron from "node-cron";
import { runCleanupJob } from "./jobs/cleanupExpiredFiles";

// Immediate cleanup on server boot to purge any files that expired while offline
runCleanupJob().catch((err) => {
  console.error("[STARTUP CLEANUP ERROR]", err);
});

// Automated Cron Schedule:
// In production: runs every 10 minutes by default (or as defined by CLEANUP_CRON_SCHEDULE)
// In development: runs every 1 minute
const defaultCron = process.env.NODE_ENV === "production" ? "*/10 * * * *" : "* * * * *";
const cronSchedule = process.env.CLEANUP_CRON_SCHEDULE || defaultCron;

cron.schedule(cronSchedule, async () => {
  console.log(`[CRON] ⏰ Running scheduled expired file cleanup (${cronSchedule})...`);
  try {
    await runCleanupJob();
  } catch (err) {
    console.error("[CRON] Scheduled cleanup failed:", err);
  }
});

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT} [ENV: ${process.env.NODE_ENV || "development"}]`);
});
