import prisma from "../../config/prisma.js";

export const getProjectHistory = async (projectId) => {
    const history = await prisma.auditLog.findMany({
        where: {
            entity: "PROJECT",
            entityId: projectId
        },
        include: {
            user: {
                select: {
                    id: true,
                    email: true,
                    role: true
                }
            }
        },
        orderBy: {
            createdAt: "desc"
        }
    });

    return history;
};