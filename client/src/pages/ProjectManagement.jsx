import { useCallback, useEffect, useState } from "react";
import "./ProjectManagement.css";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const PAGE_SIZE = 10;

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const PROFICIENCIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];

async function request(path, options = {}) {
    let response;

    try {
        response = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...options.headers
            }
        });
    } catch (error) {
        if (error?.name === "AbortError") {
            throw error;
        }
        throw new Error(
            "Could not reach the SkillSync API. Check the server connection and try again.",
            { cause: error }
        );
    }

    if (response.status === 204) {
        return null;
    }

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(`The SkillSync API returned an unreadable response (${response.status}).`);
    }

    if (!response.ok) {
        throw new Error(result.message || `The request failed (${response.status}).`);
    }

    return result;
}

function formatDate(value, options = {}) {
    if (!value) {
        return "Not set";
    }

    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
        return "Invalid date";
    }

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        ...options
    }).format(date);
}

function toLocalInput(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
        return "";
    }

    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
}

function toIsoTimestamp(value) {
    const date = new Date(value);
    if (!value || !Number.isFinite(date.getTime())) {
        throw new Error("Choose a valid date and time.");
    }

    return date.toISOString();
}

async function fetchProjectDetail(projectId) {
    const [projectResult, skillsResult, deadlineResult] = await Promise.all([
        request(`/api/projects/${encodeURIComponent(projectId)}`),
        request(`/api/projects/${encodeURIComponent(projectId)}/skills`),
        request(`/api/projects/${encodeURIComponent(projectId)}/deadline`)
    ]);

    return {
        project: projectResult.data.project,
        requirements: skillsResult.data.requirements || [],
        deadlineInfo: deadlineResult.data.deadlineInfo
    };
}

function Alert({ children, onDismiss }) {
    if (!children) {
        return null;
    }

    return (
        <div className="pm-alert" role="alert">
            <span>{children}</span>
            {onDismiss && (
                <button className="pm-alert-dismiss" type="button" onClick={onDismiss} aria-label="Dismiss message">
                    ×
                </button>
            )}
        </div>
    );
}

function PriorityBadge({ priority }) {
    return <span className={`pm-badge pm-priority pm-priority-${priority?.toLowerCase() || "medium"}`}>{priority || "MEDIUM"}</span>;
}

function DeadlineBadge({ status }) {
    return <span className={`pm-badge pm-deadline pm-deadline-${status?.toLowerCase() || "unknown"}`}>{(status || "UNKNOWN").replaceAll("_", " ")}</span>;
}

