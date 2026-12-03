import { useState, useEffect } from "react";

const AnalyticsDashboard = () => {
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchAnalytics = async () => {
            try {
                const response = await fetch(
                    "http://localhost:3000/api/analytics/overview",
                    { credentials: "include" }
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
        return (
            <main className="mx-auto w-full max-w-[1380px] px-4 py-8 text-[#d3bda1] sm:px-7 lg:px-10">
                <p className="rounded-xl border border-[#3d2c20] bg-[#1b120e] p-6">Loading analytics…</p>
            </main>
        );
    }

    if (error) {
        return (
            <main className="mx-auto w-full max-w-[1380px] px-4 py-8 sm:px-7 lg:px-10">
                <p role="alert" className="rounded-xl border border-red-900 bg-red-950/40 p-5 text-sm text-red-200">Error: {error}</p>
            </main>
        );
    }

    return (
        <main className="mx-auto w-full max-w-[1380px] px-4 py-8 text-[#e8dccb] sm:px-7 lg:px-10">
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">WORKFORCE INTELLIGENCE</p>
            <h2 className="mb-6 mt-1 font-serif text-4xl text-[#efe3d2]">Analytics overview</h2>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                    ["Total projects", analytics.totalProjects],
                    ["Completed", analytics.completedProjects],
                    ["In progress", analytics.inProgressProjects],
                    ["Pending", analytics.pendingProjects],
                    ["Overdue", analytics.overdueProjects],
                    ["Completion rate", `${analytics.completionRate}%`]
                ].map(([label, value]) => (
                    <article key={label} className="rounded-xl border border-[#3d2c20] bg-gradient-to-br from-[#1d130e] to-[#170f0b] p-5">
                        <p className="text-xs text-[#9c8874]">{label}</p>
                        <p className="mt-2 font-serif text-3xl text-[#efe3d2]">{value}</p>
                    </article>
                ))}
            </section>
        </main>
    );
};

export default AnalyticsDashboard;