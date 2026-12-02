import prisma from "../../config/prisma.js";

export const getManagers = async () => {
    return prisma.employee.findMany({
        where: {
            user: {
                role: "MANAGER",
                isActive: true
            }
        },
        select: {
            id: true,
            fullName: true,
            department: true
        },
        orderBy: {
            fullName: "asc"
        }
    });
};

export const getManagerProjects = async (managerId) => {
    return prisma.project.findMany({
        where: {
            managerId
        },
        include: {
            tasks: {
                select: {
                    id: true,
                    title: true,
                    status: true
                }
            },
            allocations: {
                where: {
                    isActive: true
                },
                select: {
                    employeeId: true
                }
            }
        },
        orderBy: {
            deadline: "asc"
        }
    });
};

export const getManagerOverview = async (managerId) => {
    const projects = await getManagerProjects(managerId);

    const today = new Date();

    const tasks = projects.flatMap(project => project.tasks);

    const employeeIds = new Set(
        projects.flatMap(project =>
            project.allocations.map(
                allocation => allocation.employeeId
            )
        )
    );

    const totalTasks = tasks.length;

    const completedTasks = tasks.filter(
        task => task.status === "DONE"
    ).length;

    return {
        totalProjects: projects.length,

        completedProjects: projects.filter(
            project => project.status === "COMPLETED"
        ).length,

        activeProjects: projects.filter(
            project => ["IN_PROGRESS", "AT_RISK"].includes(project.status)
        ).length,

        overdueProjects: projects.filter(
            project =>
                project.status !== "COMPLETED" &&
                new Date(project.deadline) < today
        ).length,

        atRiskProjects: projects.filter(
            project => project.status === "AT_RISK"
        ).length,

        totalTasks,

        completedTasks,

        pendingTasks: totalTasks - completedTasks,

        allocatedEmployees: employeeIds.size,

        taskCompletionRate: totalTasks === 0
            ? 0
            : Math.round((completedTasks / totalTasks) * 100)
    };
};