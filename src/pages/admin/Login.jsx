import { useState } from "react";
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { auth } from "../../firebase";
import { useNavigate, Link } from "react-router-dom";
import { Lock, ArrowRight } from "lucide-react";

const googleProvider = new GoogleAuthProvider();

// Shared redirect helper — checks UID and routes correctly
function redirectAfterLogin(user, navigate) {
    if (user.uid === import.meta.env.VITE_SUPER_ADMIN_UID) {
        navigate("/super-admin-portal");
    } else {
        navigate("/admin");
    }
}

export default function Login() {
    const [email, setEmail]       = useState("");
    const [password, setPassword] = useState("");
    const [error, setError]       = useState("");
    const [loading, setLoading]   = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const navigate = useNavigate();

    // ── Email / password login ────────────────────────────────────────────────
    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const { user } = await signInWithEmailAndPassword(auth, email, password);
            redirectAfterLogin(user, navigate);
        } catch (err) {
            setError("Invalid credentials. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    // ── Google login ──────────────────────────────────────────────────────────
    const handleGoogleLogin = async () => {
        setError("");
        setGoogleLoading(true);
        try {
            const { user } = await signInWithPopup(auth, googleProvider);
            redirectAfterLogin(user, navigate);
        } catch (err) {
            if (err.code !== "auth/popup-closed-by-user") {
                setError("Google sign-in failed. Please try again.");
            }
        } finally {
            setGoogleLoading(false);
        }
    };

    const INPUT_STYLE = {
        width: "100%",
        padding: "12px 14px",
        borderRadius: "10px",
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        color: "var(--text)",
        fontSize: "14px",
        outline: "none",
        transition: "border-color 0.15s",
        fontFamily: "inherit",
    };

    return (
        <div
            className="min-h-screen flex items-center justify-center px-4"
            style={{ background: "var(--bg)" }}
        >
            <div
                className="w-full max-w-sm"
                style={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "20px",
                    padding: "40px 36px",
                }}
            >
                {/* Icon + Title */}
                <div className="flex flex-col items-center mb-8">
                    <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                        style={{ background: "var(--blue-glow)", border: "1px solid rgba(59,130,246,0.3)" }}
                    >
                        <Lock className="w-5 h-5" style={{ color: "var(--blue)", strokeWidth: 1.25 }} />
                    </div>
                    <h1
                        className="text-2xl font-bold text-center"
                        style={{ color: "var(--text)", letterSpacing: "-0.02em" }}
                    >
                        Admin Sign In
                    </h1>
                    <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                        ScanDine Restaurant Portal
                    </p>
                </div>

                {error && (
                    <div
                        className="mb-5 px-4 py-3 rounded-xl text-sm"
                        style={{
                            background: "rgba(239,68,68,0.08)",
                            border: "1px solid rgba(239,68,68,0.25)",
                            color: "#f87171",
                        }}
                    >
                        {error}
                    </div>
                )}

                {/* ── Email / Password form ── */}
                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label
                            className="block text-xs font-medium mb-1.5 uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                        >
                            Email
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder="owner@restaurant.com"
                            style={INPUT_STYLE}
                            onFocus={e => e.target.style.borderColor = "var(--blue)"}
                            onBlur={e => e.target.style.borderColor = "var(--border)"}
                        />
                    </div>
                    <div>
                        <label
                            className="block text-xs font-medium mb-1.5 uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                        >
                            Password
                        </label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="••••••••"
                            style={INPUT_STYLE}
                            onFocus={e => e.target.style.borderColor = "var(--blue)"}
                            onBlur={e => e.target.style.borderColor = "var(--border)"}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading || googleLoading}
                        className="w-full flex items-center justify-center gap-2 font-semibold text-sm rounded-xl transition-all disabled:opacity-50"
                        style={{
                            background: "var(--blue)",
                            color: "#fff",
                            padding: "12px",
                            marginTop: "8px",
                            letterSpacing: "-0.01em",
                        }}
                    >
                        {loading ? "Signing in…" : (
                            <>Sign In <ArrowRight className="w-4 h-4" strokeWidth={1.5} /></>
                        )}
                    </button>
                </form>

                {/* ── OR divider ── */}
                <div className="flex items-center gap-3 my-5">
                    <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                    <span className="text-xs font-medium px-1" style={{ color: "var(--text-muted)" }}>or</span>
                    <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                </div>

                {/* ── Continue with Google ── */}
                <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading || googleLoading}
                    className="w-full flex items-center justify-center gap-3 text-sm font-medium rounded-xl transition-all disabled:opacity-50"
                    style={{
                        padding: "11px 16px",
                        background: "var(--surface-2)",
                        border: "1px solid var(--border)",
                        color: "var(--text)",
                        letterSpacing: "-0.01em",
                    }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = "var(--blue)"}
                    onMouseLeave={e => e.currentTarget.style.borderColor = "var(--border)"}
                >
                    {/* Official Google G SVG */}
                    <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                        <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
                        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
                        <path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"/>
                        <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.961L3.964 6.293C4.672 4.166 6.656 3.58 9 3.58z"/>
                    </svg>
                    {googleLoading ? "Opening Google…" : "Continue with Google"}
                </button>

                <p className="text-center text-xs mt-6" style={{ color: "var(--text-dim)" }}>
                    New restaurant?{" "}
                    <Link to="/signup" style={{ color: "var(--blue)" }}>
                        Create account
                    </Link>
                </p>
            </div>
        </div>
    );
}
