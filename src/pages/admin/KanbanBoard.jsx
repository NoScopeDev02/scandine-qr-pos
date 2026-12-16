import { useState, useEffect, useRef } from "react";
import { collection, query, where, onSnapshot, doc, setDoc, updateDoc, serverTimestamp, Timestamp } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
    generateSessionPin,
    generateTableToken,
    getOrderTableId,
    getRestaurantDisplayName,
    getTableSecurityMode,
    isStoreAcceptingOrders,
} from "../../utils/restaurantHelpers";
import {
    Clock, CheckCircle2, ChefHat, AlertCircle, Bell, Check,
    Receipt, Archive, LayoutGrid, Printer, List, Volume2, VolumeX,
    Lock, Unlock, KeyRound, Store
} from "lucide-react";

/* ─── Constants ──────────────────────────────────────────────────────────── */
const COLUMNS = [
    { id: "pending",   title: "New Orders", icon: AlertCircle,  border: "border-red-200",    iconClass: "text-red-500"    },
    { id: "preparing", title: "Preparing",  icon: ChefHat,      border: "border-amber-200",  iconClass: "text-amber-500"  },
    { id: "ready",     title: "Ready",      icon: CheckCircle2, border: "border-blue-200",   iconClass: "text-blue-500"   },
];

// Table colours by worst-case status
const TABLE_STATUS_STYLE = {
    pending:   { bg: "bg-red-500",    text: "text-white",      label: "Occupied", ring: "ring-red-300"    },
    preparing: { bg: "bg-amber-400",  text: "text-white",      label: "Preparing", ring: "ring-amber-300" },
    ready:     { bg: "bg-blue-500",   text: "text-white",      label: "Ready",    ring: "ring-blue-300"   },
    completed: { bg: "bg-purple-500", text: "text-white",      label: "Finished", ring: "ring-purple-300" },
    seated:    { bg: "bg-emerald-500",text: "text-white",      label: "Open",     ring: "ring-emerald-300" },
    free:      { bg: "bg-gray-100",   text: "text-gray-700",   label: "Locked",   ring: "ring-gray-200" },
};

