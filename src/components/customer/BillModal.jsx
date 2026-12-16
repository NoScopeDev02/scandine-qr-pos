import { useState, useEffect } from "react";
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { getRestaurantTaxRates } from "../../utils/restaurantHelpers";
import { X, Receipt, Percent, Users, Smartphone } from "lucide-react";

export default function BillModal({
    isOpen,
    onClose,
    restaurantId,
    restaurantSlug,
    tableNumber,
    tableToken,
    tablePin = "",
    tableSecurityMode = "pin",
    onTablePinChange,
    tableLastClearedAt = 0,
    onConfirmRequest,
    onProceedToPay,
}) {
    const [billOrders, setBillOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isRequesting, setIsRequesting] = useState(false);
    const [taxRates, setTaxRates] = useState({ gst_percent: 0, service_charge_percent: 0 });
    const [splitGuests, setSplitGuests] = useState(1);

    useEffect(() => {
        if (!isOpen || !restaurantId) return;

        const fetchData = async () => {
            setLoading(true);
            try {
                // ── Fetch tax rates from restaurant doc ──
                const restSnap = await getDoc(doc(db, "restaurants", restaurantId));
                if (restSnap.exists()) {
                    setTaxRates(getRestaurantTaxRates(restSnap.data()));
                }

                // ── Use restaurantId for reliable query ──
                const q = query(
                    collection(db, "orders"),
                    where("restaurantId", "==", restaurantId),
                    where("tableId", "==", String(tableNumber)),
                    where("is_archived", "==", false)
                );
                const snapshot = await getDocs(q);
                const orders = snapshot.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(o => {
                        if (o.status === "cancelled" || o.status === "rejected") return false;
                        const orderTime = o.created_at?.toMillis?.() || 0;
                        if (orderTime > 0 && tableLastClearedAt > 0 && orderTime <= tableLastClearedAt) {
                            return false;
                        }
                        return true;
                    });

                setBillOrders(orders);
            } catch (error) {
                console.error("❌ Error fetching bill data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [isOpen, restaurantId, tableNumber, tableLastClearedAt]);

    const handleConfirm = async () => {
        let pinToSend = tablePin;
        if (tableSecurityMode === "pin" && String(pinToSend).trim().length !== 4) {
            const entered = window.prompt(`Enter the 4-digit Table PIN for Table ${tableNumber} (from your waiter):`);
            if (!entered) return;
            const cleaned = entered.replace(/\D/g, "").slice(0, 4);
            if (cleaned.length !== 4) {
                alert("Please enter a valid 4-digit Table PIN.");
                return;
            }
            onTablePinChange?.(cleaned);
            pinToSend = cleaned;
        }
        setIsRequesting(true);
        try {
            await addDoc(collection(db, "service_requests"), {
                restaurantId: restaurantId,
                tableId: String(tableNumber),
                table_token: tableToken || null,
                table_pin: tableSecurityMode === "pin" ? String(pinToSend).trim() : null,
                type: "bill",
                status: "pending",
                created_at: serverTimestamp()
            });
            onConfirmRequest();
            onClose();
        } catch (error) {
            console.error("❌ Error requesting bill:", error?.code, error?.message, error);
            if (error?.code === "permission-denied") {
                alert("Incorrect Table PIN, or this table is locked/closed. Please verify your 4-digit PIN with your waiter.");
            } else {
                alert("Failed to request bill.");
            }
        } finally {
            setIsRequesting(false);
        }
    };

    if (!isOpen) return null;

    // ── Aggregate all items and calculate tax-inclusive totals ──
    const allItems = [];
    let subtotal = 0;

    billOrders.forEach(order => {
        subtotal += order.subtotal || order.total_amount || 0;
        order.items?.forEach(item => {
            // Check if an item with same name already exists (from cumulative billing)
            const existing = allItems.find(i => i.name === item.name && i.unit_price === item.unit_price);
            if (existing) {
                existing.quantity += item.quantity;
            } else {
                allItems.push({ ...item });
            }
        });
    });

    // Use stored tax rates from orders if available, else fall back to restaurant doc rates
    const effectiveGst = billOrders[0]?.gst_percent !== undefined
        ? billOrders[0].gst_percent
        : taxRates.gst_percent;
    const effectiveService = billOrders[0]?.service_charge_percent !== undefined
        ? billOrders[0].service_charge_percent
        : taxRates.service_charge_percent;

    const serviceAmount = subtotal * (effectiveService / 100);
    const taxBase = subtotal + serviceAmount;
    const gstAmount = taxBase * (effectiveGst / 100);
    const grandTotal = taxBase + gstAmount;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl flex flex-col animate-slide-up">

                {/* Header */}
                <div className="bg-gray-900 px-6 py-5 text-center relative border-b-4 border-gray-800">
                    <button onClick={onClose} className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors text-white">
                        <X className="w-4 h-4" />
                    </button>
                    <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3 text-white">
                        <Receipt className="w-6 h-6" />
                    </div>
                    <h2 className="text-xl font-bold text-white uppercase tracking-widest">
                        {restaurantSlug?.replace(/-/g, ' ')}
                    </h2>
                    <p className="text-gray-400 text-sm font-medium mt-1 tracking-widest">TABLE {tableNumber}</p>
                </div>

                {/* Receipt Body */}
                <div className="flex-1 overflow-y-auto p-6 bg-[#fdfbf7] min-h-[50vh] relative">
                    <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-b from-gray-900 to-transparent opacity-5" />

                    <h3 className="text-center font-bold text-gray-400 tracking-widest text-xs mb-6 pb-4 border-b-2 border-dashed border-gray-200">
                        OFFICIAL RECEIPT
                    </h3>

                    {loading ? (
                        <div className="flex justify-center items-center py-10">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
                        </div>
                    ) : allItems.length === 0 ? (
                        <div className="text-center py-10 text-gray-400">
                            <p>No active orders found.</p>
                        </div>
                    ) : (
                        <div className="space-y-4 font-mono text-sm text-gray-700">
                            {allItems.map((item, idx) => (
                                <div key={idx} className="flex justify-between items-start">
                                    <div className="flex gap-3">
                                        <span className="font-bold">{item.quantity}</span>
                                        <span className="truncate max-w-[180px]">{item.name}</span>
                                    </div>
                                    <div className="font-bold text-gray-900 text-right min-w-[60px]">
                                        ₹{(item.quantity * item.unit_price).toFixed(2)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Tax Breakdown */}
                    {!loading && allItems.length > 0 && (
                        <div className="mt-6 border-t-2 border-dashed border-gray-300 pt-4 font-mono space-y-2">
                            <div className="flex justify-between text-sm text-gray-500">
                                <span>Subtotal</span>
                                <span>₹{subtotal.toFixed(2)}</span>
                            </div>
                            {effectiveGst > 0 && (
                                <div className="flex justify-between text-sm text-gray-500 items-center">
                                    <span className="flex items-center gap-1">
                                        <Percent className="w-3 h-3" /> GST ({effectiveGst}%)
                                    </span>
                                    <span>₹{gstAmount.toFixed(2)}</span>
                                </div>
                            )}
                            {effectiveService > 0 && (
                                <div className="flex justify-between text-sm text-gray-500 items-center">
                                    <span className="flex items-center gap-1">
                                        <Percent className="w-3 h-3" /> Service ({effectiveService}%)
                                    </span>
                                    <span>₹{serviceAmount.toFixed(2)}</span>
                                </div>
                            )}
                            <div className="flex justify-between items-center text-lg pt-2 border-t border-gray-200">
                                <span className="font-bold text-gray-700">TOTAL</span>
                                <span className="font-black text-2xl text-gray-900">₹{grandTotal.toFixed(2)}</span>
                            </div>

                            {/* Equal Per-Person Split */}
                            <div className="mt-4 pt-3 border-t border-dashed border-gray-300 flex items-center justify-between gap-2 font-sans">
                                <label className="text-xs font-bold text-gray-600 flex items-center gap-1.5">
                                    <Users className="w-3.5 h-3.5 text-blue-600" />
                                    Split Equally:
                                </label>
                                <div className="flex items-center gap-2">
                                    <select
                                        value={splitGuests}
                                        onChange={(e) => setSplitGuests(Number(e.target.value))}
                                        className="bg-white border border-gray-300 rounded-lg px-2 py-1 text-xs font-bold text-gray-900"
                                    >
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                            <option key={n} value={n}>
                                                {n} {n === 1 ? "Guest" : "Guests"}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="text-xs font-black text-blue-700 whitespace-nowrap">
                                        ₹{(grandTotal / splitGuests).toFixed(2)} per person
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Action */}
                <div className="p-4 bg-white border-t border-gray-100 space-y-2">
                    {onProceedToPay && (
                        <button
                            onClick={() => {
                                onClose();
                                onProceedToPay(grandTotal);
                            }}
                            disabled={loading || grandTotal === 0}
                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold uppercase tracking-wider transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 text-sm"
                        >
                            <Smartphone className="w-4 h-4" />
                            Pay Now via UPI / Split
                        </button>
                    )}
                    <button
                        onClick={handleConfirm}
                        disabled={loading || isRequesting || grandTotal === 0}
                        className="w-full bg-gray-900 hover:bg-black text-white py-3.5 rounded-xl font-bold uppercase tracking-wider transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-gray-900/20 text-sm"
                    >
                        {isRequesting ? "Sending Request..." : "Request Bill Now"}
                    </button>
                    <button
                        onClick={onClose}
                        className="w-full text-gray-500 hover:text-gray-900 py-2.5 rounded-xl font-bold uppercase tracking-wider text-xs transition-colors"
                    >
                        Back to Menu
                    </button>
                </div>
            </div>
        </div>
    );
}
