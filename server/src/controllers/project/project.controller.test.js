import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import {
    createProject,
    addProjectSkill,
    deleteProject,
    getProjectDeadlineInfo,
    getProjectById,
    listProjectSkills,
    listProjects,
    removeProjectSkill,
    updateProject,
    updateProjectDeadline,
    updateProjectPriority,
    updateProjectSkill
} from "./project.controller.js";
import projectRouter from "../../routes/project/project.routes.js";
import { createProjectSkillSchema } from "../../validators/project/project.validator.js";

const validProjectId = "c727c26e-9c70-4b99-99fd-d738a967f214";

const projectRouteTestIdentities = {
    valid: {
        userId: "authenticated-test-user",
        employeeId: null,
        role: "EMPLOYEE"
    },
    manager: {
        userId: "manager-account",
        employeeId: "manager-employee",
        role: "MANAGER"
    },
    admin: {
        userId: "admin-account",
        employeeId: null,
        role: "ADMIN"
    },
    legacy: { id: "legacy-test-user" },
    missingUserId: { employeeId: null, role: "EMPLOYEE" },
    missingEmployeeId: { userId: "test-user", role: "EMPLOYEE" },
    malformedEmployeeId: { userId: "test-user", employeeId: 42, role: "EMPLOYEE" },
    invalidRole: { userId: "test-user", employeeId: null, role: "OWNER" }
};

/** Supplies only the Express response methods exercised by SkillSync controller tests. */
function createResponse() {
    return {
        statusCode: 200,
        body: undefined,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        },
        end() {
            this.ended = true;
            return this;
        }
    };
}

/** Injects SkillSync request fields and the shared Prisma dependency through Express app locals. */
function createRequest({ body = {}, params = {}, query = {}, prisma } = {}) {
    return {
        body,
        params,
        query,
        app: { locals: { prisma } }
    };
}

/** Test-only middleware assigns fixed req.user fixtures; runtime authorization ignores bodies and query identity. */
function createProjectRouteTestApp(prisma) {
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        const identityName = req.get("x-test-identity");

        if (Object.prototype.hasOwnProperty.call(projectRouteTestIdentities, identityName)) {
            req.user = projectRouteTestIdentities[identityName];
        }

        next();
    });
    app.locals.prisma = prisma;
    app.use("/api/projects", projectRouter);
    return app;
}

function listenForProjectRouteTest(app) {
    return new Promise((resolve) => {
        const server = app.listen(0, () => resolve(server));
    });
}

/** Provides isolated project Prisma methods for SkillSync controller response tests. */
function createPrisma({
    projects = [],
    total = 0,
    project = null,
    updatedProject = null
} = {}) {
    return {
        project: {
            findMany: async () => projects,
            count: async () => total,
            findUnique: async () => project,
            update: async () => updatedProject
        }
    };
}

/** Simulates the delete transaction and records whether SkillSync attempted a deletion. */
function createDeletePrisma({
    counts = { tasks: 0, requiredSkills: 0, allocations: 0 },
    projectExists = true
} = {}) {
    const calls = { delete: 0 };
    const tx = {
        project: {
            findUnique: async () => projectExists
                ? { id: validProjectId, _count: counts }
                : null,
            delete: async () => {
                calls.delete += 1;
                return { id: validProjectId };
            }
        }
    };

    return {
        calls,
        prisma: {
            project: {
                findUnique: async () => null,
                delete: async () => ({ id: validProjectId })
            },
            $transaction: async (callback, options) => {
                calls.options = options;
                return callback(tx);
            }
        }
    };
}

