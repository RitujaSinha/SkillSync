import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jwt from "jsonwebtoken";

process.env.ACCESS_TOKEN_SECRET = "middleware-test-access-secret";
const { verifyJWT } = await import("./auth.middleware.js");

function createResponse() {
    return {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

function createAccessToken() {
    return jwt.sign(
        {
            userId: "user-1",
            employeeId: "employee-1",
            role: "MANAGER"
        },
        process.env.ACCESS_TOKEN_SECRET,
        { expiresIn: "1m" }
    );
}

describe("JWT authentication middleware", () => {
    it("accepts the access token from the HttpOnly cookie", () => {
        const request = {
            headers: {},
            cookies: { accessToken: createAccessToken() }
        };
        const response = createResponse();
        let nextCalled = false;

        verifyJWT(request, response, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
        assert.equal(request.user.role, "MANAGER");
    });

    it("continues to accept bearer access tokens", () => {
        const request = {
            headers: { authorization: `Bearer ${createAccessToken()}` }
        };
        const response = createResponse();
        let nextCalled = false;

        verifyJWT(request, response, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
        assert.equal(request.user.role, "MANAGER");
    });
});
