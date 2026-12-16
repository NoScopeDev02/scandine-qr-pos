import { useSubscription } from "../../hooks/useSubscription";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { useState, useEffect } from "react";
import { Crown, MessageCircle, Lock, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

// ── WhatsApp contact config ───────────────────────────────────
// Replace with Harshal's actual WhatsApp number (country code + number, no +)
const WHATSAPP_NUMBER = "917498183055";

function buildWhatsAppUrl(restaurantName, planName) {
    const msg = encodeURIComponent(
        `Hi Harshal, I want to upgrade to the ${planName} plan for ${restaurantName || "my restaurant"}.`
    );
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${msg}`;
}

/* ─── Hook to get restaurant name separately (for the wall) ─── */
function useRestaurantName(uid) {
    const [name, setName] = useState("");
    useEffect(() => {
        if (!uid) return;
        const unsub = onSnapshot(doc(db, "restaurants", uid), (snap) => {
            if (snap.exists()) {
                const d = snap.data();
                setName(d.restaurantName || d.restaurant_name || "");
            }
        });
        return () => unsub();
    }, [uid]);
    return name;
}

/* ─── Upgrade Wall ───────────────────────────────────────────── */
function UpgradeWall({ restaurantName, requirePro, isLite }) {
    // If they just need Pro but they have Lite, show Pro upgrade info.
    // Otherwise (locked out completely), show both options or generic expired msg.
    
    const isUpgradeToPro = requirePro && isLite;

    return (
        <div className="flex flex-col items-center justify-center min-h-[70vh] px-4 py-12 animate-fade-in">
            <div
                className="w-full max-w-md rounded-3xl p-8 text-center shadow-2xl relative overflow-hidden"
                style={{
                    background: "var(--surface)",
                    border: "1px solid rgba(99,102,241,0.3)",
                }}
            >
                <div
                    className="absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl pointer-events-none"
                    style={{ background: "rgba(99,102,241,0.12)" }}
                />
                <div
                    className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full blur-3xl pointer-events-none"
                    style={{ background: "rgba(168,85,247,0.08)" }}
                />

                <div className="relative z-10 flex flex-col items-center">
                    <div
                        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 shadow-lg"
                        style={{
                            background: "linear-gradient(135deg, rgba(99,102,241,0.2) 0%, rgba(168,85,247,0.2) 100%)",
                            border: "1px solid rgba(99,102,241,0.35)",
                        }}
                    >
                        <Lock className="w-7 h-7" style={{ color: "#818cf8" }} strokeWidth={1.5} />
                    </div>

                    <h2
                        className="text-2xl font-black mb-2"
                        style={{ color: "var(--text)", letterSpacing: "-0.02em" }}
                    >
                        {isUpgradeToPro ? "Pro Feature Locked" : "Subscription Expired"}
                    </h2>
                    <p className="text-sm mb-7" style={{ color: "var(--text-muted)", lineHeight: 1.6 }}>
                        {isUpgradeToPro 
                            ? "Upgrade to the Pro Plan to unlock AI Analytics, Gemini AI Concierge, and more."
                            : "Your trial or subscription has ended. Choose a plan to restore full access."}
                    </p>

                    <Link 
                        to="/admin/subscription"
                        className="w-full flex items-center justify-center gap-2.5 py-3.5 mb-4 rounded-2xl font-bold text-base transition-all shadow-lg"
                        style={{
                            background: "var(--blue)",
                            color: "#fff",
                            boxShadow: "0 6px 20px rgba(59,130,246,0.35)",
                            textDecoration: "none",
                        }}
                    >
                        View Pricing Plans <ArrowRight className="w-4 h-4" />
                    </Link>

                    <a
                        href={buildWhatsAppUrl(restaurantName, isUpgradeToPro ? "Pro" : "Paid")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-2xl font-bold text-base transition-all"
                        style={{
                            background: "var(--surface-2)",
                            color: "var(--text)",
                            border: "1px solid var(--border)",
                            textDecoration: "none",
                        }}
                    >
                        <MessageCircle className="w-5 h-5 text-green-500" strokeWidth={2} />
                        Contact Sales
                    </a>

                    {!isUpgradeToPro && (
                        <p className="text-xs mt-6" style={{ color: "var(--text-dim, #9ca3af)" }}>
                            Your 7-day free trial has ended. Upgrade anytime to continue growing.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}

/* ─── PaidOnlyGuard ───────────────────────────────────────────── */
/**
 * Wrap any page that requires at least a Lite Plan (or active trial).
 * If trial is expired and plan is 'none'/'free', shows UpgradeWall.
 */
export function PaidOnlyGuard({ children }) {
    const { hasPaidAccess, isLite, loading } = useSubscription();
    const { user } = useAuth();
    const restaurantName = useRestaurantName(user?.uid);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full min-h-[50vh]" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "2px solid var(--blue)" }} />
            </div>
        );
    }

    if (!hasPaidAccess) {
        return <UpgradeWall restaurantName={restaurantName} requirePro={false} isLite={isLite} />;
    }

    return <>{children}</>;
}

/* ─── ProOnlyGuard ───────────────────────────────────────────── */
/**
 * Wrap any Pro-only page content (like AI Analytics).
 * If user is on Lite or expired, shows UpgradeWall.
 */
export default function ProOnlyGuard({ children }) {
    const { hasProAccess, isLite, loading } = useSubscription();
    const { user } = useAuth();
    const restaurantName = useRestaurantName(user?.uid);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full min-h-[50vh]" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "2px solid var(--blue)" }} />
            </div>
        );
    }

    if (!hasProAccess) {
        return <UpgradeWall restaurantName={restaurantName} requirePro={true} isLite={isLite} />;
    }

    return <>{children}</>;
}
