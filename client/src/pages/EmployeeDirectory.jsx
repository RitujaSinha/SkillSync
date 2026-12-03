import { useEffect, useState } from "react";
import api from "../api/axios.js";

const PAGE_SIZE = 10;

export default function EmployeeDirectory() {
    const [employees, setEmployees] = useState([]);
    const [pagination, setPagination] = useState(null);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let isCurrent = true;

        async function loadEmployees() {
            setLoading(true);
            setError("");

            try {
                const response = await api.get("/employees", {
                    params: { page, limit: PAGE_SIZE }
                });

                if (isCurrent) {
                    setEmployees(response.data.data);
                    setPagination(response.data.pagination);
                }
            } catch (requestError) {
                if (isCurrent) {
                    setError(
                        requestError.response?.data?.message
                        || "Could not load the employee directory."
                    );
                }
            } finally {
                if (isCurrent) {
                    setLoading(false);
                }
            }
        }

        loadEmployees();

        return () => {
            isCurrent = false;
        };
    }, [page]);

    return (
        <main className="mx-auto w-full max-w-[1380px] px-4 py-8 text-[#e8dccb] sm:px-7 lg:px-10">
            <div className="mb-6">
                <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">
                    WORKFORCE INTELLIGENCE
                </p>
                <h2 className="mt-1 font-serif text-3xl text-[#efe3d2]">
                    Employee Directory
                </h2>
            </div>

            {error && (
                <p role="alert" className="mb-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                    {error}
                </p>
            )}

            <section className="overflow-hidden rounded-xl border border-[#3d2c20] bg-[#1b120e]">
                <div className="flex items-center justify-between border-b border-[#3d2c20] px-5 py-4">
                    <h3 className="font-serif text-xl text-[#efe3d2]">Employees</h3>
                    {pagination && (
                        <span className="text-sm text-[#9c8874]">
                            {pagination.total} total
                        </span>
                    )}
                </div>

                {loading ? (
                    <p className="p-5 text-sm text-[#9c8874]">Loading employees…</p>
                ) : employees.length === 0 && !error ? (
                    <p className="p-5 text-sm text-[#9c8874]">No employees found.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-left">
                            <thead className="bg-[#150e0a] text-xs uppercase tracking-wider text-[#aa9076]">
                                <tr>
                                    <th className="px-5 py-3 font-semibold">Name</th>
                                    <th className="px-5 py-3 font-semibold">Email</th>
                                    <th className="px-5 py-3 font-semibold">Designation</th>
                                    <th className="px-5 py-3 font-semibold">Department</th>
                                    <th className="px-5 py-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#38271e] text-sm">
                                {employees.map((employee) => (
                                    <tr key={employee.id} className="hover:bg-[#e0a121]/5">
                                        <td className="px-5 py-3.5 font-semibold text-[#efe3d2]">
                                            {employee.fullName}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#c2ad93]">
                                            {employee.user?.email || "—"}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#d3bda1]">
                                            {employee.designation}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#d3bda1]">
                                            {employee.department}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#d3bda1]">
                                            {employee.status.replaceAll("_", " ")}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {pagination && pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#3d2c20] px-5 py-3">
                        <button
                            type="button"
                            className="rounded-md border border-[#493525] px-3 py-2 text-sm text-[#d3bda1] disabled:opacity-50"
                            disabled={page <= 1 || loading}
                            onClick={() => setPage((current) => current - 1)}
                        >
                            Previous
                        </button>
                        <span className="text-sm text-[#9c8874]">
                            Page {pagination.page} of {pagination.totalPages}
                        </span>
                        <button
                            type="button"
                            className="rounded-md border border-[#493525] px-3 py-2 text-sm text-[#d3bda1] disabled:opacity-50"
                            disabled={page >= pagination.totalPages || loading}
                            onClick={() => setPage((current) => current + 1)}
                        >
                            Next
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
}