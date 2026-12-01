const projects = [
    {
        id: 1,
        name: "Payment Gateway",
        status: "COMPLETED",
        deadline: "2026-11-15"
    },
    {
        id: 2,
        name: "Inventory System",
        status: "IN_PROGRESS",
        deadline: "2026-11-20"
    },
    {
        id: 3,
        name: "Customer Portal",
        status: "IN_PROGRESS",
        deadline: "2026-12-15"
    },
    {
        id: 4,
        name: "Employee Portal",
        status: "PENDING",
        deadline: "2026-12-20"
    },
    {
        id: 5,
        name: "Billing System",
        status: "COMPLETED",
        deadline: "2026-11-25"
    }
];

export const getProjectOverview = () => {

    const totalProjects = projects.length;

    const completedProjects = projects.filter(
        project => project.status === "COMPLETED"
    ).length;

    const inProgressProjects = projects.filter(
        project => project.status === "IN_PROGRESS"
    ).length;

    const pendingProjects = projects.filter(
        project => project.status === "PENDING"
    ).length;

    const today = new Date().toISOString().slice(0, 10);

    const overdueProjects = projects.filter(
        project =>
            project.status !== "COMPLETED" &&
            project.deadline < today
    ).length;

    const completionRate = totalProjects === 0
        ? 0
        : (completedProjects / totalProjects) * 100;

    return {
        totalProjects,
        completedProjects,
        inProgressProjects,
        pendingProjects,
        overdueProjects,
        completionRate
    };
};