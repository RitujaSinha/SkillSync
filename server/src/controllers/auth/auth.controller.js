import argon2 from "argon2";
import jwt from "jsonwebtoken";
import prisma from "../../config/prisma.js";

const generateTokens = (user, employeeId) => {
  const payload = {
    userId: user.id,
    employeeId: employeeId || null,
    role: user.role,
  };

  const accessToken = jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: "15m",
  });

  const refreshToken = jwt.sign(
    { userId: user.id },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: "7d" },
  );

  return { accessToken, refreshToken };
};

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// 1. REGISTER (Creates User + Employee for ALL roles including ADMIN)
export const register = async (req, res) => {
  try {
    const { email, password, fullName, designation, department, role } =
      req.body;

    if (!email || !password || !fullName || !designation || !department) {
      return res.status(400).json({
        message:
          "email, password, fullName, designation, and department are required",
      });
    }

    const userRole = role ? role.toUpperCase() : "EMPLOYEE";
    if (!ALLOWED_ROLES.includes(userRole)) {
      return res.status(400).json({ message: "Invalid role specified" });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const passwordHash = await argon2.hash(password);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: userRole,
        },
      });

      // Create Employee profile for EVERY role (ADMIN, MANAGER, EMPLOYEE)
      const employee = await tx.employee.create({
        data: {
          userId: user.id,
          fullName,
          designation,
          department,
        },
      });

      return { user, employee };
    });

    const { accessToken, refreshToken } = generateTokens(
      result.user,
      result.employee.id,
    );

    await prisma.user.update({
      where: { id: result.user.id },
      data: { refreshToken: await argon2.hash(refreshToken) },
    });

    res.cookie("refreshToken", refreshToken, cookieOptions);

    return res.status(201).json({
      message: "Registration successful",
      accessToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        employee: result.employee,
      },
    });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// 2. LOGIN
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { employee: true },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isValidPassword = await argon2.verify(user.passwordHash, password);
    if (!isValidPassword) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const { accessToken, refreshToken } = generateTokens(
      user,
      user.employee?.id,
    );

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: await argon2.hash(refreshToken) },
    });

    res.cookie("refreshToken", refreshToken, cookieOptions);

    return res.status(200).json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        employee: user.employee,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// 3. REFRESH ACCESS TOKEN
export const refresh = async (req, res) => {
  try {
    const incomingToken = req.cookies?.refreshToken;
    if (!incomingToken) {
      return res.status(401).json({ message: "No refresh token cookie found" });
    }

    const decoded = jwt.verify(incomingToken, process.env.REFRESH_TOKEN_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { employee: true },
    });

    if (!user || !user.refreshToken) {
      return res.status(403).json({ message: "Access denied" });
    }

    const isTokenValid = await argon2.verify(user.refreshToken, incomingToken);
    if (!isTokenValid) {
      return res.status(403).json({ message: "Invalid refresh token" });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(
      user,
      user.employee?.id,
    );

    await prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: await argon2.hash(newRefreshToken) },
    });

    res.cookie("refreshToken", newRefreshToken, cookieOptions);
    return res.status(200).json({ accessToken });
  } catch (error) {
    return res
      .status(403)
      .json({ message: "Expired or invalid refresh token" });
  }
};

// 4. LOGOUT
export const logout = async (req, res) => {
  try {
    const incomingToken = req.cookies?.refreshToken;
    if (incomingToken) {
      const decoded = jwt.decode(incomingToken);
      if (decoded?.userId) {
        await prisma.user.update({
          where: { id: decoded.userId },
          data: { refreshToken: null },
        });
      }
    }

    res.clearCookie("refreshToken", cookieOptions);
    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    return res.status(500).json({ message: "Logout failed" });
  }
};
