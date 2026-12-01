import {
    createProjectSchema,
    createProjectSkillSchema,
    projectIdParamsSchema,
    projectListQuerySchema,
    updateProjectSchema
} from "../validators/project.validator.js";
import {
    createProjectService,
    ProjectServiceError
} from "../services/project.service.js";

function sendError(res, statusCode, code, message, errors) {
    const response = { success: false, code, message };

    if (errors) {
        response.errors = errors;
    }

    return res.status(statusCode).json(response);
}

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

    if (error?.code === "P2003") {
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
