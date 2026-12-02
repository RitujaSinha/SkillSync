import { useState } from "react";
import AnalyticsDashboard from "./pages/AnalyticsDashboard.jsx";
import ProjectHistory from "./pages/ProjectHistory.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import ProjectManagement from "./pages/ProjectManagement.jsx";
import AuthPage from "./pages/AuthPage.jsx";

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
    projects: "Project Management",
    auth: "Account access"
};

export default function App() {
    const [activePage, setActivePage] = useState("projects");

    return (
        <div className="min-h-screen bg-[#100b08] text-[#e8dccb] lg:grid lg:grid-cols-[258px_minmax(0,1fr)]">
            <aside className="fixed inset-x-0 bottom-0 z-20 border-t border-[#39271b] bg-[#100b08] p-2 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-r lg:border-t-0 lg:px-3 lg:py-7">
                <a
                    className="mb-10 hidden px-3 no-underline lg:block"
                    href="#projects"
                    onClick={(event) => {
                        event.preventDefault();
                        setActivePage("projects");
                    }}
                >
                    <span className="block font-serif text-3xl font-bold tracking-wider text-[#e0a121]">SKILLSYNC</span>
                    <span className="mt-2 block text-[9px] tracking-[0.24em] text-[#a68f78]">FORGE YOUR WORKFORCE</span>
                </a>
                <p className="mb-3 hidden px-3 text-[9px] tracking-[0.2em] text-[#826f5d] lg:block">WORKSPACE</p>
                <nav aria-label="Main navigation" className="flex justify-around gap-1 lg:grid lg:content-start lg:gap-2">
                    {navigation.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            aria-current={activePage === item.id ? "page" : undefined}
                            onClick={() => setActivePage(item.id)}
                            className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-lg border px-1 text-[9px] transition sm:text-[10px] lg:min-h-12 lg:flex-row lg:flex-none lg:justify-start lg:gap-3 lg:px-3 lg:text-xs ${
                                activePage === item.id
                                    ? "border-[#e0a121] bg-[#e0a121]/10 text-[#e0a121] lg:shadow-[inset_3px_0_0_#e0a121]"
                                    : "border-transparent text-[#b4a08a] hover:bg-[#e0a121]/5 hover:text-[#efe3d2]"
                            }`}
                        >
                            <span aria-hidden="true" className="text-sm lg:w-5 lg:text-center">{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>
                <div className="mt-auto hidden border-t border-[#39271b] px-3 pt-5 text-[9px] tracking-wider text-[#8d7964] lg:block">SKILLSYNC · WORKSPACE</div>
            </aside>

            <div className="min-w-0 pb-16 lg:pb-0">
                <header className="sticky top-0 z-10 flex min-h-[76px] items-center justify-between gap-4 border-b border-[#39271b] bg-[#170f0a]/95 px-4 backdrop-blur sm:px-7 lg:min-h-[85px] lg:px-9">
                    <div>
                        <span className="mb-1 block text-[9px] font-bold tracking-[0.2em] text-[#e0a121]">WORKFORCE INTELLIGENCE</span>
                        <h1 className="font-serif text-xl text-[#efe3d2] sm:text-2xl">{pageTitles[activePage]}</h1>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActivePage(activePage === "auth" ? "projects" : "auth")}
                        className="rounded-lg border border-[#473222] px-2.5 py-2 text-[9px] font-semibold tracking-wider text-[#c9b396] transition hover:border-[#e0a121] hover:text-[#e0a121] sm:text-[10px]"
                    >
                        {activePage === "auth" ? "WORKSPACE" : "SIGN IN"}
                    </button>
                </header>

                {activePage === "projects" && <ProjectManagement />}
                {activePage === "analytics" && <AnalyticsDashboard />}
                {activePage === "history" && <ProjectHistory />}
                {activePage === "admin" && <AdminPanel />}
                {activePage === "auth" && <AuthPage />}
            </div>
        </div>
    );
}
