import { getProjectHistory } from "../../services/project/history.service.js";

export const getHistory = async (req, res) => {
    try {
        const { projectId } = req.params;

        const history = await getProjectHistory(projectId);

        return res.status(200).json({
            success: true,
            data: history
        });

    } catch (error) {
        console.error("Project history error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch project history"
        });
    }
};