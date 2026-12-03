import express from "express";
import {
  getEmployees,
  getEmployeeById,
  updateEmployee,
  upsertEmployeeSkill,
  removeEmployeeSkill,
} from "../../controllers/employee.controller.js";
import {
  authorizeRoles,
  verifyJWT
} from "../../middleware/auth.middleware.js";

const router = express.Router();

// Every employee route requires the user to be logged in (valid JWT)
router.use(verifyJWT);

const authorizeEmployeeProfile = (req, res, next) => {
  if (
    req.user.role === "ADMIN" ||
    req.user.role === "MANAGER" ||
    req.user.employeeId === req.params.id
  ) {
    return next();
  }

  return res.status(403).json({
    message: "You can only view your own employee profile"
  });
};

// GET /api/employees -> Search, filter & paginate employees
router.get("/", authorizeRoles("ADMIN", "MANAGER"), getEmployees);

// GET /api/employees/:id -> Get single employee full profile
router.get("/:id", authorizeEmployeeProfile, getEmployeeById);

// PATCH /api/employees/:id -> Update profile details or availability status
router.patch("/:id", authorizeEmployeeProfile, updateEmployee);

// POST /api/employees/:id/skills -> Add or update a skill on an employee
router.post("/:id/skills", authorizeEmployeeProfile, upsertEmployeeSkill);

// DELETE /api/employees/:id/skills/:skillId -> Remove a skill from an employee
router.delete("/:id/skills/:skillId", authorizeEmployeeProfile, removeEmployeeSkill);

export default router;
