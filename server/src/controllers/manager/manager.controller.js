import {
    getManagers,
    getManagerProjects,
    getManagerOverview
} from "../../services/manager/manager.service.js";

export const getManagerList = async (req, res) => {
    try {
        const managers = await getManagers();

        return res.status(200).json({
            success: true,
            data: managers
        });
    } catch (error) {
        console.error("Manager list error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch managers"
        });
    }
};

export const getOverview = async (req, res) => {
    try {
        const { managerId } = req.params;

        const overview = await getManagerOverview(managerId);

        return res.status(200).json({
            success: true,
            data: overview
        });
    } catch (error) {
        console.error("Manager overview error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch manager overview"
        });
    }
};

export const getProjects = async (req, res) => {
    try {
        const { managerId } = req.params;

        const projects = await getManagerProjects(managerId);

        return res.status(200).json({
            success: true,
            data: projects
        });
    } catch (error) {
        console.error("Manager projects error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch manager projects"
        });
    }
};