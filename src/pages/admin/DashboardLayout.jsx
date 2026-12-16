import { useState, useEffect } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import {
    LayoutDashboard, Menu as MenuIcon, LogOut, Coffee,
    Settings as SettingsIcon, BarChart2, Crown, X, Lock
} from "lucide-react";
import { signOut } from "firebase/auth";
import { auth, db } from "../../firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { useAuth } from "../../contexts/AuthContext";
import { useSubscription } from "../../hooks/useSubscription";
import ThemeToggle from "../../components/common/ThemeToggle";


const NAV_ITEMS = [
    { to: "/admin/orders",       icon: LayoutDashboard, label: "Live Orders", shortLabel: "Orders" },
    { to: "/admin/analytics",    icon: BarChart2,       label: "Analytics",   shortLabel: "Analytics", proOnly: true },
    { to: "/admin/menu",         icon: MenuIcon,        label: "Menu Manager",shortLabel: "Menu" },
    { to: "/admin/settings",     icon: SettingsIcon,    label: "Settings",    shortLabel: "Settings" },
    { to: "/admin/subscription", icon: Crown,           label: "Subscription",shortLabel: "Plans" },
];

export default function DashboardLayout() {
    const navigate = useNavigate();
    const { user } = useAuth();
    // useSubscription gives us real-time, authoritative plan state
    const { plan, trialExpiresAt, subEndDate, hasProAccess, hasPaidAccess, loading: subLoading } = useSubscription();
    const [restaurantData, setRestaurantData] = useState(null);
    const [expiryDismissed, setExpiryDismissed] = useState(false);
    const [loadingData, setLoadingData] = useState(true);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [nowMs] = useState(() => Date.now());

    // Listen to restaurant doc for display data (name, etc.)
    useEffect(() => {
        if (!user?.uid) return;
        const unsub = onSnapshot(doc(db, "restaurants", user.uid), (docSnap) => {
            if (docSnap.exists()) {
                setRestaurantData(docSnap.data());
                setLoadingData(false);
            } else {
                setLoadingData(false);
                navigate("/setup-wizard", { replace: true });
            }
        });
        return () => unsub();
    }, [user?.uid, navigate]);

    const trialGone = !subLoading && plan !== "pro" && (trialExpiresAt ? nowMs > trialExpiresAt.getTime() : true);
    const showExpiryPopup = trialGone && !expiryDismissed;

    const handleLogout = async () => {
        try { await signOut(auth); navigate("/login"); }
        catch (error) { console.error("Failed to log out", error); }
    };

    // @fix: Trial banner — only show for active trials, never for paid Pro
    let trialBanner = null;
    if (plan !== "pro" && trialExpiresAt && nowMs < trialExpiresAt.getTime()) {
        const daysRemaining = Math.max(0, Math.ceil((trialExpiresAt.getTime() - nowMs) / (1000 * 60 * 60 * 24)));
        if (daysRemaining > 0) {
            trialBanner = (
                <div className="mx-3 mb-4 p-3 rounded-xl bg-green-50 border border-green-100 flex flex-col items-center shadow-[inset_0_2px_10px_rgba(34,197,94,0.05)] border-t border-t-green-200 text-center">
                    <span className="text-[10px] font-bold text-green-600 uppercase tracking-widest mb-0.5">Pro Trial Active</span>
                    <span className="text-xs font-black text-green-900 leading-tight">
                        {daysRemaining} days remaining.<br/>Billing & Analytics are unlocked!
                    </span>
                </div>
            );
        }
    }

    if (!user || loadingData || subLoading) {
        return (
            <div className="flex justify-center items-center h-screen" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full border-t-2 border-blue-600 animate-spin" />
            </div>
        );
    }

    // @debug: Log resolved access state from useSubscription (single source of truth)
    const subEndStr = subEndDate ? subEndDate.toLocaleString() : "none";
    const trialStr  = trialExpiresAt ? trialExpiresAt.toLocaleString() : "none";
    console.log(`[DashboardLayout] Plan: ${plan} | SubEnd: ${subEndStr} | TrialExp: ${trialStr} | hasProAccess: ${hasProAccess}`);

    return (
        <div className="min-h-screen flex" style={{ background: "var(--bg)" }}>
            
            {/* @fix: Expiry Popup — ONLY for free users with expired trial. Never for Pro. */}
            {showExpiryPopup && plan !== "pro" && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl relative animate-slide-up">
                        <button 
                            onClick={() => setExpiryDismissed(true)} 
                            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-full transition-colors"
                        >
                            <X className="w-5 h-5"/>
                        </button>
                        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mb-6">
                            <Coffee className="w-8 h-8"/>
                        </div>
                        <h2 className="text-2xl font-black text-gray-900 mb-3">Your free trial has ended.</h2>
                        <p className="text-gray-600 text-base leading-relaxed mb-6 font-medium">
                            Contact Harshal to upgrade and unlock Billing, Analytics, and all premium features.
                        </p>
                        <button 
                            onClick={() => setExpiryDismissed(true)}
                            className="w-full py-3.5 bg-gray-900 text-white rounded-xl font-bold shadow-lg shadow-gray-900/20 hover:scale-[1.02] hover:shadow-gray-900/40 transition-all"
                        >
                            Got it
                        </button>
                    </div>
                </div>
            )}

            {/* ── Main Content ── */}
            <main
                className="flex-1 flex flex-col h-screen overflow-hidden"
                style={{ background: "var(--bg)", transition: "background-color 0.35s ease" }}
            >
                {/* Universal Top Navbar */}
                <div
                    className="h-16 flex items-center justify-between px-5 shadow-sm relative z-10"
                    style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}
                >
                    <div className="flex items-center gap-3">
                        <button onClick={() => setIsMobileMenuOpen(true)} className="p-2 -ml-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors">
                            <MenuIcon className="w-6 h-6" strokeWidth={2} />
                        </button>
                        <Coffee className="w-6 h-6 text-blue-600 hidden sm:block" strokeWidth={2} />
                        <span className="font-black text-lg" style={{ color: "var(--text)" }}>ScanDine</span>
                        <span className="hidden sm:inline-block ml-2 text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider bg-gray-100 text-gray-600 border border-gray-200">
                            {restaurantData?.plan === 'pro' ? 'PRO' : restaurantData?.plan === 'lite' ? 'LITE' : hasProAccess ? 'TRIAL' : 'FREE'}
                        </span>
                    </div>
                    <div className="flex items-center gap-3">
                        <ThemeToggle size="sm" />
                        <button onClick={handleLogout} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors">
                            <LogOut className="w-5 h-5" strokeWidth={2} />
                        </button>
                    </div>
                </div>

                {/* Universal Menu Drawer */}
                {isMobileMenuOpen && (
                    <div className="fixed inset-0 z-50 flex">
                        {/* Backdrop */}
                        <div 
                            className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm transition-opacity" 
                            onClick={() => setIsMobileMenuOpen(false)}
                        ></div>
                        
                        {/* Drawer */}
                        <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white dark:bg-gray-900 shadow-2xl h-full animate-slide-in-right transform transition ease-in-out duration-300" style={{ background: "var(--surface)" }}>
                            <div className="h-16 flex items-center justify-between px-6 border-b border-gray-100" style={{ borderBottomColor: "var(--border)" }}>
                                <div className="flex items-center gap-3">
                                    <Coffee className="w-6 h-6 text-blue-600" strokeWidth={2} />
                                    <span className="font-black text-lg" style={{ color: "var(--text)" }}>ScanDine</span>
                                </div>
                                <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors">
                                    <X className="w-6 h-6" />
                                </button>
                            </div>
                            
                            <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
                                {trialBanner}
                                
                                {NAV_ITEMS.map((item) => {
                                    const { to, label, proOnly, paidOnly } = item;
                                    const ItemIcon = item.icon;
                                    // @fix: plan === 'pro' → NEVER locked, regardless of any date
                                    const isLocked = (proOnly && plan !== "pro" && !hasProAccess) || (paidOnly && !hasPaidAccess);
                                    return (
                                        <NavLink
                                            key={to}
                                            to={isLocked ? "#" : to}
                                            onClick={(e) => {
                                                if (isLocked) {
                                                    e.preventDefault();
                                                    setIsMobileMenuOpen(false);
                                                    navigate("/admin/subscription");
                                                } else {
                                                    setIsMobileMenuOpen(false);
                                                }
                                            }}
                                            className={({ isActive }) =>
                                                `flex items-center justify-between px-4 py-3.5 rounded-xl text-base font-semibold transition-all ${
                                                    isLocked 
                                                        ? "opacity-60 cursor-not-allowed bg-transparent text-gray-400" 
                                                        : isActive && !isLocked
                                                            ? "bg-blue-50 text-blue-700 shadow-sm border border-blue-100" 
                                                            : "bg-transparent text-gray-600 hover:bg-gray-50"
                                                }`
                                            }
                                            style={({ isActive }) => !isLocked ? {
                                                background: isActive ? "var(--blue-glow)" : "transparent",
                                                color: isActive ? "var(--blue)" : "var(--text-muted)",
                                                border: isActive ? "1px solid rgba(59,130,246,0.2)" : "1px solid transparent",
                                            } : {}}
                                        >
                                            <div className="flex items-center gap-3">
                                                {isLocked ? (
                                                    <Lock className="w-6 h-6 flex-shrink-0 text-gray-400" strokeWidth={1.5} />
                                                ) : (
                                                    <ItemIcon className="w-6 h-6 flex-shrink-0" strokeWidth={1.5} />
                                                )}
                                                {label}
                                            </div>
                                            {isLocked && (
                                                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
                                                    PRO
                                                </span>
                                            )}
                                        </NavLink>
                                    );
                                })}
                            </nav>
                        </div>
                    </div>
                )}
                
                <div
                    className="flex-1 overflow-auto p-4 pb-24 md:p-8 md:pb-8"
                    style={{ background: "var(--bg)", transition: "background-color 0.35s ease" }}
                >
                    <Outlet />
                </div>

                {/* Mobile Bottom Navigation Bar */}
                <nav
                    className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around px-2 py-1.5 border-t shadow-lg"
                    style={{ background: "var(--surface)", borderTopColor: "var(--border)" }}
                >
                    {NAV_ITEMS.map((item) => {
                        const { to, shortLabel, proOnly, paidOnly } = item;
                        const NavIcon = item.icon;
                        const isLocked = (proOnly && plan !== "pro" && !hasProAccess) || (paidOnly && !hasPaidAccess);
                        return (
                            <NavLink
                                key={to}
                                to={isLocked ? "/admin/subscription" : to}
                                className={({ isActive }) =>
                                    `flex flex-col items-center justify-center py-1 px-2 rounded-xl text-[11px] font-semibold transition-colors ${
                                        isActive && !isLocked
                                            ? "text-blue-600"
                                            : "text-gray-500"
                                    }`
                                }
                            >
                                <div className="relative">
                                    <NavIcon className="w-5 h-5" strokeWidth={1.75} />
                                    {isLocked && (
                                        <Lock className="w-2.5 h-2.5 text-orange-500 absolute -top-1 -right-1.5" />
                                    )}
                                </div>
                                <span className="mt-0.5">{shortLabel}</span>
                            </NavLink>
                        );
                    })}
                </nav>
            </main>
        </div>
    );
}
