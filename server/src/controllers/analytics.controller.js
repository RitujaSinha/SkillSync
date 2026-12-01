import { getProjectOverview } from "../services/analytics.service.js";

export const getOverview = (req, res) => {

    try {

        const overview = getProjectOverview();

        return res.status(200).json({
            success: true,
            data: overview
        });

    } catch (error) {

        console.error("Analytics overview error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve project overview"
        });
    }
};