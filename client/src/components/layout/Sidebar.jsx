const navigation = [
    { id: "analytics", label: "Command Center", icon: "◈" },
    { id: "projects", label: "Project Management", icon: "▦" },
    { id: "employees", label: "Employee Directory", icon: "♙" },
    { id: "history", label: "Project History", icon: "◷" },
    { id: "admin", label: "Administration", icon: "⚙" },
    { id: "manager", label: "Manager Hub", icon: "▣" },
    { id: "notifications", label: "Alert Center", icon: "♢" }
];

function Sidebar({
    activePage,
    onNavigate,
    isOpen,
    onClose,
    allowedPages
}) {
    const visibleNavigation = navigation.filter((item) =>
        allowedPages.includes(item.id)
    );

    return (
        <>
            {isOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/60 lg:hidden"
                    onClick={onClose}
                />
            )}

            <aside
                className={`
                    fixed inset-y-0 left-0 z-50
                    flex w-[250px] flex-col
                    border-r border-[var(--border)]
                    bg-[var(--bg-secondary)]
                    transition-transform duration-300
                    lg:static lg:translate-x-0
                    ${isOpen ? "translate-x-0" : "-translate-x-full"}
                `}
            >
                <div className="border-b border-[var(--border)] p-6">
                    <h2 className="text-2xl font-bold text-amber-500">
                        SkillSync
                    </h2>

                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Forge Your Workforce
                    </p>
                </div>

                <nav className="flex flex-1 flex-col gap-2 p-4">
                    {visibleNavigation.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                                onNavigate(item.id);
                                onClose();
                            }}
                            className={`
                                flex items-center gap-3
                                rounded-lg px-4 py-3
                                text-left text-sm
                                transition-colors
                                ${
                                    activePage === item.id
                                        ? "bg-amber-500/15 text-amber-500"
                                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                }
                            `}
                        >
                            <span>{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>
            </aside>
        </>
    );
}

export default Sidebar;