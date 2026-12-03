import { useState } from "react";

const ProjectHistory = () => {
    const [projectId, setProjectId] = useState("");
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [searched, setSearched] = useState(false);

    const fetchHistory = async () => {
        if (!projectId.trim()) {
            setError("Please enter a project ID");
            return;
        }

        setLoading(true);
        setError(null);
        setHistory([]);
        setSearched(false);

        try {
            const response = await fetch(
                `http://localhost:3000/api/history/${encodeURIComponent(projectId.trim())}`,
                { credentials: "include" }
            );

            if (!response.ok) {
                throw new Error("Failed to fetch project history");
            }

            const result = await response.json();
            setHistory(result.data);
            setSearched(true);

        } catch (error) {
            setError(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="mx-auto w-full max-w-[1380px] px-4 py-8 text-[#e8dccb] sm:px-7 lg:px-10">
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">AUDIT TRAIL</p>
            <h2 className="mb-6 mt-1 font-serif text-4xl text-[#efe3d2]">Project history</h2>
            <form className="mb-5 flex flex-col gap-3 rounded-xl border border-[#3d2c20] bg-[#1b120e] p-5 sm:flex-row" onSubmit={(event) => {
                event.preventDefault();
                fetchHistory();
            }}>
                <input
                    className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#493525] bg-[#120d0a] px-3 text-sm text-[#efe3d2] outline-none placeholder:text-[#806d5a] focus:border-[#e0a121]"
                    type="text"
                    placeholder="Enter project ID"
                    value={projectId}
                    onChange={(event) => setProjectId(event.target.value)}
                />
                <button className="min-h-10 rounded-lg border border-[#e0a121] bg-[#e0a121] px-4 text-sm font-semibold text-[#1a1109] hover:bg-[#f0bc4f] disabled:opacity-50" type="submit" disabled={loading}>
                    {loading ? "Loading…" : "View history"}
                </button>
            </form>

            {loading && <p className="rounded-xl border border-[#3d2c20] bg-[#1b120e] p-5 text-sm text-[#d3bda1]">Loading history…</p>}
            {error && <p role="alert" className="rounded-xl border border-red-900 bg-red-950/40 p-4 text-sm text-red-200">{error}</p>}
            {searched && history.length === 0 && !error && <p className="rounded-xl border border-[#3d2c20] bg-[#1b120e] p-5 text-sm text-[#9c8874]">No project history found.</p>}

            <div className="grid gap-3">
                {history.map((record) => (
                    <article key={record.id} className="rounded-xl border border-[#3d2c20] bg-[#1b120e] p-5">
                        <h3 className="font-serif text-lg text-[#efe3d2]">{record.action}</h3>
                        <p className="mt-2 text-sm text-[#c2ad93]">Performed by {record.user.email} · {record.user.role}</p>
                        <p className="mt-1 text-xs text-[#9c8874]">{new Date(record.createdAt).toLocaleString()}</p>
                    </article>
                ))}
            </div>
        </main>
    );
};

export default ProjectHistory;