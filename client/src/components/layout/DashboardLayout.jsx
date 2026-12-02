import { useState } from "react";

import Sidebar from "./Sidebar.jsx";
import Header from "./Header.jsx";

const pageTitles = {
    analytics: "Project Command Center",
    projects: "Project Management",
    history: "Project History",
    admin: "Administration",
    manager: "Manager Hub",
    notifications: "Alert Center"
};

function DashboardLayout({
    activePage,
    onNavigate,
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
            />

            <div className="main-layout">
                <Header
                    title={pageTitles[activePage]}
                    onMenuClick={() => setSidebarOpen(true)}
                    onNotificationsClick={() =>
                        onNavigate("notifications")
                    }
                />

                <main className="page-content">
                    {children}
                </main>
            </div>
        </div>
    );
}

export default DashboardLayout;