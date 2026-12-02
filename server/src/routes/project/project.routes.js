import express from "express";
import {
    createProject,
    addProjectSkill,
    deleteProject,
    getProjectById,
    getProjectDeadlineInfo,
    listProjectSkills,
    listProjects,
    removeProjectSkill,
    updateProject,
    updateProjectDeadline,
    updateProjectPriority,
    updateProjectSkill
} from "../../controllers/project/project.controller.js";

const projectRouter = express.Router();

const projectRoles = new Set(["ADMIN", "MANAGER", "EMPLOYEE"]);

/**
 * Reads only the shared access-token identity shape; this does not verify JWT signatures.
 * userId identifies the User account, while employeeId identifies the Employee row used
 * by Project.managerId. employeeId is nullable in the shared token contract.
 */
function getProjectIdentity(user) {
    const hasValidEmployeeId = user?.employeeId === null
        || (typeof user?.employeeId === "string" && user.employeeId.trim().length > 0);

    if (
        typeof user?.userId !== "string"
        || user.userId.trim().length === 0
        || !hasValidEmployeeId
        || !projectRoles.has(user.role)
    ) {
        return null;
    }

    return {
        userId: user.userId,
        employeeId: user.employeeId,
        role: user.role
    };
}

function sendProjectUnauthenticated(res, message) {
    return res.status(401).json({
        success: false,
        code: "UNAUTHENTICATED",
        message
    });
}

/**
 * Authentication proves identity only; no creator role or manager-assignment policy is confirmed.
 * Preserve the existing unauthenticated bypass only for project creation in explicitly enabled development.
 */
function requireProjectCreateAuthorization(req, res, next) {
    const identity = getProjectIdentity(req.user);

    if (!identity) {
        const developmentBypass = (req.user === undefined || req.user === null)
            && process.env.NODE_ENV === "development"
            && process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE === "true";

        if (developmentBypass) {
            return next();
        }

        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to create a project."
        );
    }

    return res.status(503).json({
        success: false,
        code: "PROJECT_CREATE_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project creation is unavailable until creator permissions and manager assignment rules are configured."
    });
}

/** Denies SkillSync project reads until list, count, and individual-project visibility are configured. */
function requireProjectReadAuthorization(req, res) {
    if (!getProjectIdentity(req.user)) {
        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to view projects."
        );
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
    if (!getProjectIdentity(req.user)) {
        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to update a project."
        );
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
    if (!getProjectIdentity(req.user)) {
        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to delete a project."
        );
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
    if (!getProjectIdentity(req.user)) {
        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to modify project skill requirements."
        );
    }

    return res.status(503).json({
        success: false,
        code: "PROJECT_SKILL_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project skill requirements are unavailable until project-specific authorization is configured."
    });
}

/** Uses a separate fail-closed policy so SkillSync read access does not imply write access. */
function requireProjectSkillReadAuthorization(req, res) {
    if (!getProjectIdentity(req.user)) {
        return sendProjectUnauthenticated(
            res,
            "A valid authenticated identity is required to view project skill requirements."
        );
    }

    return res.status(503).json({
        success: false,
        code: "PROJECT_SKILL_READ_AUTHORIZATION_NOT_CONFIGURED",
        message: "Project skill requirements are unavailable until project-specific read authorization is configured."
    });
}

// The local-only bypass remains limited to unauthenticated project creation; other routes never use it.
projectRouter.post("/", requireProjectCreateAuthorization, createProject);
// SkillSync requirement reads use their own guard and stay unavailable until read authorization is configured.
projectRouter.get("/:id/skills", requireProjectSkillReadAuthorization, listProjectSkills);
// Adding a SkillSync requirement is a write and therefore uses the project-skill write guard.
projectRouter.post("/:id/skills", requireProjectSkillWriteAuthorization, addProjectSkill);
// SkillSync updates stay fail-closed until project-scoped write policy exists; read permission is insufficient.
projectRouter.patch("/:id/skills/:skillId", requireProjectSkillWriteAuthorization, updateProjectSkill);
// Reuse the skill-write guard so requirement removal receives the same fail-closed authorization checks.
projectRouter.delete("/:id/skills/:skillId", requireProjectSkillWriteAuthorization, removeProjectSkill);
// SkillSync project list and detail share visibility policy and must be scoped consistently.
projectRouter.get("/", requireProjectReadAuthorization, listProjects);
projectRouter.get("/:id", requireProjectReadAuthorization, getProjectById);
// SkillSync project-wide updates and deletion retain distinct authorization policies.
// Deadline reads use project visibility; updates use project-update permission, with both guards fail-closed.
projectRouter.get("/:id/deadline", requireProjectReadAuthorization, getProjectDeadlineInfo);
projectRouter.patch("/:id/deadline", requireProjectUpdateAuthorization, updateProjectDeadline);
// Priority writes reuse project-update authorization and remain unavailable until policy is configured.
projectRouter.patch("/:id/priority", requireProjectUpdateAuthorization, updateProjectPriority);
projectRouter.patch("/:id", requireProjectUpdateAuthorization, updateProject);
projectRouter.delete("/:id", requireProjectDeleteAuthorization, deleteProject);

export default projectRouter;
