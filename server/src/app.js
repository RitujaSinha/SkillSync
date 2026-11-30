import express from "express";
import cors from "cors";
import helmet from "helmet";

//allocation routes
import allocationRoutes from "./routes/allocation.routes.js";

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


//allocation routes
app.use("/api/allocations", allocationRoutes);

export default app;