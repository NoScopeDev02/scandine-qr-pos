import { useState, useEffect, useMemo } from "react";
import { collection, query, where, onSnapshot, doc, onSnapshot as listenDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { GoogleGenerativeAI } from "@google/generative-ai";
import ProOnlyGuard from "../../components/admin/ProOnlyGuard";
import {
    AreaChart, Area, BarChart, Bar,
    XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from "recharts";
import {
    IndianRupee, TrendingUp, ShoppingBag, Award,
    Clock, Users, Percent, CalendarDays, Sparkles, RefreshCw
} from "lucide-react";

/* ── helpers ──────────────────────────────────────────────── */
function toMs(ts) {
    if (!ts) return 0;
    if (typeof ts.toMillis === "function") return ts.toMillis();
    if (ts.seconds !== undefined) return ts.seconds * 1000;
    return new Date(ts).getTime() || 0;
}

function toDate(ts) {
    return new Date(toMs(ts));
}

function computeSubtotal(items = []) {
    return items.reduce((s, i) => s + (i.unit_price ?? i.price ?? 0) * (i.quantity || 1), 0);
}

/* ── Period config ────────────────────────────────────────── */
const PERIODS = [
    { key: "7d",   label: "7 Days",    days: 7,    groupBy: "day",   fmt: { month: "short", day: "numeric" } },
    { key: "30d",  label: "Monthly",   days: 30,   groupBy: "day",   fmt: { month: "short", day: "numeric" } },
    { key: "90d",  label: "3 Months",  days: 90,   groupBy: "week",  fmt: { month: "short", day: "numeric" } },
    { key: "365d", label: "Yearly",    days: 365,  groupBy: "month", fmt: { month: "short", year: "2-digit" } },
    { key: "all",  label: "All Time",  days: null, groupBy: "month", fmt: { month: "short", year: "2-digit" } },
];

function weekLabel(date) {
    const d = new Date(date);
    d.setDate(d.getDate() - d.getDay()); // start of week (Sunday)
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function buildChartSkeleton(period) {
    const { days, groupBy, fmt } = period;
    const now = new Date();
    const buckets = {};

    if (groupBy === "day") {
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            buckets[d.toLocaleDateString("en-US", fmt)] = 0;
        }
    } else if (groupBy === "week") {
        for (let i = Math.ceil(days / 7) - 1; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i * 7);
            buckets[weekLabel(d)] = 0;
        }
    } else { // month
        for (let i = 11; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            buckets[d.toLocaleDateString("en-US", fmt)] = 0;
        }
    }
    return buckets;
}

function bucketKey(date, period) {
    const { groupBy, fmt } = period;
    if (groupBy === "week") return weekLabel(date);
    if (groupBy === "month") return date.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    return date.toLocaleDateString("en-US", fmt);
}

/* ── Card style ───────────────────────────────────────────── */
const CARD = {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "1rem",
};

/* ── AI Analyst Card ──────────────────────────────────────── */
function AIAnalystCard({ orders }) {
    const [insight, setInsight]   = useState("");
    const [loading, setLoading]   = useState(false);
    const [error, setError]       = useState("");
    const [fetchedOnce, setFetchedOnce] = useState(false);

    const runAnalysis = async () => {
        const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
        if (!apiKey) {
            setError("No VITE_GEMINI_API_KEY found in .env — add it to enable AI Insights.");
            return;
        }

        setLoading(true);
        setError("");
        setInsight("");

        try {
            // Build condensed sales summary from last 30 settled orders
            const settled = [...orders]
                .filter(o => o.status === "completed" || o.status === "paid")
                .sort((a, b) => toMs(b.created_at) - toMs(a.created_at))
                .slice(0, 30);

            if (settled.length === 0) {
                setError("Not enough sales data yet. Complete a few orders first.");
                setLoading(false);
                return;
            }

            // Item frequency map
            const freq = {};
            let grandTotal = 0;
            settled.forEach(o => {
                const sub = computeSubtotal(o.items || []);
                grandTotal += sub;
                (o.items || []).forEach(i => {
                    const k = i.name || "Unknown";
                    freq[k] = (freq[k] || { qty: 0, rev: 0 });
                    freq[k].qty += (i.quantity || 1);
                    freq[k].rev += (i.unit_price ?? i.price ?? 0) * (i.quantity || 1);
                });
            });

            const dataStr = Object.entries(freq)
                .sort(([, a], [, b]) => b.qty - a.qty)
                .slice(0, 10)
                .map(([name, { qty, rev }]) => `${name} (qty:${qty}, rev:₹${rev.toFixed(0)})`)
                .join("; ");

            const prompt =
                `You are a restaurant business expert. Based on these recent sales from ${settled.length} orders ` +
                `(total ₹${grandTotal.toFixed(0)}): [${dataStr}], ` +
                `give exactly two bullet points. ` +
                `Point 1 (start with "• Trend:") the most profitable trend. ` +
                `Point 2 (start with "• Tip:") one actionable tip to increase sales tomorrow. ` +
                `Use less than 35 words total. Be specific and direct.`;

            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });
            const result = await model.generateContent(prompt);
            const text = result.response.text().trim();

            setInsight(text);
            setFetchedOnce(true);
        } catch (e) {
            console.error("AI Insights error:", e);
            setError("AI request failed: " + e.message);
        } finally {
            setLoading(false);
        }
    };

    // Auto-run once when orders are available
    useEffect(() => {
        if (!fetchedOnce && orders.length > 0) runAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orders.length]);

    // Parse bullet points for nicer rendering
    const bullets = insight
        ? insight.split("\n").map(l => l.trim()).filter(l => l.startsWith("•") || l.startsWith("-") || l.startsWith("*"))
        : [];
    const displayText = bullets.length >= 2 ? bullets : (insight ? [insight] : []);

    return (
        <div
            className="relative overflow-hidden rounded-2xl p-5"
            style={{
                background: "linear-gradient(135deg, rgba(99,102,241,0.08) 0%, rgba(168,85,247,0.08) 100%)",
                border: "1px solid rgba(99,102,241,0.25)",
            }}
        >
            {/* Glow blob */}
            <div
                className="absolute -top-8 -right-8 w-32 h-32 rounded-full blur-3xl pointer-events-none"
                style={{ background: "rgba(99,102,241,0.15)" }}
            />

            {/* Header row */}
            <div className="flex items-center justify-between mb-4 relative z-10">
                <div className="flex items-center gap-2.5">
                    <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center"
                        style={{ background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)" }}
                    >
                        <Sparkles className="w-4 h-4" style={{ color: "#818cf8" }} />
                    </div>
                    <div>
                        <h3 className="text-sm font-black" style={{ color: "var(--text)" }}>AI Business Insights</h3>
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Powered by Gemini · Last 30 orders</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* AI Powered badge */}
                    <span
                        className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full flex items-center gap-1"
                        style={{ background: "rgba(99,102,241,0.18)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.3)" }}
                    >
                        <Sparkles className="w-3 h-3" /> AI Powered
                    </span>

                    {/* Refresh button */}
                    <button
                        id="ai-insights-refresh"
                        onClick={runAnalysis}
                        disabled={loading}
                        title="Refresh insights"
                        className="p-2 rounded-xl transition-all disabled:opacity-40"
                        style={{ background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.2)", color: "#818cf8" }}
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                </div>
            </div>

            {/* Content */}
            <div className="relative z-10">
                {loading && (
                    <div className="flex items-center gap-3 py-2">
                        <div className="flex gap-1">
                            {[0, 0.15, 0.3].map((d, i) => (
                                <div
                                    key={i}
                                    className="w-2 h-2 rounded-full animate-bounce"
                                    style={{ background: "#818cf8", animationDelay: `${d}s` }}
                                />
                            ))}
                        </div>
                        <span className="text-sm" style={{ color: "var(--text-muted)" }}>Analysing your sales data…</span>
                    </div>
                )}

                {!loading && error && (
                    <p className="text-sm px-3 py-2 rounded-xl" style={{ color: "#f87171", background: "rgba(239,68,68,0.08)" }}>
                        ⚠ {error}
                    </p>
                )}

                {!loading && !error && displayText.length > 0 && (
                    <div className="space-y-2">
                        {displayText.map((line, idx) => {
                            const isTip = line.toLowerCase().includes("tip:");
                            return (
                                <div
                                    key={idx}
                                    className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-sm"
                                    style={{
                                        background: isTip ? "rgba(34,197,94,0.07)" : "rgba(99,102,241,0.07)",
                                        border: `1px solid ${isTip ? "rgba(34,197,94,0.15)" : "rgba(99,102,241,0.15)"}`,
                                    }}
                                >
                                    <span style={{ color: isTip ? "#22c55e" : "#818cf8", flexShrink: 0, marginTop: 1 }}>
                                        {isTip ? "💡" : "📈"}
                                    </span>
                                    <span
                                        style={{ color: "var(--text)", lineHeight: 1.55 }}
                                        dangerouslySetInnerHTML={{
                                            __html: line
                                                .replace(/^[•\-\*]\s*/, "")
                                                .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
                                                .replace(/Tip:/gi, '<strong style="color:#22c55e">Tip:</strong>')
                                                .replace(/Trend:/gi, '<strong style="color:#818cf8">Trend:</strong>')
                                        }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}

                {!loading && !error && displayText.length === 0 && fetchedOnce && (
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>No insights generated. Try refreshing.</p>
                )}
            </div>
        </div>
    );
}

/* ── Custom tooltip ───────────────────────────────────────── */
function ChartTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "8px 14px", fontSize: 12 }}>
            <p style={{ color: "var(--text-muted)", marginBottom: 2 }}>{label}</p>
            <p style={{ color: "var(--text)", fontWeight: 700 }}>₹{Number(payload[0]?.value || 0).toFixed(2)}</p>
        </div>
    );
}

/* ── Main ─────────────────────────────────────────────────── */
export default function Analytics() {
    const { user } = useAuth();
    const [orders, setOrders]           = useState([]);
    const [restaurantData, setRestaurantData] = useState(null);
    const [loading, setLoading]         = useState(true);
    const [period, setPeriod]           = useState(PERIODS[0]); // default: 7 days

    const restaurantId = user?.uid;

    // 1. Live-listen to restaurant doc (for name / tax settings)
    useEffect(() => {
        if (!restaurantId) return;
        const unsub = listenDoc(doc(db, "restaurants", restaurantId), snap => {
            if (snap.exists()) setRestaurantData(snap.data());
        });
        return () => unsub();
    }, [restaurantId]);

    // 2. Live-listen to ALL orders (no status filter — we want full overview)
    useEffect(() => {
        if (!restaurantId) return;
        const q = query(
            collection(db, "orders"),
            where("restaurantId", "==", restaurantId)
        );
        const unsub = onSnapshot(q, snap => {
            setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoading(false);
        }, err => {
            console.error("Analytics fetch error:", err);
            setLoading(false);
        });
        return () => unsub();
    }, [restaurantId]);

    // 3. Derive all metrics inside useMemo (re-runs when orders or period changes)
    const stats = useMemo(() => {
        // For "all time" period, no cutoff
        const cutoff = period.days ? Date.now() - period.days * 24 * 60 * 60 * 1000 : 0;

        // Filter to chosen period
        const periodOrders = orders.filter(o => toMs(o.created_at) >= cutoff);

        // COMPLETED + PAID = "settled" (revenue-generating)
        const settled   = periodOrders.filter(o => o.status === "completed" || o.status === "paid");
        const paid      = periodOrders.filter(o => o.status === "paid");
        const pending   = periodOrders.filter(o => o.status === "pending" || o.status === "preparing" || o.status === "ready");

        // Revenue from items (robust: works even if total_amount is stale)
        const totalRevenue = settled.reduce((s, o) => s + computeSubtotal(o.items || []), 0);

        // Top items
        const itemCounts = {};
        settled.forEach(o => (o.items || []).forEach(i => {
            if (i.name) itemCounts[i.name] = (itemCounts[i.name] || 0) + (i.quantity || 1);
        }));
        const sortedItems = Object.entries(itemCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5);
        const topItem = sortedItems[0] ? { name: sortedItems[0][0], count: sortedItems[0][1] } : { name: "N/A", count: 0 };

        // Avg order value
        const avg = settled.length ? totalRevenue / settled.length : 0;

        // Unique tables served
        const tables = new Set(settled.map(o => o.tableId || o.table_number)).size;

        // Chart data — for all time, use all orders
        const skeleton = buildChartSkeleton(period.days ? period : { ...period, days: 365 });
        settled.forEach(o => {
            const d   = toDate(o.created_at);
            const key = bucketKey(d, period);
            if (key in skeleton) skeleton[key] += computeSubtotal(o.items || []);
        });
        const chartData = Object.entries(skeleton).map(([date, sales]) => ({ date, sales: parseFloat(sales.toFixed(2)) }));

        // Top items bar chart data
        const itemsChart = sortedItems.map(([name, count]) => ({ name: name.length > 14 ? name.slice(0, 13) + "…" : name, count }));

        // Recent settled orders (last 10)
        const recent = [...settled]
            .sort((a, b) => toMs(b.created_at) - toMs(a.created_at))
            .slice(0, 10);

        return { totalRevenue, totalOrders: settled.length, topItem, avg, tables, chartData, itemsChart, recent, paid: paid.length, pending: pending.length };
    }, [orders, period]);

    if (loading) return (
        <div className="flex justify-center items-center h-full" style={{ background: "var(--bg)" }}>
            <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "2px solid var(--blue)" }} />
        </div>
    );

    const { totalRevenue, totalOrders, topItem, avg, tables, chartData, itemsChart, recent, paid, pending } = stats;

    return (
        <ProOnlyGuard>
        <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-fade-in">

            {/* ── Header + Period Selector ── */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-black" style={{ color: "var(--text)", letterSpacing: "-0.02em" }}>
                        Analytics &amp; Revenue
                    </h1>
                    <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
                        {restaurantData?.restaurantName || restaurantData?.restaurant_name || "Your restaurant"} · full overview
                    </p>
                </div>

                {/* Period pills */}
                <div
                    className="flex items-center gap-1 p-1 rounded-xl flex-wrap"
                    style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
                >
                    <CalendarDays className="w-4 h-4 ml-2 flex-shrink-0" style={{ color: "var(--text-muted)" }} />
                    {PERIODS.map(p => (
                        <button
                            key={p.key}
                            onClick={() => setPeriod(p)}
                            className="px-4 py-1.5 rounded-lg text-xs font-bold transition-all"
                            style={{
                                background: period.key === p.key ? "var(--blue)" : "transparent",
                                color:      period.key === p.key ? "#fff" : "var(--text-muted)",
                            }}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── AI Analyst Card ── */}
            <AIAnalystCard orders={orders} />

            {/* ── Metric Cards ── */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                    { icon: IndianRupee, label: "Revenue",         value: `₹${totalRevenue.toFixed(2)}`, accent: "#22c55e", glow: "rgba(34,197,94,0.08)" },
                    { icon: ShoppingBag, label: "Orders Settled",  value: totalOrders,                   accent: "var(--blue)", glow: "var(--blue-glow)" },
                    { icon: Percent,     label: "Avg Bill",        value: `₹${avg.toFixed(2)}`,          accent: "#f59e0b", glow: "rgba(245,158,11,0.08)" },
                    { icon: Users,       label: "Tables Served",   value: tables,                        accent: "#a855f7", glow: "rgba(168,85,247,0.08)" },
                    { icon: Award,       label: "Top Item",        value: topItem.name === "N/A" ? "—" : topItem.name, sub: topItem.count ? `${topItem.count} sold` : "", accent: "#ec4899", glow: "rgba(236,72,153,0.08)" },
                ].map(({ icon: Icon, label, value, sub, accent, glow }) => (
                    <div
                        key={label}
                        className="p-4 flex items-start gap-3 relative overflow-hidden"
                        style={CARD}
                    >
                        <div className="absolute -right-3 -top-3 w-16 h-16 rounded-full blur-2xl" style={{ background: glow }} />
                        <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 relative z-10 mt-0.5"
                            style={{ background: glow, border: `1px solid ${accent}33` }}
                        >
                            <Icon className="w-4 h-4" style={{ color: accent, strokeWidth: 1.5 }} />
                        </div>
                        <div className="relative z-10 min-w-0">
                            <p className="text-xs font-medium mb-0.5" style={{ color: "var(--text-muted)" }}>{label}</p>
                            <p className="text-lg font-black truncate" style={{ color: "var(--text)", letterSpacing: "-0.02em" }}>{value}</p>
                            {sub && <p className="text-xs mt-0.5" style={{ color: accent }}>{sub}</p>}
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Status-mini row ── */}
            <div className="flex gap-3 flex-wrap">
                {[
                    { label: "Paid (via billing)", value: paid,    dot: "#22c55e" },
                    { label: "Completed (unpaid)", value: totalOrders - paid, dot: "#a855f7" },
                    { label: "Active right now",   value: pending,  dot: "#f59e0b" },
                ].map(({ label, value, dot }) => (
                    <div
                        key={label}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
                        style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
                    >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: dot }} />
                        <span style={{ color: "var(--text)", fontWeight: 700 }}>{value}</span> {label}
                    </div>
                ))}
            </div>

            {/* ── Revenue Chart + Top Items ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

                {/* Revenue Area Chart */}
                <div className="lg:col-span-2 p-5" style={CARD}>
                    <h3 className="text-sm font-bold mb-5 flex items-center gap-2" style={{ color: "var(--text)" }}>
                        <TrendingUp className="w-4 h-4 text-blue-500" strokeWidth={1.5} />
                        Revenue — {period.label}
                    </h3>
                    <div style={{ height: 280 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}   />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                                <XAxis
                                    dataKey="date" axisLine={false} tickLine={false}
                                    tick={{ fill: "var(--text-muted)", fontSize: 10 }} dy={6}
                                    interval={period.days > 30 ? Math.floor(chartData.length / 6) : "preserveStartEnd"}
                                />
                                <YAxis
                                    axisLine={false} tickLine={false}
                                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                                    tickFormatter={v => `₹${v >= 1000 ? (v/1000).toFixed(1)+"k" : v}`}
                                />
                                <Tooltip content={<ChartTooltip />} />
                                <Area
                                    type="monotone" dataKey="sales"
                                    stroke="#3b82f6" strokeWidth={2}
                                    fillOpacity={1} fill="url(#salesGrad)"
                                    dot={false} activeDot={{ r: 4, fill: "#3b82f6" }}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Top Items Bar Chart */}
                <div className="p-5" style={CARD}>
                    <h3 className="text-sm font-bold mb-5 flex items-center gap-2" style={{ color: "var(--text)" }}>
                        <Award className="w-4 h-4 text-pink-500" strokeWidth={1.5} />
                        Top Items
                    </h3>
                    {itemsChart.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-48" style={{ color: "var(--text-muted)" }}>
                            <ShoppingBag className="w-8 h-8 mb-2 opacity-30" />
                            <p className="text-sm">No data yet</p>
                        </div>
                    ) : (
                        <div style={{ height: 250 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={itemsChart}
                                    layout="vertical"
                                    margin={{ top: 0, right: 10, left: 0, bottom: 0 }}
                                >
                                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 9 }} />
                                    <YAxis type="category" dataKey="name" width={90} axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 10 }} />
                                    <Tooltip
                                        contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }}
                                        formatter={v => [v, "Sold"]}
                                    />
                                    <Bar dataKey="count" fill="#ec4899" radius={[0, 6, 6, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Recent Transactions ── */}
            <div className="p-5" style={CARD}>
                <h3 className="text-sm font-bold mb-4 flex items-center gap-2" style={{ color: "var(--text)" }}>
                    <Clock className="w-4 h-4" style={{ color: "var(--text-muted)" }} strokeWidth={1.5} />
                    Recent Settled Orders
                </h3>

                {recent.length === 0 ? (
                    <div className="py-10 text-center" style={{ color: "var(--text-muted)" }}>
                        <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="text-sm">No completed orders in this period.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ color: "var(--text-muted)" }}>
                                    {["Token", "Customer", "Table", "Items", "Subtotal", "Status", "Time"].map(h => (
                                        <th key={h} className="text-left pb-3 font-semibold text-xs uppercase tracking-wide pr-4">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {recent.map(tx => {
                                    const sub = computeSubtotal(tx.items || []);
                                    const dateStr = toMs(tx.created_at)
                                        ? new Date(toMs(tx.created_at)).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                                        : "—";
                                    return (
                                        <tr key={tx.id} style={{ borderTop: "1px solid var(--border)" }}>
                                            <td className="py-3 pr-4 font-bold" style={{ color: "var(--text)" }}>#{tx.token_number}</td>
                                            <td className="py-3 pr-4 font-medium" style={{ color: "var(--text)" }}>{tx.customer_name || "—"}</td>
                                            <td className="py-3 pr-4" style={{ color: "var(--text-muted)" }}>{tx.tableId || tx.table_number || "—"}</td>
                                            <td className="py-3 pr-4" style={{ color: "var(--text-muted)" }}>{(tx.items || []).length}</td>
                                            <td className="py-3 pr-4 font-bold" style={{ color: "var(--text)" }}>₹{sub.toFixed(2)}</td>
                                            <td className="py-3 pr-4">
                                                <span
                                                    className="text-xs font-bold px-2 py-0.5 rounded-full"
                                                    style={{
                                                        background: tx.status === "paid" ? "rgba(34,197,94,0.12)" : "rgba(168,85,247,0.12)",
                                                        color:      tx.status === "paid" ? "#22c55e" : "#a855f7",
                                                    }}
                                                >
                                                    {tx.status}
                                                </span>
                                            </td>
                                            <td className="py-3" style={{ color: "var(--text-muted)", fontSize: 11 }}>{dateStr}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
        </ProOnlyGuard>
    );
}
