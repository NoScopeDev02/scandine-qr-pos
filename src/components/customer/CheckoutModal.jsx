import { useState, useEffect } from "react";
import { X, CheckCircle2, Receipt, Smartphone, Banknote, HelpCircle, Lock, Copy, Check, ExternalLink } from "lucide-react";
import { collection, addDoc, serverTimestamp, doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { QRCodeSVG } from "qrcode.react";
import { checkProAccess } from "../../utils/proAccess";
import { buildUpiLinks, findRestaurantBySlug, getRestaurantDisplayName } from "../../utils/restaurantHelpers";

export default function CheckoutModal({ isOpen, onClose, grandTotal, restaurantId, restaurantSlug, tableNumber, tableToken, tablePin = "", tableSecurityMode = "pin", onTablePinChange }) {
    const [resolvedRestaurantId, setResolvedRestaurantId] = useState(restaurantId || "");
    const [restaurantName, setRestaurantName] = useState("");
    const [upiId, setUpiId] = useState("");
    const [loading, setLoading] = useState(true);
    const [hasDigitalBilling, setHasDigitalBilling] = useState(true);

    const [paymentMode, setPaymentMode] = useState("upi"); // 'upi' | 'cash' | 'split'
    const [splitCashAmount, setSplitCashAmount] = useState("");

    const [callingStaff, setCallingStaff] = useState(false);
    const [staffNotified, setStaffNotified] = useState(false);
    const [copiedUpi, setCopiedUpi] = useState(false);

    useEffect(() => {
        if (!isOpen || (!restaurantId && !restaurantSlug)) return;

        const fetchRestaurantContent = async () => {
            setLoading(true);
            try {
                let resId = restaurantId || "";
                let data = null;

                if (resId) {
                    const snap = await getDoc(doc(db, "restaurants", resId));
                    if (snap.exists()) {
                        data = snap.data();
                    }
                } else if (restaurantSlug) {
                    const found = await findRestaurantBySlug(db, restaurantSlug);
                    if (found) {
                        resId = found.id;
                        data = found.data;
                    }
                }

                if (data) {
                    setResolvedRestaurantId(resId);
                    setRestaurantName(getRestaurantDisplayName(data, ""));
                    setUpiId(data.upi_id || "");
                    setHasDigitalBilling(checkProAccess(data));
                }
            } catch (err) {
                console.error("Failed to load restaurant info for checkout", err);
            } finally {
                setLoading(false);
            }
        };

        fetchRestaurantContent();
        setStaffNotified(false);
        setPaymentMode("upi");
        setSplitCashAmount("");
    }, [isOpen, restaurantId, restaurantSlug]);

    if (!isOpen) return null;

    // Split Logic Math
    let upiAmountToPay = grandTotal;
    let cashAmountToPay = 0;

    if (paymentMode === "cash") {
        upiAmountToPay = 0;
        cashAmountToPay = grandTotal;
    } else if (paymentMode === "split") {
        const parsedSplit = parseFloat(splitCashAmount);
        if (!isNaN(parsedSplit) && parsedSplit > 0) {
            cashAmountToPay = Math.min(parsedSplit, grandTotal);
            upiAmountToPay = Math.max(0, grandTotal - cashAmountToPay);
        } else {
            cashAmountToPay = 0;
            upiAmountToPay = grandTotal;
        }
    }

    // Dynamic UPI URL payload + app-specific deep links for solo diners
    const upiLinks = buildUpiLinks(upiId, restaurantName, upiAmountToPay, `Table ${tableNumber}`);
    const upiUrl = upiLinks?.upiUrl || "";

    const handleCopyUpi = async () => {
        if (!upiId) return;
        try {
            await navigator.clipboard.writeText(upiId);
            setCopiedUpi(true);
            setTimeout(() => setCopiedUpi(false), 2000);
        } catch {
            // Fallback if clipboard API unavailable
        }
    };

    const handleCallStaff = async () => {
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
        setCallingStaff(true);
        try {
            let resId = resolvedRestaurantId || restaurantId;
            if (!resId && restaurantSlug) {
                const found = await findRestaurantBySlug(db, restaurantSlug);
                resId = found?.id || "";
            }
            if (!resId) throw new Error("Restaurant not found");

            let paymentNotes = `Mode: ${paymentMode.toUpperCase()}`;
            if (paymentMode === "split") {
                paymentNotes = `SPLIT: Cash ₹${cashAmountToPay.toFixed(2)} / UPI ₹${upiAmountToPay.toFixed(2)}`;
            }

            await addDoc(collection(db, "service_requests"), {
                restaurantId: resId,
                tableId: String(tableNumber),
                table_token: tableToken || null,
                table_pin: tableSecurityMode === "pin" ? String(pinToSend).trim() : null,
                type: "checkout",
                status: "pending",
                payment_mode: paymentMode,
                total_amount: grandTotal,
                notes: paymentNotes,
                created_at: serverTimestamp()
            });

            setStaffNotified(true);

            // Optionally close modal after delay or let them sit with the success screen
            setTimeout(() => {
                onClose(); // Auto close after 5 seconds to get them back to main screen
            }, 6000);

        } catch (error) {
            console.error("Failed to notify staff:", error?.code, error?.message, error);
            if (error?.code === "permission-denied") {
                alert("Incorrect Table PIN, or this table is locked/closed. Please verify your 4-digit PIN with a waiter.");
            } else {
                alert("Could not ping the waiter. Please wave to a staff member.");
            }
        } finally {
            setCallingStaff(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm" onClick={onClose}></div>
            <div className="bg-white rounded-3xl shadow-xl w-full max-w-md relative z-10 overflow-hidden flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <Receipt className="w-5 h-5 text-gray-700" />
                        Complete Order
                    </h2>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full transition-colors text-gray-500">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto">
                    {loading ? (
                        <div className="flex justify-center py-10">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
                        </div>
                    ) : staffNotified ? (
                        <div className="text-center py-8">
                            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                                <CheckCircle2 className="w-8 h-8" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-900 mb-2">Staff Notified!</h3>
                            <p className="text-gray-600">Please wait at your table. A waiter will be with you shortly to clear the table and confirm payment.</p>
                        </div>
                    ) : (
                        <>
                            {/* Grand Total Display */}
                            <div className="text-center mb-8">
                                <p className="text-sm font-semibold text-gray-500 uppercase tracking-widest mb-1">Total Amount</p>
                                <p className="text-5xl font-black text-gray-900">₹{grandTotal.toFixed(2)}</p>
                            </div>

                            {!hasDigitalBilling ? (
                                <div className="bg-gray-50 rounded-2xl p-8 flex flex-col items-center border border-gray-100 text-center mb-6">
                                    <div className="w-16 h-16 bg-gray-200 text-gray-400 rounded-full flex items-center justify-center mb-4">
                                        <Lock className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-lg font-bold text-gray-900 mb-2">Digital Billing Disabled</h3>
                                    <p className="text-sm text-gray-500 font-medium leading-relaxed">
                                        Digital Billing is disabled for this cafe. Please pay at the counter.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {/* Payment Options */}
                                    <div className="grid grid-cols-3 gap-3 mb-6">
                                <button
                                    onClick={() => setPaymentMode('upi')}
                                    className={`py-3 px-2 rounded-xl border flex flex-col items-center gap-2 transition-all ${paymentMode === 'upi' ? 'bg-purple-50 border-purple-500 text-purple-700 shadow-sm ring-2 ring-purple-100' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                >
                                    <Smartphone className="w-5 h-5" />
                                    <span className="text-xs font-bold">Pay UPI</span>
                                </button>
                                <button
                                    onClick={() => setPaymentMode('cash')}
                                    className={`py-3 px-2 rounded-xl border flex flex-col items-center gap-2 transition-all ${paymentMode === 'cash' ? 'bg-green-50 border-green-500 text-green-700 shadow-sm ring-2 ring-green-100' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                >
                                    <Banknote className="w-5 h-5" />
                                    <span className="text-xs font-bold">Pay Cash</span>
                                </button>
                                <button
                                    onClick={() => setPaymentMode('split')}
                                    className={`py-3 px-2 rounded-xl border flex flex-col items-center gap-2 transition-all ${paymentMode === 'split' ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-sm ring-2 ring-blue-100' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                >
                                    <HelpCircle className="w-5 h-5" />
                                    <span className="text-xs font-bold">Split</span>
                                </button>
                            </div>

                            {/* Split Payment Form */}
                            {paymentMode === "split" && (
                                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 mb-6 animate-fade-in">
                                    <label className="block text-sm font-bold text-gray-700 mb-2">How much cash are you paying?</label>
                                    <div className="flex items-center gap-3">
                                        <span className="text-gray-500 font-bold">₹</span>
                                        <input
                                            type="number"
                                            className="w-full bg-white px-4 py-2 rounded-lg border border-gray-300 outline-none focus:ring-2 focus:ring-blue-500"
                                            placeholder="e.g. 200"
                                            value={splitCashAmount}
                                            onChange={(e) => setSplitCashAmount(e.target.value)}
                                        />
                                    </div>
                                    <p className="text-xs text-blue-600 font-medium mt-3">
                                        Remaining via UPI: <span className="font-bold text-lg">₹{upiAmountToPay.toFixed(2)}</span>
                                    </p>
                                </div>
                            )}

                            {/* UPI 1-Tap Pay (Solo Mobile) + QR Code (Group / Counter) */}
                            {(paymentMode === "upi" || paymentMode === "split") && (
                                <div className="bg-gray-50 rounded-2xl p-5 flex flex-col items-center border border-gray-100 mb-6 relative overflow-hidden space-y-4">
                                    {upiId ? (
                                        <>
                                            {/* 1-Tap Solo Mobile Payment */}
                                            <div className="w-full space-y-2.5">
                                                <a
                                                    href={upiUrl}
                                                    className="w-full py-3.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-md shadow-purple-600/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                                                >
                                                    <Smartphone className="w-4 h-4" />
                                                    Pay ₹{upiAmountToPay.toFixed(2)} in UPI App
                                                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                                                </a>

                                                {/* Quick App Shortcuts */}
                                                <div className="grid grid-cols-3 gap-2">
                                                    {[
                                                        { label: "GPay", href: upiLinks?.gpayUrl },
                                                        { label: "PhonePe", href: upiLinks?.phonepeUrl },
                                                        { label: "Paytm", href: upiLinks?.paytmUrl },
                                                    ].map(app => (
                                                        <a
                                                            key={app.label}
                                                            href={app.href}
                                                            className="py-2 rounded-lg bg-white border border-gray-200 hover:border-purple-400 text-xs font-bold text-gray-800 text-center transition-colors shadow-sm"
                                                        >
                                                            {app.label}
                                                        </a>
                                                    ))}
                                                </div>

                                                {/* 1-Tap Copy UPI ID backup */}
                                                <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-3.5 py-2">
                                                    <div className="min-w-0">
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">UPI ID</p>
                                                        <p className="text-xs font-bold text-gray-800 truncate">{upiId}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleCopyUpi}
                                                        className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold flex items-center gap-1.5 transition-colors flex-shrink-0"
                                                    >
                                                        {copiedUpi ? (
                                                            <><Check className="w-3.5 h-3.5 text-emerald-600" /> Copied</>
                                                        ) : (
                                                            <><Copy className="w-3.5 h-3.5" /> Copy</>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* QR Code for group / second-phone scanning */}
                                            <div className="w-full pt-3 border-t border-gray-200 flex flex-col items-center">
                                                <p className="text-[11px] font-bold text-gray-500 mb-2.5 uppercase tracking-wider">
                                                    Or scan from another phone
                                                </p>
                                                <div className="bg-white p-2.5 rounded-2xl shadow-sm border border-gray-200">
                                                    <QRCodeSVG
                                                        value={upiUrl}
                                                        size={148}
                                                        level={"H"}
                                                        includeMargin={true}
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="w-full text-center py-6 px-4 bg-orange-50 border border-orange-200 rounded-xl relative z-10">
                                            <p className="text-orange-800 font-bold mb-1">UPI Payment Unavailable</p>
                                            <p className="text-orange-600 text-sm">Please pay the amount in cash at the counter or to the waiter.</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Action Button */}
                            <button
                                onClick={handleCallStaff}
                                disabled={callingStaff}
                                className="w-full bg-gray-900 hover:bg-black text-white py-4 rounded-xl font-bold shadow-lg shadow-gray-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                            >
                                {callingStaff ? (
                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-5 h-5 text-green-400" />
                                        I have paid / Request Waiter
                                    </>
                                )}
                            </button>
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
