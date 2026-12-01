import prisma from "../../config/prisma.js";

// Retrieve all registered users
export const getAllUsers = async () => {
    return await prisma.user.findMany({
        select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            createdAt: true,
            employee: {
                select: {
                    fullName: true,
                    department: true,
                    designation: true
                }
            }
        },
        orderBy: {
            createdAt: "desc"
        }
    });
};

// Retrieve system statistics
export const getAdminOverview = async () => {
    const [
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalEmployees,
        totalManagers,
        totalAdmins,
        totalProjects
    ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({
            where: { isActive: true }
        }),
        prisma.user.count({
            where: { isActive: false }
        }),
        prisma.employee.count(),
        prisma.user.count({
            where: { role: "MANAGER" }
        }),
        prisma.user.count({
            where: { role: "ADMIN" }
        }),
        prisma.project.count()
    ]);

    return {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalEmployees,
        totalManagers,
        totalAdmins,
        totalProjects
    };
};