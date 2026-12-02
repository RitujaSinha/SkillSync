import express from "express";

import {
    getManagerList,
    getOverview,
    getProjects
} from "../../controllers/manager/manager.controller.js";

import {
    verifyJWT,
    authorizeRoles
} from "../../middleware/auth.middleware.js";

const router = express.Router();

const verifyManagerAccess = (req, res, next) => {
    if (req.user.role === "ADMIN") {
        return next();
    }

    if (
        req.user.role === "MANAGER" &&
        req.user.employeeId === req.params.managerId
    ) {
        return next();
    }

    return res.status(403).json({
        success: false,
        message: "You cannot access another manager's dashboard"
    });
};

router.use(verifyJWT);

router.get(
    "/list",
    authorizeRoles("ADMIN"),
    getManagerList
);

router.get(
    "/:managerId/overview",
    authorizeRoles("ADMIN", "MANAGER"),
    verifyManagerAccess,
    getOverview
);

router.get(
    "/:managerId/projects",
    authorizeRoles("ADMIN", "MANAGER"),
    verifyManagerAccess,
    getProjects
);

export default router;