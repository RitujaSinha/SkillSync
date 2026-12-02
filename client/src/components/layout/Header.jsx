function Header({
    title,
    activePage,
    onMenuClick,
    onNotificationsClick,
    onAuthClick
}) {
    return (
        <header className="app-header">
            <div className="header-actions">
                <button
                    className="mobile-menu"
                    onClick={onMenuClick}
                    aria-label="Open navigation"
                >
                    ☰
                </button>

                <div>
                    <div className="header-eyebrow">
                        WORKFORCE INTELLIGENCE
                    </div>

                    <h1 className="header-title">
                        {title}
                    </h1>
                </div>
            </div>

            <div className="header-actions">
                <button
                    onClick={onNotificationsClick}
                    aria-label="Open notifications"
                >
                    ♢ Alerts
                </button>

                <button
                    onClick={onAuthClick}
                    className="primary-button"
                >
                    {activePage === "auth"
                        ? "Workspace"
                        : "Sign In"}
                </button>
            </div>
        </header>
    );
}

export default Header;