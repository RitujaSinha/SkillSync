import argon2 from "argon2";
import prisma from "../../config/prisma.js";

import {
    generateTokens,
    verifyRefreshToken,
    setAuthCookies,
    clearAuthCookies
} from "../../utils/auth/token.utils.js";

const getPublicUser = (user, employee) => ({
    id: user.id,
    email: user.email,
    role: user.role,
    employee: employee || null
});

// 1. REGISTER
export const register = async (req, res) => {
    try {
        const {
            email,
            password,
            fullName,
            designation,
            department
        } = req.body;

        if (
            ![email, password, fullName, designation, department]
                .every(value =>
                    typeof value === "string" && value.trim()
                )
        ) {
            return res.status(400).json({
                message: "All registration fields are required"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await prisma.user.findUnique({
            where: {
                email: normalizedEmail
            }
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        const passwordHash = await argon2.hash(password);

        const result = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    email: normalizedEmail,
                    passwordHash,
                    role: "EMPLOYEE"
                }
            });

            const employee = await tx.employee.create({
                data: {
                    userId: user.id,
                    fullName: fullName.trim(),
                    designation: designation.trim(),
                    department: department.trim()
                }
            });

            return { user, employee };
        });

        return res.status(201).json({
            message: "Registration successful. Please sign in.",
            user: getPublicUser(
                result.user,
                result.employee
            )
        });

    } catch (error) {
        if (error.code === "P2002") {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        console.error("Register error:", error);

        return res.status(500).json({
            message: "Registration failed"
        });
    }
};

// 2. LOGIN
export const login = async (req, res) => {
    try {
        const { email, password, portal } = req.body;
        const supportedPortals = ["EMPLOYEE", "MANAGER", "ADMIN"];

        if (portal !== undefined && !supportedPortals.includes(portal)) {
            return res.status(400).json({
                message: "Selected sign-in portal is invalid"
            });
        }

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await prisma.user.findUnique({
            where: {
                email: email.trim().toLowerCase()
            },
            include: {
                employee: true
            }
        });

        if (!user || !user.isActive) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        const isValidPassword = await argon2.verify(
            user.passwordHash,
            password
        );

        if (!isValidPassword) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        if (portal && user.role !== portal) {
            return res.status(403).json({
                message: "This account cannot sign in through the selected portal"
            });
        }

        const tokens = generateTokens(
            user,
            user.employee?.id
        );

        const refreshTokenHash = await argon2.hash(
            tokens.refreshToken
        );

        const result = await prisma.user.updateMany({
            where: {
                id: user.id,
                isActive: true
            },
            data: {
                refreshToken: refreshTokenHash
            }
        });

        if (result.count !== 1) {
            return res.status(401).json({
                message: "Account unavailable"
            });
        }

        setAuthCookies(res, tokens);

        return res.status(200).json({
            message: "Login successful",
            user: getPublicUser(user, user.employee)
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Login failed"
        });
    }
};

// 3. REFRESH TOKENS
export const refresh = async (req, res) => {
    try {
        const incomingToken = req.cookies?.refreshToken;

        if (!incomingToken) {
            return res.status(401).json({
                message: "Refresh token missing"
            });
        }

        let decoded;

        try {
            decoded = verifyRefreshToken(incomingToken);
        } catch {
            clearAuthCookies(res);

            return res.status(401).json({
                message: "Refresh token expired or invalid"
            });
        }

        const user = await prisma.user.findUnique({
            where: {
                id: decoded.userId
            },
            include: {
                employee: true
            }
        });

        if (
            !user ||
            !user.isActive ||
            !user.refreshToken
        ) {
            clearAuthCookies(res);

            return res.status(401).json({
                message: "Session unavailable"
            });
        }

        const isTokenValid = await argon2.verify(
            user.refreshToken,
            incomingToken
        );

        if (!isTokenValid) {
            return res.status(401).json({
                message: "Invalid refresh token"
            });
        }

        const tokens = generateTokens(
            user,
            user.employee?.id
        );

        const newRefreshTokenHash = await argon2.hash(
            tokens.refreshToken
        );

        // Atomic refresh-token rotation
        const result = await prisma.user.updateMany({
            where: {
                id: user.id,
                isActive: true,
                refreshToken: user.refreshToken
            },
            data: {
                refreshToken: newRefreshTokenHash
            }
        });

        if (result.count !== 1) {
            return res.status(401).json({
                message: "Session changed. Please retry."
            });
        }

        setAuthCookies(res, tokens);

        return res.status(200).json({
            message: "Session refreshed",
            user: getPublicUser(user, user.employee)
        });

    } catch (error) {
        console.error("Refresh error:", error);

        return res.status(500).json({
            message: "Session refresh failed"
        });
    }
};

// 4. LOGOUT
export const logout = async (req, res) => {
    try {
        const incomingToken = req.cookies?.refreshToken;

        if (incomingToken) {
            let decoded = null;

            try {
                decoded = verifyRefreshToken(incomingToken);
            } catch {
                // Invalid or expired token.
            }

            if (decoded) {
                const user = await prisma.user.findUnique({
                    where: {
                        id: decoded.userId
                    },
                    select: {
                        id: true,
                        refreshToken: true
                    }
                });

                if (
                    user?.refreshToken &&
                    await argon2.verify(
                        user.refreshToken,
                        incomingToken
                    )
                ) {
                    await prisma.user.updateMany({
                        where: {
                            id: user.id,
                            refreshToken: user.refreshToken
                        },
                        data: {
                            refreshToken: null
                        }
                    });
                }
            }
        }

        clearAuthCookies(res);

        return res.status(200).json({
            message: "Logged out successfully"
        });

    } catch (error) {
        console.error("Logout error:", error);

        clearAuthCookies(res);

        return res.status(500).json({
            message: "Session revocation failed"
        });
    }
};