import assert from "node:assert/strict";
import test from "node:test";
import {
    createProjectService,
    ProjectServiceError
} from "./project.service.js";
import {
    projectIdParamsSchema,
    projectListQuerySchema,
    projectSkillParamsSchema,
    updateProjectPrioritySchema,
    updateProjectDeadlineSchema,
    updateProjectSkillSchema
} from "../../validators/project/project.validator.js";
import { calculateDeadlineInfo } from "../../utils/project/deadline.utils.js";

const projectInput = {
    title: "ResourceFlow rollout",
    description: "Coordinate workforce resource planning.",
    priority: "HIGH",
    startDate: new Date("2026-12-01T09:00:00.000Z"),
    deadline: new Date("2027-03-31T17:00:00.000Z"),
    managerId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
};

const activeManager = {
    id: projectInput.managerId,
    user: {
        role: "MANAGER",
        isActive: true
    }
};

/** Captures Prisma arguments and failures for SkillSync project service behavior. */
function createPrismaMock({
    manager = activeManager,
    findUniqueError,
    createError,
    createdProject,
    projects = [],
    total = 0,
    findManyError,
    countError,
    projectById = null,
    projectFindUniqueError,
    updatedProject,
    updateError
} = {}) {
    const calls = {
        findUnique: [],
        create: [],
        findMany: [],
        count: [],
        projectFindUnique: [],
        update: []
    };

    return {
        calls,
        prisma: {
            employee: {
                async findUnique(args) {
                    calls.findUnique.push(args);

                    if (findUniqueError) {
                        throw findUniqueError;
                    }

                    return manager;
                }
            },
            project: {
                async create(args) {
                    calls.create.push(args);

                    if (createError) {
                        throw createError;
                    }

                    return createdProject;
                },
                async findMany(args) {
                    calls.findMany.push(args);

                    if (findManyError) {
                        throw findManyError;
                    }

                    return projects;
                },
                async count(...args) {
                    calls.count.push(args);

                    if (countError) {
                        throw countError;
                    }

                    return total;
                },
                async findUnique(args) {
                    calls.projectFindUnique.push(args);

                    if (projectFindUniqueError) {
                        throw projectFindUniqueError;
                    }

                    return projectById;
                },
                async update(args) {
                    calls.update.push(args);

                    if (updateError) {
                        throw updateError;
                    }

                    return updatedProject;
                }
            }
        }
    };
}

/** Simulates a Prisma transaction so SkillSync deletion checks can be tested without a database. */
function createDeletePrismaMock({
    project = {
        id: "project-id",
        _count: { tasks: 0, requiredSkills: 0, allocations: 0 }
    },
    findError,
    deleteError,
    transactionError
} = {}) {
    const calls = {
        transactionOptions: [],
        findUnique: [],
        delete: []
    };
    const transactionClient = {
        project: {
            async findUnique(args) {
                calls.findUnique.push(args);

                if (findError) {
                    throw findError;
                }

                return project;
            },
            async delete(args) {
                calls.delete.push(args);

                if (deleteError) {
                    throw deleteError;
                }

                return { id: args.where.id };
            }
        }
    };
    const prisma = {
        async $transaction(callback, options) {
            calls.transactionOptions.push(options);

            if (transactionError) {
                throw transactionError;
            }

            return callback(transactionClient);
        }
    };

    return { prisma, calls, transactionClient };
}

/** Captures SkillSync project-skill operations and lets tests inject database failures. */
function createProjectSkillPrismaMock({
    projectExists = true,
    skillExists = true,
    projectError,
    skillError,
    createError,
    updateError,
    deleteError,
    deletedRequirement = { id: "project-skill-id" },
    updatedRequirement,
    requirements = [],
    requirementFindManyError,
    requirement = {
        id: "project-skill-id",
        projectId: "project-id",
        skillId: "skill-id",
        minProficiency: "INTERMEDIATE",
        requiredCount: 1,
        skill: {
            id: "skill-id",
            name: "PostgreSQL",
            category: "Database"
        }
    }
} = {}) {
    const calls = {
        projectFindUnique: [],
        skillFindUnique: [],
        create: [],
        update: [],
        delete: [],
        requirementFindMany: []
    };
    const prisma = {
        project: {
            async findUnique(args) {
                calls.projectFindUnique.push(args);

                if (projectError) {
                    throw projectError;
                }

                return projectExists ? { id: args.where.id } : null;
            }
        },
        skill: {
            async findUnique(args) {
                calls.skillFindUnique.push(args);

                if (skillError) {
                    throw skillError;
                }

                return skillExists ? { id: args.where.id } : null;
            }
        },
        projectSkill: {
            async create(args) {
                calls.create.push(args);

                if (createError) {
                    throw createError;
                }

                return requirement;
            },
            async update(args) {
                calls.update.push(args);

                if (updateError) {
                    throw updateError;
                }

                return updatedRequirement ?? requirement;
            },
            async delete(args) {
                calls.delete.push(args);

                if (deleteError) {
                    throw deleteError;
                }

                return deletedRequirement;
            },
            async findMany(args) {
                calls.requirementFindMany.push(args);

                if (requirementFindManyError) {
                    throw requirementFindManyError;
                }

                return requirements;
            }
        }
    };

    return { prisma, calls };
}

