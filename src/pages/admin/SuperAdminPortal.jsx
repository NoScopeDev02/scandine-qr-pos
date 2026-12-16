import { useState, useEffect } from "react";
import {
    collection, getDocs, doc, updateDoc, setDoc, Timestamp
} from "firebase/firestore";
import { db } from "../../firebase";
import { signOut } from "firebase/auth";
import { auth } from "../../firebase";
import { useNavigate } from "react-router-dom";
import {
    Activity, IndianRupee, Building2, Search,
    ShieldAlert, CheckCircle, XCircle, LogOut,
    RefreshCw, Lock, Unlock, Calendar, Crown,
    ChevronDown, Clock
} from "lucide-react";
import { checkProAccess } from "../../utils/proAccess";
import { getRestaurantDisplayName } from "../../utils/restaurantHelpers";

/* ── Theme ── */
const GOLD        = "#c9a84c";
const GOLD_GLOW   = "rgba(201,168,76,0.10)";
const GOLD_BORDER = "rgba(201,168,76,0.22)";

const S = {
    bg:      { background: "#030303" },
    surface: { background: "#090909", border: "1px solid #1e1e1e", borderRadius: "14px" },
    input: {
        background: "#111", border: "1px solid #1e1e1e", color: "#f5f5f5",
        borderRadius: "10px", padding: "10px 14px", fontSize: "13px",
        outline: "none", fontFamily: "inherit", width: "100%",
    },
};

/* ── Plan options ── */
const PLAN_ROWS = [
    {
        months: 1,
        lite: { label: "Lite · 1M", price: "₹999" },
        pro:  { label: "Pro · 1M", price: "₹2,499" }
    },
    {
        months: 3,
        lite: { label: "Lite · 3M", price: "₹2,499", effective: "Effective: ₹833/mo" },
        pro:  { label: "Pro · 3M", price: "₹6,499", effective: "Effective: ₹2,166/mo" }
    },
    {
        months: 6,
        lite: { label: "Lite · 6M", price: "₹3,999", effective: "Effective: ₹666/mo" },
        pro:  { label: "Pro · 6M", price: "₹10,499", effective: "Effective: ₹1,749/mo" }
    },
    {
        months: 12,
        lite: { label: "Lite · 1Y", price: "₹5,999", effective: "Effective: ₹500/mo" },
        pro:  { label: "Pro · 1Y", price: "₹14,999", badge: "Best Value", effective: "Effective: ₹1,250/mo" },
        isYearly: true
    }
];

function addMonths(date, n) {
    const d = new Date(date);
    d.setMonth(d.getMonth() + n);
    return d;
}

/* ── Live Status badge ── */
function LiveStatusBadge({ restaurant, nowMs }) {
    const plan = (restaurant?.plan || "free").toLowerCase();
    const now  = nowMs;

    // Parse trial_expires_at
    let trialExp = null;
    if (restaurant?.trial_expires_at) {
        try {
            trialExp = typeof restaurant.trial_expires_at.toDate === "function"
                ? restaurant.trial_expires_at.toDate()
                : new Date(restaurant.trial_expires_at);
        } catch { /* ignore invalid date */ }
    }

    // Parse subscription_end / subscription_end_date
    const rawSubEnd = restaurant?.subscription_end ?? restaurant?.subscription_end_date;
    let subEnd = null;
    if (rawSubEnd) {
        try {
            subEnd = typeof rawSubEnd.toDate === "function"
                ? rawSubEnd.toDate()
                : new Date(rawSubEnd);
        } catch { /* ignore invalid date */ }
    }

    let label, color, bg, border;

    if (plan === "pro" && subEnd && now < subEnd.getTime()) {
        label  = "Pro";
        color  = GOLD;
        bg     = GOLD_GLOW;
        border = GOLD_BORDER;
    } else if (plan === "pro" && !subEnd) {
        // Pro with no end date = manually forced
        label  = "Pro ∞";
        color  = GOLD;
        bg     = GOLD_GLOW;
        border = GOLD_BORDER;
    } else if (trialExp && now < trialExp.getTime()) {
        const daysLeft = Math.max(0, Math.ceil((trialExp.getTime() - now) / 86400000));
        label  = `Trial · ${daysLeft}d`;
        color  = "#60a5fa";
        bg     = "rgba(96,165,250,0.08)";
        border = "rgba(96,165,250,0.25)";
    } else {
        label  = "Expired";
        color  = "#f87171";
        bg     = "rgba(239,68,68,0.08)";
        border = "rgba(239,68,68,0.2)";
    }

    return (
        <span
            className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full"
            style={{ color, background: bg, border: `1px solid ${border}` }}
        >
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: color }} />
            {label}
        </span>
    );
}

