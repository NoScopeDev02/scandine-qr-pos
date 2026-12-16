import React, { useState, useEffect } from "react";
import { useCart } from "../../contexts/CartContext";
import { X, Minus, Plus, ShoppingBag, CheckCircle2, Percent, Lock, KeyRound } from "lucide-react";
import {
    collection, addDoc, serverTimestamp, doc, getDoc
} from "firebase/firestore";
import { db } from "../../firebase";
import { getRestaurantTaxRates } from "../../utils/restaurantHelpers";

// ─── Full-screen write guard spinner ────────────────────────────────────────
function OrderSpinner() {
    return (
        <div style={{
            position: "fixed", inset: 0, zIndex: 9999,
            background: "rgba(0,0,0,0.65)", backdropFilter: "blur(4px)",
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: "16px",
        }}>
            <div style={{
                width: 52, height: 52,
                border: "3px solid rgba(255,255,255,0.15)", borderTopColor: "#fff",
                borderRadius: "50%", animation: "spin 0.7s linear infinite",
            }} />
            <p style={{ color: "#fff", fontWeight: 700, fontSize: 15, fontFamily: "Inter, system-ui, sans-serif" }}>
                Placing your order…
            </p>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, fontFamily: "Inter, system-ui, sans-serif" }}>
                Please don't close this page
            </p>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );
}

// ─── In-modal toast ──────────────────────────────────────────────────────────
function SuccessToast({ message, onDone }) {
    useEffect(() => {
        const t = setTimeout(onDone, 2800);
        return () => clearTimeout(t);
    }, [onDone]);

    return (
        <div style={{
            position: "fixed", top: 20, left: "50%", transform: "translateX(-50%)",
            zIndex: 10000, background: "#18181b", color: "#fff",
            padding: "14px 22px", borderRadius: 99,
            display: "flex", alignItems: "center", gap: 10,
            boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
            fontSize: 14, fontWeight: 600, fontFamily: "Inter, system-ui, sans-serif",
            whiteSpace: "nowrap", animation: "slideDown 0.3s ease",
        }}>
            <CheckCircle2 size={16} color="#4ade80" />
            {message}
            <style>{`@keyframes slideDown { from { opacity:0; transform:translate(-50%,-12px); } to { opacity:1; transform:translate(-50%,0); } }`}</style>
        </div>
    );
}

