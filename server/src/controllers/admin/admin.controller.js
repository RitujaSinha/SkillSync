import {
    getAllUsers,
    getAdminOverview
} from "../../services/admin/admin.service.js";

export const getUsers = async (req, res) => {
    try {
        const users = await getAllUsers();

        return res.status(200).json({
            success: true,
            data: users
        });
    } catch (error) {
        console.error("Fetch users error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch users"
        });
    }
};

export const getOverview = async (req, res) => {
    try {
        const overview = await getAdminOverview();

        return res.status(200).json({
            success: true,
            data: overview
        });
    } catch (error) {
        console.error("Admin overview error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch admin overview"
        });
    }
};