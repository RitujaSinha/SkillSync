import prisma from "../../config/prisma.js";
import { emitToUser } from "../../config/socket.js";

export const publishNotification = (notification) => {
    emitToUser(
        notification.userId,
        "notification:new",
        notification
    );
};


export const createNotification = async (
    { userId, title, message, type },
    db = prisma
) => {
    const notification = await db.notification.create({
        data: {
            userId,
            title,
            message,
            type
        }
    });


    if (db === prisma) {
        publishNotification(notification);
    }

    return notification;
};


export const getUserNotifications = async (userId) => {
    return prisma.notification.findMany({
        where: {
            userId
        },
        orderBy: {
            createdAt: "desc"
        }
    });
};

export const getUnreadCount = async (userId) => {
    return prisma.notification.count({
        where: {
            userId,
            isRead: false
        }
    });
};


export const markNotificationAsRead = async (
    notificationId,
    userId
) => {
    const result = await prisma.notification.updateMany({
        where: {
            id: notificationId,
            userId,
            isRead: false
        },
        data: {
            isRead: true
        }
    });

    if (result.count > 0) {
        emitToUser(userId, "notification:read", {
            notificationId
        });
    }

    return result;
};


export const markAllNotificationsAsRead = async (userId) => {
    const result = await prisma.notification.updateMany({
        where: {
            userId,
            isRead: false
        },
        data: {
            isRead: true
        }
    });

    if (result.count > 0) {
        emitToUser(userId, "notification:read-all", {});
    }

    return result;
};


export const notifyTaskAssignment = async (
    employeeId,
    taskTitle,
    projectTitle,
    db = prisma
) => {
    const employee = await db.employee.findUnique({
        where: {
            id: employeeId
        },
        select: {
            userId: true
        }
    });

    if (!employee) {
        throw new Error("Employee not found");
    }

    return createNotification({
        userId: employee.userId,
        title: "New Task Assignment",
        message: `You have been assigned the task "${taskTitle}" in project "${projectTitle}".`,
        type: "TASK_ASSIGNMENT"
    }, db);
};


export const notifyProjectAssignment = async (
    employeeId,
    projectTitle,
    db = prisma
) => {
    const employee = await db.employee.findUnique({
        where: {
            id: employeeId
        },
        select: {
            userId: true
        }
    });

    if (!employee) {
        throw new Error("Employee not found");
    }

    return createNotification({
        userId: employee.userId,
        title: "New Project Assignment",
        message: `You have been allocated to project "${projectTitle}".`,
        type: "PROJECT_ASSIGNMENT"
    }, db);
};