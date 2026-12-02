import express from "express";

import {
    getUsers,
    getOverview
} from "../../controllers/admin/admin.controller.js";

import {
    verifyJWT,
    authorizeRoles
} from "../../middleware/auth.middleware.js";

const router = express.Router();

router.use(verifyJWT);
router.use(authorizeRoles("ADMIN"));

router.get("/users", getUsers);
router.get("/overview", getOverview);

export default router;