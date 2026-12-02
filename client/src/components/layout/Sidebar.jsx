const navigation = [
    {
        id: "analytics",
        label: "Command Center",
        icon: "\u25C8"
    },
    {
        id: "projects",
        label: "Project Management",
        icon: "\u25A6"
    },
    {
        id: "history",
        label: "Project History",
        icon: "\u25F7"
    },
    {
        id: "admin",
        label: "Administration",
        icon: "\u2699"
    },
    {
        id: "manager",
        label: "Manager Hub",
        icon: "\u25A3"
    },
    {
        id: "notifications",
        label: "Alert Center",
        icon: "\u2662"
    }
];

function Sidebar({
    activePage,
    onNavigate,
    isOpen,
    onClose
}) {
    return (
        <>
            {isOpen && (
                <button
                    className="sidebar-overlay"
                    onClick={onClose}
                    aria-label="Close navigation"
                />
            )}

            <aside className={`sidebar ${isOpen ? "open" : ""}`}>
                <div className="brand">
                    <div className="brand-name">
                        SKILLSYNC
                    </div>

                    <div className="brand-tagline">
                        Forge Your Workforce
                    </div>
                </div>

                <div className="nav-label">
                    Workspace
                </div>

                <nav className="sidebar-nav">
                    {navigation.map(item => (
                        <button
                            key={item.id}
                            className={`nav-item ${
                                activePage === item.id ? "active" : ""
                            }`}
                            aria-current={
                                activePage === item.id ? "page" : undefined
                            }
                            onClick={() => {
                                onNavigate(item.id);
                                onClose();
                            }}
                        >
                            <span
                                className="nav-icon"
                                aria-hidden="true"
                            >
                                {item.icon}
                            </span>

                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="sidebar-footer">
                    SKILLSYNC · WORKSPACE
                </div>
            </aside>
        </>
    );
}

export default Sidebar;