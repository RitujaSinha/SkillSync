function Header({
    title,
    onMenuClick,
    onNotificationsClick,
    onLogout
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
                    onClick={onLogout}
                    className="primary-button"
                >
                    Sign Out
                </button>
            </div>
        </header>
    );
}

export default Header;