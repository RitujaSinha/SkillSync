import "dotenv/config";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const accessSecret = process.env.ACCESS_TOKEN_SECRET;
const refreshSecret = process.env.REFRESH_TOKEN_SECRET;

if (!accessSecret || !refreshSecret) {
    throw new Error("JWT secrets are not configured");
}

if (accessSecret === refreshSecret) {
    throw new Error("JWT secrets must be different");
}

const commonCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax"
};

export const accessCookieOptions = {
    ...commonCookieOptions,
    path: "/",
    maxAge: 15 * 60 * 1000
};

export const refreshCookieOptions = {
    ...commonCookieOptions,
    path: "/api/auth",
    maxAge: 7 * 24 * 60 * 60 * 1000
};

export const generateTokens = (user, employeeId) => {
    const accessToken = jwt.sign(
        {
            userId: user.id,
            employeeId: employeeId || null,
            role: user.role,
            type: "access"
        },
        accessSecret,
        {
            algorithm: "HS256",
            expiresIn: "15m",
            jwtid: randomUUID()
        }
    );

    const refreshToken = jwt.sign(
        {
            userId: user.id,
            type: "refresh"
        },
        refreshSecret,
        {
            algorithm: "HS256",
            expiresIn: "7d",
            jwtid: randomUUID()
        }
    );

    return { accessToken, refreshToken };
};

export const verifyAccessToken = (token) => {
    const decoded = jwt.verify(token, accessSecret, {
        algorithms: ["HS256"]
    });

    if (
        decoded.type !== "access" ||
        typeof decoded.userId !== "string" ||
        !decoded.exp
    ) {
        throw new Error("Invalid access token");
    }

    return decoded;
};

export const verifyRefreshToken = (token) => {
    const decoded = jwt.verify(token, refreshSecret, {
        algorithms: ["HS256"]
    });

    if (
        decoded.type !== "refresh" ||
        typeof decoded.userId !== "string"
    ) {
        throw new Error("Invalid refresh token");
    }

    return decoded;
};

export const setAuthCookies = (res, tokens) => {
    res.cookie(
        "accessToken",
        tokens.accessToken,
        accessCookieOptions
    );

    res.cookie(
        "refreshToken",
        tokens.refreshToken,
        refreshCookieOptions
    );
};

export const clearAuthCookies = (res) => {
    res.clearCookie("accessToken", {
        ...commonCookieOptions,
        path: "/"
    });

    res.clearCookie("refreshToken", {
        ...commonCookieOptions,
        path: "/api/auth"
    });

    // Remove the legacy refresh cookie.
    res.clearCookie("refreshToken", {
        ...commonCookieOptions,
        path: "/"
    });
};