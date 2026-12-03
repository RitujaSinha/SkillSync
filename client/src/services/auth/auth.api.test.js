import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AuthApiError, createAuthApi } from "./auth.api.js";

function jsonResponse(status, payload) {
    return {
        status,
        ok: status >= 200 && status < 300,
        async text() {
            return JSON.stringify(payload);
        }
    };
}

describe("SkillSync authentication API", () => {
    it("uses the local server port by default", async () => {
        const calls = [];
        const api = createAuthApi({
            fetchImpl: async (url) => {
                calls.push(url);
                return jsonResponse(200, { message: "Login successful" });
            }
        });

        await api.login({ email: "worker@example.test", password: "secret" });

        assert.equal(calls[0], "http://localhost:3000/api/auth/login");
    });

    it("sends logout to the auth endpoint with cookie support", async () => {
        const calls = [];
        const api = createAuthApi({
            baseUrl: "https://skillsync.test",
            fetchImpl: async (url, options) => {
                calls.push({ url, options });
                return jsonResponse(200, { message: "Logged out successfully" });
            }
        });

        await api.logout();

        assert.equal(calls[0].url, "https://skillsync.test/api/auth/logout");
        assert.equal(calls[0].options.method, "POST");
        assert.equal(calls[0].options.credentials, "include");
        assert.deepEqual(JSON.parse(calls[0].options.body), {});
    });

    it("sends login credentials to the expected endpoint with cookie support", async () => {
        const calls = [];
        const api = createAuthApi({
            baseUrl: "https://skillsync.test",
            fetchImpl: async (url, options) => {
                calls.push({ url, options });
                return jsonResponse(200, {
                    accessToken: "token",
                    user: { id: "user-1", email: "worker@example.test", role: "EMPLOYEE" }
                });
            }
        });

        const result = await api.login({
            email: "worker@example.test",
            password: "secret",
            portal: "EMPLOYEE"
        });

        assert.deepEqual(result, {
            accessToken: "token",
            user: { id: "user-1", email: "worker@example.test", role: "EMPLOYEE" }
        });
        assert.equal(calls[0].url, "https://skillsync.test/api/auth/login");
        assert.equal(calls[0].options.method, "POST");
        assert.equal(calls[0].options.credentials, "include");
        assert.equal(calls[0].options.headers["Content-Type"], "application/json");
        assert.deepEqual(JSON.parse(calls[0].options.body), {
            email: "worker@example.test",
            password: "secret",
            portal: "EMPLOYEE"
        });
    });

    it("registers an employee profile without allowing a public role choice", async () => {
        const calls = [];
        const api = createAuthApi({
            baseUrl: "https://skillsync.test/api/",
            fetchImpl: async (url, options) => {
                calls.push({ url, options });
                return jsonResponse(201, {
                    message: "Registration successful",
                    accessToken: "token",
                    user: { role: "EMPLOYEE" }
                });
            }
        });

        const result = await api.register({
            email: "worker@example.test",
            password: "secret",
            fullName: "Taylor Worker",
            designation: "Designer",
            department: "Product",
            role: "ADMIN"
        });

        assert.equal(result.user.role, "EMPLOYEE");
        assert.equal(calls[0].url, "https://skillsync.test/api/auth/register");
        assert.equal(calls[0].options.credentials, "include");
        assert.deepEqual(JSON.parse(calls[0].options.body), {
            email: "worker@example.test",
            password: "secret",
            fullName: "Taylor Worker",
            designation: "Designer",
            department: "Product"
        });
    });

    it("uses safe server messages and preserves HTTP status for authentication errors", async () => {
        const api = createAuthApi({
            baseUrl: "https://skillsync.test/api",
            fetchImpl: async () => jsonResponse(401, { message: "Invalid credentials" })
        });

        await assert.rejects(api.login({ email: "worker@example.test", password: "bad" }), (error) => {
            assert.ok(error instanceof AuthApiError);
            assert.equal(error.status, 401);
            assert.equal(error.message, "Invalid credentials");
            return true;
        });
    });

    it("does not expose network exception details", async () => {
        const api = createAuthApi({
            baseUrl: "https://skillsync.test/api",
            fetchImpl: async () => {
                throw new Error("private socket details");
            }
        });

        await assert.rejects(api.login({ email: "worker@example.test", password: "secret" }), (error) => {
            assert.ok(error instanceof AuthApiError);
            assert.match(error.message, /Could not reach SkillSync/);
            assert.doesNotMatch(error.message, /private socket details/);
            return true;
        });
    });
});
