import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import prisma from "./config/prisma.js";

// Authentication and employee routes
import authRoutes from "./routes/auth/auth.routes.js";
import employeeRoutes from "./routes/employee/employee.routes.js";

// Project routes
import projectRouter from "./routes/project/project.routes.js";

// Dashboard and notification routes
import analyticsRoutes from "./routes/analytics/analytics.routes.js";
import historyRoutes from "./routes/project/history.routes.js";
import adminRoutes from "./routes/admin/admin.routes.js";
import managerRoutes from "./routes/manager/manager.routes.js";
import notificationRoutes from "./routes/notification/notification.routes.js";
import {
    csrfProtection
} from "./middleware/csrf.middleware.js";

const app = express();

// Shared Prisma instance
app.locals.prisma = prisma;

// Security middleware
app.use(helmet());

app.use(
    cors({
        origin:
            process.env.CLIENT_URL ||
            "http://localhost:5173",
        credentials: true,
    })
);

// API rate limiting
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        message: "Too many requests, please try again later.",
    },
});

app.use("/api", apiLimiter);

// Request parsing middleware
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// Authentication and employee APIs
app.use("/api", csrfProtection);
app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);

// Project APIs
app.use("/api/projects", projectRouter);

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is running!",
    });
});

// Dashboard and notification APIs
app.use("/api/analytics", analyticsRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/manager", managerRoutes);
app.use("/api/notifications", notificationRoutes);

// Project error-handling middleware
app.use((error, req, res, next) => {
    const isProjectEndpoint =
        req.path === "/api/projects" ||
        req.path.startsWith("/api/projects/");

    if (!isProjectEndpoint || res.headersSent) {
        return next(error);
    }

    const isInvalidJson =
        error.type === "entity.parse.failed";

    const isBodyTooLarge =
        error.type === "entity.too.large";

    const statusCode = isInvalidJson
        ? 400
        : isBodyTooLarge
          ? 413
          : 500;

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
        message,
    });
});

export default app;