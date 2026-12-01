export class ProjectServiceError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.name = "ProjectServiceError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

const MAX_SUPPORTED_OFFSET = 2_147_483_647;

const projectReadSelection = {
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
    updatedAt: true,
    manager: {
        select: {
            id: true,
            fullName: true,
            designation: true
        }
    }
};

const projectSkillSelection = {
    id: true,
    projectId: true,
    skillId: true,
    minProficiency: true,
    requiredCount: true,
    skill: {
        select: {
            id: true,
            name: true,
            category: true
        }
    }
};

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
        },

        async listProjects({ page, limit }) {
            const skip = (page - 1) * limit;

            if (!Number.isSafeInteger(skip) || skip > MAX_SUPPORTED_OFFSET) {
                throw new ProjectServiceError(
                    "The requested page offset is not supported.",
                    400,
                    "INVALID_PAGINATION"
                );
            }

            // Separate queries may observe different snapshots while projects are changing.
            const [projects, total] = await Promise.all([
                prisma.project.findMany({
                    skip,
                    take: limit,
                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" }
                    ],
                    select: projectReadSelection
                }),
                prisma.project.count()
            ]);

            return {
                projects,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            };
        },

        async getProjectById(id) {
            const project = await prisma.project.findUnique({
                where: { id },
                select: projectReadSelection
            });

            if (!project) {
                throw new ProjectServiceError(
                    "The specified project was not found.",
                    404,
                    "PROJECT_NOT_FOUND"
                );
            }

            return project;
        },

        async updateProject(id, updateData) {
            const data = {};

            if (updateData.title !== undefined) {
                data.title = updateData.title;
            }

            if (updateData.description !== undefined) {
                data.description = updateData.description;
            }

            try {
                return await prisma.project.update({
                    where: { id },
                    data,
                    select: projectReadSelection
                });
            } catch (error) {
                if (error?.code === "P2025") {
                    throw new ProjectServiceError(
                        "The specified project was not found.",
                        404,
                        "PROJECT_NOT_FOUND"
                    );
                }

                throw error;
            }
        },

        async deleteProject(id) {
            try {
                return await prisma.$transaction(async (tx) => {
                    const project = await tx.project.findUnique({
                        where: { id },
                        select: {
                            id: true,
                            _count: {
                                select: {
                                    tasks: true,
                                    requiredSkills: true,
                                    allocations: true
                                }
                            }
                        }
                    });

                    if (!project) {
                        throw new ProjectServiceError(
                            "The specified project was not found.",
                            404,
                            "PROJECT_NOT_FOUND"
                        );
                    }

                    const { tasks, requiredSkills, allocations } = project._count;

                    if (tasks > 0 || requiredSkills > 0 || allocations > 0) {
                        throw new ProjectServiceError(
                            "The project cannot be deleted while dependent records exist.",
                            409,
                            "PROJECT_HAS_DEPENDENCIES"
                        );
                    }

                    // Writers to dependent modules must coordinate; Serializable conflicts require retry.
                    return tx.project.delete({ where: { id } });
                }, {
                    isolationLevel: "Serializable"
                });
            } catch (error) {
                if (error instanceof ProjectServiceError) {
                    throw error;
                }

                if (error?.code === "P2025") {
                    throw new ProjectServiceError(
                        "The specified project was not found.",
                        404,
                        "PROJECT_NOT_FOUND"
                    );
                }

                if (error?.code === "P2003") {
                    throw new ProjectServiceError(
                        "The project cannot be deleted while dependent records exist.",
                        409,
                        "PROJECT_HAS_DEPENDENCIES"
                    );
                }

                if (error?.code === "P2034") {
                    throw new ProjectServiceError(
                        "The project changed during deletion. Retry the request.",
                        409,
                        "PROJECT_DELETE_CONFLICT"
                    );
                }

                throw error;
            }
        },

        // Foreign keys and the composite unique constraint protect races with project or skill deletion.
        async addProjectSkill(projectId, requirementData) {
            const project = await prisma.project.findUnique({
                where: { id: projectId },
                select: { id: true }
            });

            if (!project) {
                throw new ProjectServiceError(
                    "The specified project was not found.",
                    404,
                    "PROJECT_NOT_FOUND"
                );
            }

            const skill = await prisma.skill.findUnique({
                where: { id: requirementData.skillId },
                select: { id: true }
            });

            if (!skill) {
                throw new ProjectServiceError(
                    "The specified skill was not found.",
                    404,
                    "SKILL_NOT_FOUND"
                );
            }

            try {
                return await prisma.projectSkill.create({
                    data: {
                        projectId,
                        skillId: requirementData.skillId,
                        minProficiency: requirementData.minProficiency,
                        requiredCount: requirementData.requiredCount
                    },
                    select: projectSkillSelection
                });
            } catch (error) {
                if (error?.code === "P2002") {
                    throw new ProjectServiceError(
                        "This skill is already required by the project.",
                        409,
                        "PROJECT_SKILL_ALREADY_EXISTS"
                    );
                }

                if (error?.code === "P2003") {
                    // A concurrent project or skill deletion can invalidate the earlier existence checks.
                    throw new ProjectServiceError(
                        "The project or skill reference changed before the requirement could be saved.",
                        409,
                        "PROJECT_SKILL_REFERENCE_CONFLICT"
                    );
                }

                throw error;
            }
        },

        async listProjectSkills(projectId) {
            const project = await prisma.project.findUnique({
                where: { id: projectId },
                select: { id: true }
            });

            if (!project) {
                throw new ProjectServiceError(
                    "The specified project was not found.",
                    404,
                    "PROJECT_NOT_FOUND"
                );
            }

            // These separate reads can observe different states if the project is deleted concurrently.
            return prisma.projectSkill.findMany({
                where: { projectId },
                orderBy: { skillId: "asc" },
                select: projectSkillSelection
            });
        }
    };
}
