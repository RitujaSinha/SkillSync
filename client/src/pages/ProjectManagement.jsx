import { useCallback, useEffect, useState } from "react";
import {
    formatProjectApiError,
    projectApi
} from "../services/project/project.api.js";

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const PROFICIENCIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];
const PAGE_SIZES = [10, 25, 50, 100];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const controlClass = "w-full rounded-lg border border-[#493525] bg-[#120d0a] px-3 py-2.5 text-sm text-[#efe3d2] outline-none transition focus:border-[#e0a121] focus:ring-2 focus:ring-[#e0a121]/20";
const quietButtonClass = "inline-flex min-h-10 items-center justify-center rounded-lg border border-[#493525] px-4 text-sm font-semibold text-[#d3bda1] transition hover:border-[#e0a121] hover:bg-[#e0a121]/10 disabled:cursor-not-allowed disabled:opacity-50";
const goldButtonClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#e0a121] bg-[#e0a121] px-4 text-sm font-semibold text-[#1a1109] transition hover:bg-[#f0bc4f] disabled:cursor-not-allowed disabled:opacity-50";

function messageFor(error) {
    return formatProjectApiError(error);
}

function formatDate(value, withTime = false) {
    if (!value) return "Not set";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Invalid date";
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" } : {})
    }).format(date);
}

function toLocalInput(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
}

function toIsoTimestamp(value) {
    const date = new Date(value);
    if (!value || !Number.isFinite(date.getTime())) {
        throw new Error("Choose a valid date and time.");
    }
    return date.toISOString();
}

function Alert({ children, success = false, onDismiss }) {
    if (!children) return null;
    return (
        <div
            role={success ? "status" : "alert"}
            className={`mb-4 flex items-start justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
                success
                    ? "border-green-900 bg-green-950/50 text-green-200"
                    : "border-red-900 bg-red-950/40 text-red-200"
            }`}
        >
            <span>{children}</span>
            {onDismiss && (
                <button type="button" aria-label="Dismiss message" onClick={onDismiss} className="text-lg leading-none opacity-70 hover:opacity-100">
                    ×
                </button>
            )}
        </div>
    );
}

function PriorityBadge({ priority }) {
    const colors = {
        LOW: "border-green-900 bg-green-950/60 text-green-300",
        MEDIUM: "border-yellow-900 bg-yellow-950/50 text-yellow-200",
        HIGH: "border-orange-900 bg-orange-950/50 text-orange-200",
        CRITICAL: "border-red-900 bg-red-950/50 text-red-200"
    };
    return (
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider ${colors[priority] || colors.MEDIUM}`}>
            {priority || "MEDIUM"}
        </span>
    );
}

function DeadlineBadge({ status }) {
    const colors = {
        COMPLETED: "border-slate-700 bg-slate-900 text-slate-300",
        OVERDUE: "border-red-900 bg-red-950 text-red-200",
        DUE_SOON: "border-yellow-900 bg-yellow-950 text-yellow-200",
        ON_TRACK: "border-green-900 bg-green-950 text-green-200"
    };
    return (
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider ${colors[status] || "border-[#493525] text-[#cdb99f]"}`}>
            {(status || "UNKNOWN").replaceAll("_", " ")}
        </span>
    );
}

function Dialog({ title, eyebrow, onClose, children, wide = false }) {
    return (
        <div
            className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="project-dialog-title"
                className={`my-auto max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-[#60472e] bg-[#1c120d] p-5 shadow-2xl sm:p-7 ${wide ? "max-w-5xl" : "max-w-2xl"}`}
            >
                <div className="mb-6 flex items-start justify-between gap-4">
                    <div>
                        <p className="text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">{eyebrow}</p>
                        <h2 id="project-dialog-title" className="mt-1 font-serif text-2xl text-[#efe3d2]">{title}</h2>
                    </div>
                    <button type="button" aria-label="Close dialog" onClick={onClose} className="grid size-9 place-items-center rounded-lg border border-[#493525] text-xl text-[#d3bda1] hover:border-[#e0a121]">
                        ×
                    </button>
                </div>
                {children}
            </section>
        </div>
    );
}

