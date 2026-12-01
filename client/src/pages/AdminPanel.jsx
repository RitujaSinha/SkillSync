import { useState, useEffect } from "react";

const AdminPanel = () => {
    const [overview, setOverview] = useState(null);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchAdminData = async () => {
            try {
                const [overviewResponse, usersResponse] =
                    await Promise.all([
                        fetch("http://localhost:5000/api/admin/overview"),
                        fetch("http://localhost:5000/api/admin/users")
                    ]);

                if (!overviewResponse.ok || !usersResponse.ok) {
                    throw new Error("Failed to fetch admin data");
                }

                const overviewResult = await overviewResponse.json();
                const usersResult = await usersResponse.json();

                setOverview(overviewResult.data);
                setUsers(usersResult.data);

            } catch (error) {
                setError(error.message);
            } finally {
                setLoading(false);
            }
        };

        fetchAdminData();
    }, []);

    if (loading) return <p>Loading admin panel...</p>;

    if (error) return <p>Error: {error}</p>;

    return (
        <div>
            <h1>SkillSync Admin Panel</h1>

            <h2>System Overview</h2>

            <p>Total Users: {overview.totalUsers}</p>
            <p>Active Users: {overview.activeUsers}</p>
            <p>Inactive Users: {overview.inactiveUsers}</p>
            <p>Employee Profiles: {overview.totalEmployees}</p>
            <p>Managers: {overview.totalManagers}</p>
            <p>Admins: {overview.totalAdmins}</p>
            <p>Total Projects: {overview.totalProjects}</p>

            <hr />

            <h2>User Management</h2>

            {users.length === 0 ? (
                <p>No registered users found.</p>
            ) : (
                <table border="1" cellPadding="10">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Department</th>
                            <th>Status</th>
                        </tr>
                    </thead>

                    <tbody>
                        {users.map((user) => (
                            <tr key={user.id}>
                                <td>
                                    {user.employee?.fullName || "N/A"}
                                </td>
                                <td>{user.email}</td>
                                <td>{user.role}</td>
                                <td>
                                    {user.employee?.department || "N/A"}
                                </td>
                                <td>
                                    {user.isActive ? "Active" : "Inactive"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
};

export default AdminPanel;