import { useState } from "react";

import DashboardLayout from "./components/layout/DashboardLayout.jsx";

import AnalyticsDashboard from "./pages/AnalyticsDashboard.jsx";
import ProjectHistory from "./pages/ProjectHistory.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import ManagerDashboard from "./pages/ManagerDashboard.jsx";
import NotificationPanel from "./pages/NotificationPanel.jsx";
import ProjectManagement from "./pages/ProjectManagement.jsx";

const pages = {
    analytics: AnalyticsDashboard,
    projects: ProjectManagement,
    history: ProjectHistory,
    admin: AdminPanel,
    manager: ManagerDashboard,
    notifications: NotificationPanel
};

function App() {
    const [activePage, setActivePage] = useState("projects");

    const ActivePage = pages[activePage];

    return (
        <DashboardLayout
            activePage={activePage}
            onNavigate={setActivePage}
        >
            <ActivePage />
        </DashboardLayout>
    );
}

export default App;