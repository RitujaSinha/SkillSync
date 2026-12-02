import { useState } from "react";
import { authApi, AuthApiError } from "../services/auth/auth.api.js";

const fieldClass = "w-full rounded-lg border border-[#493525] bg-[#100b08] px-4 py-3 text-sm text-[#efe3d2] outline-none placeholder:text-[#806d5a] transition focus:border-[#e0a121] focus:ring-2 focus:ring-[#e0a121]/20";

function authErrorMessage(error) {
    if (error instanceof AuthApiError && error.status === 401) {
        return "Those credentials could not be verified. Check your email and password.";
    }
    if (error instanceof AuthApiError && error.status === 409) {
        return "An account already uses this email address. Try signing in instead.";
    }
    return error?.message || "Something went wrong. Please try again.";
}

export default function AuthPage() {
    const [mode, setMode] = useState("login");
    const [values, setValues] = useState({
        email: "",
        password: "",
        confirmPassword: "",
        fullName: "",
        designation: "",
        department: ""
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [signedInUser, setSignedInUser] = useState(null);
    const isRegister = mode === "register";

    function update(field, value) {
        setValues((current) => ({ ...current, [field]: value }));
    }

    function changeMode(nextMode) {
        setMode(nextMode);
        setError("");
        setSuccess("");
        setSignedInUser(null);
    }

    async function submit(event) {
        event.preventDefault();
        if (busy) return;

        setBusy(true);
        setError("");
        setSuccess("");
        try {
            if (isRegister && values.password !== values.confirmPassword) {
                throw new Error("The passwords do not match.");
            }

            if (isRegister) {
                const result = await authApi.register({
                    email: values.email.trim(),
                    password: values.password,
                    fullName: values.fullName.trim(),
                    designation: values.designation.trim(),
                    department: values.department.trim()
                });
                setSuccess(result.message || "Account created. You can now sign in.");
                setValues((current) => ({ ...current, password: "", confirmPassword: "" }));
                setMode("login");
            } else {
                const result = await authApi.login({
                    email: values.email.trim(),
                    password: values.password
                });
                setSignedInUser(result.user || null);
                setSuccess(`Welcome${result.user?.employee?.fullName ? `, ${result.user.employee.fullName}` : ""}. Sign-in succeeded.`);
                setValues((current) => ({ ...current, password: "", confirmPassword: "" }));
            }
        } catch (submitError) {
            setError(authErrorMessage(submitError));
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="flex min-h-[calc(100vh-85px)] items-center justify-center px-4 py-8 text-[#e8dccb] sm:px-7 lg:px-10">
            <section className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-[#493525] bg-[#170f0b] shadow-2xl lg:min-h-[620px] lg:grid-cols-[0.9fr_1.1fr]">
                <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[#493525] bg-gradient-to-br from-[#2b1d0f] via-[#1d130e] to-[#120c09] p-10 lg:flex">
                    <div className="absolute -right-20 -top-20 size-72 rounded-full border border-[#e0a121]/15" />
                    <div className="absolute -right-10 -top-10 size-52 rounded-full border border-[#e0a121]/10" />
                    <div className="relative">
                        <p className="font-serif text-3xl font-bold tracking-wider text-[#e0a121]">SKILLSYNC</p>
                        <p className="mt-2 text-[9px] tracking-[0.25em] text-[#a68f78]">FORGE YOUR WORKFORCE</p>
                    </div>
                    <div className="relative max-w-sm">
                        <span className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">WORKFORCE INTELLIGENCE</span>
                        <h1 className="mt-4 font-serif text-5xl leading-tight text-[#efe3d2]">Build teams for what comes next.</h1>
                        <p className="mt-5 text-sm leading-7 text-[#b39c82]">Bring people, skills, and projects together in one considered workspace.</p>
                    </div>
                    <div className="relative flex items-center gap-3 text-xs text-[#8d7964]">
                        <span className="h-px w-9 bg-[#8d7964]" />
                        SKILLSYNC · WORKSPACE
                    </div>
                </aside>

                <div className="flex items-center justify-center p-5 sm:p-9 lg:p-12">
                    <div className="w-full max-w-md">
                        <div className="mb-8 lg:hidden">
                            <p className="font-serif text-2xl font-bold tracking-wider text-[#e0a121]">SKILLSYNC</p>
                            <p className="mt-1 text-[9px] tracking-[0.22em] text-[#a68f78]">FORGE YOUR WORKFORCE</p>
                        </div>
                        <p className="text-[10px] font-bold tracking-[0.22em] text-[#e0a121]">
                            {isRegister ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}
                        </p>
                        <h2 className="mt-2 font-serif text-3xl text-[#efe3d2] sm:text-4xl">
                            {isRegister ? "Join SkillSync" : "Sign in to SkillSync"}
                        </h2>
                        <p className="mt-3 text-sm leading-relaxed text-[#9c8874]">
                            {isRegister
                                ? "Set up your profile to get started with your workspace."
                                : "Your workforce workspace is ready when you are."}
                        </p>

                        <div className="mt-7 grid grid-cols-2 rounded-lg border border-[#493525] bg-[#100b08] p-1" role="tablist" aria-label="Authentication options">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={!isRegister}
                                onClick={() => changeMode("login")}
                                className={`rounded-md px-3 py-2.5 text-sm font-semibold transition ${!isRegister ? "bg-[#302117] text-[#e0a121]" : "text-[#9c8874] hover:text-[#efe3d2]"}`}
                            >
                                Sign in
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={isRegister}
                                onClick={() => changeMode("register")}
                                className={`rounded-md px-3 py-2.5 text-sm font-semibold transition ${isRegister ? "bg-[#302117] text-[#e0a121]" : "text-[#9c8874] hover:text-[#efe3d2]"}`}
                            >
                                Create account
                            </button>
                        </div>

                        {error && <div role="alert" className="mt-5 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-200">{error}</div>}
                        {success && (
                            <div role="status" className="mt-5 rounded-lg border border-green-900 bg-green-950/40 px-4 py-3 text-sm leading-relaxed text-green-200">
                                <p>{success}</p>
                                {signedInUser && (
                                    <p className="mt-2 text-xs text-green-100/70">
                                        Signed in as {signedInUser.email} · {signedInUser.role}
                                    </p>
                                )}
                                {signedInUser && (
                                    <p className="mt-2 text-xs text-green-100/70">
                                        Project APIs may remain unavailable until shared authorization integration is complete.
                                    </p>
                                )}
                            </div>
                        )}

                        <form className="mt-6 grid gap-4" onSubmit={submit}>
                            {isRegister && (
                                <>
                                    <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                        Full name
                                        <input className={fieldClass} autoComplete="name" required value={values.fullName} onChange={(event) => update("fullName", event.target.value)} placeholder="Your full name" />
                                    </label>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                            Designation
                                            <input className={fieldClass} autoComplete="organization-title" required value={values.designation} onChange={(event) => update("designation", event.target.value)} placeholder="e.g. Product designer" />
                                        </label>
                                        <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                            Department
                                            <input className={fieldClass} required value={values.department} onChange={(event) => update("department", event.target.value)} placeholder="e.g. Product" />
                                        </label>
                                    </div>
                                </>
                            )}
                            <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                Work email
                                <input className={fieldClass} type="email" autoComplete="email" required value={values.email} onChange={(event) => update("email", event.target.value)} placeholder="you@company.com" />
                            </label>
                            <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                Password
                                <input className={fieldClass} type="password" autoComplete={isRegister ? "new-password" : "current-password"} required value={values.password} onChange={(event) => update("password", event.target.value)} placeholder="Enter your password" />
                            </label>
                            {isRegister && (
                                <label className="grid gap-1.5 text-xs font-medium text-[#d3bda1]">
                                    Confirm password
                                    <input className={fieldClass} type="password" autoComplete="new-password" required value={values.confirmPassword} onChange={(event) => update("confirmPassword", event.target.value)} placeholder="Re-enter your password" />
                                </label>
                            )}
                            <button
                                className="mt-2 inline-flex min-h-12 items-center justify-center rounded-lg border border-[#e0a121] bg-[#e0a121] px-5 text-sm font-bold text-[#1a1109] transition hover:bg-[#f0bc4f] disabled:cursor-not-allowed disabled:opacity-60"
                                type="submit"
                                disabled={busy}
                            >
                                {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
                            </button>
                        </form>

                        <p className="mt-6 text-center text-xs text-[#806d5a]">
                            {isRegister ? "Already have an account?" : "New to SkillSync?"}{" "}
                            <button
                                className="font-semibold text-[#e0a121] hover:text-[#f0bc4f]"
                                type="button"
                                onClick={() => changeMode(isRegister ? "login" : "register")}
                            >
                                {isRegister ? "Sign in" : "Create an account"}
                            </button>
                        </p>
                    </div>
                </div>
            </section>
        </main>
    );
}
