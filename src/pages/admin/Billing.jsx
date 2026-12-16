import { useState, useEffect } from "react";
import {
    collection, query, where, onSnapshot, doc,
    updateDoc, serverTimestamp
} from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
    Printer, CreditCard, CheckCircle2, Clock, Receipt,
    Search, ChevronDown, ChevronUp, X
} from "lucide-react";

/* ─── Print Bill helper ─────────────────────────────────────── */
function printBill({ order, restaurantName, gstEnabled, gstPercent, serviceCharge }) {
    const date = order.created_at
        ? new Date(order.created_at.toDate()).toLocaleString("en-IN")
        : new Date().toLocaleString("en-IN");

    const subtotal = computeSubtotal(order.items || []);
    const gstAmt   = gstEnabled ? (subtotal * gstPercent) / 100 : 0;
    const cgst     = gstAmt / 2;
    const sgst     = gstAmt / 2;
    const svc      = parseFloat(serviceCharge) || 0;
    const grand    = subtotal + gstAmt + svc;

    const itemRows = (order.items || []).map(item =>
        `<tr>
            <td>${item.name}</td>
            <td style="text-align:center">${item.quantity}</td>
            <td style="text-align:right">₹${((item.unit_price ?? item.price ?? 0) * (item.quantity || 1)).toFixed(2)}</td>
        </tr>`
    ).join("");

    const taxRows = gstEnabled ? `
        <tr><td colspan="2">CGST (${gstPercent/2}%)</td><td style="text-align:right">₹${cgst.toFixed(2)}</td></tr>
        <tr><td colspan="2">SGST (${gstPercent/2}%)</td><td style="text-align:right">₹${sgst.toFixed(2)}</td></tr>
    ` : "";

    const svcRow = svc > 0
        ? `<tr><td colspan="2">Service Charge</td><td style="text-align:right">₹${svc.toFixed(2)}</td></tr>`
        : "";

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Bill – Token #${order.token_number}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Courier New',monospace; font-size:13px; width:300px; margin:0 auto; padding:16px; }
  .center { text-align:center; }
  .name { font-size:18px; font-weight:bold; margin-bottom:4px; }
  .sub { font-size:11px; color:#666; margin-bottom:10px; }
  hr { border:none; border-top:1px dashed #999; margin:10px 0; }
  table { width:100%; border-collapse:collapse; }
  th { font-size:10px; text-transform:uppercase; color:#999; padding:2px 0; }
  th:last-child,td:last-child { text-align:right; }
  th:nth-child(2),td:nth-child(2) { text-align:center; }
  td { padding:4px 0; }
  .total { font-size:16px; font-weight:bold; display:flex; justify-content:space-between; margin-top:6px; }
  .thanks { font-size:11px; color:#888; margin-top:12px; }
</style>
</head>
<body>
<div class="center">
  <div class="name">${restaurantName}</div>
  <div class="sub">Table ${tableNum(order)} &nbsp;·&nbsp; ${date}</div>
  <div class="sub">Customer: ${order.customer_name}</div>
</div>
<hr>
<table>
  <thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead>
  <tbody>${itemRows}</tbody>
</table>
<hr>
<table>
  <tbody>
    <tr><td colspan="2">Subtotal</td><td style="text-align:right">₹${subtotal.toFixed(2)}</td></tr>
    ${taxRows}
    ${svcRow}
  </tbody>
</table>
<hr>
<div class="total"><span>GRAND TOTAL</span><span>₹${grand.toFixed(2)}</span></div>
<hr>
<div class="center">
  <div class="sub">Token #${order.token_number}</div>
  <div class="thanks">Thank you for dining with us!</div>
</div>
</body>
</html>`;

    const w = window.open("", "_blank", "width=360,height=680");
    if (!w) { alert("Allow popups to print bills."); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
}

/* ─── Utility ──────────────────────────────────────────────── */
// unit_price is set by newer orders; older orders may use 'price'
function computeSubtotal(items = []) {
    return items.reduce((sum, item) => sum + (item.unit_price ?? item.price ?? 0) * (item.quantity || 1), 0);
}

// Resolve whichever table field Firestore has
function tableNum(order) {
    return order.tableId || order.table_number || "–";
}

/* ─── Bill Modal ───────────────────────────────────────────── */
function BillModal({ order, taxSettings, restaurantName, onClose, onMarkPaid }) {
    const { gstEnabled, gstPercent, serviceCharge } = taxSettings;
    const subtotal = computeSubtotal(order.items || []);
    const gstAmt   = gstEnabled ? (subtotal * gstPercent) / 100 : 0;
    const cgst     = gstAmt / 2;
    const sgst     = gstAmt / 2;
    const svc      = parseFloat(serviceCharge) || 0;
    const grand    = subtotal + gstAmt + svc;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
            style={{ background: "rgba(0,0,0,0.65)" }}
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-md rounded-3xl p-6 shadow-2xl animate-slide-up"
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
                onClick={e => e.stopPropagation()}
            >
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 p-1.5 rounded-full transition-colors"
                    style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}
                >
                    <X className="w-5 h-5" />
                </button>

                {/* Header */}
                <div className="flex items-center gap-3 mb-5">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-blue-100">
                        <Receipt className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                        <h3 className="font-black text-lg" style={{ color: "var(--text)" }}>
                            Bill Summary
                        </h3>
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                            Token #{order.token_number} · Table {tableNum(order)} · {order.customer_name}
                        </p>
                    </div>
                </div>

                {/* Items */}
                <div className="rounded-xl overflow-hidden mb-4" style={{ border: "1px solid var(--border)" }}>
                    <table className="w-full text-sm">
                        <thead>
                            <tr style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}>
                                <th className="text-left px-3 py-2 font-semibold text-xs uppercase tracking-wide">Item</th>
                                <th className="text-center px-3 py-2 font-semibold text-xs uppercase tracking-wide">Qty</th>
                                <th className="text-right px-3 py-2 font-semibold text-xs uppercase tracking-wide">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(order.items || []).map((item, idx) => (
                                <tr key={idx} style={{ borderTop: "1px solid var(--border)" }}>
                                    <td className="px-3 py-2 font-medium" style={{ color: "var(--text)" }}>{item.name}</td>
                                    <td className="px-3 py-2 text-center" style={{ color: "var(--text-muted)" }}>{item.quantity}</td>
                                    <td className="px-3 py-2 text-right font-semibold" style={{ color: "var(--text)" }}>
                                        ₹{((item.unit_price || 0) * (item.quantity || 1)).toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Totals */}
                <div className="space-y-2 text-sm mb-5">
                    <Row label="Subtotal" val={subtotal} />
                    {gstEnabled && <>
                        <Row label={`CGST (${gstPercent/2}%)`} val={cgst} />
                        <Row label={`SGST (${gstPercent/2}%)`} val={sgst} />
                    </>}
                    {svc > 0 && <Row label="Service Charge" val={svc} />}
                    <div
                        className="flex justify-between items-center pt-3 mt-2 border-t font-black text-base"
                        style={{ borderColor: "var(--border)", color: "var(--text)" }}
                    >
                        <span>Grand Total</span>
                        <span className="text-blue-500">₹{grand.toFixed(2)}</span>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                    <button
                        onClick={() => printBill({ order, restaurantName, gstEnabled, gstPercent, serviceCharge })}
                        className="flex-1 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all"
                        style={{ background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)" }}
                    >
                        <Printer className="w-4 h-4" /> Print Bill
                    </button>
                    <button
                        id={`mark-paid-${order.id}`}
                        onClick={() => onMarkPaid(order)}
                        className="flex-1 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg"
                        style={{ background: "#16a34a", color: "#fff", boxShadow: "0 4px 12px rgba(22,163,74,0.3)" }}
                    >
                        <CheckCircle2 className="w-4 h-4" /> Mark as Paid
                    </button>
                </div>
            </div>
        </div>
    );
}

function Row({ label, val }) {
    return (
        <div className="flex justify-between items-center">
            <span style={{ color: "var(--text-muted)" }}>{label}</span>
            <span className="font-semibold" style={{ color: "var(--text)" }}>₹{val.toFixed(2)}</span>
        </div>
    );
}

/* ─── Status badge ─────────────────────────────────────────── */
function StatusBadge({ status }) {
    const cfg = {
        completed: { bg: "bg-purple-100 text-purple-700" },
        paid:      { bg: "bg-emerald-100 text-emerald-700" },
        pending:   { bg: "bg-red-100 text-red-700" },
    };
    const c = cfg[status] || cfg.pending;
    return (
        <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${c.bg}`}>
            {status}
        </span>
    );
}

/* ─── Main Billing Page ────────────────────────────────────── */
export default function Billing() {
    const { user } = useAuth();
    const restaurantId = user?.uid;

    const [bills, setBills]               = useState([]);
    const [taxSettings, setTaxSettings]   = useState({ gstEnabled: true, gstPercent: 5, serviceCharge: 0 });
    const [restaurantName, setRestaurantName] = useState("Restaurant");
    const [loading, setLoading]           = useState(true);
    const [search, setSearch]             = useState("");
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [processing, setProcessing]     = useState(null);
    const [sortDir, setSortDir]           = useState("desc");

    // 1. Fetch restaurant config (tax settings)
    useEffect(() => {
        if (!restaurantId) return;
        const unsub = onSnapshot(doc(db, "restaurants", restaurantId), (snap) => {
            if (snap.exists()) {
                const d = snap.data();
                setRestaurantName(d.restaurantName || d.restaurant_name || "Restaurant");
                setTaxSettings({
                    gstEnabled:    d.gst_enabled    !== undefined ? d.gst_enabled    : true,
                    gstPercent:    d.gst_percent     !== undefined ? d.gst_percent    : 5,
                    serviceCharge: d.service_charge  !== undefined ? d.service_charge : 0,
                });
            }
        });
        return () => unsub();
    }, [restaurantId]);

    // 2. Fetch completed (and paid) orders
    useEffect(() => {
        if (!restaurantId) return;

        const q = query(
            collection(db, "orders"),
            where("restaurantId", "==", restaurantId),
            where("status", "in", ["completed", "paid"])
        );

        const unsub = onSnapshot(q, (snap) => {
            const fetched = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setBills(fetched);
            setLoading(false);
        }, (err) => {
            console.error("Billing fetch error:", err);
            setLoading(false);
        });

        return () => unsub();
    }, [restaurantId]);

    const handleMarkPaid = async (order) => {
        setProcessing(order.id);
        try {
            await updateDoc(doc(db, "orders", order.id), {
                status: "paid",
                is_archived: true,
                paid_at: serverTimestamp(),
            });
            setSelectedOrder(null);
        } catch (e) {
            console.error("Mark paid failed:", e);
        } finally {
            setProcessing(null);
        }
    };

    // Derived stats
    const paidBills      = bills.filter(b => b.status === "paid");
    const completedBills = bills.filter(b => b.status === "completed");
    const settledBills   = bills.length; // completed + paid = all bills fetched

    // Grand total helper (applies current tax settings)
    const grandForBill = (b) => {
        const sub = computeSubtotal(b.items || []);
        const gst = taxSettings.gstEnabled ? (sub * taxSettings.gstPercent) / 100 : 0;
        return sub + gst + (parseFloat(taxSettings.serviceCharge) || 0);
    };

    // Revenue = sum of ALL bills (paid + completed) so the number is always meaningful
    const totalRevenue = bills.reduce((sum, b) => sum + grandForBill(b), 0);
    const avgBill      = bills.length > 0 ? totalRevenue / bills.length : 0;

    // Filter & sort
    const filtered = bills
        .filter(b => {
            const q = search.toLowerCase();
            return (
                !q ||
                (b.customer_name || "").toLowerCase().includes(q) ||
                String(b.table_number || "").includes(q) ||
                String(b.token_number || "").includes(q)
            );
        })
        .sort((a, b) => {
            const at = a.created_at?.toMillis() ?? 0;
            const bt = b.created_at?.toMillis() ?? 0;
            return sortDir === "desc" ? bt - at : at - bt;
        });

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "2px solid var(--blue)" }} />
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
            {/* Page header */}
            <div>
                <h1 className="text-2xl font-black" style={{ color: "var(--text)" }}>Billing</h1>
                <p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
                    View completed orders, generate bills, and mark payments.
                </p>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: "Total Revenue",      value: `₹${totalRevenue.toFixed(2)}`, accent: "text-blue-500",    sub: "all bills" },
                    { label: "Marked as Paid",      value: paidBills.length,              accent: "text-emerald-500", sub: "via billing page" },
                    { label: "Awaiting Payment",    value: completedBills.length,         accent: "text-amber-500",   sub: "click Bill → Mark Paid" },
                    { label: "Avg. Bill Value",     value: `₹${avgBill.toFixed(2)}`,      accent: "text-purple-500",  sub: `across ${bills.length} orders` },
                ].map(({ label, value, accent, sub }) => (
                    <div
                        key={label}
                        className="rounded-2xl p-4"
                        style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
                    >
                        <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: "var(--text-muted)" }}>
                            {label}
                        </p>
                        <p className={`text-2xl font-black ${accent}`}>{value}</p>
                        <p className="text-xs mt-1" style={{ color: "var(--text-dim)" }}>{sub}</p>
                    </div>
                ))}
            </div>

            {/* Table section */}
            <div
                className="rounded-2xl overflow-hidden"
                style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
            >
                {/* Table toolbar */}
                <div
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                    style={{ borderBottom: "1px solid var(--border)" }}
                >
                    <h2 className="font-bold text-base" style={{ color: "var(--text)" }}>
                        Recent Bills
                    </h2>
                    <div className="flex items-center gap-3">
                        {/* Search */}
                        <div className="relative">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                                style={{ color: "var(--text-muted)" }}
                            />
                            <input
                                id="billing-search"
                                type="text"
                                placeholder="Search orders…"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="pl-9 pr-3 py-2 rounded-xl text-sm transition-colors w-48"
                                style={{
                                    background: "var(--surface-2)",
                                    border: "1px solid var(--border)",
                                    color: "var(--text)",
                                    outline: "none",
                                }}
                            />
                        </div>
                        {/* Sort */}
                        <button
                            onClick={() => setSortDir(d => d === "desc" ? "asc" : "desc")}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors"
                            style={{ background: "var(--surface-2)", color: "var(--text-muted)", border: "1px solid var(--border)" }}
                        >
                            {sortDir === "desc" ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                            {sortDir === "desc" ? "Newest" : "Oldest"}
                        </button>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}>
                                {["Token", "Customer", "Table", "Items", "Subtotal", "Grand Total", "Status", "Actions"].map(h => (
                                    <th key={h} className="text-left px-4 py-3 font-semibold text-xs uppercase tracking-wide whitespace-nowrap">
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map(order => {
                                const sub   = computeSubtotal(order.items || []);
                                const gstAmt = taxSettings.gstEnabled ? (sub * taxSettings.gstPercent) / 100 : 0;
                                const svc   = parseFloat(taxSettings.serviceCharge) || 0;
                                const grand = sub + gstAmt + svc;

                                return (
                                    <tr
                                        key={order.id}
                                        style={{ borderTop: "1px solid var(--border)" }}
                                        className="transition-colors hover:bg-blue-50/5"
                                    >
                                        <td className="px-4 py-3 font-bold" style={{ color: "var(--text)" }}>
                                            #{order.token_number}
                                        </td>
                                        <td className="px-4 py-3 font-medium" style={{ color: "var(--text)" }}>
                                            {order.customer_name}
                                        </td>
                                        <td className="px-4 py-3" style={{ color: "var(--text-muted)" }}>
                                            Table {tableNum(order)}
                                        </td>
                                        <td className="px-4 py-3" style={{ color: "var(--text-muted)" }}>
                                            <span className="inline-block bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md text-xs font-semibold">
                                                {(order.items || []).length} items
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-semibold" style={{ color: "var(--text)" }}>
                                            ₹{sub.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 font-black text-blue-500">
                                            ₹{grand.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3">
                                            <StatusBadge status={order.status} />
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                {/* Generate Bill */}
                                                <button
                                                    id={`generate-bill-${order.id}`}
                                                    onClick={() => setSelectedOrder(order)}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
                                                    style={{
                                                        background: "var(--blue-glow)",
                                                        color: "var(--blue)",
                                                        border: "1px solid rgba(59,130,246,0.2)",
                                                    }}
                                                >
                                                    <Receipt className="w-3.5 h-3.5" />
                                                    Bill
                                                </button>
                                                {/* Quick Mark as Paid (only for completed orders) */}
                                                {order.status === "completed" && (
                                                    <button
                                                        id={`quick-paid-${order.id}`}
                                                        onClick={() => handleMarkPaid(order)}
                                                        disabled={processing === order.id}
                                                        title="Mark as Paid"
                                                        className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                                                        style={{
                                                            background: "rgba(22,163,74,0.12)",
                                                            color: "#16a34a",
                                                            border: "1px solid rgba(22,163,74,0.25)",
                                                        }}
                                                    >
                                                        {processing === order.id
                                                            ? <div className="w-3.5 h-3.5 rounded-full border-2 border-green-600 border-t-transparent animate-spin" />
                                                            : <CheckCircle2 className="w-3.5 h-3.5" />
                                                        }
                                                        {processing === order.id ? "…" : "Paid"}
                                                    </button>
                                                )}
                                                {/* Print */}
                                                <button
                                                    id={`print-bill-${order.id}`}
                                                    onClick={() => printBill({
                                                        order, restaurantName,
                                                        gstEnabled: taxSettings.gstEnabled,
                                                        gstPercent: taxSettings.gstPercent,
                                                        serviceCharge: taxSettings.serviceCharge,
                                                    })}
                                                    title="Print Bill"
                                                    className="p-1.5 rounded-lg transition-all"
                                                    style={{
                                                        background: "var(--surface-2)",
                                                        color: "var(--text-muted)",
                                                        border: "1px solid var(--border)",
                                                    }}
                                                >
                                                    <Printer className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {filtered.length === 0 && (
                        <div className="py-16 text-center">
                            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-30" style={{ color: "var(--text-muted)" }} />
                            <p className="font-semibold" style={{ color: "var(--text-muted)" }}>
                                {search ? "No results found." : "No completed orders yet."}
                            </p>
                            <p className="text-xs mt-1" style={{ color: "var(--text-dim)" }}>
                                Orders will appear here once marked as completed in Live Orders.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Bill Modal */}
            {selectedOrder && (
                <BillModal
                    order={selectedOrder}
                    taxSettings={taxSettings}
                    restaurantName={restaurantName}
                    onClose={() => setSelectedOrder(null)}
                    onMarkPaid={handleMarkPaid}
                />
            )}
        </div>
    );
}
