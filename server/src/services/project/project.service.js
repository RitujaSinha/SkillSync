import { calculateDeadlineInfo } from "../../utils/project/deadline.utils.js";

/** Carries safe API status and code values from SkillSync service operations to the controller. */
export class ProjectServiceError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.name = "ProjectServiceError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

// Keep SkillSync offsets inside Prisma's supported integer range.
const MAX_SUPPORTED_OFFSET = 2_147_483_647;

// Select only project response fields and non-sensitive manager details for SkillSync reads.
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

// Reuse this safe nested selection for every SkillSync project-skill response.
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

/**
 * Builds SkillSync project operations around the Prisma client supplied by the app.
 * Injection keeps this module testable and avoids creating a competing shared client.
 */
export function createProjectService(prisma) {
    return {
        /** Checks the Employee's active MANAGER account, then creates a controlled SkillSync PLANNING project. */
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

        /**
         * Lists SkillSync projects and counts matches in parallel; independent queries may observe different snapshots.
         */
        async listProjects({
            page,
            limit,
            priority,
            sortBy = "createdAt",
            sortOrder = "desc"
        }) {
            const skip = (page - 1) * limit;

            if (!Number.isSafeInteger(skip) || skip > MAX_SUPPORTED_OFFSET) {
                throw new ProjectServiceError(
                    "The requested page offset is not supported.",
                    400,
                    "INVALID_PAGINATION"
                );
            }

            const where = priority === undefined ? undefined : { priority };
            // Prisma sorts before skip/take; fixed secondary keys make page order deterministic.
            // PostgreSQL should order LOW, MEDIUM, HIGH, CRITICAL from the schema enum; verify during integration.
            const orderBy = sortBy === "priority"
                ? [
                    { priority: sortOrder },
                    { createdAt: "desc" },
                    { id: "desc" }
                ]
                : [
                    { createdAt: sortOrder },
                    { id: "desc" }
                ];
            const findManyArgs = {
                skip,
                take: limit,
                orderBy,
                select: projectReadSelection
            };

            if (where) {
                findManyArgs.where = where;
            }

            // Separate queries may observe different snapshots while projects are changing.
            // Apply the same optional filter to both queries so pagination totals match the listed set.
            const [projects, total] = await Promise.all([
                prisma.project.findMany(findManyArgs),
                where
                    ? prisma.project.count({ where })
                    : prisma.project.count()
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

        /** Retrieves one SkillSync project using the same safe selection as the listing service. */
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

        /** Applies only validated SkillSync project fields and translates Prisma's missing-row error. */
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

        /**
         * Validates against the stored startDate, which is authoritative and cannot come from the request.
         * The conditional write protects the checked startDate/status from becoming stale, but
         * simultaneous deadline edits can still be last-write-wins; allocations remain untouched.
         */
        async updateProjectDeadline(projectId, deadline) {
            const project = await prisma.project.findUnique({
                where: { id: projectId },
                select: {
                    id: true,
                    startDate: true,
                    status: true
                }
            });

            if (!project) {
                throw new ProjectServiceError(
                    "The specified project was not found.",
                    404,
                    "PROJECT_NOT_FOUND"
                );
            }

            if (project.status === "COMPLETED") {
                throw new ProjectServiceError(
                    "A completed project deadline cannot be changed.",
                    409,
                    "PROJECT_ALREADY_COMPLETED"
                );
            }

            // Both Dates represent UTC instants, so comparison enforces the exact stored start boundary.
            if (deadline < project.startDate) {
                throw new ProjectServiceError(
                    "The project deadline must not precede its start date.",
                    422,
                    "INVALID_PROJECT_DEADLINE"
                );
            }

            try {
                return await prisma.project.update({
                    where: {
                        id: projectId,
                        startDate: project.startDate,
                        status: { not: "COMPLETED" }
                    },
                    data: { deadline },
                    select: projectReadSelection
                });
            } catch (error) {
                if (error?.code === "P2025") {
                    throw new ProjectServiceError(
                        "The project changed while its deadline was being updated. Retry the request.",
                        409,
                        "PROJECT_DEADLINE_UPDATE_CONFLICT"
                    );
                }

                throw error;
            }
        },

        /**
         * Reads only the project fields needed to calculate current SkillSync deadline information.
         * The injected clock makes derived results deterministic; no classification is persisted.
         */
        async getProjectDeadlineInfo(projectId, now = new Date()) {
            const project = await prisma.project.findUnique({
                where: { id: projectId },
                select: {
                    id: true,
                    startDate: true,
                    deadline: true,
                    status: true
                }
            });

            if (!project) {
                throw new ProjectServiceError(
                    "The specified project was not found.",
                    404,
                    "PROJECT_NOT_FOUND"
                );
            }

            return {
                projectId: project.id,
                startDate: project.startDate,
                projectStatus: project.status,
                ...calculateDeadlineInfo(project.deadline, project.status, now)
            };
        },

        /**
         * Changes only SkillSync project priority; allocations, status, progress, and deadlines stay independent.
         * A direct update avoids an existence read, and P2025 means the requested project was not found.
         */
        async updateProjectPriority(projectId, priority) {
            try {
                return await prisma.project.update({
                    where: { id: projectId },
                    data: { priority },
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

        /**
         * Hard-deletes only dependency-free SkillSync projects in a Serializable transaction.
         * Related-module writers must coordinate with this check; mocked tests do not prove database concurrency safety.
         */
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

        /** Checks the project and Skill references, then creates the allowlisted SkillSync requirement. */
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

        /**
         * Updates only mutable fields of one SkillSync project skill requirement.
         * Both URL keys are required because the Prisma schema uniquely identifies the pair.
         * The injected Prisma client avoids a second client; an explicit allowlist prevents
         * callers from changing the requirement identity. PATCH omissions stay absent, so
         * creation defaults must not be applied here. No pre-read is needed because update()
         * reports a missing compound key directly. Concurrent updates are last-write-wins;
         * project-specific authorization must be enforced before this operation.
         */
        async updateProjectSkill(projectId, skillId, updateData) {
            const data = {};

            if (updateData.minProficiency !== undefined) {
                data.minProficiency = updateData.minProficiency;
            }

            if (updateData.requiredCount !== undefined) {
                data.requiredCount = updateData.requiredCount;
            }

            try {
                // Await in SkillSync's try block so Prisma rejections reach this error mapper.
                return await prisma.projectSkill.update({
                    where: {
                        projectId_skillId: {
                            projectId,
                            skillId
                        }
                    },
                    data,
                    select: projectSkillSelection
                });
            } catch (error) {
                // For SkillSync, Prisma P2025 means no row matched the compound selector.
                if (error?.code === "P2025") {
                    throw new ProjectServiceError(
                        "The specified project skill requirement was not found.",
                        404,
                        "PROJECT_SKILL_NOT_FOUND"
                    );
                }

                throw error;
            }
        },

        /**
         * Removes one SkillSync ProjectSkill junction row without changing its master Skill or allocations.
         * ProjectSkill links Project to Skill, whose master record is also shared by employee requirements.
         * Allocations belong to Project, not this junction row, so they remain unchanged.
         * The composite selector is required because the pair uniquely identifies each requirement.
         * Direct delete avoids an existence query; Prisma P2025 maps to 404 because no resource matched.
         */
        async removeProjectSkill(projectId, skillId) {
            try {
                return await prisma.projectSkill.delete({
                    where: {
                        projectId_skillId: {
                            projectId,
                            skillId
                        }
                    },
                    select: {
                        id: true
                    }
                });
            } catch (error) {
                if (error?.code === "P2025") {
                    throw new ProjectServiceError(
                        "The specified project skill requirement was not found.",
                        404,
                        "PROJECT_SKILL_NOT_FOUND"
                    );
                }

                throw error;
            }
        },

        /** Returns one SkillSync project's requirements with stable skill ordering and safe nested fields. */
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