/* ── Expiry Date display ── */
function ExpiryDate({ restaurant, nowMs }) {
    const plan = (restaurant?.plan || "free").toLowerCase();

    const rawSubEnd = restaurant?.subscription_end ?? restaurant?.subscription_end_date;
    let date = null;
    if (plan === "pro" && rawSubEnd) {
        try {
            date = typeof rawSubEnd.toDate === "function"
                ? rawSubEnd.toDate()
                : new Date(rawSubEnd);
        } catch { /* ignore invalid date */ }
    } else if (restaurant?.trial_expires_at) {
        try {
            date = typeof restaurant.trial_expires_at.toDate === "function"
                ? restaurant.trial_expires_at.toDate()
                : new Date(restaurant.trial_expires_at);
        } catch { /* ignore invalid date */ }
    }

    if (!date) return <span style={{ color: "#444" }}>—</span>;

    const isPast = nowMs > date.getTime();
    return (
        <span style={{ color: isPast ? "#f87171" : "#888", fontSize: "12px" }}>
            {date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
        </span>
    );
}

const UPGRADE_TIERS = PLAN_ROWS.flatMap(row => ([
    { months: row.months, plan: "lite", label: row.lite.label, price: row.lite.price },
    { months: row.months, plan: "pro",  label: row.pro.label,  price: row.pro.price },
]));

/* ── Upgrade Dropdown inside a row ── */
function UpgradeDropdown({ restaurant, onUpgrade }) {
    const [open, setOpen]       = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSelect = async (tier) => {
        setOpen(false);
        setLoading(true);
        await onUpgrade(restaurant, tier);
        setLoading(false);
    };

    return (
        <div className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                style={{ background: GOLD_GLOW, color: GOLD, border: `1px solid ${GOLD_BORDER}` }}
            >
                {loading
                    ? <RefreshCw className="w-3 h-3 animate-spin" />
                    : <Crown className="w-3 h-3" />}
                Upgrade
                <ChevronDown className="w-3 h-3" />
            </button>

            {open && (
                <div
                    className="absolute right-0 top-full mt-1.5 w-52 rounded-xl overflow-hidden z-50"
                    style={{ background: "#0d0d0d", border: `1px solid ${GOLD_BORDER}`, boxShadow: "0 8px 32px rgba(0,0,0,0.6)" }}
                >
                    {UPGRADE_TIERS.map(tier => (
                        <button
                            key={`${tier.plan}-${tier.months}`}
                            onClick={() => handleSelect(tier)}
                            className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold transition-colors text-left"
                            style={{ color: "#ccc", borderBottom: "1px solid #1a1a1a" }}
                            onMouseEnter={e => {
                                e.currentTarget.style.background = GOLD_GLOW;
                                e.currentTarget.style.color = GOLD;
                            }}
                            onMouseLeave={e => {
                                e.currentTarget.style.background = "transparent";
                                e.currentTarget.style.color = "#ccc";
                            }}
                        >
                            <span>{tier.label}</span>
                            <span style={{ color: GOLD, fontWeight: 700 }}>{tier.price}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ════════════════════════════════════════════════
   MAIN COMPONENT
   ════════════════════════════════════════════════ */
export default function SuperAdminPortal() {
    const [restaurants, setRestaurants]   = useState([]);
    const [orderMetrics, setOrderMetrics] = useState({});
    const [nowMs, setNowMs]               = useState(() => Date.now());
    const [loading, setLoading]           = useState(true);
    const [searchTerm, setSearchTerm]     = useState("");
    const [managingRestaurant, setManagingRestaurant] = useState(null);
    const [manageForm, setManageForm]     = useState({
        plan: "none",
        subscription_end_date: "",
        trial_expires_at: "",
        is_suspended: false,
    });
    const [saving, setSaving]             = useState(false);
    const navigate = useNavigate();

    /* ── Fetch ── */
    const fetchRestaurants = async () => {
        setLoading(true);
        try {
            const [resSnap, ordSnap] = await Promise.all([
                getDocs(collection(db, "restaurants")),
                getDocs(collection(db, "orders")),
            ]);

            const metrics = {};
            ordSnap.docs.forEach(d => {
                const o = d.data();
                const rid = o.restaurantId || o.restaurant_id;
                if (!rid) return;
                if (!metrics[rid]) metrics[rid] = { total_revenue: 0, order_volume: 0 };
                if (o.status !== "cancelled" && o.status !== "rejected") {
                    metrics[rid].order_volume += 1;
                }
                if (o.status === "completed" || o.status === "paid") {
                    metrics[rid].total_revenue += Number(o.total_amount ?? o.subtotal ?? 0) || 0;
                }
            });

            setOrderMetrics(metrics);
            setRestaurants(resSnap.docs.map(d => ({ id: d.id, ...d.data() })));
            setNowMs(Date.now());
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchRestaurants(); }, []);

    /* ── Upgrade to Pro/Lite (with tier) ── */
    const handleUpgrade = async (restaurant, tier) => {
        const endDate = addMonths(new Date(), tier.months);
        const endTs = Timestamp.fromDate(endDate);
        const restaurantRef = doc(db, "restaurants", restaurant.id);
        try {
            await setDoc(restaurantRef, {
                plan: tier.plan,
                planStatus: tier.plan === "pro" ? "Pro" : "Lite",
                is_trial: false,
                subscription_end: endTs,
                subscription_end_date: endTs,
                is_suspended: false,
            }, { merge: true });
            fetchRestaurants();
        } catch (e) {
            console.error("[SuperAdmin] Upgrade FAILED:", e);
            alert("Failed to upgrade. Check console for details.");
        }
    };

    /* ── Cancel Subscription ── */
    const handleDowngrade = async (restaurant) => {
        if (!window.confirm(`Cancel subscription for ${displayName(restaurant)}? Trial will stay as-is.`)) return;
        try {
            await updateDoc(doc(db, "restaurants", restaurant.id), {
                plan: "none",
                planStatus: "Free",
                subscription_end: null,
                subscription_end_date: null,
            });
            fetchRestaurants();
        } catch (e) { console.error(e); }
    };

    /* ── Toggle Lock ── */
    const handleToggleLock = async (restaurant) => {
        const locked = !!restaurant.is_suspended;
        if (!window.confirm(`${locked ? "Unlock" : "Lock"} account for ${displayName(restaurant)}?`)) return;
        try {
            await updateDoc(doc(db, "restaurants", restaurant.id), { is_suspended: !locked });
            fetchRestaurants();
        } catch (e) { console.error(e); }
    };

    /* ── Open Manage Modal ── */
    const handleManageClick = (r) => {
        const toDateStr = (ts) => {
            if (!ts) return "";
            try {
                const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
                return d.toISOString().split("T")[0];
            } catch { return ""; }
        };
        setManageForm({
            plan: r.plan || "none",
            subscription_end_date: toDateStr(r.subscription_end ?? r.subscription_end_date),
            trial_expires_at: toDateStr(r.trial_expires_at),
            is_suspended: !!r.is_suspended,
        });
        setManagingRestaurant(r);
    };

    /* ── Save Manage ── */
    const handleSaveManage = async () => {
        if (!managingRestaurant) return;
        setSaving(true);
        const restaurantRef = doc(db, "restaurants", managingRestaurant.id);
        try {
            const normalizedPlan = manageForm.plan || "none";
            const payload = {
                plan: normalizedPlan,
                planStatus: normalizedPlan === "pro" ? "Pro" : normalizedPlan === "lite" ? "Lite" : "Free Trial",
                is_trial: normalizedPlan === "none",
                is_suspended: manageForm.is_suspended,
            };
            if (manageForm.subscription_end_date) {
                const endTs = Timestamp.fromDate(new Date(manageForm.subscription_end_date));
                payload.subscription_end = endTs;
                payload.subscription_end_date = endTs;
            } else {
                payload.subscription_end = null;
                payload.subscription_end_date = null;
            }
            if (manageForm.trial_expires_at) {
                payload.trial_expires_at = Timestamp.fromDate(new Date(manageForm.trial_expires_at));
            }
            await setDoc(restaurantRef, payload, { merge: true });
            setRestaurants(prev =>
                prev.map(r => r.id === managingRestaurant.id ? { ...r, ...payload } : r)
            );
            setManagingRestaurant(null);
        } catch (e) {
            console.error("[SuperAdmin] Manage Save FAILED:", e);
            alert("Failed to save.");
        }
        finally { setSaving(false); }
    };

    /* ── Helpers ── */
    const displayName = (r) =>
        getRestaurantDisplayName(r, r?.id ? r.id.slice(0, 6) : "Unknown");

    const handleLogout = async () => { await signOut(auth); navigate("/"); };

    /* ── Loading screen ── */
    if (loading) return (
        <div className="min-h-screen flex items-center justify-center" style={S.bg}>
            <div className="w-10 h-10 rounded-full animate-spin" style={{ borderTop: `2px solid ${GOLD}` }} />
        </div>
    );

    /* ── Metrics ── */
    const activeHotels = restaurants.filter(r => !r.is_suspended).length;
    const proHotels    = restaurants.filter(r => r.plan === "pro").length;
    const trialHotels  = restaurants.filter(r => r.plan !== "pro" && checkProAccess(r)).length;
    const platformRevenue = Object.values(orderMetrics).reduce((s, m) => s + m.total_revenue, 0);
    const platformOrderVolume = Object.values(orderMetrics).reduce((s, m) => s + m.order_volume, 0);

    const filtered = restaurants.filter(r => {
        const name  = displayName(r).toLowerCase();
        const email = (r?.email || r?.owner_email || "").toLowerCase();
        const q     = searchTerm.toLowerCase();
        return name.includes(q) || email.includes(q);
    });

    return (
        <div className="min-h-screen p-5 md:p-10" style={{ ...S.bg, fontFamily: "Inter, system-ui, sans-serif" }}>
            <div className="max-w-7xl mx-auto space-y-8">

                {/* ── Header ── */}
                <div className="flex items-start justify-between">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <div
                                className="w-9 h-9 rounded-xl flex items-center justify-center"
                                style={{ background: GOLD_GLOW, border: `1px solid ${GOLD_BORDER}` }}
                            >
                                <ShieldAlert className="w-4 h-4" style={{ color: GOLD, strokeWidth: 1.25 }} />
                            </div>
                            <h1 className="text-2xl font-bold" style={{ color: "#f5f5f5", letterSpacing: "-0.02em" }}>
                                Command Center
                            </h1>
                            <span
                                className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full"
                                style={{ background: GOLD_GLOW, color: GOLD, border: `1px solid ${GOLD_BORDER}` }}
                            >
                                Super Admin
                            </span>
                        </div>
                        <p style={{ color: "#444", fontSize: "13px" }}>Platform-wide oversight — manage plans, trials & access.</p>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-xl transition-all"
                        style={{ color: "#555", border: "1px solid #1e1e1e", background: "#090909" }}
                        onMouseEnter={e => e.currentTarget.style.color = "#f5f5f5"}
                        onMouseLeave={e => e.currentTarget.style.color = "#555"}
                    >
                        <LogOut className="w-4 h-4" strokeWidth={1.25} />
                        Sign Out
                    </button>
                </div>

                {/* ── Metric Cards ── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {[
                        { icon: Building2,   label: "Active Hotels",   value: activeHotels, accent: GOLD },
                        { icon: Crown,       label: "Pro Subscribers", value: proHotels,    accent: "#22c55e" },
                        { icon: Clock,       label: "Active Trials",   value: trialHotels,  accent: "#60a5fa" },
                        { icon: IndianRupee, label: "Total Revenue",   value: `₹${platformRevenue.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`, accent: "#a855f7" },
                        { icon: Activity,    label: "Order Volume",    value: platformOrderVolume.toLocaleString("en-IN"), accent: "#f59e0b" },
                    ].map((card) => {
                        const { label, value, accent } = card;
                        const MetricIcon = card.icon;
                        return (
                        <div
                            key={label}
                            className="p-5 flex items-center gap-4 relative overflow-hidden"
                            style={S.surface}
                        >
                            <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full blur-2xl"
                                style={{ background: `${accent}14` }}
                            />
                            <div
                                className="w-12 h-12 rounded-xl flex items-center justify-center relative z-10"
                                style={{ background: `${accent}12`, border: `1px solid ${accent}22` }}
                            >
                                <MetricIcon className="w-6 h-6" style={{ color: accent, strokeWidth: 1.25 }} />
                            </div>
                            <div className="relative z-10">
                                <p className="text-xs font-medium mb-1" style={{ color: "#555" }}>{label}</p>
                                <p className="text-2xl font-bold" style={{ color: "#f5f5f5", letterSpacing: "-0.02em" }}>{value}</p>
                            </div>
                        </div>
                        );
                    })}
                </div>

                {/* ── Hotel Registry Table ── */}
                <div style={{ ...S.surface, overflow: "hidden" }}>
                    {/* Table header */}
                    <div
                        className="p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                        style={{ borderBottom: "1px solid #1e1e1e" }}
                    >
                        <h2 className="text-base font-bold" style={{ color: "#f5f5f5", letterSpacing: "-0.02em" }}>
                            Hotel Registry
                        </h2>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={fetchRestaurants}
                                className="p-2 rounded-lg transition-all"
                                style={{ background: "#111", border: "1px solid #1e1e1e", color: "#555" }}
                                title="Refresh"
                                onMouseEnter={e => e.currentTarget.style.color = "#f5f5f5"}
                                onMouseLeave={e => e.currentTarget.style.color = "#555"}
                            >
                                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                            </button>
                            <div className="relative w-full sm:w-60">
                                <Search
                                    className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5"
                                    style={{ color: "#555", strokeWidth: 1.25 }}
                                />
                                <input
                                    type="text"
                                    placeholder="Search restaurants…"
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    style={{ ...S.input, paddingLeft: "34px" }}
                                    onFocus={e => e.target.style.borderColor = GOLD}
                                    onBlur={e => e.target.style.borderColor = "#1e1e1e"}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr style={{ background: "#060606", borderBottom: "1px solid #1e1e1e" }}>
                                    {["Restaurant", "Owner Email", "Current Plan", "Live Status", "Orders", "Revenue", "Expiry Date", "Actions"].map(h => (
                                        <th key={h}
                                            className="px-5 py-3 text-[10px] font-bold uppercase tracking-widest"
                                            style={{ color: "#444" }}
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(res => {
                                    if (!res) return null;
                                    const plan  = (res?.plan || "free").toLowerCase();
                                    const name  = displayName(res);
                                    const email = res?.email || res?.owner_email || "N/A";
                                    const metrics = orderMetrics[res.id] || { total_revenue: 0, order_volume: 0 };

                                    return (
                                        <tr
                                            key={res.id}
                                            style={{ borderBottom: "1px solid #121212" }}
                                            onMouseEnter={e => e.currentTarget.style.background = "#0d0d0d"}
                                            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                                        >
                                            {/* Restaurant name */}
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                                                        style={{
                                                            background: res.is_suspended ? "rgba(239,68,68,0.1)" : GOLD_GLOW,
                                                            color:      res.is_suspended ? "#ef4444" : GOLD,
                                                            border:     `1px solid ${res.is_suspended ? "rgba(239,68,68,0.2)" : GOLD_BORDER}`,
                                                        }}
                                                    >
                                                        {name[0]?.toUpperCase() || "?"}
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold" style={{ color: "#e5e5e5" }}>{name}</p>
                                                        {res.is_suspended && (
                                                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded mt-0.5 inline-block"
                                                                style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444" }}>
                                                                Suspended
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Email */}
                                            <td className="px-5 py-4 text-sm" style={{ color: "#555" }}>{email}</td>

                                            {/* Plan */}
                                            <td className="px-5 py-4">
                                                <span
                                                    className="text-xs font-bold px-3 py-1 rounded-full uppercase"
                                                    style={{
                                                        background: plan === "pro" ? GOLD_GLOW : plan === "lite" ? "rgba(96,165,250,0.1)" : "#111",
                                                        color:      plan === "pro" ? GOLD : plan === "lite" ? "#60a5fa" : "#555",
                                                        border:     `1px solid ${plan === "pro" ? GOLD_BORDER : plan === "lite" ? "rgba(96,165,250,0.3)" : "#1e1e1e"}`,
                                                    }}
                                                >
                                                    {plan === "pro" ? "Pro" : plan === "lite" ? "Lite" : "None"}
                                                </span>
                                            </td>

                                            {/* Live Status */}
                                            <td className="px-5 py-4">
                                                <LiveStatusBadge restaurant={res} nowMs={nowMs} />
                                            </td>

                                            {/* Orders */}
                                            <td className="px-5 py-4 text-sm font-semibold" style={{ color: "#ccc" }}>
                                                {metrics.order_volume}
                                            </td>

                                            {/* Revenue */}
                                            <td className="px-5 py-4 text-sm font-bold" style={{ color: "#22c55e" }}>
                                                ₹{metrics.total_revenue.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                                            </td>

                                            {/* Expiry Date */}
                                            <td className="px-5 py-4">
                                                <ExpiryDate restaurant={res} nowMs={nowMs} />
                                            </td>

                                            {/* Actions */}
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    {/* Upgrade Dropdown */}
                                                    <UpgradeDropdown
                                                        restaurant={res}
                                                        onUpgrade={handleUpgrade}
                                                    />

                                                    {/* Cancel Sub */}
                                                    {plan !== "none" && (
                                                        <button
                                                            onClick={() => handleDowngrade(res)}
                                                            title="Cancel Subscription"
                                                            className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                                                            style={{ background: "#111", color: "#555", border: "1px solid #1e1e1e" }}
                                                            onMouseEnter={e => { e.currentTarget.style.color = "#f87171"; e.currentTarget.style.borderColor = "rgba(239,68,68,0.3)"; }}
                                                            onMouseLeave={e => { e.currentTarget.style.color = "#555"; e.currentTarget.style.borderColor = "#1e1e1e"; }}
                                                        >
                                                            Cancel
                                                        </button>
                                                    )}

                                                    {/* Lock / Unlock */}
                                                    <button
                                                        onClick={() => handleToggleLock(res)}
                                                        title={res.is_suspended ? "Unlock Account" : "Suspend Account"}
                                                        className="p-1.5 rounded-lg transition-all"
                                                        style={{
                                                            background: res.is_suspended ? "rgba(239,68,68,0.08)" : "#111",
                                                            color: res.is_suspended ? "#f87171" : "#555",
                                                            border: `1px solid ${res.is_suspended ? "rgba(239,68,68,0.25)" : "#1e1e1e"}`,
                                                        }}
                                                    >
                                                        {res.is_suspended
                                                            ? <Unlock className="w-3.5 h-3.5" />
                                                            : <Lock className="w-3.5 h-3.5" />}
                                                    </button>

                                                    {/* Manage */}
                                                    <button
                                                        onClick={() => handleManageClick(res)}
                                                        className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                                                        style={{ background: "#111", color: "#888", border: "1px solid #1e1e1e" }}
                                                        onMouseEnter={e => { e.currentTarget.style.background = GOLD_GLOW; e.currentTarget.style.color = GOLD; e.currentTarget.style.borderColor = GOLD_BORDER; }}
                                                        onMouseLeave={e => { e.currentTarget.style.background = "#111"; e.currentTarget.style.color = "#888"; e.currentTarget.style.borderColor = "#1e1e1e"; }}
                                                    >
                                                        Manage
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {filtered.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="p-10 text-center text-sm" style={{ color: "#444" }}>
                                            No restaurants found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* ════════════════════════════════
                MANAGE MODAL
                ════════════════════════════════ */}
            {managingRestaurant && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: "rgba(0,0,0,0.8)", backdropFilter: "blur(8px)" }}
                >
                    <div
                        className="w-full max-w-md"
                        style={{ background: "#0a0a0a", border: `1px solid ${GOLD_BORDER}`, borderRadius: "20px", overflow: "hidden" }}
                    >
                        {/* Modal header */}
                        <div
                            className="p-5 flex justify-between items-center"
                            style={{ borderBottom: "1px solid #1a1a1a" }}
                        >
                            <div>
                                <h3 className="text-base font-bold" style={{ color: "#f5f5f5" }}>
                                    Manage Subscription
                                </h3>
                                <p className="text-xs mt-0.5" style={{ color: GOLD }}>
                                    {displayName(managingRestaurant)}
                                </p>
                            </div>
                            <button onClick={() => setManagingRestaurant(null)} style={{ color: "#555" }}>
                                <XCircle className="w-5 h-5" strokeWidth={1.25} />
                            </button>
                        </div>

                        {/* Modal body */}
                        <div className="p-5 space-y-5">

                            {/* Plan Selector */}
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#555" }}>
                                    Plan
                                </label>
                                <div className="flex gap-2">
                                    {["none", "lite", "pro"].map(p => (
                                        <button
                                            key={p}
                                            onClick={() => setManageForm(f => ({ ...f, plan: p }))}
                                            className="flex-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all"
                                            style={{
                                                background: manageForm.plan === p
                                                    ? (p === "pro" ? GOLD_GLOW : p === "lite" ? "rgba(96,165,250,0.1)" : "rgba(239,68,68,0.08)")
                                                    : "#111",
                                                color: manageForm.plan === p
                                                    ? (p === "pro" ? GOLD : p === "lite" ? "#60a5fa" : "#f87171")
                                                    : "#444",
                                                border: `1px solid ${manageForm.plan === p
                                                    ? (p === "pro" ? GOLD_BORDER : p === "lite" ? "rgba(96,165,250,0.3)" : "rgba(239,68,68,0.25)")
                                                    : "#1e1e1e"}`,
                                            }}
                                        >
                                            {p === "pro" ? "⭐ Pro" : p === "lite" ? "Lite" : "None"}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Quick Tier Buttons (2x4 Grid) */}
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#555" }}>
                                    Quick Set Duration
                                </label>
                                <div className="space-y-2">
                                    {PLAN_ROWS.map(row => (
                                        <div key={row.months} className="grid grid-cols-2 gap-2">
                                            {/* LITE */}
                                            <button
                                                onClick={() => {
                                                    const d = addMonths(new Date(), row.months);
                                                    setManageForm(f => ({ ...f, plan: "lite", subscription_end_date: d.toISOString().split("T")[0] }));
                                                }}
                                                className="py-2.5 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all relative"
                                                style={{ 
                                                    background: "#111", 
                                                    color: "#888", 
                                                    border: row.isYearly ? "1px solid rgba(96,165,250,0.5)" : "1px solid #1e1e1e",
                                                }}
                                                onMouseEnter={e => { 
                                                    e.currentTarget.style.background = "rgba(96,165,250,0.1)"; 
                                                    e.currentTarget.style.color = "#60a5fa"; 
                                                    e.currentTarget.style.borderColor = "rgba(96,165,250,0.3)"; 
                                                }}
                                                onMouseLeave={e => { 
                                                    e.currentTarget.style.background = "#111"; 
                                                    e.currentTarget.style.color = "#888"; 
                                                    e.currentTarget.style.borderColor = row.isYearly ? "rgba(96,165,250,0.5)" : "#1e1e1e"; 
                                                }}
                                            >
                                                <span>{row.lite.label}</span>
                                                <span style={{ color: "#60a5fa", fontSize: "11px" }}>{row.lite.price}</span>
                                                {row.lite.effective && <span style={{ color: "#60a5fa", fontSize: "9px", opacity: 0.8 }}>{row.lite.effective}</span>}
                                            </button>

                                            {/* PRO */}
                                            <button
                                                onClick={() => {
                                                    const d = addMonths(new Date(), row.months);
                                                    setManageForm(f => ({ ...f, plan: "pro", subscription_end_date: d.toISOString().split("T")[0] }));
                                                }}
                                                className="py-2.5 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all relative"
                                                style={{ 
                                                    background: "#111", 
                                                    color: "#888", 
                                                    border: row.isYearly ? `1px solid ${GOLD}` : "1px solid #1e1e1e",
                                                }}
                                                onMouseEnter={e => { 
                                                    e.currentTarget.style.background = GOLD_GLOW; 
                                                    e.currentTarget.style.color = GOLD; 
                                                    e.currentTarget.style.borderColor = GOLD_BORDER; 
                                                }}
                                                onMouseLeave={e => { 
                                                    e.currentTarget.style.background = "#111"; 
                                                    e.currentTarget.style.color = "#888"; 
                                                    e.currentTarget.style.borderColor = row.isYearly ? GOLD : "#1e1e1e"; 
                                                }}
                                            >
                                                {row.pro.badge && (
                                                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase px-2 py-0.5 rounded-full" style={{ background: GOLD, color: "#000" }}>
                                                        {row.pro.badge}
                                                    </span>
                                                )}
                                                <span>{row.pro.label}</span>
                                                <span style={{ color: GOLD, fontSize: "11px" }}>{row.pro.price}</span>
                                                {row.pro.effective && <span style={{ color: GOLD, fontSize: "9px", opacity: 0.8 }}>{row.pro.effective}</span>}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Manual Expiry — subscription_end_date */}
                            {manageForm.plan === "pro" && (
                                <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#555" }}>
                                        <Calendar className="inline w-3 h-3 mr-1" />
                                        Manual Subscription End Date
                                    </label>
                                    <input
                                        type="date"
                                        value={manageForm.subscription_end_date}
                                        onChange={e => setManageForm(f => ({ ...f, subscription_end_date: e.target.value }))}
                                        style={S.input}
                                        onFocus={e => e.target.style.borderColor = GOLD}
                                        onBlur={e => e.target.style.borderColor = "#1e1e1e"}
                                    />
                                </div>
                            )}

                            {/* Trial Expiry Override */}
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: "#555" }}>
                                    <Clock className="inline w-3 h-3 mr-1" />
                                    Trial Expiry Override
                                </label>
                                <input
                                    type="date"
                                    value={manageForm.trial_expires_at}
                                    onChange={e => setManageForm(f => ({ ...f, trial_expires_at: e.target.value }))}
                                    style={S.input}
                                    onFocus={e => e.target.style.borderColor = GOLD}
                                    onBlur={e => e.target.style.borderColor = "#1e1e1e"}
                                />
                            </div>

                            {/* Suspend toggle */}
                            <div
                                className="flex items-center justify-between p-4 rounded-xl"
                                style={{ background: "#080808", border: "1px solid #1a1a1a" }}
                            >
                                <div>
                                    <p className="text-sm font-semibold" style={{ color: "#e5e5e5" }}>Suspend Account</p>
                                    <p className="text-xs mt-0.5" style={{ color: "#444" }}>Blocks all admin access</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={manageForm.is_suspended}
                                        onChange={e => setManageForm(f => ({ ...f, is_suspended: e.target.checked }))}
                                    />
                                    <div className="w-10 h-5 bg-gray-800 rounded-full peer-checked:bg-red-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5" />
                                </label>
                            </div>
                        </div>

                        {/* Modal footer */}
                        <div
                            className="p-5 flex justify-end gap-3"
                            style={{ borderTop: "1px solid #1a1a1a" }}
                        >
                            <button
                                onClick={() => setManagingRestaurant(null)}
                                className="px-5 py-2 rounded-xl text-sm font-medium transition-all"
                                style={{ color: "#555", border: "1px solid #1e1e1e", background: "#111" }}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSaveManage}
                                disabled={saving}
                                className="px-5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition-all"
                                style={{ background: GOLD_GLOW, color: GOLD, border: `1px solid ${GOLD_BORDER}` }}
                            >
                                {saving
                                    ? <><RefreshCw className="w-4 h-4 animate-spin" /> Saving…</>
                                    : <><CheckCircle className="w-4 h-4" strokeWidth={1.25} /> Save Changes</>
                                }
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
