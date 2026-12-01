import express from "express";
import {
    createProject,
    addProjectSkill,
    deleteProject,
    getProjectById,
    listProjectSkills,
    listProjects,
    updateProject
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

function requireProjectUpdateAuthorization(req, res) {
    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHENTICATED",
            message: "Authentication is required to update a project."
        });
    }

    // Future policy must authorize this project and enforce the write atomically to avoid a check-then-update race.
    return res.status(503).json({
        success: false,
        code: "PROJECT_UPDATE_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project updates are unavailable until project update authorization is configured."
    });
}

function requireProjectDeleteAuthorization(req, res) {
    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHENTICATED",
            message: "Authentication is required to delete a project."
        });
    }

    // Future policy must authorize this project and coordinate that check with the delete transaction.
    return res.status(503).json({
        success: false,
        code: "PROJECT_DELETE_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project deletion is unavailable until project deletion authorization is configured."
    });
}

function requireProjectSkillWriteAuthorization(req, res) {
    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHENTICATED",
            message: "Authentication is required to modify project skill requirements."
        });
    }

    return res.status(503).json({
        success: false,
        code: "PROJECT_SKILL_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project skill requirements are unavailable until project-specific authorization is configured."
    });
}

function requireProjectSkillReadAuthorization(req, res) {
    if (!req.user?.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHENTICATED",
            message: "Authentication is required to view project skill requirements."
        });
    }

    return res.status(503).json({
        success: false,
        code: "PROJECT_SKILL_READ_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project skill requirements are unavailable until project-specific read authorization is configured."
    });
}

projectRouter.post("/", requireProjectCreateAuthentication, createProject);
projectRouter.get("/:id/skills", requireProjectSkillReadAuthorization, listProjectSkills);
projectRouter.post("/:id/skills", requireProjectSkillWriteAuthorization, addProjectSkill);
projectRouter.get("/", requireProjectReadAuthorization, listProjects);
projectRouter.get("/:id", requireProjectReadAuthorization, getProjectById);
projectRouter.patch("/:id", requireProjectUpdateAuthorization, updateProject);
projectRouter.delete("/:id", requireProjectDeleteAuthorization, deleteProject);

export default projectRouter;
