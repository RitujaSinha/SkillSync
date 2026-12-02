import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import prisma from "./prisma.js";

let io = null;

export const initializeSocket = (httpServer) => {
    io = new Server(httpServer, {
        cors: {
            origin:
                process.env.CLIENT_URL ||
                "http://localhost:5173",
            credentials: true
        }
    });

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(
                token,
                process.env.ACCESS_TOKEN_SECRET
            );

            if (!decoded.userId || !decoded.exp) {
                return next(new Error("Invalid access token"));
            }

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
                return next(new Error("Account unavailable"));
            }

            socket.user = {
                userId: user.id,
                role: user.role,
                expiresAt: decoded.exp * 1000
            };

            next();

        } catch {
            next(new Error("Invalid or expired access token"));
        }
    });

    io.on("connection", (socket) => {
        const userId = socket.user.userId;

        const remainingTime =
            socket.user.expiresAt - Date.now();

        if (remainingTime <= 0) {
            socket.disconnect(true);
            return;
        }

        // Join a private, authenticated user room
        socket.join(`user:${userId}`);

        console.log(`Socket connected: ${socket.id}`);

        // Prevent connections from outliving their access token
        const expiryTimer = setTimeout(() => {
            socket.emit("auth:expired");
            socket.disconnect(true);
        }, remainingTime);

        socket.on("disconnect", () => {
            clearTimeout(expiryTimer);

            console.log(`Socket disconnected: ${socket.id}`);
        });
    });

    console.log("Socket.IO initialized!");

    return io;
};

export const emitToUser = (userId, event, data) => {
    if (!io) {
        return false;
    }

    io.to(`user:${userId}`).emit(event, data);

    return true;
};