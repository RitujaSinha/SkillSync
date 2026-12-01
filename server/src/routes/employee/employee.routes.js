import express from "express";
import {
  getEmployees,
  getEmployeeById,
  updateEmployee,
  upsertEmployeeSkill,
  removeEmployeeSkill,
} from "../../controllers/employee.controller.js";
import { verifyJWT } from "../../middleware/auth.middleware.js";

const router = express.Router();

// Every employee route requires the user to be logged in (valid JWT)
router.use(verifyJWT);

// GET /api/employees -> Search, filter & paginate employees
router.get("/", getEmployees);

// GET /api/employees/:id -> Get single employee full profile
router.get("/:id", getEmployeeById);

// PATCH /api/employees/:id -> Update profile details or availability status
router.patch("/:id", updateEmployee);

// POST /api/employees/:id/skills -> Add or update a skill on an employee
router.post("/:id/skills", upsertEmployeeSkill);

// DELETE /api/employees/:id/skills/:skillId -> Remove a skill from an employee
router.delete("/:id/skills/:skillId", removeEmployeeSkill);

export default router;
