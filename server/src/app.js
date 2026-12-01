import express from "express";
import cors from "cors";
import helmet from "helmet";

import analyticsRoutes from "./routes/analytics/analytics.routes.js";
import historyRoutes from "./routes/project/history.routes.js";
import adminRoutes from "./routes/admin/admin.routes.js";

const app = express();

app.use(helmet());

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
}));

app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is running!"
    });
});

app.use("/api/analytics", analyticsRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/admin", adminRoutes);

export default app;