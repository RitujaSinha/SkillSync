import express from "express";

import {
    getNotifications,
    getUnreadNotificationsCount,
    markAsRead,
    markAllAsRead
} from "../../controllers/notification/notification.controller.js";

import {
    verifyJWT
} from "../../middleware/auth.middleware.js";

const router = express.Router();

router.use(verifyJWT);

router.get("/", getNotifications);
router.get("/unread-count", getUnreadNotificationsCount);
router.patch("/read-all", markAllAsRead);
router.patch("/:notificationId/read", markAsRead);

export default router;