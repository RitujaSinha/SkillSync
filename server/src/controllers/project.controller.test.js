import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import {
    createProject,
    deleteProject,
    getProjectById,
    listProjects,
    updateProject
} from "./project.controller.js";
import projectRouter from "../routes/project.routes.js";

const validProjectId = "c727c26e-9c70-4b99-99fd-d738a967f214";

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

function createRequest({ body = {}, params = {}, query = {}, prisma } = {}) {
    return {
        body,
        params,
        query,
        app: { locals: { prisma } }
    };
}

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

test("retrieval and update authorization remain fail-closed with creation bypass enabled", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousCreateBypass = process.env.ALLOW_UNAUTHENTICATED_PROJECT_CREATE;
    let databaseCalls = 0;
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        if (req.get("x-test-authenticated") === "true") {
            req.user = { id: "authenticated-test-user" };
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
        const unauthenticatedDeleteResponse = await fetch(patchUrl, {
            method: "DELETE"
        });
        const authenticatedDeleteResponse = await fetch(patchUrl, {
            method: "DELETE",
            headers: { "x-test-authenticated": "true" }
        });

        assert.equal(listResponse.status, 401);
        assert.equal(detailResponse.status, 401);
        assert.equal((await listResponse.json()).code, "UNAUTHENTICATED");
        assert.equal((await detailResponse.json()).code, "UNAUTHENTICATED");
        assert.equal(authenticatedListResponse.status, 503);
        assert.equal(authenticatedDetailResponse.status, 503);
        assert.equal(unauthenticatedPatchResponse.status, 401);
        assert.equal(authenticatedPatchResponse.status, 503);
        assert.equal(unauthenticatedDeleteResponse.status, 401);
        assert.equal(authenticatedDeleteResponse.status, 503);
        assert.equal(
            (await authenticatedListResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
        );
        assert.equal(
            (await authenticatedDetailResponse.json()).code,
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
            (await unauthenticatedDeleteResponse.json()).code,
            "UNAUTHENTICATED"
        );
        assert.equal(
            (await authenticatedDeleteResponse.json()).code,
            "PROJECT_DELETE_AUTHORIZATION_NOT_CONFIGURED"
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
