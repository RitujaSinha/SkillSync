import express from "express";

import {
    getOverview
} from "../../controllers/analytics/analytics.controller.js";

import {
    verifyJWT,
    authorizeRoles
} from "../../middleware/auth.middleware.js";

const router = express.Router();

router.get(
    "/overview",
    verifyJWT,
    authorizeRoles("ADMIN"),
    getOverview
);

export default router;