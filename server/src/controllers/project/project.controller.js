import {
    createProjectSchema,
    createProjectSkillSchema,
    projectIdParamsSchema,
    projectListQuerySchema,
    projectSkillParamsSchema,
    updateProjectSchema,
    updateProjectPrioritySchema,
    updateProjectDeadlineSchema,
    updateProjectSkillSchema
} from "../../validators/project/project.validator.js";
import {
    createProjectService,
    ProjectServiceError
} from "../../services/project/project.service.js";

/** Formats consistent SkillSync API errors without exposing internal error details. */
function sendError(res, statusCode, code, message, errors) {
    const response = { success: false, code, message };

    if (errors) {
        response.errors = errors;
    }

    return res.status(statusCode).json(response);
}

/** Creates the SkillSync service only when this operation's injected Prisma methods are available. */
function getProjectService(prisma, requiredMethods) {
    if (!prisma) {
        return null;
    }

    const hasRequiredMethods = requiredMethods.every(([model, method]) => (
        typeof prisma[model]?.[method] === "function"
    ));

    if (!hasRequiredMethods) {
        return null;
    }

    return createProjectService(prisma);
}

/** Converts Zod issues into SkillSync's stable field/message validation response. */
function sendValidationError(
    res,
    error,
    message = "The request details are invalid."
) {
    return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        message,
        error.issues.map((issue) => ({
            field: issue.path.length > 0 ? issue.path.join(".") : "_request",
            message: issue.message
        }))
    );
}

/** Maps known SkillSync service and Prisma failures; unexpected errors receive a safe 500 response. */
function sendProjectFailure(res, error, operation) {
    if (error instanceof ProjectServiceError) {
        return sendError(
            res,
            error.statusCode,
            error.code,
            error.message
        );
    }

    if (error?.code === "P2002" && operation === "skillAddition") {
        return sendError(
            res,
            409,
            "PROJECT_SKILL_ALREADY_EXISTS",
            "This skill is already required by the project."
        );
    }

    if (error?.code === "P2003" && operation === "skillAddition") {
        return sendError(
            res,
            409,
            "PROJECT_SKILL_REFERENCE_CONFLICT",
            "The project or skill reference changed before the requirement could be saved."  
        );
    }

    if (error?.code === "P2003" && operation === "deletion") {
        return sendError(
            res,
            409,
            "PROJECT_HAS_DEPENDENCIES",
            "The project cannot be deleted while dependent records exist."
        );
    }

    if (error?.code === "P2003" && operation === "creation") {
        return sendError(
            res,
            409,
            "MANAGER_REFERENCE_CONFLICT",
            "The manager could not be assigned to this project."
        );
    }

    if (error?.code === "P2034" && operation === "deletion") {
        return sendError(
            res,
            409,
            "PROJECT_DELETE_CONFLICT",
            "The project changed during deletion. Retry the request."
        );
    }

    if (["P1001", "P1002", "P1008", "P2024"].includes(error?.code)) {
        return sendError(
            res,
            503,
            "DATABASE_UNAVAILABLE",
            operation === "creation"
                ? "Project creation is temporarily unavailable."
                : "Project data is temporarily unavailable."
        );
    }

    console.error(
        operation === "creation"
            ? "Project creation failed:"
            : "Project request failed:",
        error
    );
    return sendError(
        res,
        500,
        "INTERNAL_SERVER_ERROR",
        "An unexpected error occurred."
    );
}

/** Validates the request and delegates SkillSync project creation to the injected service. */
export async function createProject(req, res) {
    const validation = createProjectSchema.safeParse(req.body);

    if (!validation.success) {
        return sendValidationError(
            res,
            validation.error,
            "The project details are invalid."
        );
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["employee", "findUnique"],
        ["project", "create"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project creation is temporarily unavailable."
        );
    }

    try {
        const project = await service.createProject(validation.data);

        return res.status(201).json({
            success: true,
            message: "Project created successfully.",
            data: { project }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "creation");
    }
}

/** Validates pagination and returns SkillSync's project list and metadata. */
export async function listProjects(req, res) {
    const validation = projectListQuerySchema.safeParse(req.query);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findMany"],
        ["project", "count"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project data is temporarily unavailable."
        );
    }

    try {
        const result = await service.listProjects(validation.data);

        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        return sendProjectFailure(res, error, "retrieval");
    }
}

/** Validates the SkillSync project UUID and returns its safe detail representation. */
export async function getProjectById(req, res) {
    const validation = projectIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findUnique"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project data is temporarily unavailable."
        );
    }

    try {
        const project = await service.getProjectById(validation.data.id);

        return res.status(200).json({
            success: true,
            data: { project }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "retrieval");
    }
}

/** Validates and applies a partial title/description change to a SkillSync project. */
export async function updateProject(req, res) {
    const paramsValidation = projectIdParamsSchema.safeParse(req.params);

    if (!paramsValidation.success) {
        return sendValidationError(res, paramsValidation.error);
    }

    const bodyValidation = updateProjectSchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return sendValidationError(res, bodyValidation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "update"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project updates are temporarily unavailable."
        );
    }

    try {
        const project = await service.updateProject(
            paramsValidation.data.id,
            bodyValidation.data
        );

        return res.status(200).json({
            success: true,
            message: "Project updated successfully.",
            data: { project }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "update");
    }
}

/**
 * Validates SkillSync deadline input and uses stored project data to enforce its start-date constraint.
 * The existing project-update authorization remains fail-closed for this write.
 */
