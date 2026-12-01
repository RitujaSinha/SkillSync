import express from "express";
import {
    createProject,
    addProjectSkill,
    deleteProject,
    getProjectById,
    listProjectSkills,
    listProjects,
    updateProject,
    updateProjectSkill
} from "../../controllers/project/project.controller.js";

const projectRouter = express.Router();

/** Protects SkillSync project creation; the optional local-development bypass is intentionally scoped here. */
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

/** Denies SkillSync project reads until list, count, and individual-project visibility are configured. */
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

/** Keeps SkillSync project updates blocked until project-specific write permission is available. */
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

/** Keeps SkillSync deletion blocked until authorization can be coordinated with the delete transaction. */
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

/** Requires project-skill write authorization; authentication alone does not grant SkillSync write access. */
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

/** Uses a separate fail-closed policy so SkillSync read access does not imply write access. */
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

// Only SkillSync project creation accepts the explicit development bypass; all other routes remain protected.
projectRouter.post("/", requireProjectCreateAuthentication, createProject);
// SkillSync requirement reads use their own guard and stay unavailable until read authorization is configured.
projectRouter.get("/:id/skills", requireProjectSkillReadAuthorization, listProjectSkills);
// Adding a SkillSync requirement is a write and therefore uses the project-skill write guard.
projectRouter.post("/:id/skills", requireProjectSkillWriteAuthorization, addProjectSkill);
// SkillSync updates stay fail-closed until project-scoped write policy exists; read permission is insufficient.
projectRouter.patch("/:id/skills/:skillId", requireProjectSkillWriteAuthorization, updateProjectSkill);
// SkillSync project list and detail share visibility policy and must be scoped consistently.
projectRouter.get("/", requireProjectReadAuthorization, listProjects);
projectRouter.get("/:id", requireProjectReadAuthorization, getProjectById);
// SkillSync project-wide updates and deletion retain distinct authorization policies.
projectRouter.patch("/:id", requireProjectUpdateAuthorization, updateProject);
projectRouter.delete("/:id", requireProjectDeleteAuthorization, deleteProject);

export default projectRouter;
