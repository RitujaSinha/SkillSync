import "dotenv/config";
import { createServer } from "node:http";

import app from "./src/app.js";
import pool from "./src/config/db.js";
import redisClient from "./src/config/redis.js";
import { initializeSocket } from "./src/config/socket.js";

const PORT = process.env.PORT || 5000;
const REDIS_ENABLED = process.env.REDIS_ENABLED !== "false";

const httpServer = createServer(app);

const InitializeConnections = async () => {
    await pool.query("SELECT 1");
    console.log("PostgreSQL connected!");

    if (REDIS_ENABLED) {
        await redisClient.connect();
        console.log("Redis connected!");
    } else {
        console.warn("Redis disabled by configuration.");
    }
};

InitializeConnections()
    .then(() => {
        initializeSocket(httpServer);

        httpServer.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch(async (error) => {
        console.error("Server initialization failed:", error);

        if (redisClient.isOpen) {
            await redisClient.quit();
        }

        await pool.end();
        process.exit(1);
    });