import { useState } from "react";

import DashboardLayout from "./components/layout/DashboardLayout.jsx";

import AnalyticsDashboard from "./pages/AnalyticsDashboard.jsx";
import ProjectHistory from "./pages/ProjectHistory.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import ManagerDashboard from "./pages/ManagerDashboard.jsx";
import NotificationPanel from "./pages/NotificationPanel.jsx";
import ProjectManagement from "./pages/ProjectManagement.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import { authApi } from "./services/auth/auth.api.js";
import EmployeeDirectory from "./pages/EmployeeDirectory.jsx";

const rolePages = {
    ADMIN: [
        "analytics",
        "projects",
        "employees",
        "history",
        "admin",
        "manager",
        "notifications"
    ],
    MANAGER: ["manager", "projects", "employees", "notifications"],
    EMPLOYEE: ["projects", "notifications"]
};

const roleLandingPage = {
    ADMIN: "analytics",
    MANAGER: "manager",
    EMPLOYEE: "projects"
};

const pages = {
    analytics: AnalyticsDashboard,
    projects: ProjectManagement,
    employees: EmployeeDirectory,
    history: ProjectHistory,
    admin: AdminPanel,
    manager: ManagerDashboard,
    notifications: NotificationPanel
};

export default function App() {
    const [activePage, setActivePage] = useState("auth");
    const [userRole, setUserRole] = useState(null);
    const [currentUser, setCurrentUser] = useState(null);
    const [dashboardError, setDashboardError] = useState("");

    function handleLoginSuccess(user) {
        const role = user?.role;
        if (!rolePages[role]) {
            throw new Error("Your account has no supported role. Contact an administrator.");
        }

        setCurrentUser(user);
        setUserRole(role);
        setDashboardError("");
        setActivePage(roleLandingPage[role]);
    }

    function handleNavigate(page) {
        if (!rolePages[userRole]?.includes(page)) {
            setDashboardError("Your account does not have access to that section.");
            return;
        }

        setDashboardError("");
        setActivePage(page);
    }

    async function handleLogout() {
        setDashboardError("");
        try {
            await authApi.logout();
            localStorage.removeItem("accessToken");
            setCurrentUser(null);
            setUserRole(null);
            setActivePage("auth");
        } catch (error) {
            setDashboardError(error?.message || "Could not sign out. Please try again.");
        }
    }

    if (activePage === "auth") {
        return (
            <AuthPage
                onLoginSuccess={handleLoginSuccess}
            />
        );
    }

    const ActivePage = pages[activePage] || ProjectManagement;
    const pageContent = activePage === "manager"
        ? <ManagerDashboard currentUser={currentUser} userRole={userRole} />
        : <ActivePage />;

    return (
        <DashboardLayout
            activePage={activePage}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            dashboardError={dashboardError}
            allowedPages={rolePages[userRole] || []}
        >
            {pageContent}
        </DashboardLayout>
    );
}