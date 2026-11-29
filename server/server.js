import "dotenv/config";

import app from "./src/app.js";
import pool from "./src/config/db.js";
import redisClient from "./src/config/redis.js";

const PORT = process.env.PORT || 5000;


const InitializeConnections = async () => {
    await Promise.all([
        pool.query("SELECT 1"),
        redisClient.connect()
    ]);

    console.log("PostgreSQL connected!");
    console.log("Redis connected!");
};

InitializeConnections()
    .then(() => {
        app.listen(PORT, () => {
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