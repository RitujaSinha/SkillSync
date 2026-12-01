import express from "express";
import cors from "cors";
import helmet from "helmet";

//allocation routes
import allocationRoutes from "./routes/allocation.routes.js";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import authRoutes from "./routes/auth.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import projectRouter from "./routes/project.routes.js";
import analyticsRoutes from "./routes/analytics/analytics.routes.js";
import historyRoutes from "./routes/project/history.routes.js";
import adminRoutes from "./routes/admin/admin.routes.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { message: "Too many requests, please try again later." },
});
app.use("/api", apiLimiter);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/projects", projectRouter);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running!",
  });
});

app.use("/api/analytics", analyticsRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/admin", adminRoutes);

app.use((error, req, res, next) => {
    const isProjectEndpoint = req.path === "/api/projects"
        || req.path.startsWith("/api/projects/");

    if (!isProjectEndpoint || res.headersSent) {
        return next(error);
    }

    const isInvalidJson = error.type === "entity.parse.failed";
    const isBodyTooLarge = error.type === "entity.too.large";

    const statusCode = isInvalidJson ? 400 : isBodyTooLarge ? 413 : 500;

    const code = isInvalidJson
        ? "INVALID_JSON"
        : isBodyTooLarge
            ? "REQUEST_BODY_TOO_LARGE"
            : "INTERNAL_SERVER_ERROR";

    const message = isInvalidJson
        ? "The request body contains invalid JSON."
        : isBodyTooLarge
            ? "The request body is too large."
            : "An unexpected error occurred.";

    if (statusCode === 500) {
        console.error("Project request failed:", error);
    }

    return res.status(statusCode).json({
        success: false,
        code,
        message
    });
});


//allocation routes
app.use("/api/allocations", allocationRoutes);

export default app;