/** Mocks SkillSync project-skill database calls, including update and retrieval errors. */
function createProjectSkillPrisma({
    projectExists = true,
    skillExists = true,
    createError,
    updateError,
    updateResult,
    deleteError,
    deleteResult = { id: "project-skill-id" },
    requirements = [],
    requirementFindManyError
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
                return projectExists ? { id: args.where.id } : null;
            }
        },
        skill: {
            async findUnique(args) {
                calls.skillFindUnique.push(args);
                return skillExists
                    ? {
                        id: args.where.id,
                        name: "PostgreSQL",
                        category: "Database"
                    }
                    : null;
            }
        },
        projectSkill: {
            async create(args) {
                calls.create.push(args);

                if (createError) {
                    throw createError;
                }

                return {
                    id: "project-skill-id",
                    ...args.data,
                    skill: {
                        id: args.data.skillId,
                        name: "PostgreSQL",
                        category: "Database"
                    }
                };
            },
            async update(args) {
                calls.update.push(args);

                if (updateError) {
                    throw updateError;
                }

                return updateResult ?? {
                    id: "project-skill-id",
                    projectId: args.where.projectId_skillId.projectId,
                    skillId: args.where.projectId_skillId.skillId,
                    minProficiency: args.data.minProficiency ?? "INTERMEDIATE",
                    requiredCount: args.data.requiredCount ?? 1,
                    skill: {
                        id: args.where.projectId_skillId.skillId,
                        name: "PostgreSQL",
                        category: "Database"
                    }
                };
            },
            async delete(args) {
                calls.delete.push(args);

                if (deleteError) {
                    throw deleteError;
                }

                return deleteResult;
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

// SkillSync project-read tests verify pagination, safe response shapes, and missing dependencies.
test("returns a successful project listing from the controller", async () => {
    const projects = [{ id: validProjectId, title: "ResourceFlow" }];
    const req = createRequest({
        query: { page: "2", limit: "5" },
        prisma: createPrisma({ projects, total: 6 })
    });
    const res = createResponse();

    await listProjects(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        data: {
            projects,
            pagination: {
                page: 2,
                limit: 5,
                total: 6,
                totalPages: 2
            }
        }
    });
});

test("passes priority filtering and sorting through the project-list controller", async () => {
    let findManyArgs;
    let countArgs;
    const req = createRequest({
        query: {
            priority: "HIGH",
            sortBy: "priority",
            sortOrder: "asc"
        },
        prisma: {
            project: {
                async findMany(args) {
                    findManyArgs = args;
                    return [];
                },
                async count(...args) {
                    countArgs = args;
                    return 0;
                }
            }
        }
    });
    const res = createResponse();

    await listProjects(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(findManyArgs.where, { priority: "HIGH" });
    assert.deepEqual(findManyArgs.orderBy, [
        { priority: "asc" },
        { createdAt: "desc" },
        { id: "desc" }
    ]);
    assert.deepEqual(countArgs, [{ where: { priority: "HIGH" } }]);
});

test("returns a successful project detail from the controller", async () => {
    const project = {
        id: validProjectId,
        title: "ResourceFlow"
    };
    const req = createRequest({
        params: { id: validProjectId },
        prisma: createPrisma({ project })
    });
    const res = createResponse();

    await getProjectById(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        data: { project }
    });
});

test("returns 400 for invalid pagination", async () => {
    const req = createRequest({
        query: { page: "0" },
        prisma: createPrisma()
    });
    const res = createResponse();

    await listProjects(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("returns 400 for an invalid project UUID", async () => {
    const req = createRequest({
        params: { id: "invalid-id" },
        prisma: createPrisma()
    });
    const res = createResponse();

    await getProjectById(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("returns 404 when the requested project does not exist", async () => {
    const req = createRequest({
        params: { id: validProjectId },
        prisma: createPrisma({ project: null })
    });
    const res = createResponse();

    await getProjectById(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_NOT_FOUND");
});

test("returns 503 when required Prisma methods are unavailable", async () => {
    const req = createRequest({
        query: {},
        prisma: { project: { findMany: async () => [] } }
    });
    const res = createResponse();

    await listProjects(req, res);

    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
});

// SkillSync project-update tests cover partial validation, structured errors, and Prisma availability.
test("returns a successful project update response", async () => {
    const updatedProject = {
        id: validProjectId,
        title: "Revised title",
        description: "Existing description"
    };
    const req = createRequest({
        params: { id: validProjectId },
        body: { title: "Revised title" },
        prisma: createPrisma({ updatedProject })
    });
    const res = createResponse();

    await updateProject(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        message: "Project updated successfully.",
        data: { project: updatedProject }
    });
});

test("returns 400 for an empty project update body", async () => {
    const req = createRequest({
        params: { id: validProjectId },
        body: {},
        prisma: createPrisma()
    });
    const res = createResponse();

    await updateProject(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("rejects blank update titles and descriptions", async () => {
    for (const body of [{ title: "   " }, { description: "   " }]) {
        const req = createRequest({
            params: { id: validProjectId },
            body,
            prisma: createPrisma()
        });
        const res = createResponse();

        await updateProject(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
    }
});

test("rejects invalid project IDs for updates", async () => {
    const req = createRequest({
        params: { id: "invalid-id" },
        body: { title: "Revised title" },
        prisma: createPrisma()
    });
    const res = createResponse();

    await updateProject(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("rejects unknown and protected update fields", async () => {
    for (const body of [
        { title: "Revised title", unknownField: true },
        { status: "COMPLETED" },
        { managerId: validProjectId },
        { priority: "CRITICAL" },
        { deadline: "2027-01-01T00:00:00.000Z" },
        { progress: 100 },
        { createdAt: "2026-01-01T00:00:00.000Z" },
        { title: "x".repeat(151) }
    ]) {
        const req = createRequest({
            params: { id: validProjectId },
            body,
            prisma: createPrisma()
        });
        const res = createResponse();

        await updateProject(req, res);

        assert.equal(res.statusCode, 400, `expected rejection for ${Object.keys(body).join(", ")}`);
        assert.equal(res.body.code, "VALIDATION_ERROR");
    }
});

test("returns 503 when the Prisma update method is unavailable", async () => {
    const req = createRequest({
        params: { id: validProjectId },
        body: { title: "Revised title" },
        prisma: { project: { findUnique: async () => null } }
    });
    const res = createResponse();

    await updateProject(req, res);

    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
});

test("updates a project deadline and returns the selected project", async () => {
    const deadline = new Date("2026-12-10T12:00:00.000Z");
    const updatedProject = {
        id: validProjectId,
        startDate: new Date("2026-12-01T10:00:00.000Z"),
        deadline,
        status: "IN_PROGRESS"
    };
    const calls = { findUnique: [], update: [] };
    const req = createRequest({
        params: { id: validProjectId },
        body: { deadline: "2026-12-10T14:00:00+02:00" },
        prisma: {
            project: {
                async findUnique(args) {
                    calls.findUnique.push(args);
                    return {
                        id: validProjectId,
                        startDate: updatedProject.startDate,
                        status: "IN_PROGRESS"
                    };
                },
                async update(args) {
                    calls.update.push(args);
                    return updatedProject;
                }
            }
        }
    });
    const res = createResponse();

    await updateProjectDeadline(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        message: "Project deadline updated successfully.",
        data: { project: updatedProject }
    });
    assert.deepEqual(calls.update[0].data, { deadline });
});

test("rejects invalid deadline params and bodies before reaching Prisma", async () => {
    const requests = [
        { params: { id: "invalid-id" }, body: { deadline: "2026-12-10T12:00:00Z" } },
        { params: { id: validProjectId }, body: {} },
        { params: { id: validProjectId }, body: { deadline: null } },
        { params: { id: validProjectId }, body: { deadline: "2026-12-10T12:00:00" } },
        { params: { id: validProjectId }, body: { deadline: "invalid" } },
        {
            params: { id: validProjectId },
            body: { deadline: "2026-12-10T12:00:00Z", startDate: "2026-12-01T12:00:00Z" }
        },
        { params: { id: validProjectId }, body: { deadline: "2026-12-10T12:00:00Z", status: "DONE" } }
    ];

    for (const { params, body } of requests) {
        let databaseCalls = 0;
        const req = createRequest({
            params,
            body,
            prisma: {
                project: {
                    async findUnique() {
                        databaseCalls += 1;
                        return null;
                    },
                    async update() {
                        databaseCalls += 1;
                        return null;
                    }
                }
            }
        });
        const res = createResponse();

        await updateProjectDeadline(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
        assert.equal(databaseCalls, 0);
    }
});

test("requires both project lookup and update methods for deadline changes", async () => {
    for (const prisma of [
        undefined,
        { project: {} },
        { project: { findUnique: async () => null } },
        { project: { update: async () => null } }
    ]) {
        const req = createRequest({
            params: { id: validProjectId },
            body: { deadline: "2026-12-10T12:00:00Z" },
            prisma
        });
        const res = createResponse();

        await updateProjectDeadline(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("returns service validation conflicts for completed projects and invalid date order", async () => {
    const startDate = new Date("2026-12-01T10:00:00.000Z");
    const cases = [
        {
            status: "COMPLETED",
            deadline: "2026-12-10T10:00:00Z",
            expectedStatus: 409,
            expectedCode: "PROJECT_ALREADY_COMPLETED"
        },
        {
            status: "PLANNING",
            deadline: "2026-11-30T10:00:00Z",
            expectedStatus: 422,
            expectedCode: "INVALID_PROJECT_DEADLINE"
        }
    ];

    for (const item of cases) {
        const req = createRequest({
            params: { id: validProjectId },
            body: { deadline: item.deadline },
            prisma: {
                project: {
                    async findUnique() {
                        return {
                            id: validProjectId,
                            startDate,
                            status: item.status
                        };
                    },
                    async update() {
                        assert.fail("invalid deadline requests must not update");
                    }
                }
            }
        });
        const res = createResponse();

        await updateProjectDeadline(req, res);

        assert.equal(res.statusCode, item.expectedStatus);
        assert.equal(res.body.code, item.expectedCode);
    }
});

test("returns current derived deadline information for a project", async () => {
    const deadline = new Date("2026-12-10T12:00:00.000Z");
    const startDate = new Date("2026-12-01T12:00:00.000Z");
    const req = createRequest({
        params: { id: validProjectId },
        prisma: {
            project: {
                async findUnique() {
                    return {
                        id: validProjectId,
                        startDate,
                        deadline,
                        status: "COMPLETED"
                    };
                }
            }
        }
    });
    const res = createResponse();

    await getProjectDeadlineInfo(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.deadlineInfo.projectId, validProjectId);
    assert.equal(res.body.data.deadlineInfo.startDate, startDate);
    assert.equal(res.body.data.deadlineInfo.projectStatus, "COMPLETED");
    assert.equal(res.body.data.deadlineInfo.deadline, deadline);
    assert.ok(res.body.data.deadlineInfo.evaluatedAt instanceof Date);
    assert.equal(res.body.data.deadlineInfo.isOverdue, false);
    assert.equal(res.body.data.deadlineInfo.deadlineStatus, "COMPLETED");
});

test("validates deadline retrieval UUIDs and reports missing Prisma dependencies", async () => {
    const invalidRequest = createRequest({
        params: { id: "invalid-id" },
        prisma: { project: { findUnique: async () => null } }
    });
    const invalidResponse = createResponse();

    await getProjectDeadlineInfo(invalidRequest, invalidResponse);

    assert.equal(invalidResponse.statusCode, 400);
    assert.equal(invalidResponse.body.code, "VALIDATION_ERROR");

    for (const prisma of [undefined, { project: {} }]) {
        const req = createRequest({
            params: { id: validProjectId },
            prisma
        });
        const res = createResponse();

        await getProjectDeadlineInfo(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("returns 404 when deadline information project is missing", async () => {
    const req = createRequest({
        params: { id: validProjectId },
        prisma: {
            project: {
                async findUnique() {
                    return null;
                }
            }
        }
    });
    const res = createResponse();

    await getProjectDeadlineInfo(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_NOT_FOUND");
});

test("returns 404 for Prisma P2025 during project update", async () => {
    const req = createRequest({
        params: { id: validProjectId },
        body: { title: "Revised title" },
        prisma: {
            project: {
                update: async () => {
                    throw Object.assign(new Error("not found"), {
                        code: "P2025"
                    });
                }
            }
        }
    });
    const res = createResponse();

    await updateProject(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_NOT_FOUND");
});

test("returns the updated project from the dedicated priority endpoint", async () => {
    const updatedProject = {
        id: validProjectId,
        title: "ResourceFlow",
        priority: "HIGH"
    };
    const calls = [];
    const req = createRequest({
        params: { id: validProjectId },
        body: { priority: "HIGH" },
        prisma: {
            project: {
                async update(args) {
                    calls.push(args);
                    return updatedProject;
                }
            }
        }
    });
    const res = createResponse();

    await updateProjectPriority(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        message: "Project priority updated successfully.",
        data: { project: updatedProject }
    });
    assert.deepEqual(calls.map(({ where, data }) => ({ where, data })), [{
        where: { id: validProjectId },
        data: { priority: "HIGH" }
    }]);
});

test("rejects invalid project IDs and priority update bodies", async () => {
    const requests = [
        { params: { id: "invalid-id" }, body: { priority: "HIGH" } },
        { params: { id: validProjectId }, body: {} },
        { params: { id: validProjectId }, body: { priority: null } },
        { params: { id: validProjectId }, body: { priority: "URGENT" } },
        { params: { id: validProjectId }, body: { priority: "HIGH", title: "No" } },
        { params: { id: validProjectId }, body: { priority: "HIGH", status: "DONE" } }
    ];

    for (const { params, body } of requests) {
        let updateCalls = 0;
        const req = createRequest({
            params,
            body,
            prisma: {
                project: {
                    async update() {
                        updateCalls += 1;
                        return {};
                    }
                }
            }
        });
        const res = createResponse();

        await updateProjectPriority(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
        assert.equal(updateCalls, 0);
    }
});

test("returns 503 when Prisma or project.update is unavailable for priority changes", async () => {
    for (const prisma of [undefined, { project: {} }, { project: { update: null } }]) {
        const req = createRequest({
            params: { id: validProjectId },
            body: { priority: "HIGH" },
            prisma
        });
        const res = createResponse();

        await updateProjectPriority(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

// SkillSync project-delete tests check no-content success and guarded failure responses.
test("returns 204 with no body after successful deletion", async () => {
    const { prisma, calls } = createDeletePrisma();
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await deleteProject(req, res);

    assert.equal(res.statusCode, 204);
    assert.equal(res.ended, true);
    assert.equal(res.body, undefined);
    assert.equal(calls.delete, 1);
    assert.deepEqual(calls.options, { isolationLevel: "Serializable" });
});

test("returns 400 for an invalid deletion UUID", async () => {
    const req = createRequest({
        params: { id: "invalid-id" },
        prisma: createDeletePrisma().prisma
    });
    const res = createResponse();

    await deleteProject(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("returns 503 when transaction or project deletion dependencies are missing", async () => {
    const unavailableClients = [
        { project: { findUnique: async () => null, delete: async () => null } },
        { $transaction: async () => null, project: { delete: async () => null } },
        { $transaction: async () => null, project: { findUnique: async () => null } }
    ];

    for (const prisma of unavailableClients) {
        const req = createRequest({
            params: { id: validProjectId },
            prisma
        });
        const res = createResponse();

        await deleteProject(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("returns 409 when project dependencies block deletion", async () => {
    const { prisma, calls } = createDeletePrisma({
        counts: { tasks: 1, requiredSkills: 0, allocations: 0 }
    });
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await deleteProject(req, res);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "PROJECT_HAS_DEPENDENCIES");
    assert.equal(calls.delete, 0);
});

test("returns 404 when Prisma reports a project missing during deletion", async () => {
    const { prisma } = createDeletePrisma({
        projectExists: false
    });
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await deleteProject(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_NOT_FOUND");
});

// SkillSync skill-requirement controller tests verify create, read, and partial-update contracts.
test("returns 201 with project skill requirement and schema defaults", async () => {
    const { prisma, calls } = createProjectSkillPrisma();
    const req = createRequest({
        params: { id: validProjectId },
        body: { skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc" },
        prisma
    });
    const res = createResponse();

    await addProjectSkill(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.requirement.minProficiency, "INTERMEDIATE");
    assert.equal(res.body.data.requirement.requiredCount, 1);
    assert.deepEqual(calls.create[0].data, {
        projectId: validProjectId,
        skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc",
        minProficiency: "INTERMEDIATE",
        requiredCount: 1
    });
    assert.deepEqual(res.body.data.requirement.skill, {
        id: "72a75ad1-c78a-4998-98fa-7834bb26e5bc",
        name: "PostgreSQL",
        category: "Database"
    });
});

test("returns project skill requirements with a 200 response", async () => {
    const requirements = [{
        id: "project-skill-id",
        projectId: validProjectId,
        skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc",
        minProficiency: "INTERMEDIATE",
        requiredCount: 1,
        skill: {
            id: "72a75ad1-c78a-4998-98fa-7834bb26e5bc",
            name: "PostgreSQL",
            category: "Database"
        }
    }];
    const { prisma, calls } = createProjectSkillPrisma({ requirements });
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await listProjectSkills(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        data: { requirements }
    });
    assert.deepEqual(calls.requirementFindMany, [{
        where: { projectId: validProjectId },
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
});

test("returns an empty requirements array for a project without requirements", async () => {
    const { prisma } = createProjectSkillPrisma({ requirements: [] });
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await listProjectSkills(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        data: { requirements: [] }
    });
});

// This confirms SkillSync returns the updated safe selection and only the requested change.
test("returns 200 with the updated SkillSync requirement", async () => {
    const skillId = "72a75ad1-c78a-4998-98fa-7834bb26e5bc";
    const requirement = {
        id: "project-skill-id",
        projectId: validProjectId,
        skillId,
        minProficiency: "EXPERT",
        requiredCount: 1,
        skill: {
            id: skillId,
            name: "PostgreSQL",
            category: "Database"
        }
    };
    const { prisma, calls } = createProjectSkillPrisma({
        updateResult: requirement
    });
    const req = createRequest({
        params: { id: validProjectId, skillId },
        body: { minProficiency: "EXPERT" },
        prisma
    });
    const res = createResponse();

    await updateProjectSkill(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
        success: true,
        message: "Project skill requirement updated successfully.",
        data: { requirement }
    });
    assert.deepEqual(calls.update[0].where, {
        projectId_skillId: {
            projectId: validProjectId,
            skillId
        }
    });
    assert.deepEqual(calls.update[0].data, {
        minProficiency: "EXPERT"
    });
});

test("removes a project skill and returns an empty 204 response", async () => {
    const skillId = "72a75ad1-c78a-4998-98fa-7834bb26e5bc";
    const { prisma, calls } = createProjectSkillPrisma();
    const req = createRequest({
        params: { id: validProjectId, skillId },
        prisma
    });
    const res = createResponse();

    await removeProjectSkill(req, res);

    assert.equal(res.statusCode, 204);
    assert.equal(res.ended, true);
    assert.equal(res.body, undefined);
    assert.deepEqual(calls.delete, [{
        where: {
            projectId_skillId: {
                projectId: validProjectId,
                skillId
            }
        },
        select: { id: true }
    }]);
    assert.equal(calls.projectFindUnique.length, 0);
    assert.equal(calls.skillFindUnique.length, 0);
});

test("rejects invalid project and skill UUIDs before deletion", async () => {
    const validSkillId = "72a75ad1-c78a-4998-98fa-7834bb26e5bc";
    const invalidParams = [
        { id: "invalid-id", skillId: validSkillId },
        { id: validProjectId, skillId: "invalid-id" }
    ];

    for (const params of invalidParams) {
        const { prisma, calls } = createProjectSkillPrisma();
        const req = createRequest({ params, prisma });
        const res = createResponse();

        await removeProjectSkill(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
        assert.equal(calls.delete.length, 0);
    }
});

test("returns 503 when Prisma or the project skill delete method is unavailable", async () => {
    const validSkillId = "72a75ad1-c78a-4998-98fa-7834bb26e5bc";
    const unavailableDependencies = [
        undefined,
        { projectSkill: {} },
        { projectSkill: { delete: null } }
    ];

    for (const prisma of unavailableDependencies) {
        const req = createRequest({
            params: { id: validProjectId, skillId: validSkillId },
            prisma
        });
        const res = createResponse();

        await removeProjectSkill(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("returns the structured 404 response when the requirement is missing", async () => {
    const { prisma } = createProjectSkillPrisma({
        deleteError: Object.assign(new Error("record not found"), {
            code: "P2025"
        })
    });
    const req = createRequest({
        params: {
            id: validProjectId,
            skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
        },
        prisma
    });
    const res = createResponse();

    await removeProjectSkill(req, res);

    assert.equal(res.statusCode, 404);
    assert.deepEqual(res.body, {
        success: false,
        code: "PROJECT_SKILL_NOT_FOUND",
        message: "The specified project skill requirement was not found."
    });
});

// SkillSync rejects malformed URL identities and bodies before any database update is attempted.
test("rejects invalid SkillSync skill update IDs and bodies", async () => {
    const skillId = "72a75ad1-c78a-4998-98fa-7834bb26e5bc";
    const invalidRequests = [
        { params: { id: "invalid-id", skillId }, body: { requiredCount: 2 } },
        { params: { id: validProjectId, skillId: "invalid-id" }, body: { requiredCount: 2 } },
        { params: { id: validProjectId, skillId }, body: {} },
        { params: { id: validProjectId, skillId }, body: { minProficiency: "MASTER" } },
        { params: { id: validProjectId, skillId }, body: { requiredCount: 0 } },
        { params: { id: validProjectId, skillId }, body: { requiredCount: -1 } },
        { params: { id: validProjectId, skillId }, body: { requiredCount: 1.5 } },
        { params: { id: validProjectId, skillId }, body: { requiredCount: 2_147_483_648 } },
        { params: { id: validProjectId, skillId }, body: { id: validProjectId } },
        { params: { id: validProjectId, skillId }, body: { projectId: validProjectId } },
        { params: { id: validProjectId, skillId }, body: { skillId } },
        { params: { id: validProjectId, skillId }, body: { status: "PLANNING" } }
    ];

    for (const invalidRequest of invalidRequests) {
        const { prisma, calls } = createProjectSkillPrisma();
        const req = createRequest({ ...invalidRequest, prisma });
        const res = createResponse();

        await updateProjectSkill(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
        assert.equal(calls.update.length, 0);
    }
});

test("returns 404 when Prisma reports a missing SkillSync requirement", async () => {
    const { prisma } = createProjectSkillPrisma({
        updateError: Object.assign(new Error("record not found"), {
            code: "P2025"
        })
    });
    const req = createRequest({
        params: {
            id: validProjectId,
            skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
        },
        body: { requiredCount: 2 },
        prisma
    });
    const res = createResponse();

    await updateProjectSkill(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_SKILL_NOT_FOUND");
});

test("returns 503 when the SkillSync update Prisma dependency is unavailable", async () => {
    for (const prisma of [undefined, { projectSkill: {} }]) {
        const req = createRequest({
            params: {
                id: validProjectId,
                skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc"
            },
            body: { requiredCount: 2 },
            prisma
        });
        const res = createResponse();

        await updateProjectSkill(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("rejects invalid project IDs when listing skill requirements", async () => {
    const { prisma, calls } = createProjectSkillPrisma();
    const req = createRequest({
        params: { id: "not-a-uuid" },
        prisma
    });
    const res = createResponse();

    await listProjectSkills(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
    assert.equal(calls.projectFindUnique.length, 0);
    assert.equal(calls.requirementFindMany.length, 0);
});

test("returns 404 for skill requirement listing when the project is missing", async () => {
    const { prisma, calls } = createProjectSkillPrisma({
        projectExists: false
    });
    const req = createRequest({
        params: { id: validProjectId },
        prisma
    });
    const res = createResponse();

    await listProjectSkills(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.code, "PROJECT_NOT_FOUND");
    assert.equal(calls.requirementFindMany.length, 0);
});

test("returns 503 when project skill listing Prisma dependencies are unavailable", async () => {
    const unavailableClients = [
        { project: { findUnique: async () => null } },
        {
            project: { findUnique: async () => null },
            projectSkill: {}
        }
    ];

    for (const prisma of unavailableClients) {
        const req = createRequest({
            params: { id: validProjectId },
            prisma
        });
        const res = createResponse();

        await listProjectSkills(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("accepts every proficiency level and the maximum Prisma Int count", () => {
    for (const minProficiency of [
        "BEGINNER",
        "INTERMEDIATE",
        "ADVANCED",
        "EXPERT"
    ]) {
        assert.equal(
            createProjectSkillSchema.safeParse({
                skillId: validProjectId,
                minProficiency,
                requiredCount: 2_147_483_647
            }).success,
            true
        );
    }
});

test("rejects invalid project IDs for project skill requirements", async () => {
    const { prisma } = createProjectSkillPrisma();
    const req = createRequest({
        params: { id: "invalid-id" },
        body: { skillId: validProjectId },
        prisma
    });
    const res = createResponse();

    await addProjectSkill(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, "VALIDATION_ERROR");
});

test("rejects invalid skill IDs, proficiency, counts and unknown fields", async () => {
    const invalidBodies = [
        { skillId: "invalid-id" },
        { skillId: validProjectId, minProficiency: "MASTER" },
        { skillId: validProjectId, requiredCount: 0 },
        { skillId: validProjectId, requiredCount: -1 },
        { skillId: validProjectId, requiredCount: 1.5 },
        { skillId: validProjectId, requiredCount: 2_147_483_648 },
        { skillId: validProjectId, extra: true }
    ];

    for (const body of invalidBodies) {
        const { prisma } = createProjectSkillPrisma();
        const req = createRequest({
            params: { id: validProjectId },
            body,
            prisma
        });
        const res = createResponse();

        await addProjectSkill(req, res);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, "VALIDATION_ERROR");
    }
});

test("returns 404 when the project or skill does not exist", async () => {
    for (const options of [{ projectExists: false }, { skillExists: false }]) {
        const { prisma } = createProjectSkillPrisma(options);
        const req = createRequest({
            params: { id: validProjectId },
            body: { skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc" },
            prisma
        });
        const res = createResponse();

        await addProjectSkill(req, res);

        assert.equal(res.statusCode, 404);
        assert.ok(["PROJECT_NOT_FOUND", "SKILL_NOT_FOUND"].includes(res.body.code));
    }
});

test("returns 409 for a duplicate project skill requirement", async () => {
    const { prisma } = createProjectSkillPrisma({
        createError: Object.assign(new Error("duplicate"), { code: "P2002" })
    });
    const req = createRequest({
        params: { id: validProjectId },
        body: { skillId: "72a75ad1-c78a-4998-98fa-7834bb26e5bc" },
        prisma
    });
    const res = createResponse();

    await addProjectSkill(req, res);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "PROJECT_SKILL_ALREADY_EXISTS");
});

test("returns 503 when project skill Prisma dependencies are unavailable", async () => {
    const unavailableClients = [
        { project: { findUnique: async () => null }, projectSkill: { create: async () => null } },
        { project: { findUnique: async () => null }, skill: { findUnique: async () => null } },
        { skill: { findUnique: async () => null }, projectSkill: { create: async () => null } }
    ];

    for (const prisma of unavailableClients) {
        const req = createRequest({
            params: { id: validProjectId },
            body: { skillId: validProjectId },
            prisma
        });
        const res = createResponse();

        await addProjectSkill(req, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.code, "PRISMA_CLIENT_UNAVAILABLE");
    }
});

test("preserves Feature 1.1 project creation validation message", async () => {
    const req = createRequest({
        body: {},
        prisma: createPrisma()
    });
    const res = createResponse();

    await createProject(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, "The project details are invalid.");
});

// SkillSync write guards must deny API access even when the creation-only development bypass is on.
test("retrieval and update authorization remain fail-closed with creation bypass enabled", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousCreateBypass = process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
    let databaseCalls = 0;
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        if (req.get("x-test-authenticated") === "true") {
            req.user = projectRouteTestIdentities.valid;
        }
        next();
    });
    app.locals.prisma = {
        project: {
            findMany: async () => {
                databaseCalls += 1;
                return [];
            },
            count: async () => {
                databaseCalls += 1;
                return 0;
            },
            findUnique: async () => {
                databaseCalls += 1;
                return null;
            },
            delete: async () => {
                databaseCalls += 1;
                return null;
            }
        },
        skill: {
            findUnique: async () => {
                databaseCalls += 1;
                return null;
            }
        },
        projectSkill: {
            create: async () => {
                databaseCalls += 1;
                return null;
            },
            update: async () => {
                databaseCalls += 1;
                return null;
            },
            delete: async () => {
                databaseCalls += 1;
                return { id: "project-skill-id" };
            },
            findMany: async () => {
                databaseCalls += 1;
                return [];
            }
        },
        $transaction: async () => {
            databaseCalls += 1;
            return null;
        }
    };
    app.use("/api/projects", projectRouter);
    const server = await new Promise((resolve) => {
        const listeningServer = app.listen(0, () => resolve(listeningServer));
    });

    process.env.NODE_ENV = "development";
    process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = "true";

    try {
        const address = server.address();
        const baseUrl = `http://127.0.0.1:${address.port}/api/projects`;
        const listResponse = await fetch(baseUrl);
        const detailResponse = await fetch(`${baseUrl}/${validProjectId}`);
        const deadlineUrl = `${baseUrl}/${validProjectId}/deadline`;
        const unauthenticatedDeadlineReadResponse = await fetch(deadlineUrl);
        const authenticatedDeadlineReadResponse = await fetch(deadlineUrl, {
            headers: { "x-test-authenticated": "true" }
        });
        const authenticatedListResponse = await fetch(baseUrl, {
            headers: { "x-test-authenticated": "true" }
        });
        const authenticatedDetailResponse = await fetch(
            `${baseUrl}/${validProjectId}`,
            { headers: { "x-test-authenticated": "true" } }
        );
        const patchUrl = `${baseUrl}/${validProjectId}`;
        const patchBody = JSON.stringify({ title: "Updated title" });
        const unauthenticatedPatchResponse = await fetch(patchUrl, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: patchBody
        });
        const authenticatedPatchResponse = await fetch(patchUrl, {
            method: "PATCH",
            headers: {
                "content-type": "application/json",
                "x-test-authenticated": "true"
            },
            body: patchBody
        });
        const priorityUrl = `${patchUrl}/priority`;
        const unauthenticatedPriorityResponse = await fetch(priorityUrl, {
            method: "PATCH"
        });
        const authenticatedPriorityResponse = await fetch(priorityUrl, {
            method: "PATCH",
            headers: { "x-test-authenticated": "true" }
        });
        const unauthenticatedDeadlineUpdateResponse = await fetch(deadlineUrl, {
            method: "PATCH"
        });
        const authenticatedDeadlineUpdateResponse = await fetch(deadlineUrl, {
            method: "PATCH",
            headers: { "x-test-authenticated": "true" }
        });
        const unauthenticatedDeleteResponse = await fetch(patchUrl, {
            method: "DELETE"
        });
        const authenticatedDeleteResponse = await fetch(patchUrl, {
            method: "DELETE",
            headers: { "x-test-authenticated": "true" }
        });
        const skillUrl = `${patchUrl}/skills`;
        const skillBody = JSON.stringify({ skillId: validProjectId });
        const unauthenticatedSkillReadResponse = await fetch(skillUrl);
        const authenticatedSkillReadResponse = await fetch(skillUrl, {
            headers: { "x-test-authenticated": "true" }
        });
        const unauthenticatedSkillResponse = await fetch(skillUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: skillBody
        });
        const authenticatedSkillResponse = await fetch(skillUrl, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-test-authenticated": "true"
            },
            body: skillBody
        });
        const skillUpdateUrl = `${skillUrl}/${validProjectId}`;
        const skillUpdateBody = JSON.stringify({ requiredCount: 2 });
        const unauthenticatedSkillUpdateResponse = await fetch(skillUpdateUrl, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: skillUpdateBody
        });
        const authenticatedSkillUpdateResponse = await fetch(skillUpdateUrl, {
            method: "PATCH",
            headers: {
                "content-type": "application/json",
                "x-test-authenticated": "true"
            },
            body: skillUpdateBody
        });
        const skillRemovalUrl = `${skillUrl}/${validProjectId}`;
        const unauthenticatedSkillRemovalResponse = await fetch(skillRemovalUrl, {
            method: "DELETE"
        });
        const authenticatedSkillRemovalResponse = await fetch(skillRemovalUrl, {
            method: "DELETE",
            headers: { "x-test-authenticated": "true" }
        });

        assert.equal(listResponse.status, 401);
        assert.equal(detailResponse.status, 401);
        assert.equal(unauthenticatedDeadlineReadResponse.status, 401);
        assert.equal((await listResponse.json()).code, "UNAUTHENTICATED");
        assert.equal((await detailResponse.json()).code, "UNAUTHENTICATED");
        assert.equal((await unauthenticatedDeadlineReadResponse.json()).code, "UNAUTHENTICATED");
        assert.equal(authenticatedListResponse.status, 503);
        assert.equal(authenticatedDetailResponse.status, 503);
        assert.equal(authenticatedDeadlineReadResponse.status, 503);
        assert.equal(unauthenticatedPatchResponse.status, 401);
        assert.equal(authenticatedPatchResponse.status, 503);
        assert.equal(unauthenticatedDeadlineUpdateResponse.status, 401);
        assert.equal(authenticatedDeadlineUpdateResponse.status, 503);
        assert.equal(unauthenticatedPriorityResponse.status, 401);
        assert.equal(authenticatedPriorityResponse.status, 503);
        assert.equal(unauthenticatedDeleteResponse.status, 401);
        assert.equal(authenticatedDeleteResponse.status, 503);
        assert.equal(unauthenticatedSkillResponse.status, 401);
        assert.equal(authenticatedSkillResponse.status, 503);
        assert.equal(unauthenticatedSkillReadResponse.status, 401);
        assert.equal(authenticatedSkillReadResponse.status, 503);
        assert.equal(unauthenticatedSkillUpdateResponse.status, 401);
        assert.equal(authenticatedSkillUpdateResponse.status, 503);
        assert.equal(unauthenticatedSkillRemovalResponse.status, 401);
        assert.equal(authenticatedSkillRemovalResponse.status, 503);
        assert.equal(
            (await authenticatedListResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
        );
        assert.equal(
            (await authenticatedDetailResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
        );
        assert.equal(
            (await authenticatedDeadlineReadResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedPatchResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedPatchResponse.json()).code,
            "PROJECT_UPDATE_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedPriorityResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedPriorityResponse.json()).code,
            "PROJECT_UPDATE_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedDeadlineUpdateResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedDeadlineUpdateResponse.json()).code,
            "PROJECT_UPDATE_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedDeleteResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedDeleteResponse.json()).code,
            "PROJECT_DELETE_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedSkillResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedSkillResponse.json()).code,
            "PROJECT_SKILL_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedSkillReadResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedSkillReadResponse.json()).code,
            "PROJECT_SKILL_READ_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedSkillUpdateResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedSkillUpdateResponse.json()).code,
            "PROJECT_SKILL_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(
            (await unauthenticatedSkillRemovalResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedSkillRemovalResponse.json()).code,
            "PROJECT_SKILL_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(databaseCalls, 0);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });

        if (previousNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = previousNodeEnv;
        }
        if (previousCreateBypass === undefined) {
            delete process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
        } else {
            process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = previousCreateBypass;
        }
    }
});

// Prevent malformed or legacy claims from reaching controllers, even with the create-only bypass enabled.
test("rejects legacy and malformed project identities, including during development bypass", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousCreateBypass = process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
    let databaseCalls = 0;
    const app = createProjectRouteTestApp({
        project: {
            findMany: async () => {
                databaseCalls += 1;
                return [];
            },
            create: async () => {
                databaseCalls += 1;
                return {};
            }
        }
    });
    const server = await listenForProjectRouteTest(app);

    process.env.NODE_ENV = "development";
    process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = "true";

    try {
        const baseUrl = `http://127.0.0.1:${server.address().port}/api/projects`;
        const invalidIdentities = [
            "legacy",
            "missingUserId",
            "missingEmployeeId",
            "malformedEmployeeId",
            "invalidRole"
        ];

        for (const identityName of invalidIdentities) {
            const response = await fetch(baseUrl, {
                headers: { "x-test-identity": identityName }
            });
            const skillRemovalResponse = await fetch(
                `${baseUrl}/${validProjectId}/skills/${validProjectId}`,
                {
                    method: "DELETE",
                    headers: { "x-test-identity": identityName }
                }
            );
            const priorityUpdateResponse = await fetch(
                `${baseUrl}/${validProjectId}/priority`,
                {
                    method: "PATCH",
                    headers: { "x-test-identity": identityName }
                }
            );
            const deadlineReadResponse = await fetch(
                `${baseUrl}/${validProjectId}/deadline`,
                { headers: { "x-test-identity": identityName } }
            );
            const deadlineUpdateResponse = await fetch(
                `${baseUrl}/${validProjectId}/deadline`,
                {
                    method: "PATCH",
                    headers: { "x-test-identity": identityName }
                }
            );

            assert.equal(response.status, 401, `${identityName} must not authenticate`);
            assert.equal((await response.json()).code, "UNAUTHENTICATED");
            assert.equal(
                skillRemovalResponse.status,
                401,
                `${identityName} must not authorize skill removal`
            );
            assert.equal((await skillRemovalResponse.json()).code, "UNAUTHENTICATED");
            assert.equal(
                priorityUpdateResponse.status,
                401,
                `${identityName} must not authorize priority updates`
            );
            assert.equal((await priorityUpdateResponse.json()).code, "UNAUTHENTICATED");
            assert.equal(deadlineReadResponse.status, 401);
            assert.equal((await deadlineReadResponse.json()).code, "UNAUTHENTICATED");
            assert.equal(deadlineUpdateResponse.status, 401);
            assert.equal((await deadlineUpdateResponse.json()).code, "UNAUTHENTICATED");
        }

        const legacyCreateResponse = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-test-identity": "legacy"
            },
            body: JSON.stringify({ title: "Not authorized" })
        });

        assert.equal(legacyCreateResponse.status, 401);
        assert.equal((await legacyCreateResponse.json()).code, "UNAUTHENTICATED");
        assert.equal(databaseCalls, 0);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });

        if (previousNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = previousNodeEnv;
        }
        if (previousCreateBypass === undefined) {
            delete process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
        } else {
            process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = previousCreateBypass;
        }
    }
});

// Prove that a valid identity or body-supplied identity cannot authorize arbitrary manager assignment.
test("denies project creation until creator roles and manager assignment are authorized", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousCreateBypass = process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
    let databaseCalls = 0;
    const app = createProjectRouteTestApp({
        employee: {
            findUnique: async () => {
                databaseCalls += 1;
                return null;
            }
        },
        project: {
            create: async () => {
                databaseCalls += 1;
                return {};
            }
        }
    });
    const server = await listenForProjectRouteTest(app);
    const body = {
        title: "Assignment policy test",
        description: "The creator must not choose another manager without authorization.",
        startDate: "2026-12-01T09:00:00.000Z",
        deadline: "2027-03-31T17:00:00.000Z",
        managerId: validProjectId,
        userId: "body-supplied-user",
        employeeId: validProjectId,
        role: "ADMIN"
    };

    process.env.NODE_ENV = "production";
    process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = "true";

    try {
        const baseUrl = `http://127.0.0.1:${server.address().port}/api/projects`;

        for (const identityName of ["valid", "manager", "admin"]) {
            const response = await fetch(baseUrl, {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    "x-test-identity": identityName
                },
                body: JSON.stringify(body)
            });

            assert.equal(response.status, 503, `${identityName} has no configured create policy`);
            assert.equal(
                (await response.json()).code,
                "PROJECT_CREATE_AUTHORIZATION_NOT_CONFIGURED"
            );
        }

        const forgedBodyIdentityResponse = await fetch(baseUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body)
        });

        assert.equal(forgedBodyIdentityResponse.status, 401);
        assert.equal((await forgedBodyIdentityResponse.json()).code, "UNAUTHENTICATED");
        assert.equal(databaseCalls, 0);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });

        if (previousNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = previousNodeEnv;
        }
        if (previousCreateBypass === undefined) {
            delete process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
        } else {
            process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = previousCreateBypass;
        }
    }
});

// Preserve the existing local escape hatch while ensuring it grants neither identity nor access to reads.
test("keeps the explicit development bypass limited to unauthenticated project creation", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousCreateBypass = process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
    const calls = [];
    const app = createProjectRouteTestApp({
        employee: {
            findUnique: async ({ where }) => {
                calls.push(["employee.findUnique", where.id]);
                return {
                    id: where.id,
                    user: { role: "MANAGER", isActive: true }
                };
            }
        },
        project: {
            create: async ({ data }) => {
                calls.push(["project.create", data.managerId]);
                return {
                    id: "created-project",
                    ...data,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };
            }
        }
    });
    const server = await listenForProjectRouteTest(app);

    process.env.NODE_ENV = "development";
    process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = "true";

    try {
        const baseUrl = `http://127.0.0.1:${server.address().port}/api/projects`;
        const requestBody = {
            title: "Development-only project",
            description: "Exercise the existing local creation bypass.",
            startDate: "2026-12-01T09:00:00.000Z",
            deadline: "2027-03-31T17:00:00.000Z",
            managerId: validProjectId
        };
        const listResponse = await fetch(baseUrl);
        const authenticatedCreateResponse = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-test-identity": "valid"
            },
            body: JSON.stringify(requestBody)
        });
        const bypassCreateResponse = await fetch(baseUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(requestBody)
        });
        const bypassSkillRemovalResponse = await fetch(
            `${baseUrl}/${validProjectId}/skills/${validProjectId}`,
            { method: "DELETE" }
        );
        const bypassPriorityUpdateResponse = await fetch(
            `${baseUrl}/${validProjectId}/priority`,
            { method: "PATCH" }
        );
        const bypassDeadlineReadResponse = await fetch(
            `${baseUrl}/${validProjectId}/deadline`
        );
        const bypassDeadlineUpdateResponse = await fetch(
            `${baseUrl}/${validProjectId}/deadline`,
            { method: "PATCH" }
        );

        assert.equal(listResponse.status, 401);
        assert.equal(authenticatedCreateResponse.status, 503);
        assert.equal(
            (await authenticatedCreateResponse.json()).code,
            "PROJECT_CREATE_AUTHORIZATION_NOT_CONFIGURED"
        );
        assert.equal(bypassCreateResponse.status, 201);
        assert.equal(bypassSkillRemovalResponse.status, 401);
        assert.equal(bypassPriorityUpdateResponse.status, 401);
        assert.equal(bypassDeadlineReadResponse.status, 401);
        assert.equal(bypassDeadlineUpdateResponse.status, 401);
        assert.equal(calls.length, 2);
        assert.deepEqual(calls, [
            ["employee.findUnique", validProjectId],
            ["project.create", validProjectId]
        ]);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });

        if (previousNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = previousNodeEnv;
        }
        if (previousCreateBypass === undefined) {
            delete process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
        } else {
            process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE = previousCreateBypass;
        }
    }
});
