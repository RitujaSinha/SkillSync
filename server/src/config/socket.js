import { Server } from "socket.io";
import prisma from "./prisma.js";

import {
    verifyAccessToken
} from "../utils/auth/token.utils.js";

let io = null;

const allowedOrigin = new URL(
    process.env.CLIENT_URL || "http://localhost:5173"
).origin;

// Extract a named cookie from the handshake.
const getCookie = (cookieHeader, cookieName) => {
    if (!cookieHeader) {
        return null;
    }

    for (const cookie of cookieHeader.split(";")) {
        const separator = cookie.indexOf("=");

        if (separator === -1) {
            continue;
        }

        const name = cookie.slice(0, separator).trim();

        if (name === cookieName) {
            return decodeURIComponent(
                cookie.slice(separator + 1).trim()
            );
        }
    }

    return null;
};

export const initializeSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin: allowedOrigin,
            credentials: true
        },

        // Validate the initial connection origin,
        // including WebSocket connections.
        allowRequest: (req, callback) => {
            const origin = req.headers.origin;

            callback(null, origin === allowedOrigin);
        }
    });

    // Authenticate the socket connection.
    io.use(async (socket, next) => {
        try {
            const token = getCookie(
                socket.request.headers.cookie,
                "accessToken"
            );

            if (!token) {
                return next(
                    new Error("Authentication required")
                );
            }

            const decoded = verifyAccessToken(token);

            const user = await prisma.user.findUnique({
                where: {
                    id: decoded.userId
                },
                select: {
                    id: true,
                    role: true,
                    isActive: true
                }
            });

            if (!user || !user.isActive) {
                return next(
                    new Error("Account unavailable")
                );
            }

            socket.user = {
                userId: user.id,
                role: user.role,
                expiresAt: decoded.exp * 1000
            };

            next();

        } catch {
            next(
                new Error("Invalid or expired session")
            );
        }
    });

    // Handle authenticated connections.
    io.on("connection", (socket) => {
        const userId = socket.user.userId;

        const remainingTime =
            socket.user.expiresAt - Date.now();

        if (remainingTime <= 0) {
            socket.disconnect(true);
            return;
        }

        // Private notification room.
        socket.join(`user:${userId}`);

        console.log(
            `Socket connected: ${socket.id}`
        );

        // Disconnect when the access token expires.
        const expiryTimer = setTimeout(() => {
            socket.emit("auth:expired");
            socket.disconnect(true);
        }, remainingTime);

        socket.on("disconnect", () => {
            clearTimeout(expiryTimer);

            console.log(
                `Socket disconnected: ${socket.id}`
            );
        });
    });

    console.log("Socket.IO initialized!");

    return io;
};

// Send an event to a specific authenticated user.
export const emitToUser = (userId, event, data) => {
    if (!io) {
        return false;
    }

    io.to(`user:${userId}`).emit(event, data);

    return true;
};

// Disconnect all sockets belonging to a user.
export const disconnectUserSockets = (userId) => {
    if (!io) {
        return;
    }

    io.in(`user:${userId}`).disconnectSockets(true);
};