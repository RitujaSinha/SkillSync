import { useState, useEffect } from "react";

const API_URL = "http://localhost:3000/api/notifications";

const NotificationPanel = () => {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const unreadCount = notifications.filter(
        notification => !notification.isRead
    ).length;

    const requestNotifications = async () => {
        const response = await fetch(API_URL, {
            credentials: "include"
        });

        if (response.status === 401) {
            throw new Error("Please log in to view notifications");
        }

        if (!response.ok) {
            throw new Error("Failed to fetch notifications");
        }

        const result = await response.json();
        return result.data;
    };

    const fetchNotifications = async () => {
        try {
            setError("");
            setNotifications(await requestNotifications());
        } catch (error) {
            setError(error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let isCurrent = true;

        requestNotifications()
            .then(result => {
                if (isCurrent) {
                    setError("");
                    setNotifications(result);
                }
            })
            .catch(error => {
                if (isCurrent) {
                    setError(error.message);
                }
            })
            .finally(() => {
                if (isCurrent) {
                    setLoading(false);
                }
            });

        return () => {
            isCurrent = false;
        };
    }, []);

    const markAsRead = async (notificationId) => {
        try {
            setError("");

            const response = await fetch(
                `${API_URL}/${notificationId}/read`,
                {
                    method: "PATCH",
                    credentials: "include"
                }
            );

            if (!response.ok) {
                throw new Error("Failed to update notification");
            }

            setNotifications(previous =>
                previous.map(notification =>
                    notification.id === notificationId
                        ? { ...notification, isRead: true }
                        : notification
                )
            );

        } catch (error) {
            setError(error.message);
        }
    };

    const markAllAsRead = async () => {
        try {
            setError("");

            const response = await fetch(
                `${API_URL}/read-all`,
                {
                    method: "PATCH",
                    credentials: "include"
                }
            );

            if (!response.ok) {
                throw new Error("Failed to update notifications");
            }

            await fetchNotifications();

        } catch (error) {
            setError(error.message);
        }
    };

    if (loading) {
        return <p>Loading notifications...</p>;
    }

    return (
        <div>
            <h1>Notifications</h1>

            <p>Unread Notifications: {unreadCount}</p>

            <button
                onClick={markAllAsRead}
                disabled={unreadCount === 0}
            >
                Mark All as Read
            </button>

            <button onClick={fetchNotifications}>
                Refresh
            </button>

            {error && <p>Error: {error}</p>}

            <hr />

            {notifications.length === 0 && !error && (
                <p>No notifications available.</p>
            )}

            {notifications.map(notification => (
                <div key={notification.id}>
                    <h3>{notification.title}</h3>

                    <p>{notification.message}</p>

                    <p>Type: {notification.type}</p>

                    <p>
                        {new Date(
                            notification.createdAt
                        ).toLocaleString()}
                    </p>

                    <p>
                        Status: {notification.isRead ? "Read" : "Unread"}
                    </p>

                    {!notification.isRead && (
                        <button
                            onClick={() => markAsRead(notification.id)}
                        >
                            Mark as Read
                        </button>
                    )}

                    <hr />
                </div>
            ))}
        </div>
    );
};

export default NotificationPanel;