// SkillSync creation tests protect manager checks, fixed initial state, and explicitly selected fields.
test("creates a project with controlled fields and returns selected fields", async () => {
    const createdProject = {
        id: "c727c26e-9c70-4b99-99fd-d738a967f214",
        ...projectInput,
        status: "PLANNING",
        progress: 0,
        createdAt: new Date("2026-11-30T12:00:00.000Z"),
        updatedAt: new Date("2026-11-30T12:00:00.000Z")
    };
    const { prisma, calls } = createPrismaMock({ createdProject });
    const service = createProjectService(prisma);

    const result = await service.createProject(projectInput);

    assert.equal(result, createdProject);
    assert.deepEqual(calls.findUnique, [{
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
    }]);
    assert.deepEqual(calls.create, [{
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
    }]);
});

test("rejects a manager employee that does not exist", async () => {
    const { prisma, calls } = createPrismaMock({ manager: null });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.createProject(projectInput),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "MANAGER_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.create.length, 0);
});

// SkillSync listing tests cover offsets, deterministic order, safe manager fields, and count behavior.
test("lists projects with pagination, stable sorting, and safe manager selection", async () => {
    const listedProject = {
        id: "c727c26e-9c70-4b99-99fd-d738a967f214",
        title: "ResourceFlow rollout",
        manager: {
            id: projectInput.managerId,
            fullName: "Alex Manager",
            designation: "Project Manager"
        }
    };
    const { prisma, calls } = createPrismaMock({
        projects: [listedProject],
        total: 42
    });
    const service = createProjectService(prisma);

    const result = await service.listProjects({ page: 3, limit: 20 });

    assert.deepEqual(result, {
        projects: [listedProject],
        pagination: {
            page: 3,
            limit: 20,
            total: 42,
            totalPages: 3
        }
    });
    assert.deepEqual(calls.findMany, [{
        skip: 40,
        take: 20,
        orderBy: [
            { createdAt: "desc" },
            { id: "desc" }
        ],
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
            updatedAt: true,
            manager: {
                select: {
                    id: true,
                    fullName: true,
                    designation: true
                }
            }
        }
    }]);
    assert.equal(calls.count.length, 1);
    assert.deepEqual(calls.count[0], []);
});

test("applies the same priority filter to project results and their count", async () => {
    const { prisma, calls } = createPrismaMock({
        projects: [{ id: "high-priority-project" }],
        total: 3
    });
    const service = createProjectService(prisma);

    const result = await service.listProjects({
        page: 2,
        limit: 1,
        priority: "HIGH"
    });

    assert.deepEqual(result.pagination, {
        page: 2,
        limit: 1,
        total: 3,
        totalPages: 3
    });
    assert.deepEqual(calls.findMany[0].where, { priority: "HIGH" });
    assert.deepEqual(calls.count[0][0].where, calls.findMany[0].where);
    assert.equal(calls.findMany[0].skip, 1);
    assert.equal(calls.findMany[0].take, 1);
});

test("sorts priority in the database with deterministic secondary ordering", async () => {
    for (const sortOrder of ["asc", "desc"]) {
        const { prisma, calls } = createPrismaMock();
        const service = createProjectService(prisma);

        await service.listProjects({
            page: 1,
            limit: 10,
            sortBy: "priority",
            sortOrder
        });

        assert.deepEqual(calls.findMany[0].orderBy, [
            { priority: sortOrder },
            { createdAt: "desc" },
            { id: "desc" }
        ]);
    }
});

test("sorts by createdAt with a deterministic ID tie-breaker", async () => {
    const { prisma, calls } = createPrismaMock();
    const service = createProjectService(prisma);

    await service.listProjects({
        page: 1,
        limit: 10,
        sortBy: "createdAt",
        sortOrder: "asc"
    });

    assert.deepEqual(calls.findMany[0].orderBy, [
        { createdAt: "asc" },
        { id: "desc" }
    ]);
});

test("returns correct pagination for an empty priority-filtered result", async () => {
    const { prisma, calls } = createPrismaMock({ projects: [], total: 0 });
    const service = createProjectService(prisma);

    const result = await service.listProjects({
        page: 3,
        limit: 10,
        priority: "CRITICAL"
    });

    assert.deepEqual(result, {
        projects: [],
        pagination: {
            page: 3,
            limit: 10,
            total: 0,
            totalPages: 0
        }
    });
    assert.deepEqual(calls.findMany[0].where, { priority: "CRITICAL" });
    assert.deepEqual(calls.count[0][0], { where: { priority: "CRITICAL" } });
});

test("returns an empty project list with zeroed pagination metadata", async () => {
    const { prisma, calls } = createPrismaMock();
    const service = createProjectService(prisma);

    const result = await service.listProjects({ page: 1, limit: 10 });

    assert.deepEqual(result, {
        projects: [],
        pagination: {
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 0
        }
    });
    assert.equal(calls.findMany[0].skip, 0);
    assert.equal(calls.findMany[0].take, 10);
});

test("returns an empty page beyond the available projects", async () => {
    const { prisma } = createPrismaMock({ total: 3 });
    const service = createProjectService(prisma);

    const result = await service.listProjects({ page: 2, limit: 10 });

    assert.deepEqual(result, {
        projects: [],
        pagination: {
            page: 2,
            limit: 10,
            total: 3,
            totalPages: 1
        }
    });
});

