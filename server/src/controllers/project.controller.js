import { createProjectSchema } from "../validators/project.validator.js";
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

function getProjectService(prisma) {
    if (
        !prisma
        || typeof prisma.employee?.findUnique !== "function"
        || typeof prisma.project?.create !== "function"
    ) {
        return null;
    }

    return createProjectService(prisma);
}

export async function createProject(req, res) {
    const validation = createProjectSchema.safeParse(req.body);

    if (!validation.success) {
        return sendError(
            res,
            400,
            "VALIDATION_ERROR",
            "The project details are invalid.",
            validation.error.issues.map((issue) => ({
                field: issue.path.length > 0 ? issue.path.join(".") : "_request",
                message: issue.message
            }))
        );
    }

    const service = getProjectService(req.app.locals.prisma);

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
        if (error instanceof ProjectServiceError) {
            return sendError(
                res,
                error.statusCode,
                error.code,
                error.message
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

        if (["P1001", "P1002", "P1008", "P2024"].includes(error?.code)) {
            return sendError(
                res,
                503,
                "DATABASE_UNAVAILABLE",
                "Project creation is temporarily unavailable."
            );
        }

        console.error("Project creation failed:", error);
        return sendError(
            res,
            500,
            "INTERNAL_SERVER_ERROR",
            "An unexpected error occurred."
        );
    }
}
