import { useMemo, useState } from "react";

const sampleUsers = [
    { id: "demo-1", name: "Aarav Mehta", email: "aarav.mehta@example.test", role: "ADMIN", department: "Platform", active: true },
    { id: "demo-2", name: "Mira Kapoor", email: "mira.kapoor@example.test", role: "MANAGER", department: "Engineering", active: true },
    { id: "demo-3", name: "Kabir Shah", email: "kabir.shah@example.test", role: "EMPLOYEE", department: "Engineering", active: true },
    { id: "demo-4", name: "Anaya Rao", email: "anaya.rao@example.test", role: "MANAGER", department: "People", active: true },
    { id: "demo-5", name: "Dev Malhotra", email: "dev.malhotra@example.test", role: "EMPLOYEE", department: "Design", active: false },
    { id: "demo-6", name: "Ishita Sen", email: "ishita.sen@example.test", role: "EMPLOYEE", department: "Product", active: true }
];

const summary = [
    { label: "TOTAL USERS", value: "248", change: "+12 this month", icon: "♙" },
    { label: "ACTIVE USERS", value: "231", change: "93.1% of workforce", icon: "◉" },
    { label: "EMPLOYEE PROFILES", value: "219", change: "Across 8 departments", icon: "▦" },
    { label: "ACTIVE PROJECTS", value: "34", change: "6 critical priority", icon: "◈" }
];

const departments = [
    { name: "Engineering", count: 72, share: "33%", widthClass: "w-[33%]" },
    { name: "Product", count: 41, share: "19%", widthClass: "w-[19%]" },
    { name: "People", count: 28, share: "13%", widthClass: "w-[13%]" },
    { name: "Design", count: 24, share: "11%", widthClass: "w-[11%]" }
];

function AdminPanel() {
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const visibleUsers = useMemo(() => sampleUsers.filter((user) => {
        const matchesSearch = `${user.name} ${user.email} ${user.department}`
            .toLowerCase()
            .includes(search.toLowerCase());
        return matchesSearch && (roleFilter === "ALL" || user.role === roleFilter);
    }), [search, roleFilter]);

    return (
        <main className="mx-auto w-full max-w-[1380px] px-4 py-7 text-[#e8dccb] sm:px-7 lg:px-10 lg:py-10">
            <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">SYSTEM OPERATIONS</p>
                    <h2 className="mt-1 font-serif text-4xl text-[#efe3d2] sm:text-5xl">Administration</h2>
                    <p className="mt-2 text-sm text-[#9c8874]">A sample view of SkillSync workspace activity.</p>
                </div>
                <span className="rounded-full border border-amber-800/70 bg-amber-950/40 px-3 py-1.5 text-[10px] font-bold tracking-wider text-amber-200">DEMO DATA</span>
            </div>

            <div role="note" className="mb-5 rounded-lg border border-amber-900/70 bg-amber-950/30 px-4 py-3 text-xs leading-relaxed text-amber-100">
                This page uses illustrative sample data only. It is not fetched from, or written to, the SkillSync backend.
            </div>

            <section aria-label="Sample system overview" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {summary.map((item) => (
                    <article key={item.label} className="rounded-xl border border-[#3d2c20] bg-gradient-to-br from-[#1d130e] to-[#170f0b] p-5">
                        <div className="flex items-start justify-between">
                            <span className="text-[10px] font-bold tracking-[0.16em] text-[#aa9076]">{item.label}</span>
                            <span className="text-lg text-[#e0a121]">{item.icon}</span>
                        </div>
                        <p className="mt-4 font-serif text-3xl text-[#efe3d2]">{item.value}</p>
                        <p className="mt-1 text-xs text-[#9c8874]">{item.change}</p>
                    </article>
                ))}
            </section>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
                <section className="overflow-hidden rounded-xl border border-[#3d2c20] bg-[#1b120e]">
                    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3d2c20] px-5 py-4">
                        <div>
                            <p className="text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">PEOPLE DIRECTORY</p>
                            <h3 className="mt-1 font-serif text-xl text-[#efe3d2]">Workspace users</h3>
                        </div>
                        <span className="text-xs text-[#9c8874]">{visibleUsers.length} sample records</span>
                    </header>
                    <div className="flex flex-col gap-3 border-b border-[#3d2c20] p-4 sm:flex-row">
                        <input
                            className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#493525] bg-[#120d0a] px-3 text-sm text-[#efe3d2] outline-none placeholder:text-[#806d5a] focus:border-[#e0a121]"
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search name, email or department"
                            aria-label="Search sample users"
                        />
                        <select
                            className="min-h-10 rounded-lg border border-[#493525] bg-[#120d0a] px-3 text-sm text-[#efe3d2] outline-none focus:border-[#e0a121]"
                            value={roleFilter}
                            onChange={(event) => setRoleFilter(event.target.value)}
                            aria-label="Filter users by role"
                        >
                            <option value="ALL">All roles</option>
                            <option value="ADMIN">Admin</option>
                            <option value="MANAGER">Manager</option>
                            <option value="EMPLOYEE">Employee</option>
                        </select>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[650px] border-collapse text-left">
                            <thead className="bg-[#150e0a] text-[10px] uppercase tracking-wider text-[#aa9076]">
                                <tr>
                                    <th className="px-5 py-3 font-semibold">Name</th>
                                    <th className="px-5 py-3 font-semibold">Role</th>
                                    <th className="px-5 py-3 font-semibold">Department</th>
                                    <th className="px-5 py-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#38271e] text-xs">
                                {visibleUsers.map((user) => (
                                    <tr key={user.id} className="hover:bg-[#e0a121]/5">
                                        <td className="px-5 py-3.5">
                                            <span className="block font-semibold text-[#efe3d2]">{user.name}</span>
                                            <span className="mt-1 block text-[#9c8874]">{user.email}</span>
                                        </td>
                                        <td className="px-5 py-3.5 text-[#d3bda1]">{user.role}</td>
                                        <td className="px-5 py-3.5 text-[#c2ad93]">{user.department}</td>
                                        <td className="px-5 py-3.5">
                                            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${user.active ? "border-green-900 bg-green-950/50 text-green-200" : "border-[#493525] bg-[#201710] text-[#b39c82]"}`}>
                                                {user.active ? "Active" : "Inactive"}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {visibleUsers.length === 0 && (
                                    <tr>
                                        <td className="px-5 py-10 text-center text-[#9c8874]" colSpan={4}>No sample users match those filters.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                <section className="rounded-xl border border-[#3d2c20] bg-[#1b120e] p-5">
                    <p className="text-[10px] font-bold tracking-[0.2em] text-[#e0a121]">WORKFORCE MIX</p>
                    <h3 className="mt-1 font-serif text-xl text-[#efe3d2]">By department</h3>
                    <div className="mt-5 grid gap-5">
                        {departments.map((department) => (
                            <div key={department.name}>
                                <div className="mb-2 flex justify-between text-xs">
                                    <span className="text-[#d3bda1]">{department.name}</span>
                                    <span className="text-[#9c8874]">{department.count} · {department.share}</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-[#302117]">
                                    <div className={`h-full rounded-full bg-[#c98b24] ${department.widthClass}`} />
                                </div>
                            </div>
                        ))}
                    </div>
                    <p className="mt-6 border-t border-[#3d2c20] pt-4 text-xs leading-relaxed text-[#9c8874]">
                        Headcounts and percentages are static demonstration values for the interface preview.
                    </p>
                </section>
            </div>
        </main>
    );
}

export default AdminPanel;
