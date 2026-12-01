import prisma from "../../config/prisma.js";

export const getProjectOverview = async () => {
    const projects = await prisma.project.findMany({
        select: {
            status: true,
            deadline: true
        }
    });

    const today = new Date();

    const totalProjects = projects.length;

    const completedProjects = projects.filter(
        project => project.status === "COMPLETED"
    ).length;

    const inProgressProjects = projects.filter(
        project => project.status === "IN_PROGRESS"
    ).length;

    const pendingProjects = projects.filter(
        project => project.status === "PLANNING"
    ).length;

    const atRiskProjects = projects.filter(
        project => project.status === "AT_RISK"
    ).length;

    const onHoldProjects = projects.filter(
        project => project.status === "ON_HOLD"
    ).length;

    const overdueProjects = projects.filter(
        project =>
            project.status !== "COMPLETED" &&
            project.deadline < today
    ).length;

    const completionRate = totalProjects === 0
        ? 0
        : Math.round((completedProjects / totalProjects) * 100);

    return {
        totalProjects,
        completedProjects,
        inProgressProjects,
        pendingProjects,
        atRiskProjects,
        onHoldProjects,
        overdueProjects,
        completionRate
    };
};