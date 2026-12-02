// Vite can override the local default with VITE_API_BASE_URL (for example, https://host/api).
const DEFAULT_API_BASE_URL = "http://localhost:5000/api";

function normalizeBaseUrl(baseUrl) {
    if (typeof baseUrl !== "string" || baseUrl.trim() === "") {
        throw new TypeError("The SkillSync API base URL must be a non-empty string.");
    }

    const trimmed = baseUrl.trim().replace(/\/+$/, "");
    return /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
}

/** Encodes only supplied filter values so the server can apply pagination and sorting before returning rows. */
function serializeQuery(queryParams) {
    if (queryParams instanceof URLSearchParams) {
        return queryParams.toString();
    }

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(queryParams || {})) {
        if (value !== undefined && value !== null && value !== "") {
            params.set(key, String(value));
        }
    }

    return params.toString();
}

/**
 * Represents a safe, structured error returned by or while communicating with SkillSync.
 * The status, stable API code, and field errors stay available for UI decisions and tests.
 */
export class ProjectApiError extends Error {
    constructor({ status = null, code = "PROJECT_API_ERROR", message, errors, cause } = {}) {
        super(message || "The SkillSync project request failed.", cause ? { cause } : undefined);
        this.name = "ProjectApiError";
        this.status = status;
        this.code = code;
        this.errors = Array.isArray(errors) ? errors : [];
    }
}

/**
 * Creates project API functions around an injected fetch implementation.
 * Tests can supply a mock; later, authentication can be connected by supplying the teammate's
 * shared authenticated fetch wrapper without inventing token storage in this project service.
 */
