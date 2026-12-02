const navigation = [
    {
        id: "analytics",
        label: "Command Center",
        icon: "◈"
    },
    {
        id: "history",
        label: "Project History",
        icon: "◷"
    },
    {
        id: "admin",
        label: "Administration",
        icon: "⚙"
    },
    {
        id: "manager",
        label: "Manager Hub",
        icon: "▦"
    },
    {
        id: "notifications",
        label: "Alert Center",
        icon: "♢"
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