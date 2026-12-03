import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    createProjectApi,
    formatProjectApiError,
    ProjectApiError
} from "./project.api.js";

function jsonResponse(status, payload) {
    return {
        status,
        ok: status >= 200 && status < 300,
        async text() {
            return JSON.stringify(payload);
        }
    };
}

function createMockApi(responses, baseUrl = "https://skillsync.test/api/") {
    const calls = [];
    const fetchImpl = async (url, options) => {
        calls.push({ url, options });
        return responses.shift();
    };

    return {
        api: createProjectApi({ baseUrl, fetchImpl }),
        calls
    };
}

describe("SkillSync project API", () => {
    it("uses the local server by default and includes cookie credentials", async () => {
        const calls = [];
        const api = createProjectApi({
            fetchImpl: async (url, options) => {
                calls.push({ url, options });
                return jsonResponse(200, {
                    success: true,
                    data: { projects: [], pagination: {} }
                });
            }
        });

        await api.listProjects();

        assert.equal(calls[0].url, "http://localhost:3000/api/projects");
        assert.equal(calls[0].options.credentials, "include");
    });

    it("serializes supported list filters and returns project and pagination data", async () => {
        const { api, calls } = createMockApi([
            jsonResponse(200, {
                success: true,
                data: {
                    projects: [{ id: "p-1", title: "Workforce planning" }],
                    pagination: { page: 2, limit: 25, total: 26, totalPages: 2 }
                }
            })
        ]);

        const result = await api.listProjects({
            page: 2,
            limit: 25,
            priority: "HIGH",
            sortBy: "priority",
            sortOrder: "asc",
            ignored: undefined
        });

        assert.deepEqual(result, {
            projects: [{ id: "p-1", title: "Workforce planning" }],
            pagination: { page: 2, limit: 25, total: 26, totalPages: 2 }
        });
        assert.equal(
            calls[0].url,
            "https://skillsync.test/api/projects?page=2&limit=25&priority=HIGH&sortBy=priority&sortOrder=asc"
        );
        assert.equal(calls[0].options.method, "GET");
    });

    it("uses the verified endpoint, method, and body for every project operation", async () => {
        const project = { id: "p-1" };
        const requirement = { id: "ps-1" };
        const { api, calls } = createMockApi([
            jsonResponse(201, { success: true, data: { project } }),
            jsonResponse(200, { success: true, data: { projects: [], pagination: {} } }),
            jsonResponse(200, { success: true, data: { project } }),
            jsonResponse(200, { success: true, data: { project } }),
            { status: 204, ok: true, text() { throw new Error("204 body must not be read"); } },
            jsonResponse(201, { success: true, data: { requirement } }),
            jsonResponse(200, { success: true, data: { requirements: [requirement] } }),
            jsonResponse(200, { success: true, data: { requirement } }),
            { status: 204, ok: true, text() { throw new Error("204 body must not be read"); } },
            jsonResponse(200, { success: true, data: { project } }),
            jsonResponse(200, { success: true, data: { project } }),
            jsonResponse(200, { success: true, data: { deadlineInfo: { remainingDays: 4 } } })
        ]);

        await api.createProject({
            title: "Launch",
            description: "Delivery",
            managerId: "manager-1",
            priority: "HIGH",
            startDate: "2026-12-01T10:00:00.000Z",
            deadline: "2026-12-10T10:00:00.000Z"
        });
        await api.listProjects({ page: 1, limit: 10 });
        await api.getProjectById("p-1");
        await api.updateProject("p-1", { title: "Renamed" });
        assert.equal(await api.deleteProject("p-1"), null);
        await api.addProjectSkill("p-1", {
            skillId: "skill-1",
            minProficiency: "ADVANCED",
            requiredCount: 2
        });
        await api.listProjectSkills("p-1");
        await api.updateProjectSkill("p-1", "skill-1", { requiredCount: 3 });
        assert.equal(await api.removeProjectSkill("p-1", "skill-1"), null);
        await api.updateProjectPriority("p-1", "CRITICAL");
        await api.updateProjectDeadline("p-1", "2026-12-15T10:00:00.000Z");
        await api.getProjectDeadlineInfo("p-1");

        assert.deepEqual(calls.map(({ options }) => options.method || "GET"), [
            "POST", "GET", "GET", "PATCH", "DELETE", "POST",
            "GET", "PATCH", "DELETE", "PATCH", "PATCH", "GET"
        ]);
        assert.deepEqual(calls.map(({ url }) => url), [
            "https://skillsync.test/api/projects",
            "https://skillsync.test/api/projects?page=1&limit=10",
            "https://skillsync.test/api/projects/p-1",
            "https://skillsync.test/api/projects/p-1",
            "https://skillsync.test/api/projects/p-1",
            "https://skillsync.test/api/projects/p-1/skills",
            "https://skillsync.test/api/projects/p-1/skills",
            "https://skillsync.test/api/projects/p-1/skills/skill-1",
            "https://skillsync.test/api/projects/p-1/skills/skill-1",
            "https://skillsync.test/api/projects/p-1/priority",
            "https://skillsync.test/api/projects/p-1/deadline",
            "https://skillsync.test/api/projects/p-1/deadline"
        ]);
        assert.deepEqual(JSON.parse(calls[0].options.body), {
            title: "Launch",
            description: "Delivery",
            managerId: "manager-1",
            priority: "HIGH",
            startDate: "2026-12-01T10:00:00.000Z",
            deadline: "2026-12-10T10:00:00.000Z"
        });
        assert.deepEqual(JSON.parse(calls[3].options.body), { title: "Renamed" });
        assert.deepEqual(JSON.parse(calls[5].options.body), {
            skillId: "skill-1",
            minProficiency: "ADVANCED",
            requiredCount: 2
        });
        assert.deepEqual(JSON.parse(calls[7].options.body), { requiredCount: 3 });
        assert.deepEqual(JSON.parse(calls[9].options.body), { priority: "CRITICAL" });
        assert.deepEqual(JSON.parse(calls[10].options.body), { deadline: "2026-12-15T10:00:00.000Z" });
    });

    it("encodes path identifiers and accepts an origin-only API base URL", async () => {
        const { api, calls } = createMockApi(
            [jsonResponse(200, { success: true, data: { project: { id: "p/1" } } })],
            "https://skillsync.test/"
        );

        await api.getProjectById("p/1");

        assert.equal(calls[0].url, "https://skillsync.test/api/projects/p%2F1");
    });

    it("preserves structured HTTP status, code, message, and validation details", async (t) => {
        const responses = [
            [400, "VALIDATION_ERROR", [{ field: "title", message: "Title is required." }]],
            [401, "UNAUTHENTICATED", undefined],
            [403, "FORBIDDEN", undefined],
            [404, "PROJECT_NOT_FOUND", undefined],
            [409, "PROJECT_HAS_DEPENDENCIES", undefined],
            [422, "INVALID_PROJECT_DEADLINE", undefined],
            [500, "INTERNAL_SERVER_ERROR", undefined],
            [503, "PROJECT_VISIBILITY_NOT_CONFIGURED", undefined]
        ];

        for (const [status, code, errors] of responses) {
            await t.test(`${status} ${code}`, async () => {
                const { api } = createMockApi([
                    jsonResponse(status, {
                        success: false,
                        code,
                        message: `Safe response for ${code}`,
                        ...(errors ? { errors } : {})
                    })
                ]);

                await assert.rejects(
                    api.listProjects(),
                    (error) => {
                        assert.ok(error instanceof ProjectApiError);
                        assert.equal(error.status, status);
                        assert.equal(error.code, code);
                        assert.equal(error.message, `Safe response for ${code}`);
                        assert.deepEqual(error.errors, errors || []);
                        return true;
                    }
                );
            });
        }
    });

    it("turns structured validation and authorization errors into helpful UI messages", () => {
        const validationMessage = formatProjectApiError(new ProjectApiError({
            status: 400,
            code: "VALIDATION_ERROR",
            message: "The project details are invalid.",
            errors: [{ field: "deadline", message: "Must not precede startDate." }]
        }));
        const authorizationMessage = formatProjectApiError(new ProjectApiError({
            status: 503,
            code: "PROJECT_UPDATE_AUTHORIZATION_NOT_CONFIGURED",
            message: "Project updates are unavailable."
        }));
        const authenticationMessage = formatProjectApiError(new ProjectApiError({
            status: 401,
            code: "UNAUTHENTICATED",
            message: "A valid identity is required."
        }));

        assert.match(validationMessage, /deadline: Must not precede startDate/);
        assert.match(authorizationMessage, /temporarily unavailable while authorization is configured/);
        assert.match(authenticationMessage, /session is missing or expired/);
    });

    it("handles network failures without exposing the underlying exception", async () => {
        const api = createProjectApi({
            baseUrl: "https://skillsync.test/api",
            fetchImpl: async () => {
                throw new Error("private socket details");
            }
        });

        await assert.rejects(api.listProjects(), (error) => {
            assert.equal(error.code, "API_NETWORK_ERROR");
            assert.equal(error.status, null);
            assert.match(error.message, /Could not reach the SkillSync API/);
            assert.doesNotMatch(error.message, /private socket details/);
            return true;
        });
    });

    it("handles non-JSON API responses without displaying their raw body", async () => {
        const { api } = createMockApi([{
            status: 502,
            ok: false,
            async text() {
                return "<html>database secret detail</html>";
            }
        }]);

        await assert.rejects(api.listProjects(), (error) => {
            assert.equal(error.code, "UNEXPECTED_RESPONSE_FORMAT");
            assert.equal(error.status, 502);
            assert.doesNotMatch(error.message, /database secret detail/);
            return true;
        });
    });

    it("rejects an empty successful response unless the endpoint uses HTTP 204", async () => {
        const { api } = createMockApi([{
            status: 200,
            ok: true,
            async text() {
                return "";
            }
        }]);

        await assert.rejects(api.listProjects(), (error) => {
            assert.equal(error.code, "UNEXPECTED_RESPONSE_FORMAT");
            assert.equal(error.status, 200);
            return true;
        });
    });

    it("passes AbortSignal through and preserves request cancellation", async () => {
        const abortError = new Error("Request aborted");
        abortError.name = "AbortError";
        const controller = new AbortController();
        const api = createProjectApi({
            baseUrl: "https://skillsync.test/api",
            fetchImpl: async (_url, options) => {
                assert.equal(options.signal, controller.signal);
                throw abortError;
            }
        });

        await assert.rejects(api.listProjects({}, { signal: controller.signal }), (error) => (
            error === abortError
        ));
    });

    it("preserves cancellation while reading a response body", async () => {
        const abortError = new Error("Response read aborted");
        abortError.name = "AbortError";
        const api = createProjectApi({
            baseUrl: "https://skillsync.test/api",
            fetchImpl: async () => ({
                status: 200,
                ok: true,
                async text() {
                    throw abortError;
                }
            })
        });

        await assert.rejects(api.listProjects(), (error) => error === abortError);
    });
});