export async function updateProjectDeadline(req, res) {
    const paramsValidation = projectIdParamsSchema.safeParse(req.params);

    if (!paramsValidation.success) {
        return sendValidationError(res, paramsValidation.error);
    }

    const bodyValidation = updateProjectDeadlineSchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return sendValidationError(res, bodyValidation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findUnique"],
        ["project", "update"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project updates are temporarily unavailable."
        );
    }

    try {
        const project = await service.updateProjectDeadline(
            paramsValidation.data.id,
            bodyValidation.data.deadline
        );

        return res.status(200).json({
            success: true,
            message: "Project deadline updated successfully.",
            data: { project }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "deadlineUpdate");
    }
}

/** Returns current, derived SkillSync deadline information for a validated project UUID. */
export async function getProjectDeadlineInfo(req, res) {
    const validation = projectIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findUnique"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project data is temporarily unavailable."
        );
    }

    try {
        const deadlineInfo = await service.getProjectDeadlineInfo(validation.data.id);

        return res.status(200).json({
            success: true,
            data: { deadlineInfo }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "deadlineRetrieval");
    }
}

/**
 * Validates SkillSync's dedicated priority update and delegates through the injected project service.
 * The strict body schema prevents this endpoint from changing fields governed by other project operations.
 */
export async function updateProjectPriority(req, res) {
    const paramsValidation = projectIdParamsSchema.safeParse(req.params);

    if (!paramsValidation.success) {
        return sendValidationError(res, paramsValidation.error);
    }

    const bodyValidation = updateProjectPrioritySchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return sendValidationError(res, bodyValidation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "update"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project updates are temporarily unavailable."
        );
    }

    try {
        const project = await service.updateProjectPriority(
            paramsValidation.data.id,
            bodyValidation.data.priority
        );

        return res.status(200).json({
            success: true,
            message: "Project priority updated successfully.",
            data: { project }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "priorityUpdate");
    }
}

/** Checks SkillSync deletion dependencies and returns an empty 204 after permitted deletion. */
export async function deleteProject(req, res) {
    const validation = projectIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    const prisma = req.app.locals.prisma;
    const hasDeleteDependencies = typeof prisma?.$transaction === "function"
        && typeof prisma.project?.findUnique === "function"
        && typeof prisma.project?.delete === "function";

    if (!hasDeleteDependencies) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project deletion is temporarily unavailable."
        );
    }

    try {
        await createProjectService(prisma).deleteProject(validation.data.id);
        return res.status(204).end();
    } catch (error) {
        return sendProjectFailure(res, error, "deletion");
    }
}

/** Validates creation input and delegates SkillSync requirement creation to the injected service. */
export async function addProjectSkill(req, res) {
    const paramsValidation = projectIdParamsSchema.safeParse(req.params);

    if (!paramsValidation.success) {
        return sendValidationError(res, paramsValidation.error);
    }

    const bodyValidation = createProjectSkillSchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return sendValidationError(res, bodyValidation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findUnique"],
        ["skill", "findUnique"],
        ["projectSkill", "create"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project skill requirements are temporarily unavailable."
        );
    }

    try {
        const requirement = await service.addProjectSkill(
            paramsValidation.data.id,
            bodyValidation.data
        );

        return res.status(201).json({
            success: true,
            message: "Project skill requirement added successfully.",
            data: { requirement }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "skillAddition");
    }
}

/** Validates the project UUID and returns only that SkillSync project's requirements. */
export async function listProjectSkills(req, res) {
    const validation = projectIdParamsSchema.safeParse(req.params);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["project", "findUnique"],
        ["projectSkill", "findMany"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project skill requirements are temporarily unavailable."
        );
    }

    try {
        const requirements = await service.listProjectSkills(validation.data.id);

        return res.status(200).json({
            success: true,
            data: { requirements }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "skillRetrieval");
    }
}

/**
 * Validates SkillSync's compound URL key and partial body, then calls the injected Prisma service.
 * The write authorization guard runs at the route; this controller still checks its exact dependency.
 */
export async function updateProjectSkill(req, res) {
    const paramsValidation = projectSkillParamsSchema.safeParse(req.params);

    if (!paramsValidation.success) {
        return sendValidationError(res, paramsValidation.error);
    }

    const bodyValidation = updateProjectSkillSchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return sendValidationError(res, bodyValidation.error);
    }

    const service = getProjectService(req.app.locals.prisma, [
        ["projectSkill", "update"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project skill requirements are temporarily unavailable."
        );
    }

    try {
        // Await SkillSync's service here so errors reach the structured response handler.
        const requirement = await service.updateProjectSkill(
            paramsValidation.data.id,
            paramsValidation.data.skillId,
            bodyValidation.data
        );

        return res.status(200).json({
            success: true,
            message: "Project skill requirement updated successfully.",
            data: { requirement }
        });
    } catch (error) {
        return sendProjectFailure(res, error, "skillUpdate");
    }
}

/**
 * Removes one SkillSync project-skill junction row using the app-injected Prisma service.
 * The existing route guard remains fail-closed; a successful DELETE uses 204 with no body by HTTP semantics.
 */
export async function removeProjectSkill(req, res) {
    const validation = projectSkillParamsSchema.safeParse(req.params);

    if (!validation.success) {
        return sendValidationError(res, validation.error);
    }

    // Keep Prisma dependency injection consistent with the rest of SkillSync's project operations.
    const service = getProjectService(req.app.locals.prisma, [
        ["projectSkill", "delete"]
    ]);

    if (!service) {
        return sendError(
            res,
            503,
            "PRISMA_CLIENT_UNAVAILABLE",
            "Project skill requirements are temporarily unavailable."
        );
    }

    try {
        await service.removeProjectSkill(
            validation.data.id,
            validation.data.skillId
        );
        return res.status(204).end();
    } catch (error) {
        return sendProjectFailure(res, error, "skillRemoval");
    }
}
