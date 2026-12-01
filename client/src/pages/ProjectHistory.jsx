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
                `http://localhost:5000/api/history/${encodeURIComponent(projectId.trim())}`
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
        <div>
            <h1>Project History</h1>

            <input
                type="text"
                placeholder="Enter Project ID"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
            />

            <button onClick={fetchHistory} disabled={loading}>
                View History
            </button>

            {loading && <p>Loading history...</p>}

            {error && <p>{error}</p>}

            {searched && history.length === 0 && (
                <p>No project history found.</p>
            )}

            {history.map((record) => (
                <div key={record.id}>
                    <h3>{record.action}</h3>
                    <p>Performed by: {record.user.email}</p>
                    <p>Role: {record.user.role}</p>
                    <p>
                        Date: {new Date(record.createdAt).toLocaleString()}
                    </p>
                    <hr />
                </div>
            ))}
        </div>
    );
};

export default ProjectHistory;