/* ─── Print Receipt helper ───────────────────────────────────────────────── */
function printReceipt(order, restaurantName = "Restaurant") {
    const date = order.created_at
        ? new Date(order.created_at.toDate()).toLocaleString("en-IN")
        : new Date().toLocaleString("en-IN");

    const tableLabel = getOrderTableId(order) || "—";
    const subtotalVal = Number(order.subtotal ?? order.total_amount ?? 0);
    const gstPercentVal = Number(order.gst_percent ?? 0);
    const gstAmountVal = subtotalVal * (gstPercentVal / 100);

    const itemRows = (order.items || []).map(item =>
        `<tr>
            <td>${item.name}</td>
            <td style="text-align:center">${item.quantity}</td>
            <td style="text-align:right">₹${((item.unit_price ?? item.price ?? 0) * (item.quantity || 1)).toFixed(2)}</td>
        </tr>`
    ).join("");

    const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Receipt – Token #${order.token_number}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Courier New', monospace; font-size:13px; width:300px; margin:0 auto; padding:16px; }
  .center { text-align:center; }
  .name { font-size:18px; font-weight:bold; margin-bottom:4px; }
  .sub { font-size:11px; color:#666; margin-bottom:10px; }
  hr { border:none; border-top:1px dashed #999; margin:10px 0; }
  table { width:100%; border-collapse:collapse; }
  th { font-size:10px; text-transform:uppercase; color:#999; padding:2px 0; }
  th:last-child, td:last-child { text-align:right; }
  th:nth-child(2), td:nth-child(2) { text-align:center; }
  td { padding:4px 0; }
  .row { font-size:12px; display:flex; justify-content:space-between; margin:3px 0; color:#444; }
  .total { font-size:16px; font-weight:bold; display:flex; justify-content:space-between; margin-top:6px; }
  .token { font-size:28px; font-weight:bold; letter-spacing:-1px; margin:8px 0; }
  .thanks { font-size:11px; color:#888; margin-top:12px; }
</style>
</head>
<body>
<div class="center">
  <div class="name">${restaurantName}</div>
  <div class="sub">Table ${tableLabel} &nbsp;·&nbsp; ${date}</div>
  <div class="sub">Customer: ${order.customer_name}</div>
</div>
<hr>
<table>
  <thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead>
  <tbody>${itemRows}</tbody>
</table>
<hr>
<div class="row"><span>Subtotal</span><span>₹${subtotalVal.toFixed(2)}</span></div>
${gstPercentVal > 0 ? `<div class="row"><span>GST (${gstPercentVal}%)</span><span>₹${gstAmountVal.toFixed(2)}</span></div>` : ""}
<div class="total"><span>TOTAL</span><span>₹${order.total_amount?.toFixed(2) ?? "0.00"}</span></div>
<hr>
<div class="center">
  <div class="sub">Order Token</div>
  <div class="token">#${order.token_number}</div>
  <div class="thanks">Thank you for dining with us!</div>
</div>
</body>
</html>`;

    const w = window.open("", "_blank", "width=360,height=600");
    if (!w) { alert("Allow popups to print receipts."); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
}

/* ─── Table Grid view ────────────────────────────────────────────────────── */
function TableGrid({
    activeOrders,
    allTableNums,
    tablesMap = {},
    tablePins = {},
    securityMode = "pin",
    onSelectTable,
    selectedTable,
    onCheckout,
    onOpenTable,
    onLockTable,
}) {
    // Determine worst status per table
    const tableStatus = {};
    activeOrders.forEach(o => {
        const t = getOrderTableId(o);
        if (!t) return;
        const priority = { pending: 4, preparing: 3, ready: 2, completed: 1 };
        if (!tableStatus[t] || priority[o.status] > priority[tableStatus[t]]) {
            tableStatus[t] = o.status;
        }
    });

    const knownTables = [...new Set([
        ...allTableNums.map(String),
        ...Object.keys(tableStatus),
    ])].sort((a, b) => Number(a) - Number(b));

    return (
        <div>
            <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(135px, 1fr))" }}>
                {knownTables.map(num => {
                    const orderStatus = tableStatus[num];
                    const isTableOpen = securityMode === "open" || tablesMap?.[num]?.is_open === true;
                    const status = orderStatus ?? (isTableOpen ? "seated" : "free");
                    const style = TABLE_STATUS_STYLE[status] ?? TABLE_STATUS_STYLE.free;
                    const hasOrders = !!orderStatus;
                    const isSelected = selectedTable === num;
                    const pin = tablePins?.[num];

                    return (
                        <div
                            key={num}
                            onClick={() => hasOrders && onSelectTable(isSelected ? null : num)}
                            className={`rounded-2xl p-4 flex flex-col items-center gap-1.5
                                transition-all ring-2 select-none
                                ${hasOrders ? "cursor-pointer" : ""}
                                ${style.ring} ${style.bg}
                                ${isSelected ? "scale-95 shadow-inner" : "hover:scale-[1.02] shadow-sm"}
                            `}
                        >
                            <span className={`text-2xl font-extrabold leading-none ${style.text}`}>{num}</span>
                            <span className={`text-[11px] font-bold uppercase tracking-wide ${style.text}`}>
                                {hasOrders ? style.label : (securityMode === "open" ? "Ready" : isTableOpen ? "Seated" : "Locked")}
                            </span>

                            {securityMode === "pin" && isTableOpen && pin && (
                                <span className="mt-0.5 text-[11px] font-black tracking-widest px-2 py-0.5 rounded-md bg-black/25 text-white">
                                    PIN {pin}
                                </span>
                            )}

                            <div className="flex flex-wrap gap-1.5 justify-center mt-1.5">
                                {securityMode !== "open" && !isTableOpen && (
                                    <button
                                        onClick={e => { e.stopPropagation(); onOpenTable(num); }}
                                        className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1 rounded-full transition-colors flex items-center gap-1"
                                    >
                                        <Unlock className="w-3 h-3" /> Open
                                    </button>
                                )}

                                {securityMode !== "open" && isTableOpen && !hasOrders && (
                                    <button
                                        onClick={e => { e.stopPropagation(); onLockTable(num); }}
                                        className="text-xs bg-white/25 hover:bg-white/40 text-white font-bold px-3 py-1 rounded-full transition-colors flex items-center gap-1"
                                    >
                                        <Lock className="w-3 h-3" /> Lock
                                    </button>
                                )}

                                {hasOrders && (
                                    <button
                                        onClick={e => { e.stopPropagation(); onCheckout(num); }}
                                        className="text-xs bg-white/30 hover:bg-white/50 text-white font-bold px-3 py-1 rounded-full transition-colors"
                                    >
                                        {orderStatus === "completed" ? "Clear Table" : "Checkout"}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}

                {knownTables.length === 0 && (
                    <div className="col-span-full h-32 flex items-center justify-center text-gray-400 text-sm">
                        No tables configured yet. Set Total Tables in Settings.
                    </div>
                )}
            </div>

            {/* Legend */}
            <div className="flex gap-4 mt-4 flex-wrap">
                {[
                    { label: "Occupied (Pending)", bg: "bg-red-500" },
                    { label: "Preparing",          bg: "bg-amber-400" },
                    { label: "Ready to Serve",     bg: "bg-blue-500" },
                    { label: "Finished",           bg: "bg-purple-500" },
                    { label: "Open / Seated",      bg: "bg-emerald-500" },
                    { label: "Locked (Safe)",      bg: "bg-gray-300" },
                ].map(({ label, bg }) => (
                    <span key={label} className="flex items-center gap-1.5 text-xs text-gray-500">
                        <span className={`w-3 h-3 rounded-full ${bg} inline-block`} />
                        {label}
                    </span>
                ))}
            </div>
        </div>
    );
}

/* ─── KanbanBoard ─────────────────────────────────────────────────────────── */
export default function KanbanBoard() {
    const { user } = useAuth();
    const [orders, setOrders]                         = useState([]);
    const [loading, setLoading]                       = useState(true);
    const [serviceRequests, setServiceRequests]       = useState([]);
    const previousOrderCountRef                       = useRef(null);
    const previousRequestCountRef                     = useRef(null);
    const [processingOrderId, setProcessingOrderId]   = useState(null);
    const [adminToasts, setAdminToasts]               = useState([]);  // visual notifications
    const [soundEnabled, setSoundEnabled]             = useState(true);
    const soundEnabledRef                             = useRef(true);

    // View mode: "kanban" | "grid" | "history"
    const [viewMode, setViewMode]         = useState("kanban");
    const [selectedTable, setSelectedTable] = useState(null);  // for grid filter
    const [restaurantName, setRestaurantName] = useState("Restaurant");
    const [restaurantData, setRestaurantData] = useState(null);
    const [tablePins, setTablePins]           = useState({});

    const restaurantId = user?.uid;

    useEffect(() => {
        soundEnabledRef.current = soundEnabled;
    }, [soundEnabled]);

    // ── Helper: push a toast and auto-dismiss it after 5s ──
    const pushToast = (message, color = "#1d4ed8") => {
        const id = Date.now();
        setAdminToasts(prev => [{ id, message, color }, ...prev].slice(0, 5));
        setTimeout(() => setAdminToasts(prev => prev.filter(t => t.id !== id)), 5000);
    };

    const playAlert = (type = "order", tableNum = null) => {
        if (!soundEnabledRef.current) return;
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.5, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(); osc.stop(ctx.currentTime + 0.5);

            const text = type === "waiter"   ? `Table ${tableNum} calling for service`
                       : type === "bill"     ? `Table ${tableNum} requested the bill`
                       : type === "checkout" ? `Table ${tableNum} is ready to checkout`
                       : "New Order Received";
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        } catch {
            // Audio/speech synthesis may be blocked before user interaction
        }
    };

    useEffect(() => {
        if (!restaurantId) return;

        previousOrderCountRef.current = null;
        previousRequestCountRef.current = null;

        // Live-listen to restaurant config (name, tables, store status, security mode)
        const unsubRest = onSnapshot(doc(db, "restaurants", restaurantId), snap => {
            if (snap.exists()) {
                const data = snap.data();
                setRestaurantData(data);
                setRestaurantName(getRestaurantDisplayName(data, "Restaurant"));
            }
        });

        // Live-listen to private table session PINs
        const unsubSecrets = onSnapshot(doc(db, "restaurants", restaurantId, "private", "secrets"), snap => {
            if (snap.exists() && snap.data().pins) {
                setTablePins(snap.data().pins);
            } else {
                setTablePins({});
            }
        });

        // Ghost-order filter: only fetch orders from the last 12 hours
        const twelveHoursAgo = Timestamp.fromMillis(Date.now() - 12 * 60 * 60 * 1000);
        const q = query(
            collection(db, "orders"),
            where("restaurantId", "==", restaurantId),
            where("created_at", ">=", twelveHoursAgo)
        );
        const unsubscribe = onSnapshot(q, snapshot => {
            const fetched = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (a.created_at?.toMillis() ?? 0) - (b.created_at?.toMillis() ?? 0));

            const pending = fetched.filter(o => o.status === "pending");
            if (previousOrderCountRef.current !== null && pending.length > previousOrderCountRef.current) {
                playAlert("order");
                pushToast(`🍽️ New order received!`, "#1d4ed8");
            }
            previousOrderCountRef.current = pending.length;

            setOrders(fetched);
            setLoading(false);
        });

        const sq = query(
            collection(db, "service_requests"),
            where("restaurantId", "==", restaurantId),
            where("status", "==", "pending")
        );
        const unsubReq = onSnapshot(sq, snapshot => {
            const reqs = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.created_at?.toMillis() ?? 0) - (a.created_at?.toMillis() ?? 0));

            if (previousRequestCountRef.current !== null && reqs.length > previousRequestCountRef.current) {
                const req = reqs[0];
                const reqTable = getOrderTableId(req);
                playAlert(req?.type, reqTable);
                const label = req?.type === "waiter" ? `🔔 Table ${reqTable} calling waiter!`
                            : req?.type === "bill"   ? `🧾 Table ${reqTable} wants the bill`
                            : `📣 Table ${reqTable} request`;
                const color = req?.type === "waiter" ? "#b45309" : "#6d28d9";
                pushToast(label, color);
            }
            previousRequestCountRef.current = reqs.length;
            setServiceRequests(reqs);
        });

        return () => { unsubscribe(); unsubReq(); unsubRest(); unsubSecrets(); };
    }, [restaurantId]);

    const handleStatusChange = async (orderId, newStatus) => {
        setProcessingOrderId(orderId);
        try { await updateDoc(doc(db, "orders", orderId), { status: newStatus }); }
        catch (e) { console.error(e); }
        finally { setProcessingOrderId(null); }
    };

    const isAcceptingOrders = isStoreAcceptingOrders(restaurantData);
    const tableSecurityMode = getTableSecurityMode(restaurantData);

    const handleToggleStoreOpen = async () => {
        if (!restaurantId) return;
        try {
            await updateDoc(doc(db, "restaurants", restaurantId), {
                is_accepting_orders: !isAcceptingOrders,
            });
            pushToast(
                !isAcceptingOrders ? "Store opened for orders" : "Store closed — new guest orders paused",
                !isAcceptingOrders ? "#16a34a" : "#dc2626"
            );
        } catch (e) {
            console.error("Failed to toggle store open state:", e);
            alert("Failed to update store status.");
        }
    };

    const handleOpenTable = async (tableNum) => {
        if (!restaurantId) return;
        const key = String(tableNum);
        const newPin = generateSessionPin();
        const existing = restaurantData?.tables?.[key] || {};
        try {
            await Promise.all([
                setDoc(
                    doc(db, "restaurants", restaurantId, "private", "secrets"),
                    { pins: { [key]: newPin } },
                    { merge: true }
                ),
                setDoc(
                    doc(db, "restaurants", restaurantId),
                    {
                        tables: {
                            [key]: {
                                ...existing,
                                number: Number(tableNum),
                                token: existing.token || generateTableToken(),
                                is_open: true,
                            },
                        },
                    },
                    { merge: true }
                ),
            ]);
            pushToast(
                tableSecurityMode === "pin"
                    ? `Table ${key} opened · PIN: ${newPin}`
                    : `Table ${key} opened for ordering`,
                "#16a34a"
            );
        } catch (e) {
            console.error("Failed to open table:", e);
            alert("Failed to open table.");
        }
    };

    const handleLockTable = async (tableNum) => {
        if (!restaurantId) return;
        const key = String(tableNum);
        const nextPin = generateSessionPin();
        try {
            await Promise.all([
                setDoc(
                    doc(db, "restaurants", restaurantId, "private", "secrets"),
                    { pins: { [key]: nextPin } },
                    { merge: true }
                ),
                updateDoc(doc(db, "restaurants", restaurantId), {
                    [`tables.${key}.is_open`]: false,
                    [`tables.${key}.last_cleared_at`]: serverTimestamp(),
                }),
            ]);
            pushToast(`Table ${key} locked & PIN rotated`, "#475569");
        } catch (e) {
            console.error("Failed to lock table:", e);
        }
    };

    const handleResolveRequest = async (reqId, isCheckout = false, tableNum = null) => {
        try {
            await updateDoc(doc(db, "service_requests", reqId), { status: "resolved" });
            if (isCheckout && tableNum) {
                const tableOrders = orders.filter(o => getOrderTableId(o) === String(tableNum) && !o.is_archived);
                
                // 1. Archive orders
                await Promise.all(tableOrders.map(o => updateDoc(doc(db, "orders", o.id), {
                    is_archived: true,
                    ...(o.status === "cancelled" || o.status === "rejected" ? {} : { status: "completed" }),
                })));
                
                // 2. Lock table, stamp last_cleared_at, and rotate session PIN
                if (restaurantId) {
                    const nextPin = generateSessionPin();
                    await Promise.all([
                        setDoc(
                            doc(db, "restaurants", restaurantId, "private", "secrets"),
                            { pins: { [String(tableNum)]: nextPin } },
                            { merge: true }
                        ),
                        updateDoc(doc(db, "restaurants", restaurantId), {
                            [`tables.${tableNum}.last_cleared_at`]: serverTimestamp(),
                            [`tables.${tableNum}.is_open`]: false,
                        }),
                    ]);
                }
            }
        } catch (e) { console.error(e); }
    };

    const handleCheckoutTable = async (tableNum) => {
        if (!window.confirm(`Checkout Table ${tableNum}? This will complete & archive their orders, lock the table, and rotate its PIN.`)) return;
        const tableOrders = orders.filter(o => getOrderTableId(o) === String(tableNum) && !o.is_archived);
        try {
            // 1. Archive orders
            await Promise.all(tableOrders.map(o => updateDoc(doc(db, "orders", o.id), {
                is_archived: true,
                ...(o.status === "cancelled" || o.status === "rejected" ? {} : { status: "completed" }),
            })));
            
            // 2. Lock table, stamp last_cleared_at, and rotate session PIN
            if (restaurantId) {
                const nextPin = generateSessionPin();
                await Promise.all([
                    setDoc(
                        doc(db, "restaurants", restaurantId, "private", "secrets"),
                        { pins: { [String(tableNum)]: nextPin } },
                        { merge: true }
                    ),
                    updateDoc(doc(db, "restaurants", restaurantId), {
                        [`tables.${tableNum}.last_cleared_at`]: serverTimestamp(),
                        [`tables.${tableNum}.is_open`]: false,
                    }),
                ]);
            }
        } catch (e) { console.error(e); alert("Failed to checkout table."); }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full" style={{ background: "var(--bg)" }}>
                <div className="w-8 h-8 rounded-full animate-spin" style={{ borderTop: "1px solid var(--blue)" }} />
            </div>
        );
    }

    /* Derived data */
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    const now = Date.now();

    const activeOrders = orders.filter(o => {
        if (o.is_archived || o.status === "cancelled") return false;
        const orderTime = o.created_at?.toMillis() ?? now;
        if (now - orderTime > TWELVE_HOURS_MS) return false;
        return true;
    });
    const activeTables = [...new Set(activeOrders.map(o => getOrderTableId(o)).filter(Boolean))].sort((a,b) => +a - +b);
    const configuredCount = parseInt(restaurantData?.total_tables ?? restaurantData?.totalTables ?? 0, 10) || 0;
    const configuredTableNums = Array.from({ length: configuredCount }, (_, i) => String(i + 1));
    const allGridTables = [...new Set([...configuredTableNums, ...activeTables])].sort((a, b) => +a - +b);

    // If a table is selected in grid view, filter kanban down
    const displayOrders = selectedTable
        ? activeOrders.filter(o => getOrderTableId(o) === selectedTable)
        : activeOrders;

    const grouped = {
        pending:   displayOrders.filter(o => o.status === "pending"),
        preparing: displayOrders.filter(o => o.status === "preparing"),
        ready:     displayOrders.filter(o => o.status === "ready"),
    };

    const historyOrders = orders
        .filter(o => o.status === "completed" || o.status === "rejected")
        .slice(0, 50);

    /* Header title */
    const viewTitle = viewMode === "history" ? "Order History"
                    : viewMode === "grid"    ? "Table Grid"
                    : selectedTable ? `Live Orders — Table ${selectedTable}` : "Live Orders";

    return (
        <div className="h-full flex flex-col">
            {/* ── Admin Toast Stack ── */}
            <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none" style={{ maxWidth: 320 }}>
                {adminToasts.map(toast => (
                    <div
                        key={toast.id}
                        style={{
                            background: toast.color,
                            color: "#ffffff",
                            padding: "12px 18px",
                            borderRadius: 12,
                            fontWeight: 700,
                            fontSize: 14,
                            boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
                            animation: "slideInRight 0.3s ease",
                            fontFamily: "Inter, system-ui, sans-serif",
                        }}
                    >
                        {toast.message}
                    </div>
                ))}
                <style>{`@keyframes slideInRight { from { opacity:0; transform:translateX(24px);} to { opacity:1; transform:translateX(0); } }`}</style>
            </div>
            {/* ── Top Bar ── */}
            <div className="mb-6 flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-2xl font-bold text-gray-900">{viewTitle}</h1>

                <div className="flex items-center gap-2 flex-wrap">
                    {/* Table Grid toggle */}
                    <button
                        onClick={() => { setViewMode(v => v === "grid" ? "kanban" : "grid"); setSelectedTable(null); }}
                        className={`px-4 py-2 font-semibold text-sm rounded-xl transition-colors border flex items-center gap-2 shadow-sm
                            ${viewMode === "grid"
                                ? "bg-gray-900 text-white border-gray-900"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"}`}
                    >
                        <LayoutGrid className="w-4 h-4" />
                        Table Grid
                    </button>

                    {/* History toggle */}
                    <button
                        onClick={() => { setViewMode(v => v === "history" ? "kanban" : "history"); setSelectedTable(null); }}
                        className={`px-4 py-2 font-semibold text-sm rounded-xl transition-colors border flex items-center gap-2 shadow-sm
                            ${viewMode === "history"
                                ? "bg-gray-900 text-white border-gray-900"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"}`}
                    >
                        <Archive className="w-4 h-4" />
                        History
                    </button>

                    {/* Selected table filter – cancel pill */}
                    {selectedTable && viewMode !== "history" && (
                        <button
                            onClick={() => setSelectedTable(null)}
                            className="px-4 py-2 font-semibold text-sm rounded-xl border bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-2 shadow-sm hover:bg-blue-100"
                        >
                            <List className="w-4 h-4" /> All Tables
                        </button>
                    )}

                    {/* Store Open / Closed toggle */}
                    <button
                        onClick={handleToggleStoreOpen}
                        className={`px-3.5 py-2 font-bold text-sm rounded-xl transition-colors border flex items-center gap-2 shadow-sm
                            ${isAcceptingOrders
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"}`}
                        title={isAcceptingOrders ? "Store is accepting orders — click to close" : "Store is closed — click to open"}
                    >
                        <Store className="w-4 h-4" />
                        <span>{isAcceptingOrders ? "Store Open" : "Store Closed"}</span>
                    </button>

                    {/* Sound On / Muted toggle */}
                    <button
                        onClick={() => setSoundEnabled(s => !s)}
                        className={`px-3.5 py-2 font-semibold text-sm rounded-xl transition-colors border flex items-center gap-2 shadow-sm
                            ${soundEnabled
                                ? "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                                : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"}`}
                        title={soundEnabled ? "Mute order alerts" : "Unmute order alerts"}
                    >
                        {soundEnabled ? <Volume2 className="w-4 h-4 text-blue-600" /> : <VolumeX className="w-4 h-4 text-amber-600" />}
                        <span className="hidden sm:inline">{soundEnabled ? "Sound On" : "Muted"}</span>
                    </button>

                    {/* Live indicator */}
                    <div className="hidden md:flex items-center gap-2 text-sm font-medium text-gray-500 bg-white px-4 py-2 rounded-xl shadow-sm border border-gray-100">
                        <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500" />
                        </span>
                        Live Sync
                    </div>
                </div>
            </div>

            {/* ── Table Grid view ── */}
            {viewMode === "grid" && (
                <div className="mb-6 bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">
                        Click an occupied table to filter orders below
                    </p>
                    <TableGrid
                        activeOrders={activeOrders}
                        allTableNums={allGridTables}
                        tablesMap={restaurantData?.tables || {}}
                        tablePins={tablePins}
                        securityMode={tableSecurityMode}
                        onSelectTable={t => { setSelectedTable(t); setViewMode("kanban"); }}
                        selectedTable={selectedTable}
                        onCheckout={handleCheckoutTable}
                        onOpenTable={handleOpenTable}
                        onLockTable={handleLockTable}
                    />
                </div>
            )}

            {/* ── Table Check-In & PIN Strip (Kanban mode when locking enabled) ── */}
            {viewMode === "kanban" && tableSecurityMode !== "open" && allGridTables.length > 0 && (
                <div className="mb-4 bg-white p-3.5 rounded-xl shadow-sm border border-gray-100 flex items-center gap-2.5 overflow-x-auto scrollbar-hide">
                    <span className="font-bold text-gray-500 text-xs uppercase tracking-widest whitespace-nowrap flex items-center gap-1.5 pr-1">
                        <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                        Table Check-In:
                    </span>
                    {allGridTables.map(num => {
                        const isOpen = restaurantData?.tables?.[num]?.is_open === true;
                        const pin = tablePins?.[num];
                        const hasActiveOrder = activeTables.includes(num);
                        return (
                            <div
                                key={num}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap ${
                                    isOpen
                                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                        : "bg-gray-50 border-gray-200 text-gray-600"
                                }`}
                            >
                                <span>T{num}</span>
                                {isOpen ? (
                                    <>
                                        {tableSecurityMode === "pin" && pin && (
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white tracking-wider">
                                                PIN {pin}
                                            </span>
                                        )}
                                        {!hasActiveOrder && (
                                            <button
                                                onClick={() => handleLockTable(num)}
                                                className="text-gray-500 hover:text-red-600 transition-colors"
                                                title={`Lock Table ${num}`}
                                            >
                                                <Lock className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <button
                                        onClick={() => handleOpenTable(num)}
                                        className="px-2 py-0.5 rounded bg-gray-900 hover:bg-black text-white text-[11px] font-bold flex items-center gap-1"
                                    >
                                        <Unlock className="w-3 h-3" /> Open
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ── Active Tables banner (Kanban mode) ── */}
            {viewMode !== "history" && viewMode !== "grid" && activeTables.length > 0 && (
                <div className="mb-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center gap-3 overflow-x-auto scrollbar-hide flex-wrap">
                    <span className="font-bold text-gray-400 text-xs uppercase tracking-widest whitespace-nowrap">Active Tables:</span>
                    {activeTables.map(num => (
                        <div key={num} className="bg-gray-50 border border-gray-200 px-4 py-2 rounded-lg flex items-center gap-3 whitespace-nowrap">
                            <span className="font-bold text-gray-900">Table {num}</span>
                            <button
                                onClick={() => handleCheckoutTable(num)}
                                className="text-xs bg-red-50 text-red-600 hover:bg-red-100 px-3 py-1.5 rounded-md font-semibold transition-colors"
                            >Checkout</button>
                        </div>
                    ))}
                </div>
            )}

            {/* ── Service Requests banner ── */}
            {serviceRequests.length > 0 && viewMode !== "history" && (
                <div className="mb-6 flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                    {serviceRequests.map(req => (
                        <div key={req.id}
                            className={`${req.type === "checkout" ? "bg-purple-50 border-purple-200" : "bg-red-50 border-red-200"}
                                rounded-xl p-4 flex items-center justify-between min-w-[300px] shadow-sm border`}
                        >
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${req.type === "checkout" ? "bg-purple-100 text-purple-600" : "bg-red-100 text-red-600"}`}>
                                    {req.type === "bill" ? <Receipt className="w-5 h-5" />
                                        : req.type === "checkout" ? <CheckCircle2 className="w-5 h-5" />
                                        : <Bell className="w-5 h-5" />}
                                </div>
                                <div>
                                    <h4 className={`font-bold ${req.type === "checkout" ? "text-purple-900" : "text-red-900"}`}>
                                        {req.type === "checkout" ? "Checkout Ready" : req.type === "bill" ? "Bill Requested" : "Waiter Called"}
                                    </h4>
                                    <p className={`text-sm font-medium ${req.type === "checkout" ? "text-purple-700" : "text-red-700"}`}>
                                        Table {getOrderTableId(req)}
                                    </p>
                                    {req.type === "checkout" && req.total_amount && (
                                        <p className="text-xs font-bold text-purple-800 mt-1">₹{req.total_amount.toFixed(2)}</p>
                                    )}
                                </div>
                            </div>
                            <button
                                onClick={() => handleResolveRequest(req.id, req.type === "checkout", getOrderTableId(req))}
                                className={`bg-white shadow-sm transition-colors border ${req.type === "checkout" ? "text-purple-700 border-purple-100 font-bold px-3 py-1.5 rounded-lg text-xs" : "text-red-700 border-red-100 p-2 rounded-full"} hover:opacity-80`}
                            >
                                {req.type === "checkout" ? "Confirm & Clear" : <Check className="w-5 h-5" />}
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* ── History view ── */}
            {viewMode === "history" ? (
                <div className="flex-1 overflow-y-auto kanban-scroll pr-2 space-y-3">
                    {historyOrders.map(order => (
                        <div key={order.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                            <div className="flex justify-between items-start">
                                <div>
                                    <span className={`inline-block text-white text-xs font-bold px-2 py-1 rounded mb-2 ${order.status === "completed" ? "bg-green-600" : "bg-red-600"}`}>
                                        {order.status.toUpperCase()} • #{order.token_number}
                                    </span>
                                    <h4 className="font-bold text-gray-900">{order.customer_name}</h4>
                                    <p className="text-sm text-gray-500 font-medium">Table {getOrderTableId(order)}</p>
                                    <div className="text-sm text-gray-600 mt-2">
                                        {order.items?.map((item, idx) => (
                                            <span key={idx} className="mr-3 inline-block">
                                                <span className="font-bold text-gray-800">{item.quantity}x</span> {item.name}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="text-right flex flex-col items-end gap-2">
                                    <p className="font-bold text-gray-900">₹{order.total_amount?.toFixed(2)}</p>
                                    <p className="text-xs text-gray-400 flex items-center gap-1">
                                        <Clock className="w-3 h-3" />
                                        {order.created_at ? new Date(order.created_at.toDate()).toLocaleString() : "Just now"}
                                    </p>
                                    {/* Print Receipt — history */}
                                    <button
                                        onClick={() => printReceipt(order, restaurantName)}
                                        className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-600 font-semibold flex items-center gap-1.5 transition-colors"
                                    >
                                        <Printer className="w-3.5 h-3.5" /> Print
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                    {historyOrders.length === 0 && (
                        <div className="h-40 flex items-center justify-center border-2 border-dashed border-gray-200 rounded-xl text-gray-400 font-medium">
                            No history found
                        </div>
                    )}
                </div>

            ) : (
                /* ── Kanban view ── */
                <div className="flex-1 overflow-x-auto pb-4 kanban-scroll snap-x snap-mandatory">
                    <div className="flex gap-4 md:gap-6 h-full min-w-max px-2 md:px-0">
                        {COLUMNS.map(column => {
                            const Icon      = column.icon;
                            const colOrders = grouped[column.id] || [];

                            return (
                                <div key={column.id} className="w-[85vw] sm:w-[320px] md:w-80 flex flex-col bg-gray-100/50 rounded-2xl p-4 border border-gray-200/50 snap-center">
                                    {/* Column header */}
                                    <div className={`flex items-center justify-between pb-3 mb-4 border-b-2 border-dashed ${column.border}`}>
                                        <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                            <Icon className={`w-5 h-5 ${column.iconClass}`} />
                                            {column.title}
                                        </h3>
                                        <span className="bg-white text-gray-600 font-bold px-2 py-1 rounded shadow-sm text-sm">
                                            {colOrders.length}
                                        </span>
                                    </div>

                                    {/* Order cards */}
                                    <div className="flex-1 overflow-y-auto space-y-3 kanban-scroll pr-2">
                                        {colOrders.map(order => (
                                            <div key={order.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all">
                                                {/* Card header */}
                                                <div className="flex justify-between items-start mb-3">
                                                    <div>
                                                        <span className="inline-block bg-gray-900 text-white text-xs font-bold px-2 py-1 rounded mb-2">
                                                            #{order.token_number}
                                                        </span>
                                                        <h4 className="font-bold text-gray-900">{order.customer_name}</h4>
                                                        <p className="text-sm text-gray-500 font-medium">Table {getOrderTableId(order)}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="text-xs text-gray-400 flex items-center gap-1 justify-end">
                                                            <Clock className="w-3 h-3" />
                                                            {order.created_at
                                                                ? new Date(order.created_at.toDate()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                                                                : "Just now"}
                                                        </span>
                                                        <p className="font-bold text-blue-600 mt-1">₹{order.total_amount?.toFixed(2)}</p>
                                                    </div>
                                                </div>

                                                {/* Items */}
                                                <div className="border-t border-gray-50 pt-3 mb-4 space-y-1">
                                                    {order.items?.map((item, idx) => (
                                                        <div key={idx} className="flex justify-between text-sm">
                                                            <span className="text-gray-600">
                                                                <span className="font-medium text-gray-900">{item.quantity}x</span>{" "}
                                                                {item.name}
                                                            </span>
                                                        </div>
                                                    ))}
                                                    {order.customer_notes && (
                                                        <div className="mt-2 p-2 bg-yellow-50 text-yellow-800 text-xs rounded border border-yellow-200 italic">
                                                            Note: {order.customer_notes}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Action buttons */}
                                                <div className="flex flex-wrap gap-2 w-full mt-auto">
                                                    {column.id === "pending" && (
                                                        <>
                                                            <button
                                                                disabled={processingOrderId === order.id}
                                                                onClick={() => handleStatusChange(order.id, "preparing")}
                                                                className="flex-1 min-w-[120px] py-2.5 font-bold text-xs rounded-lg transition-colors border bg-blue-600 text-white hover:bg-blue-700 border-blue-700 disabled:opacity-50 shadow-sm"
                                                            >
                                                                {processingOrderId === order.id ? "…" : "Accept"}
                                                            </button>
                                                            <button
                                                                disabled={processingOrderId === order.id}
                                                                onClick={() => handleStatusChange(order.id, "rejected")}
                                                                className="flex-1 min-w-[70px] py-2.5 font-bold text-xs rounded-lg transition-colors border bg-red-50 hover:bg-red-100 text-red-700 border-red-200 disabled:opacity-50"
                                                            >
                                                                Reject
                                                            </button>
                                                        </>
                                                    )}

                                                    {column.id === "preparing" && (
                                                        <button
                                                            disabled={processingOrderId === order.id}
                                                            onClick={() => handleStatusChange(order.id, "ready")}
                                                            className="w-full py-2.5 font-bold text-xs rounded-lg transition-colors border bg-green-600 text-white hover:bg-green-700 border-green-700 disabled:opacity-50 shadow-sm"
                                                        >
                                                            {processingOrderId === order.id ? "…" : "Mark Ready"}
                                                        </button>
                                                    )}

                                                    {column.id === "ready" && (
                                                        <>
                                                            <button
                                                                disabled={processingOrderId === order.id}
                                                                onClick={() => handleStatusChange(order.id, "completed")}
                                                                className="flex-1 min-w-[120px] py-2.5 font-bold text-xs rounded-lg transition-colors border bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200 disabled:opacity-50 shadow-sm"
                                                            >
                                                                {processingOrderId === order.id ? "…" : "Complete"}
                                                            </button>
                                                            {/* ── Print Receipt button ── */}
                                                            <button
                                                                onClick={() => printReceipt(order, restaurantName)}
                                                                className="py-2 px-3 font-semibold text-xs rounded-lg transition-colors border bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200 flex items-center gap-1.5"
                                                                title="Print Receipt"
                                                            >
                                                                <Printer className="w-3.5 h-3.5" /> Print
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {colOrders.length === 0 && (
                                            <div className="h-24 flex items-center justify-center border-2 border-dashed border-gray-200 rounded-xl text-gray-400 text-sm font-medium">
                                                No orders
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
