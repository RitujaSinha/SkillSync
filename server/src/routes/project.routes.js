import express from "express";
import {
    createProject,
    getProjectById,
    listProjects
} from "../controllers/project.controller.js";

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

function requireProjectReadAuthorization(req, res) {
    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHENTICATED",
            message: "Authentication is required to view projects."
        });
    }

    // Keep reads blocked until policy scopes findMany/count identically and authorizes individual projects.
    return res.status(503).json({
        success: false,
        code: "PROJECT_VISIBILITY_NOT_CONFIGURED",
        message: "Project retrieval is unavailable until project visibility authorization is configured."
    });
}

projectRouter.post("/", requireProjectCreateAuthentication, createProject);
projectRouter.get("/", requireProjectReadAuthorization, listProjects);
projectRouter.get("/:id", requireProjectReadAuthorization, getProjectById);

export default projectRouter;
