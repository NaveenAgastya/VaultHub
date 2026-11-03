import helmet from "helmet";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";

// Route modules
import healthRoutes from "./routes/health.routes";
import fileRouter from "./routes/file.routes";
import uploadRouter from "./routes/upload.routes";
import downloadRouter from "./routes/download.routes";
import uploadRoutesV2 from "./routes/upload.routes.v2";
import authRoutes from "./routes/auth.routes";
import groupRoutes from "./routes/group.routes";
import userRoutes from "./routes/user.routes";
import { assignWristband } from "./middleware/wristband";

const app = express();

// Security headers
app.use(helmet());

// Rate limiting & proxy setup
app.set("trust proxy", 1);

// Cookie Parser
app.use(cookieParser());

// Assign wristband ID to every visitor
app.use(assignWristband);

// General IP rate limiting
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // allow up to 500 requests per 15 mins
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.startsWith("/api/upload/multipart/"),
  message: {
    success: false,
    error: { code: "TOO_MANY_REQUESTS", message: "Too many requests, please slow down" },
  },
});
app.use(generalLimiter);

// Dynamic CORS configuration via environment variables
const envCorsList = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
  : [];
const envFrontendList = process.env.FRONTEND_URL
  ? [process.env.FRONTEND_URL.trim()]
  : [];

const baseAllowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
  "http://127.0.0.1:5175",
  "http://localhost:4173",
  "http://localhost:3000",
  "https://valut-hub.vercel.app",
  "https://vaulthub2.duckdns.org",
  "https://sendly.page",
  "https://www.sendly.page",
  ...envCorsList,
  ...envFrontendList,
].filter(Boolean);

const allowedOriginsSet = new Set(baseAllowedOrigins);

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      // Check exact allow list
      if (allowedOriginsSet.has(origin)) {
        return callback(null, true);
      }

      // Allow any localhost / 127.0.0.1 port in dev or test
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }

      const msg = `CORS Policy: Origin ${origin} is not allowed to access this API`;
      return callback(new Error(msg), false);
    },
    credentials: true,
  })
);

// Body parser
app.use(express.json({ limit: "50kb" }));

// Mount routes
app.use(healthRoutes);
app.use(authRoutes);
app.use(groupRoutes);
app.use(userRoutes);
app.use(fileRouter);
app.use(uploadRouter);
app.use(downloadRouter);
app.use(uploadRoutesV2);

// 404 catcher
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
});

// Global error handler
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("[GlobalErrorHandler]", err);
  res.status(500).json({
    success: false,
    error: { code: "SERVER_ERROR", message: err.message || "Something went wrong" },
  });
});

export default app;
