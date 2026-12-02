import express from "express";
import {
  register,
  login,
  refresh,
  logout,
} from "../../controllers/auth/auth.controller.js";
import { verifyJWT } from "../../middleware/auth.middleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);

// Verify current authenticated user & role
router.get("/me", verifyJWT, (req, res) => {
  return res.status(200).json({ user: req.user });
});

export default router;
