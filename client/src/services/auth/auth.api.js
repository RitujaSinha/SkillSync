const DEFAULT_API_BASE_URL = "http://localhost:3000/api";

function normalizeBaseUrl(baseUrl) {
    const trimmed = baseUrl.trim().replace(/\/+$/, "");
    return /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
}

/**
 * Preserves safe auth response details without exposing stack traces or raw server responses.
 */
export class AuthApiError extends Error {
    constructor({ status = null, message, cause } = {}) {
        super(message || "The SkillSync authentication request failed.", cause ? { cause } : undefined);
        this.name = "AuthApiError";
        this.status = status;
    }
}

/**
 * Builds the authentication calls using an injectable fetch implementation for tests.
 * Cookie credentials are included because the backend sets its refresh token as HttpOnly.
 */
export function createAuthApi({
    baseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
    fetchImpl = globalThis.fetch
} = {}) {
    const apiBaseUrl = normalizeBaseUrl(baseUrl);
    if (typeof fetchImpl !== "function") {
        throw new TypeError("A fetch implementation is required for the SkillSync auth API.");
    }

    async function post(path, payload) {
        let response;
        try {
            response = await fetchImpl(`${apiBaseUrl}${path}`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
        } catch (error) {
            if (error?.name === "AbortError") throw error;
            throw new AuthApiError({
                message: "Could not reach SkillSync. Check your connection and try again.",
                cause: error
            });
        }

        let responseText;
        try {
            responseText = await response.text();
        } catch (error) {
            throw new AuthApiError({
                status: response.status,
                message: "The authentication response could not be read.",
                cause: error
            });
        }

        let result;
        try {
            result = responseText ? JSON.parse(responseText) : {};
        } catch (error) {
            throw new AuthApiError({
                status: response.status,
                message: "SkillSync returned an unexpected authentication response.",
                cause: error
            });
        }

        if (!response.ok) {
            throw new AuthApiError({
                status: response.status,
                message: result.message || `Authentication failed (${response.status}).`
            });
        }

        return result;
    }

    return {
        /** Sends credentials and the selected portal for server-side role matching. */
        login({ email, password, portal }) {
            return post("/auth/login", { email, password, portal });
        },

        /**
         * Sends the required employee profile fields and omits role.
         * Backend registration defaults the role to EMPLOYEE; no elevated role is exposed here.
         */
        register({ email, password, fullName, designation, department }) {
            return post("/auth/register", {
                email,
                password,
                fullName,
                designation,
                department
            });
        },

        logout() {
            return post("/auth/logout", {});
        }
    };
}

export const authApi = createAuthApi();
