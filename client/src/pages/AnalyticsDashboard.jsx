import { useState, useEffect } from "react";

const AnalyticsDashboard = () => {
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchAnalytics = async () => {
            try {
                const response = await fetch(
                    "http://localhost:5000/api/analytics/overview"
                );

                if (!response.ok) {
                    throw new Error("Failed to fetch analytics");
                }

                const result = await response.json();

                setAnalytics(result.data);
            } catch (error) {
                setError(error.message);
            } finally {
                setLoading(false);
            }
        };

        fetchAnalytics();
    }, []);

    if (loading) {
        return <p>Loading analytics...</p>;
    }

    if (error) {
        return <p>Error: {error}</p>;
    }

    return (
        <div>
            <h1>SkillSync Analytics Dashboard</h1>

            <p>Total Projects: {analytics.totalProjects}</p>
            <p>Completed: {analytics.completedProjects}</p>
            <p>In Progress: {analytics.inProgressProjects}</p>
            <p>Pending: {analytics.pendingProjects}</p>
            <p>Overdue: {analytics.overdueProjects}</p>
            <p>Completion Rate: {analytics.completionRate}%</p>
        </div>
    );
};

export default AnalyticsDashboard;