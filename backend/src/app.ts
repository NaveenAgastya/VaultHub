//app.ts = the TV - it assembles the whole application
//it does not start the server that is server.ts 's only job
import helmet from "helmet"; //security headers
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit"; //rate limiting to prevent brute force attacks
import cookieParser from "cookie-parser";

// The route files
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

// Helmet hides express headers and sets strict browser security rules
app.use(helmet());

// Rate limiting - trust proxy
app.set("trust proxy", 1);

// Cookie Parser
app.use(cookieParser());

// Assign secret wristband ID to every visitor
app.use(assignWristband);

//--------------General IP rate limiting---------
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // limit each IP to 300 requests per 15 mins
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.startsWith("/api/upload/multipart/"),
  message: {
    success: false,
    error: { code: "TOO_MANY_REQUESTS", message: "Too many requests, please slow down" },
  },
});
app.use(generalLimiter);

//-------------- CORS ------------
const allowOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
  "http://127.0.0.1:5175",
  "http://localhost:4173",
  "http://localhost:3000",
  "https://valut-hub.vercel.app",
  "https://sendly.page",
  "https://www.sendly.page",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      // Check exact allow list
      if (allowOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow any localhost / 127.0.0.1 port in dev
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }

      const msg = "CORS Policy: This site is not allowed to access the API";
      return callback(new Error(msg), false);
    },
    credentials: true,
  })
);

// ------ body parser------
app.use(express.json({ limit: "50kb" }));

//-------- mount the routes---------
app.use(healthRoutes);
app.use(authRoutes);
app.use(groupRoutes);
app.use(userRoutes);
app.use(fileRouter);
app.use(uploadRouter);
app.use(downloadRouter);
app.use(uploadRoutesV2);

//------------ 404 catcher ---------
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
});

//------------- Global error handler ------
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("[GlobalErrorHandler]", err);
  res.status(500).json({
    success: false,
    error: { code: "SERVER_ERROR", message: err.message || "Something went wrong" },
  });
});

export default app;
