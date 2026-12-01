export class ProjectServiceError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.name = "ProjectServiceError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

export function createProjectService(prisma) {
    return {
        async createProject(projectInput) {
            const manager = await prisma.employee.findUnique({
                where: { id: projectInput.managerId },
                select: {
                    id: true,
                    user: {
                        select: {
                            role: true,
                            isActive: true
                        }
                    }
                }
            });

            if (!manager) {
                throw new ProjectServiceError(
                    "The specified manager was not found.",
                    404,
                    "MANAGER_NOT_FOUND"
                );
            }

            if (!manager.user?.isActive || manager.user.role !== "MANAGER") {
                throw new ProjectServiceError(
                    "The specified employee is not an active manager.",
                    422,
                    "INVALID_MANAGER"
                );
            }

            return prisma.project.create({
                data: {
                    title: projectInput.title,
                    description: projectInput.description,
                    priority: projectInput.priority,
                    startDate: projectInput.startDate,
                    deadline: projectInput.deadline,
                    managerId: projectInput.managerId,
                    status: "PLANNING",
                    progress: 0
                },
                select: {
                    id: true,
                    title: true,
                    description: true,
                    status: true,
                    priority: true,
                    startDate: true,
                    deadline: true,
                    progress: true,
                    managerId: true,
                    createdAt: true,
                    updatedAt: true
                }
            });
        }
    };
}