function ProjectForm({ onClose, onSubmit, saving }) {
    const [form, setForm] = useState({
        title: "",
        description: "",
        managerId: "",
        priority: "MEDIUM",
        startDate: "",
        deadline: ""
    });
    const [formError, setFormError] = useState("");

    function update(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    async function submit(event) {
        event.preventDefault();
        setFormError("");

        try {
            await onSubmit({
                title: form.title,
                description: form.description,
                managerId: form.managerId.trim(),
                priority: form.priority,
                startDate: toIsoTimestamp(form.startDate),
                deadline: toIsoTimestamp(form.deadline)
            });
        } catch (error) {
            setFormError(error.message);
        }
    }

    return (
        <div className="pm-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <section className="pm-modal" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
                <div className="pm-modal-heading">
                    <div>
                        <span className="pm-eyebrow">PROJECT SETUP</span>
                        <h2 id="create-project-title">Create a project</h2>
                    </div>
                    <button className="pm-icon-button" type="button" onClick={onClose} aria-label="Close dialog">×</button>
                </div>
                <Alert>{formError}</Alert>
                <form className="pm-form" onSubmit={submit}>
                    <label>
                        Project name
                        <input required maxLength={150} value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="e.g. Workforce redesign" />
                    </label>
                    <label>
                        Description
                        <textarea required value={form.description} onChange={(event) => update("description", event.target.value)} rows={3} placeholder="What outcome will this project deliver?" />
                    </label>
                    <label>
                        Manager employee ID
                        <input required value={form.managerId} onChange={(event) => update("managerId", event.target.value)} placeholder="Manager UUID" />
                        <small>No manager directory is available from the current API; enter an existing manager employee UUID.</small>
                    </label>
                    <div className="pm-form-grid">
                        <label>
                            Priority
                            <select value={form.priority} onChange={(event) => update("priority", event.target.value)}>
                                {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                            </select>
                        </label>
                        <label>
                            Start date
                            <input type="datetime-local" required value={form.startDate} onChange={(event) => update("startDate", event.target.value)} />
                        </label>
                        <label>
                            Deadline
                            <input type="datetime-local" required value={form.deadline} onChange={(event) => update("deadline", event.target.value)} />
                        </label>
                    </div>
                    <div className="pm-form-actions">
                        <button className="pm-button pm-button-quiet" type="button" onClick={onClose}>Cancel</button>
                        <button className="pm-button pm-button-primary" type="submit" disabled={saving}>{saving ? "Creating…" : "Create project"}</button>
                    </div>
                </form>
            </section>
        </div>
    );
}

function ProjectDetail({ projectId, onClose, onProjectChanged, onDeleted }) {
    const [project, setProject] = useState(null);
    const [requirements, setRequirements] = useState([]);
    const [deadlineInfo, setDeadlineInfo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionError, setActionError] = useState("");
    const [saving, setSaving] = useState(false);
    const [editForm, setEditForm] = useState({ title: "", description: "" });
    const [deadlineInput, setDeadlineInput] = useState("");
    const [skillForm, setSkillForm] = useState({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });

    const applyDetail = useCallback((detail) => {
        setProject(detail.project);
        setEditForm({
            title: detail.project.title || "",
            description: detail.project.description || ""
        });
        setRequirements(detail.requirements);
        setDeadlineInfo(detail.deadlineInfo);
        setDeadlineInput(toLocalInput(detail.project.deadline));
    }, []);

    const loadDetail = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            applyDetail(await fetchProjectDetail(projectId));
        } catch (loadError) {
            setError(loadError.message);
        } finally {
            setLoading(false);
        }
    }, [applyDetail, projectId]);

    useEffect(() => {
        let isCurrent = true;
        fetchProjectDetail(projectId)
            .then((detail) => {
                if (isCurrent) applyDetail(detail);
            })
            .catch((loadError) => {
                if (isCurrent) setError(loadError.message);
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });

        return () => {
            isCurrent = false;
        };
    }, [applyDetail, projectId]);

    async function runAction(action) {
        setSaving(true);
        setActionError("");
        try {
            const result = await action();
            if (result === "deleted") {
                onDeleted();
            } else {
                await loadDetail();
                onProjectChanged();
            }
        } catch (actionFailure) {
            setActionError(actionFailure.message);
        } finally {
            setSaving(false);
        }
    }

    async function saveProject(event) {
        event.preventDefault();
        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}`, {
                method: "PATCH",
                body: JSON.stringify(editForm)
            });
        });
    }

    async function savePriority(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}/priority`, {
                method: "PATCH",
                body: JSON.stringify({ priority: formData.get("priority") })
            });
        });
    }

    async function saveDeadline(event) {
        event.preventDefault();
        let deadline;
        try {
            deadline = toIsoTimestamp(deadlineInput);
        } catch (invalidDate) {
            setActionError(invalidDate.message);
            return;
        }

        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}/deadline`, {
                method: "PATCH",
                body: JSON.stringify({ deadline })
            });
        });
    }

    async function addRequirement(event) {
        event.preventDefault();
        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}/skills`, {
                method: "POST",
                body: JSON.stringify({
                    skillId: skillForm.skillId.trim(),
                    minProficiency: skillForm.minProficiency,
                    requiredCount: Number(skillForm.requiredCount)
                })
            });
            setSkillForm({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });
        });
    }

    async function updateRequirement(requirement, field, value) {
        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(requirement.skillId)}`, {
                method: "PATCH",
                body: JSON.stringify({ [field]: field === "requiredCount" ? Number(value) : value })
            });
        });
    }

    async function removeRequirement(requirement) {
        if (!window.confirm(`Remove ${requirement.skill?.name || "this skill"} from the project requirements?`)) {
            return;
        }

        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(requirement.skillId)}`, {
                method: "DELETE"
            });
        });
    }

    async function deleteProject() {
        if (!window.confirm("Delete this project? Projects with dependencies cannot be deleted.")) {
            return;
        }

        await runAction(async () => {
            await request(`/api/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
            return "deleted";
        });
    }

    return (
        <div className="pm-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
        }}>
            <section className="pm-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="project-detail-title">
                <div className="pm-modal-heading">
                    <div>
                        <span className="pm-eyebrow">PROJECT RECORD</span>
                        <h2 id="project-detail-title">{project?.title || "Project details"}</h2>
                    </div>
                    <button className="pm-icon-button" type="button" onClick={onClose} aria-label="Close dialog">×</button>
                </div>
                {loading && <div className="pm-loading"><span className="pm-spinner" /> Loading project details…</div>}
                <Alert>{error}</Alert>
                {!loading && !error && project && (
                    <>
                        <Alert onDismiss={() => setActionError("")}>{actionError}</Alert>
                        <div className="pm-detail-summary">
                            <PriorityBadge priority={project.priority} />
                            <span className="pm-status">{project.status}</span>
                            <span className="pm-muted">Updated {formatDate(project.updatedAt)}</span>
                        </div>
                        <div className="pm-detail-grid">
                            <article className="pm-detail-card">
                                <span className="pm-eyebrow">DEADLINE OVERVIEW</span>
                                {deadlineInfo ? (
                                    <>
                                        <DeadlineBadge status={deadlineInfo.deadlineStatus} />
                                        <strong>{deadlineInfo.remainingDays < 0
                                            ? `${Math.abs(deadlineInfo.remainingDays)} days overdue`
                                            : `${deadlineInfo.remainingDays} days remaining`}</strong>
                                        <span className="pm-muted">Deadline {formatDate(deadlineInfo.deadline, { timeStyle: "short" })}</span>
                                    </>
                                ) : <span className="pm-muted">Deadline information is unavailable.</span>}
                            </article>
                            <article className="pm-detail-card">
                                <span className="pm-eyebrow">PROJECT TIMELINE</span>
                                <strong>{formatDate(project.startDate)}</strong>
                                <span className="pm-muted">Start date · Manager ID {project.managerId}</span>
                            </article>
                        </div>

                        <div className="pm-detail-sections">
                            <section className="pm-section">
                                <div className="pm-section-heading">
                                    <div><span className="pm-eyebrow">PROJECT PROFILE</span><h3>Edit details</h3></div>
                                </div>
                                <form className="pm-form pm-inline-form" onSubmit={saveProject}>
                                    <label>Project name<input required maxLength={150} value={editForm.title} onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))} /></label>
                                    <label>Description<textarea required rows={2} value={editForm.description} onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))} /></label>
                                    <button className="pm-button pm-button-primary" type="submit" disabled={saving}>Save details</button>
                                </form>
                            </section>

                            <div className="pm-management-grid">
                                <section className="pm-section">
                                    <div className="pm-section-heading"><div><span className="pm-eyebrow">IMPORTANCE</span><h3>Priority</h3></div></div>
                                    <form className="pm-compact-form" onSubmit={savePriority}>
                                        <select name="priority" defaultValue={project.priority}>{PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}</select>
                                        <button className="pm-button pm-button-quiet" type="submit" disabled={saving}>Update</button>
                                    </form>
                                </section>
                                <section className="pm-section">
                                    <div className="pm-section-heading"><div><span className="pm-eyebrow">SCHEDULE</span><h3>Deadline</h3></div></div>
                                    <form className="pm-compact-form" onSubmit={saveDeadline}>
                                        <input aria-label="New project deadline" type="datetime-local" required value={deadlineInput} onChange={(event) => setDeadlineInput(event.target.value)} />
                                        <button className="pm-button pm-button-quiet" type="submit" disabled={saving || project.status === "COMPLETED"}>Update</button>
                                    </form>
                                    {project.status === "COMPLETED" && <small className="pm-muted">Completed projects cannot have their deadline changed.</small>}
                                </section>
                            </div>

                            <section className="pm-section">
                                <div className="pm-section-heading"><div><span className="pm-eyebrow">TEAM CAPABILITIES</span><h3>Required skills <span className="pm-count">{requirements.length}</span></h3></div></div>
                                {requirements.length > 0 ? (
                                    <div className="pm-requirements">
                                        {requirements.map((requirement) => (
                                            <div className="pm-requirement" key={requirement.id}>
                                                <div className="pm-requirement-name"><strong>{requirement.skill?.name || "Skill"}</strong><small>{requirement.skill?.category || "Category unavailable"}</small></div>
                                                <select aria-label={`${requirement.skill?.name || "Skill"} minimum proficiency`} value={requirement.minProficiency} onChange={(event) => updateRequirement(requirement, "minProficiency", event.target.value)} disabled={saving}>
                                                    {PROFICIENCIES.map((level) => <option key={level}>{level}</option>)}
                                                </select>
                                                <input aria-label={`${requirement.skill?.name || "Skill"} required count`} type="number" min="1" defaultValue={requirement.requiredCount} onBlur={(event) => {
                                                    if (Number(event.target.value) !== requirement.requiredCount) {
                                                        updateRequirement(requirement, "requiredCount", event.target.value);
                                                    }
                                                }} disabled={saving} />
                                                <button className="pm-text-button pm-danger-text" type="button" onClick={() => removeRequirement(requirement)} disabled={saving}>Remove</button>
                                            </div>
                                        ))}
                                    </div>
                                ) : <p className="pm-empty-inline">No skill requirements are attached to this project.</p>}
                                <form className="pm-add-skill" onSubmit={addRequirement}>
                                    <input required aria-label="Skill UUID" value={skillForm.skillId} onChange={(event) => setSkillForm((current) => ({ ...current, skillId: event.target.value }))} placeholder="Existing skill UUID" />
                                    <select value={skillForm.minProficiency} onChange={(event) => setSkillForm((current) => ({ ...current, minProficiency: event.target.value }))} aria-label="Minimum proficiency">
                                        {PROFICIENCIES.map((level) => <option key={level}>{level}</option>)}
                                    </select>
                                    <input aria-label="Required count" type="number" min="1" required value={skillForm.requiredCount} onChange={(event) => setSkillForm((current) => ({ ...current, requiredCount: event.target.value }))} />
                                    <button className="pm-button pm-button-quiet" type="submit" disabled={saving}>Add skill</button>
                                </form>
                                <small className="pm-muted">There is no skill catalog endpoint yet. Adding a requirement needs an existing skill UUID; removing it does not change allocations.</small>
                            </section>

                            <div className="pm-detail-footer">
                                <span className="pm-muted">Project ID · {project.id}</span>
                                <button className="pm-button pm-button-danger" type="button" onClick={deleteProject} disabled={saving}>Delete project</button>
                            </div>
                        </div>
                    </>
                )}
            </section>
        </div>
    );
}

function ProjectManagement() {
    const [projects, setProjects] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: null, totalPages: 0 });
    const [page, setPage] = useState(1);
    const [priorityFilter, setPriorityFilter] = useState("");
    const [sortBy, setSortBy] = useState("createdAt");
    const [sortOrder, setSortOrder] = useState("desc");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [showCreate, setShowCreate] = useState(false);
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function loadProjects() {
            setLoading(true);
            setError("");
            const query = new URLSearchParams({
                page: String(page),
                limit: String(PAGE_SIZE),
                sortBy,
                sortOrder
            });
            if (priorityFilter) query.set("priority", priorityFilter);

            try {
                const result = await request(`/api/projects?${query.toString()}`, { signal: controller.signal });
                setProjects(result.data.projects);
                setPagination(result.data.pagination);
            } catch (loadError) {
                if (loadError.name !== "AbortError") {
                    setError(loadError.message);
                    setProjects([]);
                    setPagination({ page, limit: PAGE_SIZE, total: null, totalPages: 0 });
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        loadProjects();
        return () => controller.abort();
    }, [page, priorityFilter, sortBy, sortOrder, refreshKey]);

    function refresh() {
        setRefreshKey((current) => current + 1);
    }

    async function createProject(projectData) {
        setSaving(true);
        setError("");
        setNotice("");
        try {
            await request("/api/projects", {
                method: "POST",
                body: JSON.stringify(projectData)
            });
            setShowCreate(false);
            setPage(1);
            setNotice("Project created.");
            refresh();
        } finally {
            setSaving(false);
        }
    }

    function changePriority(value) {
        setPriorityFilter(value);
        setPage(1);
    }

    function changeSorting(value) {
        const [nextBy, nextOrder] = value.split(":");
        setSortBy(nextBy);
        setSortOrder(nextOrder);
        setPage(1);
    }

    const pageCount = Math.max(1, pagination.totalPages);

    return (
        <main className="pm-page">
            <div className="pm-page-heading">
                <div>
                    <span className="pm-eyebrow">PROJECT MANAGEMENT</span>
                    <h1>Projects</h1>
                    <p className="pm-subtitle">Plan, prioritize, and keep every project on course.</p>
                </div>
                <button className="pm-button pm-button-primary" type="button" onClick={() => setShowCreate(true)}>
                    <span className="pm-plus">+</span> New project
                </button>
            </div>

            <Alert onDismiss={() => setError("")}>{error}</Alert>
            <Alert onDismiss={() => setNotice("")}>{notice}</Alert>

            <section className="pm-metrics" aria-label="Project overview">
                <article className="pm-metric-card">
                    <span className="pm-metric-icon">◈</span>
                    <span className="pm-eyebrow">TOTAL PROJECTS</span>
                    <strong>{loading || pagination.total === null ? "—" : pagination.total}</strong>
                    <small>Across all priorities</small>
                </article>
                <article className="pm-metric-card pm-metric-accent">
                    <span className="pm-metric-icon">◆</span>
                    <span className="pm-eyebrow">CRITICAL PRIORITY</span>
                    <strong>—</strong>
                    <small>Global priority totals are not available in the API</small>
                </article>
                <article className="pm-metric-card">
                    <span className="pm-metric-icon">◷</span>
                    <span className="pm-eyebrow">UPCOMING DEADLINES</span>
                    <strong>—</strong>
                    <small>Requires a global deadline summary endpoint</small>
                </article>
                <article className="pm-metric-card">
                    <span className="pm-metric-icon">!</span>
                    <span className="pm-eyebrow">OVERDUE PROJECTS</span>
                    <strong>—</strong>
                    <small>Not inferred from this paginated view</small>
                </article>
            </section>

            <section className="pm-board">
                <div className="pm-board-heading">
                    <div>
                        <span className="pm-eyebrow">WORKSPACE</span>
                        <h2>Project portfolio</h2>
                    </div>
                    <button className="pm-button pm-button-quiet pm-refresh-button" type="button" onClick={refresh} disabled={loading}>
                        ↻ <span>Refresh</span>
                    </button>
                </div>

                <div className="pm-toolbar">
                    <label className="pm-filter">
                        <span>Priority</span>
                        <select value={priorityFilter} onChange={(event) => changePriority(event.target.value)}>
                            <option value="">All priorities</option>
                            {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
                        </select>
                    </label>
                    <label className="pm-filter">
                        <span>Sort by</span>
                        <select value={`${sortBy}:${sortOrder}`} onChange={(event) => changeSorting(event.target.value)}>
                            <option value="createdAt:desc">Newest first</option>
                            <option value="createdAt:asc">Oldest first</option>
                            <option value="priority:desc">Priority · High to low</option>
                            <option value="priority:asc">Priority · Low to high</option>
                        </select>
                    </label>
                    <span className="pm-result-count">
                        {pagination.total === null
                            ? "Project count unavailable"
                            : `${pagination.total} ${pagination.total === 1 ? "project" : "projects"}`}
                    </span>
                </div>

                {loading ? (
                    <div className="pm-loading pm-board-loading"><span className="pm-spinner" /> Loading project portfolio…</div>
                ) : error ? (
                    <div className="pm-blocked-state">
                        <span className="pm-blocked-mark">!</span>
                        <h3>Project data is not available</h3>
                        <p>{error}</p>
                        <p className="pm-muted">SkillSync project endpoints currently require configured project visibility authorization. This interface does not bypass that policy.</p>
                        <button className="pm-button pm-button-quiet" type="button" onClick={refresh}>Try again</button>
                    </div>
                ) : projects.length === 0 ? (
                    <div className="pm-empty-state">
                        <span className="pm-empty-mark">◈</span>
                        <h3>{priorityFilter ? "No projects match this priority" : "Your portfolio is ready"}</h3>
                        <p>{priorityFilter ? "Choose another priority or clear the filter." : "Create a project to start organizing your team's work."}</p>
                        {!priorityFilter && <button className="pm-button pm-button-primary" type="button" onClick={() => setShowCreate(true)}>Create a project</button>}
                    </div>
                ) : (
                    <div className="pm-project-list">
                        {projects.map((project) => (
                            <button className="pm-project-row" key={project.id} type="button" onClick={() => setSelectedProjectId(project.id)}>
                                <span className="pm-project-symbol">◈</span>
                                <span className="pm-project-main">
                                    <strong>{project.title}</strong>
                                    <small>{project.description || "No description"} · {project.manager?.fullName || "Manager not available"}</small>
                                </span>
                                <span className="pm-project-status">{project.status}</span>
                                <PriorityBadge priority={project.priority} />
                                <span className="pm-project-deadline">
                                    <small>DEADLINE</small>
                                    <strong>{formatDate(project.deadline)}</strong>
                                </span>
                                <span className="pm-row-chevron">›</span>
                            </button>
                        ))}
                    </div>
                )}

                {!loading && !error && pagination.totalPages > 1 && (
                    <div className="pm-pagination">
                        <span>Page {page} of {pageCount}</span>
                        <div>
                            <button className="pm-button pm-button-quiet" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</button>
                            <button className="pm-button pm-button-quiet" type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>Next</button>
                        </div>
                    </div>
                )}
            </section>

            {showCreate && <ProjectForm onClose={() => setShowCreate(false)} onSubmit={createProject} saving={saving} />}
            {selectedProjectId && (
                <ProjectDetail
                    projectId={selectedProjectId}
                    onClose={() => setSelectedProjectId("")}
                    onProjectChanged={refresh}
                    onDeleted={() => {
                        setSelectedProjectId("");
                        setNotice("Project deleted.");
                        refresh();
                    }}
                />
            )}
        </main>
    );
}

export default ProjectManagement;