export function createProjectApi({
    baseUrl = import.meta.env?.VITE_API_BASE_URL || DEFAULT_API_BASE_URL,
    fetchImpl = globalThis.fetch
} = {}) {
    const apiBaseUrl = normalizeBaseUrl(baseUrl);

    if (typeof fetchImpl !== "function") {
        throw new TypeError("A fetch implementation is required for the SkillSync project API.");
    }

    /**
     * Sends one JSON API request and normalizes SkillSync's `{ success, data }` envelope.
     * HTTP 204 is returned as `null`; structured backend errors retain their safe details.
     */
    async function request(path, {
        method = "GET",
        body,
        queryParams,
        signal
    } = {}) {
        const query = serializeQuery(queryParams);
        const url = `${apiBaseUrl}${path}${query ? `?${query}` : ""}`;
        let response;

        try {
            response = await fetchImpl(url, {
                method,
                signal,
                headers: body === undefined ? undefined : { "Content-Type": "application/json" },
                body: body === undefined ? undefined : JSON.stringify(body)
            });
        } catch (error) {
            if (error?.name === "AbortError") {
                throw error;
            }

            throw new ProjectApiError({
                code: "API_NETWORK_ERROR",
                message: "Could not reach the SkillSync API. Check the server connection and try again.",
                cause: error
            });
        }

        if (response.status === 204) {
            return null;
        }

        let responseText;
        try {
            responseText = await response.text();
        } catch (error) {
            if (error?.name === "AbortError") {
                throw error;
            }
            throw new ProjectApiError({
                status: response.status,
                code: "API_RESPONSE_READ_ERROR",
                message: "The SkillSync API response could not be read.",
                cause: error
            });
        }

        if (!responseText && response.ok) {
            throw new ProjectApiError({
                status: response.status,
                code: "UNEXPECTED_RESPONSE_FORMAT",
                message: "The SkillSync API returned an empty response where JSON data was expected."
            });
        }

        let payload = null;
        if (responseText) {
            try {
                payload = JSON.parse(responseText);
            } catch (error) {
                throw new ProjectApiError({
                    status: response.status,
                    code: "UNEXPECTED_RESPONSE_FORMAT",
                    message: "The SkillSync API returned an unreadable response.",
                    cause: error
                });
            }
        }

        if (!response.ok || payload?.success === false) {
            throw new ProjectApiError({
                status: response.status,
                code: payload?.code || "HTTP_ERROR",
                message: payload?.message || `The SkillSync API request failed (${response.status}).`,
                errors: payload?.errors
            });
        }

        if (payload && Object.hasOwn(payload, "data")) {
            return payload.data;
        }

        return payload;
    }

    return {
        /** Creates a project with the backend-supported, allowlisted fields. */
        createProject(projectData, { signal } = {}) {
            return request("/projects", { method: "POST", body: projectData, signal });
        },

        /** Lists projects with backend pagination, priority filtering, and sorting parameters. */
        listProjects(queryParams = {}, { signal } = {}) {
            return request("/projects", { queryParams, signal });
        },

        /** Retrieves one project detail object. */
        getProjectById(projectId, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}`, { signal });
        },

        /** Updates only the fields accepted by the general project PATCH endpoint. */
        updateProject(projectId, updateData, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}`, {
                method: "PATCH",
                body: updateData,
                signal
            });
        },

        /** Deletes a project and returns null for the endpoint's empty HTTP 204 response. */
        deleteProject(projectId, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}`, {
                method: "DELETE",
                signal
            });
        },

        /** Adds one project-skill association using only the supported requirement fields. */
        addProjectSkill(projectId, requirementData, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}/skills`, {
                method: "POST",
                body: requirementData,
                signal
            });
        },

        /** Retrieves the requirements associated with one project. */
        listProjectSkills(projectId, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}/skills`, { signal });
        },

        /** Updates only explicit proficiency or required-count fields on a project skill. */
        updateProjectSkill(projectId, skillId, updateData, { signal } = {}) {
            return request(
                `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}`,
                { method: "PATCH", body: updateData, signal }
            );
        },

        /** Removes only the matching project-skill association; HTTP 204 has no JSON body. */
        removeProjectSkill(projectId, skillId, { signal } = {}) {
            return request(
                `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}`,
                { method: "DELETE", signal }
            );
        },

        /** Updates priority through its dedicated endpoint. */
        updateProjectPriority(projectId, priority, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}/priority`, {
                method: "PATCH",
                body: { priority },
                signal
            });
        },

        /** Updates the project deadline through its dedicated endpoint. */
        updateProjectDeadline(projectId, deadline, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}/deadline`, {
                method: "PATCH",
                body: { deadline },
                signal
            });
        },

        /** Retrieves server-calculated deadline information for the selected project. */
        getProjectDeadlineInfo(projectId, { signal } = {}) {
            return request(`/projects/${encodeURIComponent(projectId)}/deadline`, { signal });
        }
    };
}

/**
 * Converts safe API errors into a concise UI message while identifying pending auth/policy work.
 * Backend field errors are included, but stack traces and non-JSON response bodies are never shown.
 */
export function formatProjectApiError(error) {
    if (error?.name === "AbortError") {
        return "";
    }

    const message = error?.message || "An unexpected SkillSync project error occurred.";
    const status = error?.status;
    const code = error?.code || "";
    let prefix = "";

    if (status === 401) {
        prefix = "Authentication is required; sign-in integration is pending or the session has expired. ";
    } else if (status === 403) {
        prefix = "Your account is not permitted to perform this project action. ";
    } else if (
        status === 503
        && (code.includes("AUTHORIZATION") || code === "PROJECT_VISIBILITY_NOT_CONFIGURED")
    ) {
        prefix = "Project access is temporarily unavailable while authorization is configured. ";
    }

    const fieldErrors = error?.errors
        ?.map(({ field, message: fieldMessage }) => (
            field ? `${field}: ${fieldMessage}` : fieldMessage
        ))
        .filter(Boolean);

    return `${prefix}${message}${fieldErrors?.length ? ` ${fieldErrors.join(" ")}` : ""}`;
}

export const projectApi = createProjectApi();

export const {
    createProject,
    listProjects,
    getProjectById,
    updateProject,
    deleteProject,
    addProjectSkill,
    listProjectSkills,
    updateProjectSkill,
    removeProjectSkill,
    updateProjectPriority,
    updateProjectDeadline,
    getProjectDeadlineInfo
} = projectApi;
