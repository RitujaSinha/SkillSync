import express from "express";
import {
    getUsers,
    getOverview
} from "../../controllers/admin/admin.controller.js";

const router = express.Router();

router.get("/users", getUsers);
router.get("/overview", getOverview);

export default router;