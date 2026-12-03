import { useState } from "react";

import Sidebar from "./Sidebar.jsx";
import Header from "./Header.jsx";

const pageTitles = {
    analytics: "Project Command Center",
    projects: "Project Management",
    employees: "Employee Directory",
    history: "Project History",
    admin: "Administration",
    manager: "Manager Hub",
    notifications: "Alert Center",
    auth: "Account Access"
};

function DashboardLayout({
    activePage,
    onNavigate,
    onLogout,
    dashboardError,
    allowedPages,
    children
}) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="app-layout">
            <Sidebar
                activePage={activePage}
                onNavigate={onNavigate}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                allowedPages={allowedPages}
            />

            <div className="main-layout">
                <Header
                    title={pageTitles[activePage]}
                    onMenuClick={() => setSidebarOpen(true)}
                    onNotificationsClick={() =>
                        onNavigate("notifications")
                    }
                    onLogout={onLogout}
                />

                <main className="page-content">
                    {dashboardError && (
                        <div
                            role="alert"
                            className="m-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-200"
                        >
                            {dashboardError}
                        </div>
                    )}
                    {children}
                </main>
            </div>
        </div>
    );
}

export default DashboardLayout;