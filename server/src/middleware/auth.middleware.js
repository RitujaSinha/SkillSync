import argon2 from "argon2";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";

// 1. Verify the user is logged in with a valid Access Token
export const verifyJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized: No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    req.user = decoded; // { userId, employeeId, role }
    next();
  } catch (error) {
    return res
      .status(401)
      .json({ message: "Unauthorized: Token expired or invalid" });
  }
};

// 2. Role-Based Access Control (RBAC)
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Forbidden: Role '${req.user?.role}' does not have permission`,
      });
    }
    next();
  };
};
