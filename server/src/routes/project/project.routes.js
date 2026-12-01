import express from "express";
import { createProject } from "../controllers/project.controller.js";

const projectRouter = express.Router();

function requireProjectCreateAuthentication(req, res, next) {
    const hasAuthenticatedUser = Boolean(req.user?.id);
    const localDevelopmentBypass = process.env.NODE_ENV === "development"
        && process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE === "true";

    if (hasAuthenticatedUser || localDevelopmentBypass) {
        return next();
    }

    return res.status(401).json({
        success: false,
        code: "UNAUTHENTICATED",
        message: "Authentication is required to create a project."
    });
}

projectRouter.post("/", requireProjectCreateAuthentication, createProject);

export default projectRouter;
