import { getProjectOverview } from "../../services/analytics/analytics.service.js";

export const getOverview = async (req, res) => {
    try {
        const overview = await getProjectOverview();

        return res.status(200).json({
            success: true,
            data: overview
        });

    } catch (error) {
        console.error("Analytics error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch project analytics"
        });
    }
};