// ─── Main CartModal ──────────────────────────────────────────────────────────
export default function CartModal({
    isOpen,
    onClose,
    restaurantId,
    restaurantSlug,
    tableNumber,
    tableToken,
    isStoreOpen = true,
    isTableOpen = true,
    tableSecurityMode = "pin",
    tablePin = "",
    onTablePinChange,
}) {
    const { cart, updateQuantity, cartTotal, clearCart } = useCart();
    const [customerName, setCustomerName] = useState("");
    const [specialNotes, setSpecialNotes] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successToken, setSuccessToken] = useState(null);
    const [pinError, setPinError] = useState("");
    const [taxRates, setTaxRates] = useState({ gst_percent: 0, service_charge_percent: 0 });

    // Fetch tax rates when restaurantId is available
    useEffect(() => {
        if (!restaurantId) return;
        const fetchTaxRates = async () => {
            try {
                const snap = await getDoc(doc(db, "restaurants", restaurantId));
                if (snap.exists()) {
                    setTaxRates(getRestaurantTaxRates(snap.data()));
                }
            } catch (e) {
                console.error("Failed to fetch tax rates:", e);
            }
        };
        fetchTaxRates();
    }, [restaurantId]);

    useEffect(() => {
        const handler = () => { setCustomerName(""); setSpecialNotes(""); };
        window.addEventListener("sessionCleared", handler);
        return () => window.removeEventListener("sessionCleared", handler);
    }, []);

    if (!isOpen) return null;

    // ── Tax calculations ──
    const subtotal = cartTotal;
    const serviceAmount = subtotal * (taxRates.service_charge_percent / 100);
    const taxBase = subtotal + serviceAmount;
    const gstAmount = taxBase * (taxRates.gst_percent / 100);
    const grandTotal = taxBase + gstAmount;

    const newItems = cart.map(item => ({
        menu_item_id: item.id,
        name: item.name,
        quantity: Number(item.quantity) || 1,
        unit_price: Number(item.price) || 0,
    }));

    const handleSubmitOrder = async (e) => {
        e.preventDefault();
        if (cart.length === 0 || !customerName.trim() || isSubmitting) return;
        if (!restaurantId || !tableNumber) {
            alert("Still loading restaurant and table details. Please wait a moment and try again.");
            return;
        }
        if (!isStoreOpen) {
            alert("This restaurant is currently closed and not accepting orders.");
            return;
        }
        if (!isTableOpen) {
            alert(`Table ${tableNumber} is currently locked. Please ask your waiter to open your table.`);
            return;
        }
        if (tableSecurityMode === "pin" && String(tablePin).trim().length !== 4) {
            setPinError("Enter the 4-digit Table PIN from your waiter.");
            return;
        }

        setPinError("");
        setIsSubmitting(true);
        try {
            // Always create a new append-only order document so guest clients
            // never mutate existing orders and each batch gets a clean kitchen ticket.
            const tokenNumber = Math.floor(1000 + Math.random() * 9000);

            const orderRef = await addDoc(collection(db, "orders"), {
                restaurantId: restaurantId,
                restaurant_slug: restaurantSlug,
                tableId: String(tableNumber),
                table_token: tableToken || null,
                table_pin: tableSecurityMode === "pin" ? String(tablePin).trim() : null,
                customer_name: customerName.trim(),
                is_archived: false,
                items: newItems,
                subtotal: parseFloat(subtotal.toFixed(2)),
                gst_percent: taxRates.gst_percent,
                service_charge_percent: taxRates.service_charge_percent,
                total_amount: parseFloat(grandTotal.toFixed(2)),
                status: "pending",
                customer_notes: specialNotes.trim(),
                token_number: tokenNumber,
                created_at: serverTimestamp(),
            });

            const storageKey = `customerOrders_${restaurantSlug}_${tableNumber}`;
            const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
            existing.push(orderRef.id);
            localStorage.setItem(storageKey, JSON.stringify(existing));

            clearCart();
            setSpecialNotes("");
            setSuccessToken(tokenNumber);
            window.dispatchEvent(new Event("orderPlaced"));
        } catch (error) {
            console.error("❌ Error placing order:", error?.code, error?.message, error);
            if (error?.code === "permission-denied") {
                setPinError("Order blocked: Incorrect Table PIN, table is locked, or store is closed. Check the 4-digit PIN with your waiter.");
            } else {
                alert(error?.message || "Failed to place order. Please try again.");
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            {isSubmitting && <OrderSpinner />}

            {successToken && (
                <SuccessToast
                    message={`Order placed! Token #${successToken}`}
                    onDone={() => { setSuccessToken(null); onClose(); }}
                />
            )}

            <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm transition-opacity">
                <div className="w-full max-w-md bg-white/90 backdrop-blur-2xl h-full shadow-2xl flex flex-col animate-slide-in-right rounded-l-3xl overflow-hidden border-l border-white/50">
                    {/* Header */}
                    <div className="p-5 border-b border-gray-200/50 flex justify-between items-center bg-white/50">
                        <h2 className="text-xl font-bold flex items-center gap-2" style={{ color: "#000000" }}>
                            <ShoppingBag className="w-5 h-5" /> Your Cart
                        </h2>
                        <button onClick={onClose} disabled={isSubmitting} className="p-2 hover:bg-gray-200 rounded-full transition-colors disabled:opacity-40">
                            <X className="w-5 h-5 text-gray-500" />
                        </button>
                    </div>

                    {/* Cart items */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                        {cart.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center" style={{ color: "#9ca3af" }}>
                                <ShoppingBag className="w-16 h-16 mb-4 opacity-20" />
                                <p>Your cart is empty.</p>
                            </div>
                        ) : (
                            cart.map(item => (
                                <div
                                    key={item.id}
                                    className="flex justify-between items-center p-3 rounded-xl"
                                    style={{ background: "#ffffff", border: "1px solid #e5e7eb", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
                                >
                                    <div className="flex-1">
                                        <h4 className="font-semibold" style={{ color: "#111111" }}>{item.name}</h4>
                                        <p className="font-semibold mb-2" style={{ color: "#3b82f6" }}>₹{(item.price * item.quantity).toFixed(2)}</p>
                                        <div className="flex items-center gap-3 w-fit rounded-lg p-1" style={{ background: "#f3f4f6" }}>
                                            <button
                                                onClick={() => updateQuantity(item.id, -1)}
                                                className="w-7 h-7 flex items-center justify-center rounded transition-colors"
                                                style={{ background: "#ffffff", border: "1px solid #e5e7eb" }}
                                            >
                                                <Minus className="w-4 h-4" style={{ color: "#111111" }} />
                                            </button>
                                            <span className="w-4 text-center text-sm" style={{ fontWeight: 700, color: "#111111" }}>{item.quantity}</span>
                                            <button
                                                onClick={() => updateQuantity(item.id, 1)}
                                                className="w-7 h-7 flex items-center justify-center rounded transition-colors"
                                                style={{ background: "#ffffff", border: "1px solid #e5e7eb" }}
                                            >
                                                <Plus className="w-4 h-4" style={{ color: "#111111" }} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Checkout form */}
                    {cart.length > 0 && (
                        <div className="p-4" style={{ borderTop: "1px solid #e5e7eb", background: "#ffffff" }}>
                            {/* Price breakdown */}
                            <div className="mb-4 space-y-1 text-sm">
                                <div className="flex justify-between" style={{ color: "#374151" }}>
                                    <span>Subtotal</span>
                                    <span className="font-semibold">₹{subtotal.toFixed(2)}</span>
                                </div>
                                {taxRates.gst_percent > 0 && (
                                    <div className="flex justify-between" style={{ color: "#374151" }}>
                                        <span className="flex items-center gap-1">
                                            <Percent className="w-3 h-3" /> GST ({taxRates.gst_percent}%)
                                        </span>
                                        <span>₹{gstAmount.toFixed(2)}</span>
                                    </div>
                                )}
                                {taxRates.service_charge_percent > 0 && (
                                    <div className="flex justify-between" style={{ color: "#374151" }}>
                                        <span className="flex items-center gap-1">
                                            <Percent className="w-3 h-3" /> Service ({taxRates.service_charge_percent}%)
                                        </span>
                                        <span>₹{serviceAmount.toFixed(2)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between items-center pt-2 border-t border-gray-200 mt-2">
                                    <span className="font-semibold" style={{ color: "#000000" }}>Total</span>
                                    <span className="text-2xl" style={{ fontWeight: 700, color: "#000000" }}>₹{grandTotal.toFixed(2)}</span>
                                </div>
                            </div>

                            <form onSubmit={handleSubmitOrder} className="space-y-4">
                                {(!isStoreOpen || !isTableOpen) && (
                                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
                                        <Lock className="w-4 h-4 flex-shrink-0 text-amber-600" />
                                        {!isStoreOpen
                                            ? "Store is currently closed and not accepting orders."
                                            : `Table ${tableNumber} is locked. Ask your waiter to open your table.`}
                                    </div>
                                )}

                                {tableSecurityMode === "pin" && isStoreOpen && isTableOpen && (
                                    <div>
                                        <label className="block text-sm font-semibold mb-1 flex items-center gap-1.5" style={{ color: "#000000" }}>
                                            <KeyRound className="w-4 h-4 text-indigo-600" />
                                            Table PIN (from your waiter) *
                                        </label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={4}
                                            required
                                            value={tablePin}
                                            onChange={(e) => {
                                                setPinError("");
                                                onTablePinChange?.(e.target.value);
                                            }}
                                            disabled={isSubmitting}
                                            placeholder="Enter 4-digit Table PIN"
                                            style={{
                                                width: "100%", padding: "12px 16px", borderRadius: "12px",
                                                border: pinError ? "1px solid #ef4444" : "1px solid #D1D5DB", background: "#ffffff",
                                                color: "#111111", fontSize: "15px", fontWeight: 700, letterSpacing: "0.2em", outline: "none",
                                                fontFamily: "Inter, system-ui, sans-serif",
                                            }}
                                        />
                                        {pinError && (
                                            <p className="text-xs font-semibold text-red-600 mt-1">{pinError}</p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <label className="block text-sm font-semibold mb-1" style={{ color: "#000000" }}>
                                        Your Name *
                                    </label>
                                    <input
                                        type="text" required
                                        value={customerName}
                                        onChange={e => setCustomerName(e.target.value)}
                                        disabled={isSubmitting}
                                        placeholder="Enter your name for the order"
                                        style={{
                                            width: "100%", padding: "12px 16px", borderRadius: "12px",
                                            border: "1px solid #D1D5DB", background: "#ffffff",
                                            color: "#111111", fontSize: "14px", outline: "none",
                                            fontFamily: "Inter, system-ui, sans-serif",
                                        }}
                                        onFocus={e => e.target.style.borderColor = "#3b82f6"}
                                        onBlur={e => e.target.style.borderColor = "#D1D5DB"}
                                    />
                                    <style>{`input::placeholder, textarea::placeholder { color: #6B7280 !important; }`}</style>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold mb-1" style={{ color: "#000000" }}>
                                        Chef Notes (Optional)
                                    </label>
                                    <textarea
                                        value={specialNotes}
                                        onChange={e => setSpecialNotes(e.target.value)}
                                        disabled={isSubmitting}
                                        placeholder="Any allergies, spices, or special requests?"
                                        rows="2"
                                        style={{
                                            width: "100%", padding: "12px 16px", borderRadius: "12px",
                                            border: "1px solid #D1D5DB", background: "#ffffff",
                                            color: "#111111", fontSize: "14px", outline: "none",
                                            resize: "none", fontFamily: "Inter, system-ui, sans-serif",
                                        }}
                                        onFocus={e => e.target.style.borderColor = "#3b82f6"}
                                        onBlur={e => e.target.style.borderColor = "#D1D5DB"}
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={
                                        isSubmitting ||
                                        !customerName.trim() ||
                                        !restaurantId ||
                                        !tableNumber ||
                                        !isStoreOpen ||
                                        !isTableOpen ||
                                        (tableSecurityMode === "pin" && String(tablePin).trim().length !== 4)
                                    }
                                    className="w-full font-bold py-4 px-4 rounded-xl transition-all flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                    style={{ background: "#2563eb", color: "#ffffff", boxShadow: "0 4px 14px rgba(37,99,235,0.35)" }}
                                >
                                    {isSubmitting ? (
                                        <span className="flex items-center gap-2">
                                            <span style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite" }} />
                                            Placing Order…
                                        </span>
                                    ) : (
                                        `Place Order • ₹${grandTotal.toFixed(2)}`
                                    )}
                                </button>
                            </form>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
