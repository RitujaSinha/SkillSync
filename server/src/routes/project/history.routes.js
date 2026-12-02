import express from "express";

import {
    getHistory
} from "../../controllers/project/history.controller.js";

import {
    verifyJWT,
    authorizeRoles
} from "../../middleware/auth.middleware.js";

const router = express.Router();

router.get(
    "/:projectId",
    verifyJWT,
    authorizeRoles("ADMIN"),
    getHistory
);

export default router;