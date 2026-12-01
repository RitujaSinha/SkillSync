import { useState } from "react";
import AnalyticsDashboard from "./pages/AnalyticsDashboard.jsx";
import ProjectHistory from "./pages/ProjectHistory.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";

function App() {
    const [activePage, setActivePage] = useState("analytics");

    return (
        <div>
            <nav>
                <button onClick={() => setActivePage("analytics")}>
                    Analytics Dashboard
                </button>

                <button onClick={() => setActivePage("history")}>
                    Project History
                </button>

                <button onClick={() => setActivePage("admin")}>
                    Admin Panel
                </button>
            </nav>

            <hr />

            {activePage === "analytics" && <AnalyticsDashboard />}
            {activePage === "history" && <ProjectHistory />}
            {activePage === "admin" && <AdminPanel />}
        </div>
    );
}

export default App;