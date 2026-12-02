import {
    getUserNotifications,
    getUnreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead
} from "../../services/notification/notification.service.js";

export const getNotifications = async (req, res) => {
    try {
        const userId = req.user.id;

        const notifications = await getUserNotifications(userId);

        return res.status(200).json({
            success: true,
            data: notifications
        });
    } catch (error) {
        console.error("Notification fetch error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch notifications"
        });
    }
};

export const getUnreadNotificationsCount = async (req, res) => {
    try {
        const userId = req.user.id;

        const count = await getUnreadCount(userId);

        return res.status(200).json({
            success: true,
            data: { count }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch unread count"
        });
    }
};

export const markAsRead = async (req, res) => {
    try {
        const userId = req.user.id;
        const { notificationId } = req.params;

        const result = await markNotificationAsRead(
            notificationId,
            userId
        );

        if (result.count === 0) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Notification marked as read"
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to update notification"
        });
    }
};

export const markAllAsRead = async (req, res) => {
    try {
        const userId = req.user.userId;

        const result = await markAllNotificationsAsRead(userId);

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            data: {
                updatedCount: result.count
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to update notifications"
        });
    }
};