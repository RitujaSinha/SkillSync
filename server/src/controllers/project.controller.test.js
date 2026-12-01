import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createProject, getProjectById, listProjects } from "./project.controller.js";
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
    project = null
} = {}) {
    return {
        project: {
            findMany: async () => projects,
            count: async () => total,
            findUnique: async () => project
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

test("retrieval authorization remains fail-closed with creation bypass enabled", async () => {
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
            }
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

        assert.equal(listResponse.status, 401);
        assert.equal(detailResponse.status, 401);
        assert.equal((await listResponse.json()).code, "UNAUTHENTICATED");
        assert.equal((await detailResponse.json()).code, "UNAUTHENTICATED");
        assert.equal(authenticatedListResponse.status, 503);
        assert.equal(authenticatedDetailResponse.status, 503);
        assert.equal(
            (await authenticatedListResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
        );
        assert.equal(
            (await authenticatedDetailResponse.json()).code,
            "PROJECT_VISIBILITY_NOT_CONFIGURED"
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
