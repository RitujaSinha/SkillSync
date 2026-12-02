import { useState } from "react";
import AnalyticsDashboard from "./pages/AnalyticsDashboard.jsx";
import ProjectHistory from "./pages/ProjectHistory.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import ProjectManagement from "./pages/ProjectManagement.jsx";

const navigation = [
    { id: "analytics", label: "Command Center", icon: "◈" },
    { id: "history", label: "Project History", icon: "◷" },
    { id: "admin", label: "Administration", icon: "⚙" },
    { id: "projects", label: "Project Management", icon: "▦" }
];

const pageTitles = {
    analytics: "Command Center",
    history: "Project History",
    admin: "Administration",
    projects: "Project Management"
};

function App() {
    const [activePage, setActivePage] = useState("projects");

    return (
        <div className="app-shell">
            <aside className="app-sidebar">
                <a className="brand" href="#" onClick={(event) => {
                    event.preventDefault();
                    setActivePage("projects");
                }}>
                    <span className="brand-name">SKILLSYNC</span>
                    <span className="brand-tagline">FORGE YOUR WORKFORCE</span>
                </a>
                <p className="nav-caption">WORKSPACE</p>
                <nav className="app-nav" aria-label="Main navigation">
                    {navigation.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            aria-current={activePage === item.id ? "page" : undefined}
                            onClick={() => setActivePage(item.id)}
                        >
                            <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>
                <div className="sidebar-foot">SKILLSYNC · WORKSPACE</div>
            </aside>

            <div className="app-main">
                <header className="app-header">
                    <div>
                        <span className="app-header-label">WORKFORCE INTELLIGENCE</span>
                        <h1>{pageTitles[activePage]}</h1>
                    </div>
                    <span className="app-header-note">PROJECT WORKSPACE</span>
                </header>

                {activePage === "projects" && <ProjectManagement />}
                {activePage === "analytics" && <div className="legacy-page"><AnalyticsDashboard /></div>}
                {activePage === "history" && <div className="legacy-page"><ProjectHistory /></div>}
                {activePage === "admin" && <div className="legacy-page"><AdminPanel /></div>}
            </div>
        </div>
    );
}

export default App;
