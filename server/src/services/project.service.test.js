import assert from "node:assert/strict";
import test from "node:test";
import {
    createProjectService,
    ProjectServiceError
} from "./project.service.js";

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

function createPrismaMock({
    manager = activeManager,
    findUniqueError,
    createError,
    createdProject
} = {}) {
    const calls = {
        findUnique: [],
        create: []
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
                }
            }
        }
    };
}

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
