import { useCallback, useEffect, useState } from "react";
import "./ProjectManagement.css";
import {
    formatProjectApiError,
    projectApi
} from "../services/project/project.api.js";

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZES = [10, 25, 50, 100];

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const PROFICIENCIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

    // datetime-local is timezone-free; shift the instant into local wall time before formatting.
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 16);
}

function toIsoTimestamp(value) {
    // Browser-local date/time input is converted to an explicit UTC instant for the backend ISO schema.
    const date = new Date(value);
    if (!value || !Number.isFinite(date.getTime())) {
        throw new Error("Choose a valid date and time.");
    }

    return date.toISOString();
}

function getErrorMessage(error) {
    return formatProjectApiError(error);
}

function Alert({ children, onDismiss, tone = "error" }) {
    if (!children) {
        return null;
    }

    return (
        <div className={`pm-alert ${tone === "success" ? "pm-alert-success" : ""}`} role={tone === "success" ? "status" : "alert"}>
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
        if (saving) {
            return;
        }
        setFormError("");

        try {
            if (!UUID_PATTERN.test(form.managerId.trim())) {
                throw new Error("Manager employee ID must be a valid UUID.");
            }

            const startDate = toIsoTimestamp(form.startDate);
            const deadline = toIsoTimestamp(form.deadline);
            if (new Date(deadline) < new Date(startDate)) {
                throw new Error("Deadline must not precede the project start date.");
            }

            await onSubmit({
                title: form.title,
                description: form.description,
                managerId: form.managerId.trim(),
                priority: form.priority,
                startDate,
                deadline
            });
        } catch (error) {
            setFormError(getErrorMessage(error));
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
                        <small>No manager-specific catalog endpoint is available; enter an existing manager employee UUID.</small>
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
    const [projectLoading, setProjectLoading] = useState(true);
    const [requirementsLoading, setRequirementsLoading] = useState(true);
    const [deadlineLoading, setDeadlineLoading] = useState(true);
    const [projectError, setProjectError] = useState("");
    const [requirementsError, setRequirementsError] = useState("");
    const [deadlineError, setDeadlineError] = useState("");
    const [actionError, setActionError] = useState("");
    const [actionNotice, setActionNotice] = useState("");
    const [busyAction, setBusyAction] = useState("");
    const [editForm, setEditForm] = useState({ title: "", description: "" });
    const [priorityInput, setPriorityInput] = useState("MEDIUM");
    const [deadlineInput, setDeadlineInput] = useState("");
    const [skillCountDrafts, setSkillCountDrafts] = useState({});
    const [skillForm, setSkillForm] = useState({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });
    const saving = Boolean(busyAction);

    const applyProject = useCallback((nextProject) => {
        setProject(nextProject);
        setEditForm({
            title: nextProject.title || "",
            description: nextProject.description || ""
        });
        setPriorityInput(nextProject.priority || "MEDIUM");
        setDeadlineInput(toLocalInput(nextProject.deadline));
    }, []);

    const reloadProject = useCallback(async (options = {}) => {
        if (!options.initialLoad) {
            setProjectLoading(true);
            setProjectError("");
        }
        try {
            const result = await projectApi.getProjectById(projectId, options);
            if (options.signal?.aborted) return;
            applyProject(result.project);
        } catch (loadError) {
            if (loadError?.name !== "AbortError" && !options.signal?.aborted) {
                setProjectError(getErrorMessage(loadError));
            }
        } finally {
            if (!options.signal?.aborted) {
                setProjectLoading(false);
            }
        }
    }, [applyProject, projectId]);

    const reloadRequirements = useCallback(async (options = {}) => {
        if (!options.initialLoad) {
            setRequirementsLoading(true);
            setRequirementsError("");
        }
        try {
            const result = await projectApi.listProjectSkills(projectId, options);
            if (options.signal?.aborted) return;
            setRequirements(result.requirements || []);
            setSkillCountDrafts({});
        } catch (loadError) {
            if (loadError?.name !== "AbortError" && !options.signal?.aborted) {
                setRequirementsError(getErrorMessage(loadError));
                setRequirements([]);
            }
        } finally {
            if (!options.signal?.aborted) {
                setRequirementsLoading(false);
            }
        }
    }, [projectId]);

    const reloadDeadline = useCallback(async (options = {}) => {
        if (!options.initialLoad) {
            setDeadlineLoading(true);
            setDeadlineError("");
        }
        try {
            const result = await projectApi.getProjectDeadlineInfo(projectId, options);
            if (options.signal?.aborted) return;
            setDeadlineInfo(result.deadlineInfo);
        } catch (loadError) {
            if (loadError?.name !== "AbortError" && !options.signal?.aborted) {
                setDeadlineError(getErrorMessage(loadError));
                setDeadlineInfo(null);
            }
        } finally {
            if (!options.signal?.aborted) {
                setDeadlineLoading(false);
            }
        }
    }, [projectId]);

    useEffect(() => {
        const controller = new AbortController();
        const options = { signal: controller.signal, initialLoad: true };
        Promise.resolve().then(() => {
            if (!controller.signal.aborted) {
                reloadProject(options);
                reloadRequirements(options);
                reloadDeadline(options);
            }
        });

        return () => {
            controller.abort();
        };
    }, [projectId, reloadDeadline, reloadProject, reloadRequirements]);

    /**
     * Wait for the backend mutation before refreshing only affected detail data and the server-side list.
     * This keeps edits from appearing successful before the API confirms them.
     */
    async function runAction(action, {
        refreshTargets = [],
        successMessage = "Project changes saved."
    } = {}) {
        if (busyAction) {
            return;
        }

        setBusyAction("saving");
        setActionError("");
        setActionNotice("");
        try {
            const result = await action();
            if (result === "deleted") {
                onDeleted();
            } else {
                await Promise.all(refreshTargets.map((refreshTarget) => refreshTarget()));
                onProjectChanged();
                setActionNotice(successMessage);
            }
        } catch (actionFailure) {
            setActionError(getErrorMessage(actionFailure));
        } finally {
            setBusyAction("");
        }
    }

    async function saveProject(event) {
        event.preventDefault();
        await runAction(async () => {
            await projectApi.updateProject(projectId, editForm);
        }, {
            refreshTargets: [reloadProject],
            successMessage: "Project details updated."
        });
    }

    async function savePriority(event) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        await runAction(async () => {
            await projectApi.updateProjectPriority(projectId, formData.get("priority"));
        }, {
            refreshTargets: [reloadProject],
            successMessage: "Project priority updated."
        });
    }

    async function saveDeadline(event) {
        event.preventDefault();
        let deadline;
        try {
            deadline = toIsoTimestamp(deadlineInput);
        } catch (invalidDate) {
            setActionError(getErrorMessage(invalidDate));
            return;
        }

        await runAction(async () => {
            await projectApi.updateProjectDeadline(projectId, deadline);
        }, {
            refreshTargets: [reloadProject, reloadDeadline],
            successMessage: "Project deadline updated."
        });
    }

    async function addRequirement(event) {
        event.preventDefault();
        const requiredCount = Number(skillForm.requiredCount);
        if (!UUID_PATTERN.test(skillForm.skillId.trim())) {
            setActionError("Skill ID must be a valid UUID.");
            return;
        }
        if (!Number.isSafeInteger(requiredCount) || requiredCount < 1 || requiredCount > 2_147_483_647) {
            setActionError("Required employee count must be a positive whole number.");
            return;
        }

        await runAction(async () => {
            await projectApi.addProjectSkill(projectId, {
                skillId: skillForm.skillId.trim(),
                minProficiency: skillForm.minProficiency,
                requiredCount
            });
            setSkillForm({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });
        }, {
            refreshTargets: [reloadRequirements],
            successMessage: "Skill requirement added."
        });
    }

    async function updateRequirement(requirement, field, value) {
        const updateData = field === "requiredCount" ? { requiredCount: Number(value) } : { minProficiency: value };
        if (
            field === "requiredCount"
            && (!Number.isSafeInteger(updateData.requiredCount)
                || updateData.requiredCount < 1
                || updateData.requiredCount > 2_147_483_647)
        ) {
            setActionError("Required employee count must be a positive whole number.");
            return;
        }

        await runAction(async () => {
            await projectApi.updateProjectSkill(projectId, requirement.skillId, updateData);
        }, {
            refreshTargets: [reloadRequirements],
            successMessage: "Skill requirement updated."
        });
    }

    async function removeRequirement(requirement) {
        if (!window.confirm(`Remove ${requirement.skill?.name || "this skill"} from the project requirements?`)) {
            return;
        }

        await runAction(async () => {
            await projectApi.removeProjectSkill(projectId, requirement.skillId);
        }, {
            refreshTargets: [reloadRequirements],
            successMessage: "Skill requirement removed."
        });
    }

    async function deleteProject() {
        if (!window.confirm("Delete this project? Projects with dependencies cannot be deleted.")) {
            return;
        }

        await runAction(async () => {
            await projectApi.deleteProject(projectId);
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
                {projectLoading && <div className="pm-loading"><span className="pm-spinner" /> Loading project details…</div>}
                <Alert>{projectError}</Alert>
                {!projectLoading && !projectError && project && (
                    <>
                        <Alert onDismiss={() => setActionError("")}>{actionError}</Alert>
                        <Alert tone="success" onDismiss={() => setActionNotice("")}>{actionNotice}</Alert>
                        <div className="pm-detail-summary">
                            <PriorityBadge priority={project.priority} />
                            <span className="pm-status">{project.status}</span>
                            <span className="pm-muted">Updated {formatDate(project.updatedAt)}</span>
                        </div>
                        <div className="pm-detail-grid">
                            <article className="pm-detail-card">
                                <span className="pm-eyebrow">DEADLINE OVERVIEW</span>
                                {deadlineLoading ? (
                                    <span className="pm-loading"><span className="pm-spinner" /> Loading deadline…</span>
                                ) : deadlineError ? (
                                    <span className="pm-muted">{deadlineError}</span>
                                ) : deadlineInfo ? (
                                    <>
                                        <DeadlineBadge status={deadlineInfo.deadlineStatus} />
                                        <strong>{deadlineInfo.deadlineStatus === "COMPLETED"
                                            ? "Project completed"
                                            : deadlineInfo.isOverdue
                                                ? `${Math.abs(deadlineInfo.remainingDays)} days overdue`
                                                : `${deadlineInfo.remainingDays} days remaining`}</strong>
                                        <span className="pm-muted">Deadline {formatDate(deadlineInfo.deadline, { timeStyle: "short" })}</span>
                                        <span className="pm-muted">Evaluated {formatDate(deadlineInfo.evaluatedAt, { timeStyle: "short" })}</span>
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
                                        <select name="priority" value={priorityInput} onChange={(event) => setPriorityInput(event.target.value)}>{PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}</select>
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
                                {requirementsLoading ? (
                                    <div className="pm-loading"><span className="pm-spinner" /> Loading requirements…</div>
                                ) : requirementsError ? (
                                    <Alert>{requirementsError}</Alert>
                                ) : requirements.length > 0 ? (
                                    <div className="pm-requirements">
                                        {requirements.map((requirement) => (
                                            <div className="pm-requirement" key={requirement.id}>
                                                <div className="pm-requirement-name"><strong>{requirement.skill?.name || "Skill"}</strong><small>{requirement.skill?.category || "Category unavailable"}</small></div>
                                                <select aria-label={`${requirement.skill?.name || "Skill"} minimum proficiency`} value={requirement.minProficiency} onChange={(event) => updateRequirement(requirement, "minProficiency", event.target.value)} disabled={saving}>
                                                    {PROFICIENCIES.map((level) => <option key={level}>{level}</option>)}
                                                </select>
                                                <input aria-label={`${requirement.skill?.name || "Skill"} required count`} type="number" min="1" value={skillCountDrafts[requirement.id] ?? String(requirement.requiredCount)} onChange={(event) => {
                                                    setSkillCountDrafts((current) => ({ ...current, [requirement.id]: event.target.value }));
                                                }} onBlur={(event) => {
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
    const [pagination, setPagination] = useState({
        page: 1,
        limit: DEFAULT_PAGE_SIZE,
        total: null,
        totalPages: 0
    });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [priorityFilter, setPriorityFilter] = useState("");
    const [sortBy, setSortBy] = useState("createdAt");
    const [sortOrder, setSortOrder] = useState("desc");
    const [settledQueryKey, setSettledQueryKey] = useState("");
    const [saving, setSaving] = useState(false);
    const [apiError, setApiError] = useState(null);
    const [notice, setNotice] = useState("");
    const [showCreate, setShowCreate] = useState(false);
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);
    const queryKey = JSON.stringify({ page, pageSize, priorityFilter, sortBy, sortOrder, refreshKey });
    const loading = settledQueryKey !== queryKey;
    const errorMessage = apiError ? getErrorMessage(apiError) : "";

    // Cancel obsolete filter requests so a slower earlier page cannot overwrite newer results.
    useEffect(() => {
        const controller = new AbortController();
        async function loadProjects() {
            const query = {
                page,
                limit: pageSize,
                sortBy,
                sortOrder
            };
            if (priorityFilter) query.priority = priorityFilter;

            try {
                const result = await projectApi.listProjects(query, { signal: controller.signal });
                if (controller.signal.aborted) {
                    return;
                }

                setProjects(result.projects);
                setPagination(result.pagination);
                setApiError(null);
                setSettledQueryKey(queryKey);
                if (page > 1 && page > result.pagination.totalPages) {
                    setPage(Math.max(1, result.pagination.totalPages));
                }
            } catch (loadError) {
                if (loadError.name !== "AbortError" && !controller.signal.aborted) {
                    setApiError(loadError);
                    setProjects([]);
                    setPagination({ page, limit: pageSize, total: null, totalPages: 0 });
                    setSettledQueryKey(queryKey);
                }
            }
        }

        loadProjects();
        return () => controller.abort();
    }, [page, pageSize, priorityFilter, queryKey, sortBy, sortOrder]);

    function refresh() {
        setRefreshKey((current) => current + 1);
    }

    /** Creates only backend-supported fields, then refreshes the authoritative list totals and rows. */
    async function createProject(projectData) {
        if (saving) {
            return;
        }

        setSaving(true);
        setApiError(null);
        setNotice("");
        try {
            await projectApi.createProject(projectData);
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

    function changePageSize(value) {
        setPageSize(Number(value));
        setPage(1);
    }

    const pageCount = Math.max(1, pagination.totalPages);
    const isAuthorizationUnavailable = apiError?.status === 503
        && (apiError.code.includes("AUTHORIZATION") || apiError.code === "PROJECT_VISIBILITY_NOT_CONFIGURED");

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

            {!loading && <Alert onDismiss={() => setApiError(null)}>{errorMessage}</Alert>}
            <Alert tone="success" onDismiss={() => setNotice("")}>{notice}</Alert>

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
                    <label className="pm-filter">
                        <span>Rows per page</span>
                        <select value={pageSize} onChange={(event) => changePageSize(event.target.value)}>
                            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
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
                ) : apiError ? (
                    <div className="pm-blocked-state">
                        <span className="pm-blocked-mark">!</span>
                        <h3>Project data is not available</h3>
                        <p>{errorMessage}</p>
                        <p className="pm-muted">
                            {isAuthorizationUnavailable
                                ? "The backend project authorization guard is fail-closed until its policy is configured. This interface does not bypass it."
                                : "Check the API connection and your access, then retry."}
                        </p>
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

                {!loading && !apiError && pagination.totalPages > 1 && (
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
                    key={selectedProjectId}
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