function ProjectForm({ onClose, onSubmit, saving }) {
    const [values, setValues] = useState({
        title: "",
        description: "",
        managerId: "",
        priority: "MEDIUM",
        startDate: "",
        deadline: ""
    });
    const [error, setError] = useState("");

    function set(field, value) {
        setValues((current) => ({ ...current, [field]: value }));
    }

    async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setError("");

        try {
            if (!UUID_PATTERN.test(values.managerId.trim())) {
                throw new Error("Manager employee ID must be a valid UUID.");
            }
            const startDate = toIsoTimestamp(values.startDate);
            const deadline = toIsoTimestamp(values.deadline);
            if (new Date(deadline) < new Date(startDate)) {
                throw new Error("Deadline must not precede the project start date.");
            }

            await onSubmit({
                title: values.title,
                description: values.description,
                managerId: values.managerId.trim(),
                priority: values.priority,
                startDate,
                deadline
            });
        } catch (submitError) {
            setError(messageFor(submitError));
        }
    }

    return (
        <Dialog title="Create a project" eyebrow="PROJECT SETUP" onClose={onClose}>
            <Alert>{error}</Alert>
            <form onSubmit={submit} className="grid gap-4">
                <label className="grid gap-1.5 text-sm text-[#d4bea3]">
                    Project name
                    <input className={controlClass} maxLength={150} required value={values.title} onChange={(event) => set("title", event.target.value)} />
                </label>
                <label className="grid gap-1.5 text-sm text-[#d4bea3]">
                    Description
                    <textarea className={controlClass} rows={3} required value={values.description} onChange={(event) => set("description", event.target.value)} />
                </label>
                <label className="grid gap-1.5 text-sm text-[#d4bea3]">
                    Manager employee ID
                    <input className={controlClass} required value={values.managerId} onChange={(event) => set("managerId", event.target.value)} placeholder="Existing manager UUID" />
                    <span className="text-xs text-[#9c8874]">No manager-specific catalog endpoint is available yet.</span>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1.5 text-sm text-[#d4bea3] sm:col-span-2">
                        Priority
                        <select className={controlClass} value={values.priority} onChange={(event) => set("priority", event.target.value)}>
                            {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1.5 text-sm text-[#d4bea3]">
                        Start date
                        <input className={controlClass} type="datetime-local" required value={values.startDate} onChange={(event) => set("startDate", event.target.value)} />
                    </label>
                    <label className="grid gap-1.5 text-sm text-[#d4bea3]">
                        Deadline
                        <input className={controlClass} type="datetime-local" required value={values.deadline} onChange={(event) => set("deadline", event.target.value)} />
                    </label>
                </div>
                <div className="mt-2 flex justify-end gap-3">
                    <button className={quietButtonClass} type="button" onClick={onClose}>Cancel</button>
                    <button className={goldButtonClass} type="submit" disabled={saving}>{saving ? "Creating…" : "Create project"}</button>
                </div>
            </form>
        </Dialog>
    );
}

function ProjectDetail({ projectId, onClose, onChanged, onDeleted }) {
    const [project, setProject] = useState(null);
    const [requirements, setRequirements] = useState([]);
    const [deadlineInfo, setDeadlineInfo] = useState(null);
    const [projectError, setProjectError] = useState("");
    const [requirementsError, setRequirementsError] = useState("");
    const [deadlineError, setDeadlineError] = useState("");
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");
    const [loadingProject, setLoadingProject] = useState(true);
    const [loadingRequirements, setLoadingRequirements] = useState(true);
    const [loadingDeadline, setLoadingDeadline] = useState(true);
    const [busy, setBusy] = useState(false);
    const [editValues, setEditValues] = useState({ title: "", description: "" });
    const [priority, setPriority] = useState("MEDIUM");
    const [deadlineInput, setDeadlineInput] = useState("");
    const [skillValues, setSkillValues] = useState({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });
    const [countDrafts, setCountDrafts] = useState({});

    const refreshProject = useCallback(async (signal) => {
        setLoadingProject(true);
        setProjectError("");
        try {
            const result = await projectApi.getProjectById(projectId, signal ? { signal } : {});
            if (signal?.aborted) return;
            setProject(result.project);
            setEditValues({ title: result.project.title || "", description: result.project.description || "" });
            setPriority(result.project.priority || "MEDIUM");
            setDeadlineInput(toLocalInput(result.project.deadline));
        } catch (error) {
            if (error.name !== "AbortError" && !signal?.aborted) setProjectError(messageFor(error));
        } finally {
            if (!signal?.aborted) setLoadingProject(false);
        }
    }, [projectId]);

    const refreshRequirements = useCallback(async (signal) => {
        setLoadingRequirements(true);
        setRequirementsError("");
        try {
            const result = await projectApi.listProjectSkills(projectId, signal ? { signal } : {});
            if (signal?.aborted) return;
            setRequirements(result.requirements || []);
            setCountDrafts({});
        } catch (error) {
            if (error.name !== "AbortError" && !signal?.aborted) {
                setRequirementsError(messageFor(error));
                setRequirements([]);
            }
        } finally {
            if (!signal?.aborted) setLoadingRequirements(false);
        }
    }, [projectId]);

    const refreshDeadline = useCallback(async (signal) => {
        setLoadingDeadline(true);
        setDeadlineError("");
        try {
            const result = await projectApi.getProjectDeadlineInfo(projectId, signal ? { signal } : {});
            if (!signal?.aborted) setDeadlineInfo(result.deadlineInfo);
        } catch (error) {
            if (error.name !== "AbortError" && !signal?.aborted) {
                setDeadlineError(messageFor(error));
                setDeadlineInfo(null);
            }
        } finally {
            if (!signal?.aborted) setLoadingDeadline(false);
        }
    }, [projectId]);

    useEffect(() => {
        const controller = new AbortController();
        Promise.resolve().then(() => {
            if (controller.signal.aborted) return;
            refreshProject(controller.signal);
            refreshRequirements(controller.signal);
            refreshDeadline(controller.signal);
        });
        return () => controller.abort();
    }, [projectId, refreshDeadline, refreshProject, refreshRequirements]);

    async function mutate(action, { refresh = [], successMessage = "Project changes saved." } = {}) {
        if (busy) return;
        setBusy(true);
        setActionError("");
        setNotice("");
        try {
            const result = await action();
            if (result === "deleted") {
                onDeleted();
                return;
            }
            await Promise.all(refresh.map((reload) => reload()));
            onChanged();
            setNotice(successMessage);
        } catch (error) {
            setActionError(messageFor(error));
        } finally {
            setBusy(false);
        }
    }

    async function saveDetails(event) {
        event.preventDefault();
        await mutate(
            () => projectApi.updateProject(projectId, editValues),
            { refresh: [refreshProject], successMessage: "Project details updated." }
        );
    }

    async function savePriority(event) {
        event.preventDefault();
        await mutate(
            () => projectApi.updateProjectPriority(projectId, priority),
            { refresh: [refreshProject], successMessage: "Project priority updated." }
        );
    }

    async function saveDeadline(event) {
        event.preventDefault();
        let deadline;
        try {
            deadline = toIsoTimestamp(deadlineInput);
        } catch (error) {
            setActionError(messageFor(error));
            return;
        }
        await mutate(
            () => projectApi.updateProjectDeadline(projectId, deadline),
            { refresh: [refreshProject, refreshDeadline], successMessage: "Project deadline updated." }
        );
    }

    async function addSkill(event) {
        event.preventDefault();
        const requiredCount = Number(skillValues.requiredCount);
        if (!UUID_PATTERN.test(skillValues.skillId.trim())) {
            setActionError("Skill ID must be a valid UUID.");
            return;
        }
        if (!Number.isSafeInteger(requiredCount) || requiredCount < 1 || requiredCount > 2_147_483_647) {
            setActionError("Required employee count must be a positive whole number.");
            return;
        }
        await mutate(
            async () => {
                await projectApi.addProjectSkill(projectId, {
                    skillId: skillValues.skillId.trim(),
                    minProficiency: skillValues.minProficiency,
                    requiredCount
                });
                setSkillValues({ skillId: "", minProficiency: "INTERMEDIATE", requiredCount: "1" });
            },
            { refresh: [refreshRequirements], successMessage: "Skill requirement added." }
        );
    }

    async function changeSkill(requirement, update) {
        if ("requiredCount" in update) {
            const count = update.requiredCount;
            if (!Number.isSafeInteger(count) || count < 1 || count > 2_147_483_647) {
                setActionError("Required employee count must be a positive whole number.");
                return;
            }
        }
        await mutate(
            () => projectApi.updateProjectSkill(projectId, requirement.skillId, update),
            { refresh: [refreshRequirements], successMessage: "Skill requirement updated." }
        );
    }

    async function removeSkill(requirement) {
        if (!window.confirm(`Remove ${requirement.skill?.name || "this skill"} from the requirements?`)) return;
        await mutate(
            () => projectApi.removeProjectSkill(projectId, requirement.skillId),
            { refresh: [refreshRequirements], successMessage: "Skill requirement removed." }
        );
    }

    async function deleteProject() {
        if (!window.confirm("Delete this project? Projects with dependencies cannot be deleted.")) return;
        await mutate(async () => {
            await projectApi.deleteProject(projectId);
            return "deleted";
        });
    }

    return (
        <Dialog title={project?.title || "Project details"} eyebrow="PROJECT RECORD" onClose={onClose} wide>
            {loadingProject && <p className="mb-4 text-sm text-[#cdb99f]">Loading project details…</p>}
            <Alert>{projectError}</Alert>
            {!loadingProject && !projectError && project && (
                <>
                    <Alert>{actionError}</Alert>
                    <Alert success onDismiss={() => setNotice("")}>{notice}</Alert>
                    <div className="mb-5 flex flex-wrap items-center gap-3">
                        <PriorityBadge priority={project.priority} />
                        <span className="rounded-full border border-[#493525] px-3 py-1 text-xs text-[#d3bda1]">{project.status}</span>
                        <span className="ml-auto text-xs text-[#9c8874]">Updated {formatDate(project.updatedAt)}</span>
                    </div>

                    <div className="mb-4 grid gap-3 sm:grid-cols-2">
                        <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                            <p className="mb-3 text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">DEADLINE OVERVIEW</p>
                            {loadingDeadline ? <p className="text-sm text-[#9c8874]">Loading deadline…</p>
                                : deadlineError ? <p className="text-sm text-red-200">{deadlineError}</p>
                                    : deadlineInfo ? (
                                        <div className="grid justify-items-start gap-2">
                                            <DeadlineBadge status={deadlineInfo.deadlineStatus} />
                                            <strong className="text-lg text-[#efe3d2]">
                                                {deadlineInfo.deadlineStatus === "COMPLETED" ? "Project completed"
                                                    : deadlineInfo.isOverdue ? `${Math.abs(deadlineInfo.remainingDays)} days overdue`
                                                        : `${deadlineInfo.remainingDays} days remaining`}
                                            </strong>
                                            <span className="text-xs text-[#9c8874]">Due {formatDate(deadlineInfo.deadline, true)} · Evaluated {formatDate(deadlineInfo.evaluatedAt, true)}</span>
                                        </div>
                                    ) : <p className="text-sm text-[#9c8874]">Deadline information is unavailable.</p>}
                        </section>
                        <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                            <p className="mb-3 text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">PROJECT TIMELINE</p>
                            <strong className="text-lg text-[#efe3d2]">{formatDate(project.startDate)}</strong>
                            <p className="mt-2 break-all text-xs text-[#9c8874]">Manager employee ID · {project.managerId}</p>
                        </section>
                    </div>

                    <div className="grid gap-4">
                        <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                            <h3 className="mb-4 font-serif text-lg text-[#efe3d2]">Project details</h3>
                            <form onSubmit={saveDetails} className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
                                <label className="grid gap-1.5 text-xs text-[#d4bea3]">
                                    Project name
                                    <input className={controlClass} maxLength={150} required value={editValues.title} onChange={(event) => setEditValues((current) => ({ ...current, title: event.target.value }))} />
                                </label>
                                <label className="grid gap-1.5 text-xs text-[#d4bea3]">
                                    Description
                                    <textarea className={controlClass} rows={1} required value={editValues.description} onChange={(event) => setEditValues((current) => ({ ...current, description: event.target.value }))} />
                                </label>
                                <button className={goldButtonClass} type="submit" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
                            </form>
                        </section>

                        <div className="grid gap-4 md:grid-cols-2">
                            <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                                <h3 className="mb-4 font-serif text-lg text-[#efe3d2]">Priority</h3>
                                <form onSubmit={savePriority} className="flex gap-2">
                                    <select className={controlClass} value={priority} onChange={(event) => setPriority(event.target.value)}>
                                        {PRIORITIES.map((value) => <option key={value}>{value}</option>)}
                                    </select>
                                    <button className={quietButtonClass} type="submit" disabled={busy}>Update</button>
                                </form>
                            </section>
                            <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                                <h3 className="mb-4 font-serif text-lg text-[#efe3d2]">Deadline</h3>
                                <form onSubmit={saveDeadline} className="flex flex-wrap gap-2">
                                    <input className={`${controlClass} min-w-0 flex-1`} aria-label="New project deadline" type="datetime-local" required value={deadlineInput} onChange={(event) => setDeadlineInput(event.target.value)} />
                                    <button className={quietButtonClass} type="submit" disabled={busy || project.status === "COMPLETED"}>Update</button>
                                </form>
                                {project.status === "COMPLETED" && <p className="mt-2 text-xs text-[#9c8874]">Completed projects cannot have deadlines changed.</p>}
                            </section>
                        </div>

                        <section className="rounded-xl border border-[#493525] bg-[#170f0b] p-4">
                            <div className="mb-4 flex items-center justify-between">
                                <h3 className="font-serif text-lg text-[#efe3d2]">Required skills</h3>
                                <span className="rounded-full border border-[#654418] px-2.5 py-1 text-xs text-[#e0a121]">{requirements.length}</span>
                            </div>
                            {loadingRequirements ? <p className="text-sm text-[#9c8874]">Loading requirements…</p>
                                : requirementsError ? <Alert>{requirementsError}</Alert>
                                    : requirements.length ? (
                                        <div className="mb-4 grid gap-2">
                                            {requirements.map((requirement) => (
                                                <div key={requirement.id} className="grid gap-2 border-b border-[#38271e] pb-3 sm:grid-cols-[1fr_1fr_6rem_auto] sm:items-center">
                                                    <div>
                                                        <p className="text-sm font-semibold text-[#efe3d2]">{requirement.skill?.name || "Skill"}</p>
                                                        <p className="text-xs text-[#9c8874]">{requirement.skill?.category || "Category unavailable"}</p>
                                                    </div>
                                                    <select className={controlClass} aria-label={`${requirement.skill?.name || "Skill"} proficiency`} value={requirement.minProficiency} disabled={busy} onChange={(event) => changeSkill(requirement, { minProficiency: event.target.value })}>
                                                        {PROFICIENCIES.map((value) => <option key={value}>{value}</option>)}
                                                    </select>
                                                    <input className={controlClass} aria-label={`${requirement.skill?.name || "Skill"} required count`} type="number" min="1" value={countDrafts[requirement.id] ?? String(requirement.requiredCount)} disabled={busy} onChange={(event) => setCountDrafts((current) => ({ ...current, [requirement.id]: event.target.value }))} onBlur={(event) => {
                                                        if (Number(event.target.value) !== requirement.requiredCount) {
                                                            changeSkill(requirement, { requiredCount: Number(event.target.value) });
                                                        }
                                                    }} />
                                                    <button className="rounded px-2 py-2 text-left text-xs text-red-300 hover:bg-red-950/40 disabled:opacity-50" type="button" disabled={busy} onClick={() => removeSkill(requirement)}>Remove</button>
                                                </div>
                                            ))}
                                        </div>
                                    ) : <p className="mb-4 text-sm text-[#9c8874]">No skill requirements are attached to this project.</p>}
                            <form onSubmit={addSkill} className="grid gap-2 sm:grid-cols-[1fr_1fr_6rem_auto]">
                                <input className={controlClass} required aria-label="Skill UUID" placeholder="Existing skill UUID" value={skillValues.skillId} onChange={(event) => setSkillValues((current) => ({ ...current, skillId: event.target.value }))} />
                                <select className={controlClass} aria-label="Minimum proficiency" value={skillValues.minProficiency} onChange={(event) => setSkillValues((current) => ({ ...current, minProficiency: event.target.value }))}>
                                    {PROFICIENCIES.map((value) => <option key={value}>{value}</option>)}
                                </select>
                                <input className={controlClass} aria-label="Required employee count" type="number" min="1" required value={skillValues.requiredCount} onChange={(event) => setSkillValues((current) => ({ ...current, requiredCount: event.target.value }))} />
                                <button className={quietButtonClass} type="submit" disabled={busy}>Add skill</button>
                            </form>
                            <p className="mt-3 text-xs leading-relaxed text-[#9c8874]">Skill selection depends on a catalog API, which is not currently available. Removing requirements does not alter employee allocations.</p>
                        </section>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="break-all text-xs text-[#9c8874]">Project ID · {project.id}</span>
                            <button className="rounded-lg border border-red-900 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-950/50 disabled:opacity-50" type="button" disabled={busy} onClick={deleteProject}>Delete project</button>
                        </div>
                    </div>
                </>
            )}
        </Dialog>
    );
}

export default function ProjectManagement() {
    const [projects, setProjects] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, limit: 10, total: null, totalPages: 0 });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [priorityFilter, setPriorityFilter] = useState("");
    const [sortBy, setSortBy] = useState("createdAt");
    const [sortOrder, setSortOrder] = useState("desc");
    const [refreshKey, setRefreshKey] = useState(0);
    const [settledKey, setSettledKey] = useState("");
    const [apiError, setApiError] = useState(null);
    const [notice, setNotice] = useState("");
    const [saving, setSaving] = useState(false);
    const [showCreate, setShowCreate] = useState(false);
    const [selectedProjectId, setSelectedProjectId] = useState("");
    const queryKey = JSON.stringify({ page, pageSize, priorityFilter, sortBy, sortOrder, refreshKey });
    const loading = settledKey !== queryKey;
    const errorMessage = apiError ? messageFor(apiError) : "";

    // Cancel superseded filter/page requests so stale results cannot overwrite the current view.
    useEffect(() => {
        const controller = new AbortController();
        const query = { page, limit: pageSize, sortBy, sortOrder };
        if (priorityFilter) query.priority = priorityFilter;

        projectApi.listProjects(query, { signal: controller.signal }).then((result) => {
            if (controller.signal.aborted) return;
            setProjects(result.projects);
            setPagination(result.pagination);
            setApiError(null);
            setSettledKey(queryKey);
            if (page > 1 && page > result.pagination.totalPages) {
                setPage(Math.max(1, result.pagination.totalPages));
            }
        }).catch((error) => {
            if (error.name === "AbortError" || controller.signal.aborted) return;
            setApiError(error);
            setProjects([]);
            setPagination({ page, limit: pageSize, total: null, totalPages: 0 });
            setSettledKey(queryKey);
        });

        return () => controller.abort();
    }, [page, pageSize, priorityFilter, queryKey, sortBy, sortOrder]);

    function refreshList() {
        setRefreshKey((current) => current + 1);
    }

    /** Waits for the create API before closing the form and refreshing server-owned list data. */
    async function createProject(data) {
        if (saving) return;
        setSaving(true);
        setApiError(null);
        setNotice("");
        try {
            await projectApi.createProject(data);
            setShowCreate(false);
            setPage(1);
            setNotice("Project created.");
            refreshList();
        } finally {
            setSaving(false);
        }
    }

    function setFilter(value) {
        setPriorityFilter(value);
        setPage(1);
    }

    function setSort(value) {
        const [field, direction] = value.split(":");
        setSortBy(field);
        setSortOrder(direction);
        setPage(1);
    }

    const authorizationPending = apiError?.status === 503
        && (apiError.code.includes("AUTHORIZATION") || apiError.code === "PROJECT_VISIBILITY_NOT_CONFIGURED");
    const pageCount = Math.max(1, pagination.totalPages);

    return (
        <main className="mx-auto w-full max-w-[1380px] px-4 py-7 text-[#e8dccb] sm:px-7 lg:px-10 lg:py-10">
            <div className="mb-7 flex flex-wrap items-start justify-between gap-5">
                <div>
                    <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">PROJECT MANAGEMENT</p>
                    <h2 className="mt-1 font-serif text-4xl text-[#efe3d2] sm:text-5xl">Projects</h2>
                    <p className="mt-2 text-sm text-[#9c8874]">Plan, prioritize, and keep every project on course.</p>
                </div>
                <button className={goldButtonClass} type="button" onClick={() => setShowCreate(true)}>
                    <span className="text-xl font-normal">+</span> New project
                </button>
            </div>

            {!loading && <Alert onDismiss={() => setApiError(null)}>{errorMessage}</Alert>}
            <Alert success onDismiss={() => setNotice("")}>{notice}</Alert>

            <section aria-label="Project overview" className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    ["TOTAL PROJECTS", loading || pagination.total === null ? "—" : pagination.total, "Across all priorities"],
                    ["CRITICAL PRIORITY", "—", "Global totals are not available in the API"],
                    ["UPCOMING DEADLINES", "—", "Requires a global deadline summary"],
                    ["OVERDUE PROJECTS", "—", "Not inferred from this paginated view"]
                ].map(([label, value, caption]) => (
                    <article key={label} className="rounded-xl border border-[#3d2c20] bg-gradient-to-br from-[#1d130e] to-[#170f0b] p-5">
                        <p className="text-[10px] font-bold tracking-[0.18em] text-[#aa9076]">{label}</p>
                        <p className="my-2 font-serif text-3xl text-[#efe3d2]">{value}</p>
                        <p className="text-xs leading-relaxed text-[#9c8874]">{caption}</p>
                    </article>
                ))}
            </section>

            <section className="overflow-hidden rounded-xl border border-[#3d2c20] bg-[#1b120e]">
                <header className="flex items-center justify-between border-b border-[#3d2c20] px-5 py-4">
                    <div>
                        <p className="text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">WORKSPACE</p>
                        <h3 className="mt-1 font-serif text-xl text-[#efe3d2]">Project portfolio</h3>
                    </div>
                    <button className={quietButtonClass} type="button" onClick={refreshList} disabled={loading}>↻ <span className="ml-1 hidden sm:inline">Refresh</span></button>
                </header>

                <div className="flex flex-wrap items-end gap-3 border-b border-[#3d2c20] px-5 py-4">
                    <label className="grid min-w-36 gap-1.5 text-xs text-[#ac9278]">
                        Priority
                        <select className={controlClass} value={priorityFilter} onChange={(event) => setFilter(event.target.value)}>
                            <option value="">All priorities</option>
                            {PRIORITIES.map((value) => <option key={value}>{value}</option>)}
                        </select>
                    </label>
                    <label className="grid min-w-44 gap-1.5 text-xs text-[#ac9278]">
                        Sort by
                        <select className={controlClass} value={`${sortBy}:${sortOrder}`} onChange={(event) => setSort(event.target.value)}>
                            <option value="createdAt:desc">Newest first</option>
                            <option value="createdAt:asc">Oldest first</option>
                            <option value="priority:desc">Priority · High to low</option>
                            <option value="priority:asc">Priority · Low to high</option>
                        </select>
                    </label>
                    <label className="grid min-w-32 gap-1.5 text-xs text-[#ac9278]">
                        Rows per page
                        <select className={controlClass} value={pageSize} onChange={(event) => {
                            setPageSize(Number(event.target.value));
                            setPage(1);
                        }}>
                            {PAGE_SIZES.map((size) => <option key={size}>{size}</option>)}
                        </select>
                    </label>
                    <span className="ml-auto pb-2 text-xs text-[#9c8874]">
                        {pagination.total === null ? "Count unavailable" : `${pagination.total} ${pagination.total === 1 ? "project" : "projects"}`}
                    </span>
                </div>

                {loading ? (
                    <div className="grid min-h-64 place-items-center text-sm text-[#cdb99f]">Loading project portfolio…</div>
                ) : apiError ? (
                    <div className="mx-auto grid min-h-72 max-w-xl content-center justify-items-center px-6 text-center">
                        <span className="grid size-10 place-items-center rounded-full border border-[#654418] text-xl text-[#e0a121]">!</span>
                        <h4 className="mt-4 font-serif text-xl text-[#efe3d2]">Project data is not available</h4>
                        <p className="mt-2 text-sm leading-relaxed text-red-200">{errorMessage}</p>
                        <p className="mt-2 text-xs leading-relaxed text-[#9c8874]">
                            {authorizationPending
                                ? "The backend authorization guard remains fail-closed until policy is configured. This interface does not bypass it."
                                : "Check the API connection and your access, then try again."}
                        </p>
                        <button className={`${quietButtonClass} mt-5`} type="button" onClick={refreshList}>Try again</button>
                    </div>
                ) : projects.length === 0 ? (
                    <div className="grid min-h-72 content-center justify-items-center px-6 text-center">
                        <span className="grid size-10 place-items-center rounded-full border border-[#654418] text-xl text-[#e0a121]">◈</span>
                        <h4 className="mt-4 font-serif text-xl text-[#efe3d2]">{priorityFilter ? "No projects match this priority" : "Your portfolio is ready"}</h4>
                        <p className="mt-2 text-sm text-[#9c8874]">{priorityFilter ? "Choose another priority or clear the filter." : "Create a project to start organizing your team's work."}</p>
                        {!priorityFilter && <button className={`${goldButtonClass} mt-5`} type="button" onClick={() => setShowCreate(true)}>Create a project</button>}
                    </div>
                ) : (
                    <div className="divide-y divide-[#38271e]">
                        {projects.map((project) => (
                            <button key={project.id} type="button" onClick={() => setSelectedProjectId(project.id)} className="grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 text-left transition hover:bg-[#e0a121]/5 focus-visible:outline-2 focus-visible:outline-[#e0a121] sm:grid-cols-[2rem_minmax(0,1fr)_auto_auto_minmax(7rem,auto)_1rem] sm:gap-4 sm:px-5">
                                <span className="grid size-8 place-items-center rounded-lg border border-[#62471e] text-sm text-[#e0a121]">◈</span>
                                <span className="min-w-0">
                                    <strong className="block truncate text-sm text-[#efe3d2]">{project.title}</strong>
                                    <span className="mt-1 block truncate text-xs text-[#9c8874]">{project.description || "No description"} · {project.manager?.fullName || "Manager unavailable"}</span>
                                </span>
                                <span className="hidden text-xs text-[#cbb79e] md:block">{project.status}</span>
                                <PriorityBadge priority={project.priority} />
                                <span className="hidden text-right sm:block">
                                    <span className="block text-[9px] tracking-wider text-[#9c8874]">DEADLINE</span>
                                    <span className="text-xs text-[#dbc5a9]">{formatDate(project.deadline)}</span>
                                </span>
                                <span className="text-xl text-[#9c7d5a]">›</span>
                            </button>
                        ))}
                    </div>
                )}

                {!loading && !apiError && pagination.totalPages > 1 && (
                    <footer className="flex items-center justify-between border-t border-[#3d2c20] px-5 py-3 text-xs text-[#9c8874]">
                        <span>Page {page} of {pagination.totalPages}</span>
                        <div className="flex gap-2">
                            <button className={quietButtonClass} type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
                            <button className={quietButtonClass} type="button" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
                        </div>
                    </footer>
                )}
            </section>

            {showCreate && <ProjectForm onClose={() => setShowCreate(false)} onSubmit={createProject} saving={saving} />}
            {selectedProjectId && (
                <ProjectDetail
                    key={selectedProjectId}
                    projectId={selectedProjectId}
                    onClose={() => setSelectedProjectId("")}
                    onChanged={refreshList}
                    onDeleted={() => {
                        setSelectedProjectId("");
                        setNotice("Project deleted.");
                        refreshList();
                    }}
                />
            )}
        </main>
    );
}
