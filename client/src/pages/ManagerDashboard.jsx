import { useState, useEffect } from "react";

const API_URL = "http://localhost:3000/api/manager";

const ManagerDashboard = ({ currentUser, userRole }) => {
    const [managers, setManagers] = useState([]);
    const [selectedManagerId, setSelectedManagerId] = useState("");
    const [dashboard, setDashboard] = useState(null);
    const managerId = userRole === "MANAGER"
        ? currentUser?.employee?.id || ""
        : selectedManagerId;

    useEffect(() => {
        if (userRole !== "ADMIN") {
            return;
        }

        const controller = new AbortController();
        const fetchManagers = async () => {
            try {
                const response = await fetch(`${API_URL}/list`, {
                    credentials: "include",
                    signal: controller.signal
                });

                if (!response.ok) {
                    throw new Error("Failed to fetch managers");
                }

                const result = await response.json();

                setManagers(result.data);
            } catch (error) {
                if (!controller.signal.aborted) {
                    setDashboard({
                        managerId: "",
                        error: error.message,
                        overview: null,
                        projects: []
                    });
                }
            }
        };

        fetchManagers();

        return () => controller.abort();
    }, [userRole]);

    useEffect(() => {
        if (!managerId) {
            return;
        }

        const controller = new AbortController();

        const fetchDashboard = async () => {
            try {
                const [overviewResponse, projectsResponse] =
                    await Promise.all([
                        fetch(`${API_URL}/${managerId}/overview`, {
                            signal: controller.signal,
                            credentials: "include"
                        }),
                        fetch(`${API_URL}/${managerId}/projects`, {
                            signal: controller.signal,
                            credentials: "include"
                        })
                    ]);

                if (!overviewResponse.ok || !projectsResponse.ok) {
                    throw new Error("Failed to fetch dashboard");
                }

                const overviewResult = await overviewResponse.json();
                const projectsResult = await projectsResponse.json();

                if (!controller.signal.aborted) {
                    setDashboard({
                        managerId,
                        error: "",
                        overview: overviewResult.data,
                        projects: projectsResult.data
                    });
                }

            } catch (error) {
                if (!controller.signal.aborted) {
                    setDashboard({
                        managerId,
                        error: error.message,
                        overview: null,
                        projects: []
                    });
                }
            }
        };

        fetchDashboard();

        return () => controller.abort();

    }, [managerId]);

    const currentDashboard = dashboard?.managerId === managerId ? dashboard : null;
    const overview = currentDashboard?.overview;
    const projects = currentDashboard?.projects || [];
    const loading = Boolean(managerId) && !currentDashboard;
    const error = userRole === "MANAGER" && !managerId
        ? "Your account is not linked to a manager profile."
        : currentDashboard?.error || "";

    return (
        <div>
            <h1>Manager Dashboard</h1>

            {userRole === "ADMIN" && (
                <>
                    <label htmlFor="manager-select">Select Manager: </label>
                    <select
                        id="manager-select"
                        value={managerId}
                        onChange={event => setSelectedManagerId(event.target.value)}
                    >
                        <option value="">Select a manager</option>
                        {managers.map(manager => (
                            <option key={manager.id} value={manager.id}>
                                {manager.fullName} - {manager.department}
                            </option>
                        ))}
                    </select>

                    {managers.length === 0 && (
                        <p>No managers available.</p>
                    )}
                </>
            )}

            {loading && <p>Loading dashboard...</p>}

            {error && <p>Error: {error}</p>}

            {overview && !loading && (
                <div>
                    <h2>Project Statistics</h2>

                    <p>Total Projects: {overview.totalProjects}</p>
                    <p>Completed Projects: {overview.completedProjects}</p>
                    <p>Active Projects: {overview.activeProjects}</p>
                    <p>Overdue Projects: {overview.overdueProjects}</p>
                    <p>At Risk Projects: {overview.atRiskProjects}</p>

                    <h2>Task Statistics</h2>

                    <p>Total Tasks: {overview.totalTasks}</p>
                    <p>Completed Tasks: {overview.completedTasks}</p>
                    <p>Pending Tasks: {overview.pendingTasks}</p>
                    <p>Completion Rate: {overview.taskCompletionRate}%</p>

                    <h2>Resource Statistics</h2>

                    <p>Allocated Employees: {overview.allocatedEmployees}</p>

                    <hr />

                    <h2>Managed Projects</h2>

                    {projects.length === 0 ? (
                        <p>No projects assigned.</p>
                    ) : (
                        <table border="1" cellPadding="10">
                            <thead>
                                <tr>
                                    <th>Project</th>
                                    <th>Status</th>
                                    <th>Priority</th>
                                    <th>Progress</th>
                                    <th>Deadline</th>
                                    <th>Tasks</th>
                                </tr>
                            </thead>

                            <tbody>
                                {projects.map(project => (
                                    <tr key={project.id}>
                                        <td>{project.title}</td>
                                        <td>{project.status}</td>
                                        <td>{project.priority}</td>
                                        <td>{project.progress}%</td>
                                        <td>
                                            {new Date(
                                                project.deadline
                                            ).toLocaleDateString()}
                                        </td>
                                        <td>{project.tasks.length}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
        </div>
    );
};

export default ManagerDashboard;