test("rejects offsets that exceed the supported range", async () => {
    const { prisma, calls } = createPrismaMock();
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjects({ page: 214748366, limit: 10 }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 400);
            assert.equal(error.code, "INVALID_PAGINATION");
            return true;
        }
    );
    assert.equal(calls.findMany.length, 0);
    assert.equal(calls.count.length, 0);
});

test("retrieves a project by ID with safe manager fields selected", async () => {
    const project = {
        id: "c727c26e-9c70-4b99-99fd-d738a967f214",
        manager: {
            id: projectInput.managerId,
            fullName: "Alex Manager",
            designation: "Project Manager"
        }
    };
    const { prisma, calls } = createPrismaMock({ projectById: project });
    const service = createProjectService(prisma);

    const result = await service.getProjectById(project.id);

    assert.equal(result, project);
    assert.deepEqual(calls.projectFindUnique, [{
        where: { id: project.id },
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
            updatedAt: true,
            manager: {
                select: {
                    id: true,
                    fullName: true,
                    designation: true
                }
            }
        }
    }]);
});

test("returns a project-not-found service error for an unknown ID", async () => {
    const { prisma } = createPrismaMock({ projectById: null });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.getProjectById("c727c26e-9c70-4b99-99fd-d738a967f214"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
});

test("propagates unexpected errors from project listing", async () => {
    const databaseError = new Error("project query failed");
    const { prisma } = createPrismaMock({ findManyError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjects({ page: 1, limit: 10 }),
        (error) => error === databaseError
    );
});

test("propagates failures from the project count query", async () => {
    const databaseError = new Error("project count failed");
    const { prisma, calls } = createPrismaMock({ countError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjects({ page: 1, limit: 10 }),
        (error) => error === databaseError
    );
    assert.equal(calls.findMany.length, 1);
    assert.equal(calls.count.length, 1);
});

test("propagates unexpected errors from project lookup", async () => {
    const databaseError = new Error("project lookup failed");
    const { prisma } = createPrismaMock({
        projectFindUniqueError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.getProjectById("c727c26e-9c70-4b99-99fd-d738a967f214"),
        (error) => error === databaseError
    );
});

// SkillSync project-update tests ensure omitted title/description fields are never overwritten.
test("updates only the title and preserves unspecified fields", async () => {
    const updatedProject = { id: "project-id", title: "Revised title" };
    const { prisma, calls } = createPrismaMock({ updatedProject });
    const service = createProjectService(prisma);

    const result = await service.updateProject("project-id", {
        title: "Revised title",
        managerId: "must-not-change-manager",
        status: "COMPLETED",
        progress: 100
    });

    assert.equal(result, updatedProject);
    assert.deepEqual(calls.update, [{
        where: { id: "project-id" },
        data: { title: "Revised title" },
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
            updatedAt: true,
            manager: {
                select: {
                    id: true,
                    fullName: true,
                    designation: true
                }
            }
        }
    }]);
});

test("updates only the description and preserves unspecified fields", async () => {
    const updatedProject = { id: "project-id", description: "Revised details" };
    const { prisma, calls } = createPrismaMock({ updatedProject });
    const service = createProjectService(prisma);

    const result = await service.updateProject("project-id", {
        description: "Revised details"
    });

    assert.equal(result, updatedProject);
    assert.deepEqual(calls.update[0].where, { id: "project-id" });
    assert.deepEqual(calls.update[0].data, {
        description: "Revised details"
    });
});

test("updates title and description together", async () => {
    const updatedProject = {
        id: "project-id",
        title: "Revised title",
        description: "Revised details"
    };
    const { prisma, calls } = createPrismaMock({ updatedProject });
    const service = createProjectService(prisma);

    const result = await service.updateProject("project-id", {
        title: "Revised title",
        description: "Revised details"
    });

    assert.equal(result, updatedProject);
    assert.deepEqual(calls.update[0].data, {
        title: "Revised title",
        description: "Revised details"
    });
});

test("maps Prisma P2025 to a project-not-found service error", async () => {
    const { prisma } = createPrismaMock({
        updateError: Object.assign(new Error("Record not found"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProject("missing-project", { title: "Updated" }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
});

test("propagates unexpected project update database errors", async () => {
    const databaseError = new Error("project update failed");
    const { prisma } = createPrismaMock({ updateError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProject("project-id", { title: "Updated" }),
        (error) => error === databaseError
    );
});

// Deadline validation reads only the stored fields needed by its conditional update.
test("updates a deadline with its validated start date and active-status conditions", async () => {
    const projectId = "project-id";
    const startDate = new Date("2026-01-01T10:00:00.000Z");
    const deadline = new Date("2026-02-01T10:00:00.000Z");
    const updatedProject = { id: projectId, deadline };
    const { prisma, calls } = createPrismaMock({
        projectById: { id: projectId, startDate, status: "IN_PROGRESS" },
        updatedProject
    });
    const service = createProjectService(prisma);

    const result = await service.updateProjectDeadline(projectId, deadline);

    assert.equal(result, updatedProject);
    assert.deepEqual(calls.projectFindUnique, [{
        where: { id: projectId },
        select: {
            id: true,
            startDate: true,
            status: true
        }
    }]);
    assert.deepEqual(calls.update, [{
        where: {
            id: projectId,
            startDate,
            status: { not: "COMPLETED" }
        },
        data: { deadline },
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
            updatedAt: true,
            manager: {
                select: {
                    id: true,
                    fullName: true,
                    designation: true
                }
            }
        }
    }]);
});

test("allows a deadline equal to startDate and a past deadline after startDate", async () => {
    const projectId = "project-id";
    const startDate = new Date("2026-01-01T10:00:00.000Z");

    for (const deadline of [
        startDate,
        new Date("2026-01-02T10:00:00.000Z")
    ]) {
        const { prisma, calls } = createPrismaMock({
            projectById: { id: projectId, startDate, status: "PLANNING" },
            updatedProject: { id: projectId, deadline }
        });
        const service = createProjectService(prisma);

        await service.updateProjectDeadline(projectId, deadline);

        assert.deepEqual(calls.update[0].data, { deadline });
    }
});

test("rejects a deadline earlier than the stored startDate without updating", async () => {
    const startDate = new Date("2026-01-02T10:00:00.000Z");
    const { prisma, calls } = createPrismaMock({
        projectById: { id: "project-id", startDate, status: "PLANNING" }
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline(
            "project-id",
            new Date("2026-01-02T09:59:59.999Z")
        ),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 422);
            assert.equal(error.code, "INVALID_PROJECT_DEADLINE");
            return true;
        }
    );
    assert.equal(calls.update.length, 0);
});

test("rejects deadline updates for completed projects", async () => {
    const { prisma, calls } = createPrismaMock({
        projectById: {
            id: "project-id",
            startDate: new Date("2026-01-01T00:00:00.000Z"),
            status: "COMPLETED"
        }
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline("project-id", new Date("2026-02-01T00:00:00.000Z")),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_ALREADY_COMPLETED");
            return true;
        }
    );
    assert.equal(calls.update.length, 0);
});

test("returns project not found when deadline update lookup finds no project", async () => {
    const { prisma, calls } = createPrismaMock({ projectById: null });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline("missing-project", new Date("2026-02-01T00:00:00.000Z")),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.update.length, 0);
});

test("maps conditional deadline update P2025 to a deadline update conflict", async () => {
    const { prisma, calls } = createPrismaMock({
        projectById: {
            id: "project-id",
            startDate: new Date("2026-01-01T00:00:00.000Z"),
            status: "IN_PROGRESS"
        },
        updateError: Object.assign(new Error("conditional update matched no row"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline("project-id", new Date("2026-02-01T00:00:00.000Z")),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_DEADLINE_UPDATE_CONFLICT");
            return true;
        }
    );
    assert.equal(calls.update.length, 1);
});

test("propagates unexpected deadline update database errors", async () => {
    const databaseError = new Error("deadline update failed");
    const { prisma } = createPrismaMock({
        projectById: {
            id: "project-id",
            startDate: new Date("2026-01-01T00:00:00.000Z"),
            status: "IN_PROGRESS"
        },
        updateError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline("project-id", new Date("2026-02-01T00:00:00.000Z")),
        (error) => error === databaseError
    );
});

test("propagates unexpected errors from deadline project lookup", async () => {
    const databaseError = new Error("deadline project lookup failed");
    const { prisma } = createPrismaMock({
        projectFindUniqueError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectDeadline("project-id", new Date("2026-02-01T00:00:00.000Z")),
        (error) => error === databaseError
    );
});

test("retrieves derived deadline information with only required project fields selected", async () => {
    const projectId = "project-id";
    const startDate = new Date("2026-01-01T10:00:00.000Z");
    const deadline = new Date("2026-12-05T10:00:00.000Z");
    const now = new Date("2026-12-02T10:00:00.000Z");
    const project = {
        id: projectId,
        startDate,
        deadline,
        status: "IN_PROGRESS"
    };
    const { prisma, calls } = createPrismaMock({ projectById: project });
    const service = createProjectService(prisma);

    const result = await service.getProjectDeadlineInfo(projectId, now);

    assert.deepEqual(result, {
        projectId,
        startDate,
        projectStatus: "IN_PROGRESS",
        ...calculateDeadlineInfo(deadline, "IN_PROGRESS", now)
    });
    assert.deepEqual(calls.projectFindUnique, [{
        where: { id: projectId },
        select: {
            id: true,
            startDate: true,
            deadline: true,
            status: true
        }
    }]);
});

test("returns project not found when deadline information lookup finds no project", async () => {
    const { prisma } = createPrismaMock({ projectById: null });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.getProjectDeadlineInfo("missing-project", new Date("2026-12-02T10:00:00.000Z")),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
});

test("propagates unexpected errors from deadline information lookup", async () => {
    const databaseError = new Error("deadline info lookup failed");
    const { prisma } = createPrismaMock({
        projectFindUniqueError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.getProjectDeadlineInfo("project-id", new Date("2026-12-02T10:00:00.000Z")),
        (error) => error === databaseError
    );
});

// Dedicated priority updates allowlist their only mutable field and leave related project state alone.
test("updates only priority with the existing safe project selection", async () => {
    const updatedProject = { id: "project-id", priority: "CRITICAL" };
    const { prisma, calls } = createPrismaMock({ updatedProject });
    const service = createProjectService(prisma);

    const result = await service.updateProjectPriority("project-id", "CRITICAL");

    assert.equal(result, updatedProject);
    assert.deepEqual(calls.update, [{
        where: { id: "project-id" },
        data: { priority: "CRITICAL" },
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
            updatedAt: true,
            manager: {
                select: {
                    id: true,
                    fullName: true,
                    designation: true
                }
            }
        }
    }]);
    assert.equal(calls.projectFindUnique.length, 0);
});

test("maps Prisma P2025 to project not found during priority update", async () => {
    const { prisma } = createPrismaMock({
        updateError: Object.assign(new Error("Record not found"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectPriority("missing-project", "HIGH"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
});

test("propagates unexpected priority update database errors", async () => {
    const databaseError = new Error("priority update failed");
    const { prisma } = createPrismaMock({ updateError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectPriority("project-id", "HIGH"),
        (error) => error === databaseError
    );
});

// SkillSync deletion tests verify transaction checks, error mapping, and that blocked rows remain untouched.
test("deletes a project without related records in a Serializable transaction", async () => {
    const { prisma, calls, transactionClient } = createDeletePrismaMock();
    const service = createProjectService(prisma);

    const result = await service.deleteProject("project-id");

    assert.deepEqual(result, { id: "project-id" });
    assert.deepEqual(calls.transactionOptions, [{
        isolationLevel: "Serializable"
    }]);
    assert.deepEqual(calls.findUnique, [{
        where: { id: "project-id" },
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
    }]);
    assert.deepEqual(calls.delete, [{
        where: { id: "project-id" }
    }]);
    assert.equal(typeof transactionClient.project.findUnique, "function");
});

test("does not delete a project that does not exist", async () => {
    const { prisma, calls } = createDeletePrismaMock({ project: null });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("missing-project"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.delete.length, 0);
});

/** Reuses one assertion to prove every blocked SkillSync dependency prevents deletion. */
async function assertProjectDependencyBlocksDeletion(dependencies) {
    const { prisma, calls } = createDeletePrismaMock({
        project: {
            id: "project-id",
            _count: {
                tasks: dependencies.tasks ?? 0,
                requiredSkills: dependencies.requiredSkills ?? 0,
                allocations: dependencies.allocations ?? 0
            }
        }
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("project-id"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_HAS_DEPENDENCIES");
            return true;
        }
    );
    assert.equal(calls.delete.length, 0);
}

test("blocks deletion when the project has tasks", async () => {
    await assertProjectDependencyBlocksDeletion({ tasks: 1 });
});

test("blocks deletion when the project has required skills", async () => {
    await assertProjectDependencyBlocksDeletion({ requiredSkills: 1 });
});

test("blocks deletion when the project has allocations", async () => {
    await assertProjectDependencyBlocksDeletion({ allocations: 1 });
});

test("blocks deletion when the project has multiple dependency types", async () => {
    await assertProjectDependencyBlocksDeletion({
        tasks: 1,
        requiredSkills: 2,
        allocations: 1
    });
});

test("maps Prisma P2025 to project not found during deletion", async () => {
    const { prisma, calls } = createDeletePrismaMock({
        deleteError: Object.assign(new Error("record not found"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("project-id"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.delete.length, 1);
});

test("maps Prisma P2003 to a dependency conflict during deletion", async () => {
    const { prisma } = createDeletePrismaMock({
        deleteError: Object.assign(new Error("foreign key conflict"), {
            code: "P2003"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("project-id"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_HAS_DEPENDENCIES");
            return true;
        }
    );
});

test("maps Prisma P2034 to a retryable deletion conflict", async () => {
    const { prisma } = createDeletePrismaMock({
        transactionError: Object.assign(new Error("serialization failure"), {
            code: "P2034"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("project-id"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_DELETE_CONFLICT");
            return true;
        }
    );
});

test("propagates unexpected project deletion errors", async () => {
    const databaseError = new Error("unexpected deletion failure");
    const { prisma } = createDeletePrismaMock({ deleteError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.deleteProject("project-id"),
        (error) => error === databaseError
    );
});

// SkillSync skill-requirement creation tests protect reference checks and duplicate conflict handling.
test("adds a project skill requirement with allowlisted fields and safe skill selection", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock();
    const service = createProjectService(prisma);

    const requirement = await service.addProjectSkill("project-id", {
        skillId: "skill-id",
        minProficiency: "INTERMEDIATE",
        requiredCount: 1,
        projectId: "untrusted-project-id",
        passwordHash: "must-not-be-used"
    });

    assert.deepEqual(requirement.skill, {
        id: "skill-id",
        name: "PostgreSQL",
        category: "Database"
    });
    assert.deepEqual(calls.projectFindUnique, [{
        where: { id: "project-id" },
        select: { id: true }
    }]);
    assert.deepEqual(calls.skillFindUnique, [{
        where: { id: "skill-id" },
        select: { id: true }
    }]);
    assert.deepEqual(calls.create, [{
        data: {
            projectId: "project-id",
            skillId: "skill-id",
            minProficiency: "INTERMEDIATE",
            requiredCount: 1
        },
        select: {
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
        }
    }]);
});

test("does not create a skill requirement when the project does not exist", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock({
        projectExists: false
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.addProjectSkill("missing-project", {
            skillId: "skill-id",
            minProficiency: "INTERMEDIATE",
            requiredCount: 1
        }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.skillFindUnique.length, 0);
    assert.equal(calls.create.length, 0);
});

test("does not create a skill requirement when the skill does not exist", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock({
        skillExists: false
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.addProjectSkill("project-id", {
            skillId: "missing-skill",
            minProficiency: "INTERMEDIATE",
            requiredCount: 1
        }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "SKILL_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.create.length, 0);
});

test("maps Prisma P2002 to a duplicate project skill requirement conflict", async () => {
    const { prisma } = createProjectSkillPrismaMock({
        createError: Object.assign(new Error("unique constraint"), {
            code: "P2002"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.addProjectSkill("project-id", {
            skillId: "skill-id",
            minProficiency: "INTERMEDIATE",
            requiredCount: 1
        }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_SKILL_ALREADY_EXISTS");
            return true;
        }
    );
});

test("maps Prisma P2003 to a project skill reference conflict", async () => {
    const { prisma } = createProjectSkillPrismaMock({
        createError: Object.assign(new Error("foreign key conflict"), {
            code: "P2003"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.addProjectSkill("project-id", {
            skillId: "skill-id",
            minProficiency: "INTERMEDIATE",
            requiredCount: 1
        }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 409);
            assert.equal(error.code, "PROJECT_SKILL_REFERENCE_CONFLICT");
            return true;
        }
    );
});

test("propagates unexpected errors while adding project skill requirements", async () => {
    const databaseError = new Error("project skill insertion failed");
    const { prisma } = createProjectSkillPrismaMock({ createError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.addProjectSkill("project-id", {
            skillId: "skill-id",
            minProficiency: "ADVANCED",
            requiredCount: 2
        }),
        (error) => error === databaseError
    );
});

// This guards SkillSync's compound key, safe response selection, and service-level allowlist.
test("updates both SkillSync requirement fields using the compound selector", async () => {
    const updatedRequirement = {
        id: "project-skill-id",
        projectId: "project-id",
        skillId: "skill-id",
        minProficiency: "ADVANCED",
        requiredCount: 3,
        skill: {
            id: "skill-id",
            name: "PostgreSQL",
            category: "Database"
        }
    };
    const { prisma, calls } = createProjectSkillPrismaMock({
        updatedRequirement
    });
    const service = createProjectService(prisma);

    const result = await service.updateProjectSkill(
        "project-id",
        "skill-id",
        {
            minProficiency: "ADVANCED",
            requiredCount: 3,
            id: "untrusted-id",
            projectId: "untrusted-project",
            skillId: "untrusted-skill",
            createdAt: "untrusted-date"
        }
    );

    assert.equal(result, updatedRequirement);
    assert.deepEqual(calls.update, [{
        where: {
            projectId_skillId: {
                projectId: "project-id",
                skillId: "skill-id"
            }
        },
        data: {
            minProficiency: "ADVANCED",
            requiredCount: 3
        },
        select: {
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
        }
    }]);
    assert.equal(calls.projectFindUnique.length, 0);
    assert.equal(calls.skillFindUnique.length, 0);
});

// These SkillSync cases ensure partial updates never fill an omitted field from creation defaults.
test("updates either SkillSync requirement field without changing the omitted field", async () => {
    for (const updateData of [
        { minProficiency: "EXPERT" },
        { requiredCount: 5 }
    ]) {
        const { prisma, calls } = createProjectSkillPrismaMock();
        const service = createProjectService(prisma);

        await service.updateProjectSkill("project-id", "skill-id", updateData);

        assert.deepEqual(calls.update[0].data, updateData);
    }
});

test("maps Prisma P2025 to a missing SkillSync requirement error", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock({
        updateError: Object.assign(new Error("record not found"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectSkill("project-id", "skill-id", {
            requiredCount: 4
        }),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_SKILL_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.update.length, 1);
    assert.equal(calls.projectFindUnique.length, 0);
});

test("propagates unexpected SkillSync requirement update errors", async () => {
    const databaseError = new Error("requirement update failed");
    const { prisma } = createProjectSkillPrismaMock({
        updateError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.updateProjectSkill("project-id", "skill-id", {
            requiredCount: 4
        }),
        (error) => error === databaseError
    );
});

// Removing a requirement must touch only its junction row, not the referenced Skill or allocations.
test("removes one requirement using its compound key and minimal selection", async () => {
    let unrelatedDeleteCalls = 0;
    const { prisma, calls } = createProjectSkillPrismaMock();
    const service = createProjectService(prisma);

    prisma.project.delete = async () => {
        unrelatedDeleteCalls += 1;
    };
    prisma.skill.delete = async () => {
        unrelatedDeleteCalls += 1;
    };
    prisma.employeeSkill = {
        delete: async () => {
            unrelatedDeleteCalls += 1;
        }
    };
    prisma.employee = {
        delete: async () => {
            unrelatedDeleteCalls += 1;
        }
    };
    prisma.allocation = {
        delete: async () => {
            unrelatedDeleteCalls += 1;
        }
    };

    const result = await service.removeProjectSkill("project-id", "skill-id");

    assert.deepEqual(result, { id: "project-skill-id" });
    assert.deepEqual(calls.delete, [{
        where: {
            projectId_skillId: {
                projectId: "project-id",
                skillId: "skill-id"
            }
        },
        select: { id: true }
    }]);
    assert.equal(calls.projectFindUnique.length, 0);
    assert.equal(calls.skillFindUnique.length, 0);
    assert.equal(unrelatedDeleteCalls, 0);
});

test("maps Prisma P2025 to a missing project skill requirement during removal", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock({
        deleteError: Object.assign(new Error("record not found"), {
            code: "P2025"
        })
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.removeProjectSkill("project-id", "skill-id"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_SKILL_NOT_FOUND");
            assert.equal(
                error.message,
                "The specified project skill requirement was not found."
            );
            return true;
        }
    );
    assert.equal(calls.delete.length, 1);
    assert.equal(calls.projectFindUnique.length, 0);
    assert.equal(calls.skillFindUnique.length, 0);
});

test("propagates unexpected project skill removal database errors", async () => {
    const databaseError = new Error("requirement removal failed");
    const { prisma } = createProjectSkillPrismaMock({
        deleteError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.removeProjectSkill("project-id", "skill-id"),
        (error) => error === databaseError
    );
});

// SkillSync requirement-list tests check project scoping, ordering, selection, and query failure propagation.
test("lists multiple project skill requirements with stable ordering and safe selection", async () => {
    const requirements = [
        {
            id: "project-skill-a",
            projectId: "project-id",
            skillId: "skill-a",
            minProficiency: "BEGINNER",
            requiredCount: 1,
            skill: { id: "skill-a", name: "Analytics", category: "Data" }
        },
        {
            id: "project-skill-b",
            projectId: "project-id",
            skillId: "skill-b",
            minProficiency: "EXPERT",
            requiredCount: 2,
            skill: { id: "skill-b", name: "PostgreSQL", category: "Database" }
        }
    ];
    const { prisma, calls } = createProjectSkillPrismaMock({ requirements });
    const service = createProjectService(prisma);

    const result = await service.listProjectSkills("project-id");

    assert.deepEqual(result, requirements);
    assert.deepEqual(calls.projectFindUnique, [{
        where: { id: "project-id" },
        select: { id: true }
    }]);
    assert.deepEqual(calls.requirementFindMany, [{
        where: { projectId: "project-id" },
        orderBy: { skillId: "asc" },
        select: {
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
        }
    }]);
    assert.equal(calls.skillFindUnique.length, 0);
});

test("returns an empty requirement list for an existing project", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock();
    const service = createProjectService(prisma);

    const result = await service.listProjectSkills("project-id");

    assert.deepEqual(result, []);
    assert.equal(calls.projectFindUnique.length, 1);
    assert.equal(calls.requirementFindMany.length, 1);
});

test("does not retrieve requirements when the project does not exist", async () => {
    const { prisma, calls } = createProjectSkillPrismaMock({
        projectExists: false
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjectSkills("missing-project"),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 404);
            assert.equal(error.code, "PROJECT_NOT_FOUND");
            return true;
        }
    );
    assert.equal(calls.requirementFindMany.length, 0);
});

test("propagates unexpected project lookup errors while listing requirements", async () => {
    const databaseError = new Error("project lookup failed");
    const { prisma, calls } = createProjectSkillPrismaMock({
        projectError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjectSkills("project-id"),
        (error) => error === databaseError
    );
    assert.equal(calls.requirementFindMany.length, 0);
});

test("propagates unexpected requirement retrieval errors", async () => {
    const databaseError = new Error("requirement query failed");
    const { prisma } = createProjectSkillPrismaMock({
        requirementFindManyError: databaseError
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.listProjectSkills("project-id"),
        (error) => error === databaseError
    );
});

// SkillSync validator tests cover pagination, priority sorting/filtering, UUIDs, and strict updates.
test("validates and converts pagination query values with defaults", () => {
    assert.deepEqual(projectListQuerySchema.parse({}), {
        page: 1,
        limit: 10,
        sortBy: "createdAt",
        sortOrder: "desc"
    });
    assert.deepEqual(projectListQuerySchema.parse({
        page: "3",
        limit: "25",
        priority: "HIGH",
        sortBy: "priority",
        sortOrder: "asc"
    }), {
        page: 3,
        limit: 25,
        priority: "HIGH",
        sortBy: "priority",
        sortOrder: "asc"
    });
});

test("validates supported project priorities and sorting query values", () => {
    for (const priority of ["LOW", "MEDIUM", "HIGH", "CRITICAL"]) {
        assert.equal(
            projectListQuerySchema.safeParse({ priority }).success,
            true,
            `expected ${priority} to be accepted`
        );
    }

    for (const query of [
        { priority: "URGENT" },
        { priority: null },
        { sortBy: "title" },
        { sortBy: "priority desc" },
        { sortOrder: "random" },
        { sortOrder: ["asc"] },
        { unexpected: "value" }
    ]) {
        assert.equal(
            projectListQuerySchema.safeParse(query).success,
            false,
            `expected ${JSON.stringify(query)} to be rejected`
        );
    }
});

test("rejects invalid pagination values and limits above 100", () => {
    for (const page of ["0", "-1", "1.5", "one", "9007199254740992"]) {
        assert.equal(
            projectListQuerySchema.safeParse({ page, limit: "10" }).success,
            false,
            `expected page ${page} to be rejected`
        );
    }

    for (const limit of ["0", "-1", "1.5", "101"]) {
        assert.equal(
            projectListQuerySchema.safeParse({ page: "1", limit }).success,
            false,
            `expected limit ${limit} to be rejected`
        );
    }
});

test("rejects pagination offsets that exceed the safe integer range", () => {
    assert.equal(
        projectListQuerySchema.safeParse({
            page: "9007199254740991",
            limit: "100"
        }).success,
        false
    );
});

test("validates project ID parameters as UUIDs", () => {
    assert.equal(
        projectIdParamsSchema.safeParse({
            id: "c727c26e-9c70-4b99-99fd-d738a967f214"
        }).success,
        true
    );
    assert.equal(
        projectIdParamsSchema.safeParse({ id: "not-a-uuid" }).success,
        false
    );
});

test("validates dedicated SkillSync project priority updates strictly", () => {
    for (const priority of ["LOW", "MEDIUM", "HIGH", "CRITICAL"]) {
        assert.deepEqual(
            updateProjectPrioritySchema.parse({ priority }),
            { priority }
        );
    }

    for (const body of [
        {},
        { priority: null },
        { priority: "URGENT" },
        { priority: "high" },
        { priority: "HIGH", title: "Not allowed" },
        { priority: "HIGH", managerId: "c727c26e-9c70-4b99-99fd-d738a967f214" },
        { priority: "HIGH", status: "COMPLETED" },
        { priority: "HIGH", progress: 100 },
        { priority: "HIGH", deadline: "2027-01-01T00:00:00.000Z" }
    ]) {
        assert.equal(
            updateProjectPrioritySchema.safeParse(body).success,
            false,
            `expected ${JSON.stringify(body)} to be rejected`
        );
    }
});

test("validates offset-qualified deadline updates and transforms them to Date instances", () => {
    const parsed = updateProjectDeadlineSchema.parse({
        deadline: "2026-12-03T12:00:00+02:00"
    });

    assert.deepEqual(parsed, {
        deadline: new Date("2026-12-03T10:00:00.000Z")
    });
});

test("rejects missing, null, timezone-free, invalid, and unknown deadline fields", () => {
    for (const body of [
        {},
        { deadline: null },
        { deadline: "2026-12-03T12:00:00" },
        { deadline: "not-a-date" },
        { deadline: "2026-02-30T12:00:00Z" },
        { deadline: "2026-12-03T12:00:00Z", startDate: "2026-12-01T12:00:00Z" },
        { deadline: "2026-12-03T12:00:00Z", status: "COMPLETED" },
        { deadline: "2026-12-03T12:00:00Z", priority: "HIGH" }
    ]) {
        assert.equal(
            updateProjectDeadlineSchema.safeParse(body).success,
            false,
            `expected ${JSON.stringify(body)} to be rejected`
        );
    }
});

// This verifies the SkillSync PATCH schema stays partial and independent of POST defaults.
test("validates SkillSync skill update keys, optional fields, and constraints", () => {
    assert.deepEqual(
        projectSkillParamsSchema.parse({
            id: "c727c26e-9c70-4b99-99fd-d738a967f214",
            skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
        }),
        {
            id: "c727c26e-9c70-4b99-99fd-d738a967f214",
            skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
        }
    );
    assert.equal(projectSkillParamsSchema.safeParse({
        id: "invalid-id",
        skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
    }).success, false);
    assert.equal(projectSkillParamsSchema.safeParse({
        id: "c727c26e-9c70-4b99-99fd-d738a967f214",
        skillId: "invalid-id"
    }).success, false);

    assert.deepEqual(updateProjectSkillSchema.parse({
        minProficiency: "ADVANCED"
    }), { minProficiency: "ADVANCED" });
    assert.deepEqual(updateProjectSkillSchema.parse({
        requiredCount: 4
    }), { requiredCount: 4 });

    for (const body of [
        {},
        { minProficiency: "MASTER" },
        { requiredCount: 0 },
        { requiredCount: -1 },
        { requiredCount: 1.5 },
        { requiredCount: 2_147_483_648 },
        { id: "c727c26e-9c70-4b99-99fd-d738a967f214" },
        { projectId: "c727c26e-9c70-4b99-99fd-d738a967f214" },
        { skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc" },
        { status: "PLANNING" }
    ]) {
        assert.equal(updateProjectSkillSchema.safeParse(body).success, false);
    }
});

// Manager tests ensure only an active MANAGER employee can be assigned during SkillSync creation.
test("rejects an employee whose User role is not MANAGER", async () => {
    const { prisma, calls } = createPrismaMock({
        manager: {
            ...activeManager,
            user: { role: "EMPLOYEE", isActive: true }
        }
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.createProject(projectInput),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 422);
            assert.equal(error.code, "INVALID_MANAGER");
            return true;
        }
    );
    assert.equal(calls.create.length, 0);
});

test("rejects a manager whose User account is inactive", async () => {
    const { prisma, calls } = createPrismaMock({
        manager: {
            ...activeManager,
            user: { role: "MANAGER", isActive: false }
        }
    });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.createProject(projectInput),
        (error) => {
            assert.ok(error instanceof ProjectServiceError);
            assert.equal(error.statusCode, 422);
            assert.equal(error.code, "INVALID_MANAGER");
            return true;
        }
    );
    assert.equal(calls.create.length, 0);
});

test("propagates unexpected errors from the manager lookup", async () => {
    const databaseError = new Error("database unavailable");
    const { prisma } = createPrismaMock({ findUniqueError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.createProject(projectInput),
        (error) => error === databaseError
    );
});

test("propagates unexpected errors from project creation", async () => {
    const databaseError = new Error("unexpected create failure");
    const { prisma } = createPrismaMock({ createError: databaseError });
    const service = createProjectService(prisma);

    await assert.rejects(
        service.createProject(projectInput),
        (error) => error === databaseError
    );
});
