import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import {
    collection, query, where, onSnapshot,
    addDoc, serverTimestamp, doc, Timestamp
} from "firebase/firestore";
import { db } from "../../firebase";
import { useCart } from "../../contexts/CartContext";
import {
    findRestaurantBySlug,
    getRestaurantDisplayName,
    getTableSecurityMode,
    isStoreAcceptingOrders,
    resolveTableFromParam,
} from "../../utils/restaurantHelpers";
import { checkProAccess } from "../../utils/proAccess";
import MenuItemCard from "../../components/customer/MenuItemCard";
import CartModal from "../../components/customer/CartModal";
import LiveTokenTracker from "../../components/customer/LiveTokenTracker";
import BillModal from "../../components/customer/BillModal";
import CheckoutModal from "../../components/customer/CheckoutModal";
import TasteBot from "../../components/customer/TasteBot";
import { ShoppingBag, Coffee, Bell, CheckCircle2, Receipt, Star, Menu, X, Sparkles, QrCode, AlertTriangle, Lock, KeyRound } from "lucide-react";

export default function CustomerMenu() {
    // Pull restaurant_slug and table token/number directly from URL params
    const { restaurant_slug, table_number } = useParams();

    const [resolvedTableNumber, setResolvedTableNumber] = useState(null);
    const [resolvedTableToken, setResolvedTableToken] = useState(null);
    const [isStoreOpen, setIsStoreOpen] = useState(true);
    const [tableSecurityMode, setTableSecurityMode] = useState("pin");
    const [isTableOpen, setIsTableOpen] = useState(true);
    const [tablePin, setTablePin] = useState("");
    const [invalidTableError, setInvalidTableError] = useState(false);
    const [restaurantNotFound, setRestaurantNotFound] = useState(false);
    const [restaurantId, setRestaurantId] = useState(null); // stable Firestore doc ID
    const [restaurantDisplayName, setRestaurantDisplayName] = useState("");
    const [menuItems, setMenuItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hasProAccess, setHasProAccess] = useState(false);

    const [activeCategory, setActiveCategory] = useState("All");
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [waiterCalled, setWaiterCalled] = useState(false);
    const [billRequested, setBillRequested] = useState(false);
    const [callingService, setCallingService] = useState(false);
    const [isBillModalOpen, setIsBillModalOpen] = useState(false);
    const [isDirectCheckoutOpen, setIsDirectCheckoutOpen] = useState(false);
    const [directCheckoutTotal, setDirectCheckoutTotal] = useState(0);
    const [toastMessage, setToastMessage] = useState("");
    const [viewMode, setViewMode] = useState("menu"); // 'menu' | 'tracking' | 'thankyou'
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isAIOpen, setIsAIOpen] = useState(false);

    // Raw orders from Firestore via onSnapshot
    const [rawOrders, setRawOrders] = useState([]);
    const [tableLastClearedAt, setTableLastClearedAt] = useState(0);

    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const hasActiveOrderRef = useRef(false);
    const prevClearedAtRef = useRef(0);

    const { cartCount, clearCart } = useCart();

    // Track if we were ever in tracking mode (to detect clean-slate scenario)
    const wasTracking = useRef(false);

    const cleanSession = useCallback(() => {
        clearCart();
        setViewMode("thankyou");
        setRawOrders([]);
        setTablePin("");
        if (resolvedTableNumber) {
            localStorage.removeItem(`customerOrders_${restaurant_slug}_${resolvedTableNumber}`);
            sessionStorage.removeItem(`tablePin_${restaurant_slug}_${resolvedTableNumber}`);
        }
    }, [clearCart, restaurant_slug, resolvedTableNumber]);

    const handleTablePinChange = useCallback((nextPin) => {
        const cleaned = String(nextPin || "").replace(/\D/g, "").slice(0, 4);
        setTablePin(cleaned);
        if (resolvedTableNumber) {
            const storageKey = `tablePin_${restaurant_slug}_${resolvedTableNumber}`;
            if (cleaned) {
                sessionStorage.setItem(storageKey, cleaned);
            } else {
                sessionStorage.removeItem(storageKey);
            }
        }
    }, [restaurant_slug, resolvedTableNumber]);

    useEffect(() => {
        const handleOrderPlaced = () => {
            setViewMode("tracking");
            wasTracking.current = true;
        };
        window.addEventListener("orderPlaced", handleOrderPlaced);
        return () => window.removeEventListener("orderPlaced", handleOrderPlaced);
    }, []);

    // Resolve slug -> restaurantId and subscribe to restaurant + menu in real time
    useEffect(() => {
        if (!restaurant_slug || !table_number) return;

        // Clear stale state immediately on URL change (Strict Table Isolation)
        setRawOrders([]);
        setRestaurantId(null);
        setResolvedTableNumber(null);
        setResolvedTableToken(null);
        setInvalidTableError(false);
        setRestaurantNotFound(false);
        setMenuItems([]);
        setLoading(true);
        setIsInitialLoading(true);
        hasActiveOrderRef.current = false;

        let isCancelled = false;
        let unsubscribeMenu = () => {};
        let unsubscribeRestaurant = () => {};

        const setupListeners = async () => {
            try {
                const found = await findRestaurantBySlug(db, restaurant_slug);

                if (isCancelled) return;
                if (!found) {
                    console.error("❌ Restaurant not found for slug:", restaurant_slug);
                    setRestaurantNotFound(true);
                    setLoading(false);
                    setIsInitialLoading(false);
                    return;
                }

                const resolvedId = found.id;
                setRestaurantId(resolvedId);

                // Listen to restaurant doc in real time so token rotation or last_cleared_at updates apply immediately
                unsubscribeRestaurant = onSnapshot(
                    doc(db, "restaurants", resolvedId),
                    (docSnap) => {
                        if (!docSnap.exists()) {
                            setRestaurantNotFound(true);
                            setLoading(false);
                            return;
                        }
                        const data = docSnap.data();
                        setRestaurantDisplayName(
                            getRestaurantDisplayName(data, restaurant_slug.replace(/-/g, " "))
                        );
                        setHasProAccess(checkProAccess(data));

                        const mode = getTableSecurityMode(data);
                        const storeOpen = isStoreAcceptingOrders(data);
                        setTableSecurityMode(mode);
                        setIsStoreOpen(storeOpen);

                        const resolved = resolveTableFromParam(data, table_number);
                        if (!resolved) {
                            setInvalidTableError(true);
                            setResolvedTableNumber(null);
                            setResolvedTableToken(null);
                            setRawOrders([]);
                            setLoading(false);
                            setIsInitialLoading(false);
                            return;
                        }

                        const tableOpen = mode === "open" || resolved.isOpen === true;
                        const clearedChanged =
                            prevClearedAtRef.current > 0 &&
                            resolved.lastClearedAt > prevClearedAtRef.current;
                        prevClearedAtRef.current = resolved.lastClearedAt;

                        setInvalidTableError(false);
                        setResolvedTableNumber(resolved.tableNumber);
                        setResolvedTableToken(resolved.tableToken);
                        setIsTableOpen(tableOpen);
                        setTableLastClearedAt(resolved.lastClearedAt);

                        const pinKey = `tablePin_${restaurant_slug}_${resolved.tableNumber}`;
                        if (!tableOpen || clearedChanged) {
                            setTablePin("");
                            sessionStorage.removeItem(pinKey);
                        } else {
                            const savedPin = sessionStorage.getItem(pinKey) || "";
                            setTablePin(prev => prev || savedPin);
                        }
                    },
                    (err) => {
                        console.error("❌ Error listening to restaurant doc:", err.code, err.message);
                        setLoading(false);
                    }
                );

                // Menu listener
                const qMenu = query(collection(db, "restaurants", resolvedId, "menu"));
                unsubscribeMenu = onSnapshot(
                    qMenu,
                    (snapshot) => {
                        const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
                        setMenuItems(items);
                        setLoading(false);
                    },
                    (error) => {
                        console.error("❌ Error subscribing to menu items:", error.code, error.message, error);
                        setLoading(false);
                    }
                );
            } catch (err) {
                console.error("❌ Error in setupListeners:", err.code, err.message, err);
                setLoading(false);
                setIsInitialLoading(false);
            }
        };

        setupListeners();

        return () => {
            isCancelled = true;
            unsubscribeMenu();
            unsubscribeRestaurant();
        };
    }, [restaurant_slug, table_number]);

    // Orders listener — Reactive on resolvedTableNumber & tableLastClearedAt
    useEffect(() => {
        if (!restaurantId || !resolvedTableNumber || invalidTableError) return;

        let qOrders;
        if (tableLastClearedAt > 0) {
            qOrders = query(
                collection(db, "orders"),
                where("restaurantId", "==", restaurantId),
                where("tableId", "==", String(resolvedTableNumber)),
                where("created_at", ">", Timestamp.fromMillis(tableLastClearedAt))
            );
        } else {
            qOrders = query(
                collection(db, "orders"),
                where("restaurantId", "==", restaurantId),
                where("tableId", "==", String(resolvedTableNumber)),
                where("is_archived", "==", false)
            );
        }

        const unsubscribeOrders = onSnapshot(
            qOrders,
            (snapshot) => {
                const fetchedOrders = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
                setRawOrders(fetchedOrders);
                setIsInitialLoading(false);
            },
            (err) => {
                console.error("❌ Error listening to orders:", err.code, err.message);
                setIsInitialLoading(false);
            }
        );

        return () => unsubscribeOrders();
    }, [restaurantId, resolvedTableNumber, tableLastClearedAt, invalidTableError]);

    // Filter out ghost orders older than lastClearedAt
    const activeOrders = rawOrders.filter(o => {
        const orderTime = o.created_at?.toMillis() || 0;
        if (orderTime > 0 && tableLastClearedAt > 0 && orderTime <= tableLastClearedAt) {
            return false;
        }
        return true;
    }).sort((a, b) => (b.created_at?.toMillis() || 0) - (a.created_at?.toMillis() || 0));

    // Auto-reset ONLY when tracking and the table's active orders are cleared/archived/paid
    // (NOT merely when food is marked served/completed before payment)
    useEffect(() => {
        if (isInitialLoading) return;

        const nonCancelledOrders = activeOrders.filter(
            o => o.status !== "cancelled" && o.status !== "rejected"
        );
        const unarchivedSessionOrders = nonCancelledOrders.filter(
            o => o.is_archived !== true && o.status !== "paid"
        );

        if (unarchivedSessionOrders.length > 0) {
            hasActiveOrderRef.current = true;
        }

        if (viewMode === "tracking" && wasTracking.current && hasActiveOrderRef.current) {
            const allSettledAndArchived =
                unarchivedSessionOrders.length === 0 &&
                (rawOrders.length === 0 || nonCancelledOrders.some(o => o.is_archived === true || o.status === "paid"));

            if (allSettledAndArchived) {
                cleanSession();
                hasActiveOrderRef.current = false;
            }
        }
    }, [isInitialLoading, viewMode, activeOrders, rawOrders, cleanSession]);

    // Update the wasTracking ref whenever we enter tracking mode
    useEffect(() => {
        if (viewMode === "tracking") wasTracking.current = true;
    }, [viewMode]);

    // Auto-reset from Thank You screen back to menu after 12 seconds
    useEffect(() => {
        if (viewMode !== "thankyou") return;
        const timer = setTimeout(() => {
            setViewMode("menu");
            wasTracking.current = false;
        }, 12000);
        return () => clearTimeout(timer);
    }, [viewMode]);

    const activeMenu = menuItems.filter(item => item.is_available !== false);
    const categories = ["All", ...new Set(activeMenu.map(item => item.category).filter(Boolean))];

    const filteredItems = activeMenu.filter(item =>
        activeCategory === "All" || item.category === activeCategory
    );

    const handleServiceRequest = async (type) => {
        if (!restaurantId || !resolvedTableNumber || callingService) return;
        if (type === 'waiter' && waiterCalled) return;
        if (type === 'bill' && billRequested) return;

        if (type === 'bill') {
            setIsBillModalOpen(true);
            return;
        }

        if (!isStoreOpen) {
            showToast("Store is currently closed.");
            return;
        }
        if (!isTableOpen) {
            showToast(`Table ${resolvedTableNumber} is awaiting host check-in.`);
            return;
        }
        let pinToSend = tablePin;
        if (tableSecurityMode === "pin" && pinToSend.length !== 4) {
            const entered = window.prompt(`Enter the 4-digit Table PIN for Table ${resolvedTableNumber} (from your waiter):`);
            if (!entered) return;
            const cleaned = entered.replace(/\D/g, "").slice(0, 4);
            if (cleaned.length !== 4) {
                showToast("Please enter a valid 4-digit Table PIN.");
                return;
            }
            handleTablePinChange(cleaned);
            pinToSend = cleaned;
        }

        setCallingService(true);

        try {
            await addDoc(collection(db, "service_requests"), {
                restaurantId: restaurantId,
                tableId: String(resolvedTableNumber),
                table_token: resolvedTableToken || null,
                table_pin: pinToSend || null,
                type: type,
                status: "pending",
                created_at: serverTimestamp()
            });

            if (type === 'waiter') {
                setWaiterCalled(true);
                showToast("Waiter notified successfully! They will be with you shortly.");
                setTimeout(() => setWaiterCalled(false), 60000);
            }
        } catch (error) {
            console.error(`❌ Error requesting ${type}:`, error.code, error.message, error);
            alert(`Failed to request ${type}. Please try again.`);
        } finally {
            setCallingService(false);
        }
    };

    const handleConfirmBill = () => {
        setBillRequested(true);
        showToast("Bill requested successfully! Your receipt is being printed.");
        setTimeout(() => setBillRequested(false), 120000);
    };

    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(""), 4000);
    };

    if (restaurantNotFound || invalidTableError) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-950 px-4">
                <div className="bg-gray-900 border border-red-500/30 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
                    <div className="w-16 h-16 bg-red-500/15 text-red-400 rounded-full flex items-center justify-center mx-auto mb-5">
                        {invalidTableError ? <QrCode className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">
                        {restaurantNotFound ? "Restaurant Not Found" : "Invalid or Expired Table QR"}
                    </h2>
                    <p className="text-sm text-gray-400 leading-relaxed mb-6">
                        {restaurantNotFound
                            ? "We could not find a restaurant matching this QR link."
                            : "This table link is invalid, expired, or has been rotated by the restaurant. Please scan the QR code printed on your table."}
                    </p>
                    <Link
                        to="/"
                        className="inline-flex items-center justify-center w-full py-3 rounded-xl bg-white text-gray-900 font-bold text-sm hover:bg-gray-100 transition-colors"
                    >
                        Back to ScanDine
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-24 relative">
            {/* Success Toast */}
            {toastMessage && (
                <div className="fixed top-20 text-center w-full z-50 animate-slide-up flex justify-center px-4">
                    <div className="bg-gray-900 text-white px-6 py-3 rounded-full shadow-lg shadow-gray-900/20 font-medium text-sm flex items-center gap-2 max-w-sm border border-gray-700">
                        <CheckCircle2 className="w-5 h-5 text-green-400" />
                        {toastMessage}
                    </div>
                </div>
            )}

            {/* Header */}
            <header className="bg-white dark:bg-gray-800 sticky top-0 z-10 shadow-sm relative">
                <div className="px-4 py-4 flex justify-between items-center max-w-3xl mx-auto">
                    <div className="flex items-center gap-3">
                        <button 
                            onClick={() => setIsSidebarOpen(true)}
                            className="p-2 -ml-2 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors flex items-center justify-center"
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                        <div>
                            {/* @fix (Visibility): High-contrast heading colors */}
                            <h1 className="text-xl font-bold flex items-center gap-2 capitalize text-black dark:text-white">
                                <Coffee className="w-6 h-6 text-blue-600 hidden sm:block" />
                                {restaurantDisplayName || restaurant_slug?.replace(/-/g, ' ')}
                            </h1>
                            <p className="text-sm font-semibold mt-1" style={{ color: "#111111" }}>
                                {resolvedTableNumber ? `Table ${resolvedTableNumber}` : "Connecting…"}
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={() => setIsCartOpen(true)}
                        className="relative p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors"
                    >
                        <ShoppingBag className="w-6 h-6 text-gray-700" />
                        {cartCount > 0 && (
                            <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full shadow-md">
                                {cartCount}
                            </span>
                        )}
                    </button>
                </div>

                {/* Categories - Only show in menu mode */}
                {viewMode === "menu" && (
                    <div className="px-4 pb-4 overflow-x-auto flex gap-2 scrollbar-hide max-w-3xl mx-auto">
                        {categories.map(cat => (
                            <button
                                key={cat}
                                onClick={() => setActiveCategory(cat)}
                                className={`px-5 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                                    activeCategory === cat
                                        ? "bg-gray-900 text-white shadow-md shadow-gray-900/20"
                                        : "bg-white text-gray-800 border border-gray-300 hover:bg-gray-50"
                                }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                )}

                {/* Store Closed / Table Check-In / PIN Status Banner */}
                {!loading && resolvedTableNumber && (!isStoreOpen || !isTableOpen || (tableSecurityMode === "pin" && tablePin.length !== 4)) && (
                    <div className="px-4 pb-3 max-w-3xl mx-auto">
                        {!isStoreOpen ? (
                            <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
                                <Lock className="w-4 h-4 flex-shrink-0 text-red-600" />
                                <span>This restaurant is currently closed — you can browse the menu, and ordering will reopen shortly.</span>
                            </div>
                        ) : !isTableOpen ? (
                            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
                                <Lock className="w-4 h-4 flex-shrink-0 text-amber-600" />
                                <span>Table {resolvedTableNumber} is awaiting host check-in. Please ask your waiter to open your table to place an order.</span>
                            </div>
                        ) : (
                            <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-2">
                                    <KeyRound className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                                    Table {resolvedTableNumber} is open — enter your 4-digit Table PIN from your waiter to order:
                                </span>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={4}
                                    value={tablePin}
                                    onChange={(e) => handleTablePinChange(e.target.value)}
                                    placeholder="4-digit PIN"
                                    className="w-28 px-2.5 py-1 rounded-lg border border-indigo-300 bg-white text-gray-900 font-bold tracking-widest text-center outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        )}
                    </div>
                )}
            </header>

            {viewMode === "thankyou" ? (
                /* ── Clean Slate: Thank You Screen ── */
                <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 animate-fade-in px-6 text-center">
                    <div className="bg-white rounded-3xl shadow-2xl p-10 max-w-sm w-full flex flex-col items-center gap-5">
                        {/* Animated checkmark circle */}
                        <div
                            className="w-24 h-24 rounded-full flex items-center justify-center"
                            style={{ background: "linear-gradient(135deg, #10b981, #059669)", boxShadow: "0 0 0 12px rgba(16,185,129,0.15)" }}
                        >
                            <CheckCircle2 className="w-12 h-12 text-white" />
                        </div>

                        <div>
                            <h2 className="text-3xl font-black tracking-tight" style={{ color: "#000000" }}>
                                Thank You! 🎉
                            </h2>
                            <p className="text-gray-500 mt-2 font-medium text-sm leading-relaxed">
                                Your payment has been received.<br />We hope you enjoyed your meal!
                            </p>
                        </div>

                        <div className="flex gap-1">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-5 h-5 text-amber-400 fill-amber-400" />
                            ))}
                        </div>

                        <p className="text-xs text-gray-400 font-medium">
                            Returning to menu in a moment…
                        </p>

                        <button
                            onClick={() => { setViewMode("menu"); wasTracking.current = false; }}
                            className="w-full py-3 rounded-2xl font-bold transition-all"
                            style={{ background: "#10b981", color: "#ffffff", boxShadow: "0 4px 14px rgba(16,185,129,0.35)" }}
                        >
                            Order More Items
                        </button>
                    </div>
                </div>
            ) : viewMode === "tracking" ? (
                <div className="animate-fade-in origin-top">
                    <div className="px-4 py-6 max-w-3xl mx-auto">
                        {/* @fix (Visibility): High-contrast back button text */}
                        <button
                            onClick={() => setViewMode("menu")}
                            className="mb-6 flex justify-center items-center gap-2 bg-white border border-gray-200 py-3 rounded-xl shadow-sm hover:shadow font-semibold transition-all w-full"
                            style={{ color: "#000000" }}
                        >
                            <ShoppingBag className="w-5 h-5 text-gray-500" />
                            Back to Menu (Order More)
                        </button>

                        <LiveTokenTracker
                            activeOrders={activeOrders}
                            restaurantId={restaurantId || ""}
                            restaurantSlug={restaurant_slug}
                            tableNumber={resolvedTableNumber || ""}
                            tableToken={resolvedTableToken}
                            tablePin={tablePin}
                            tableSecurityMode={tableSecurityMode}
                            onTablePinChange={handleTablePinChange}
                        />
                    </div>
                </div>
            ) : (
                <main className="px-4 py-6 max-w-3xl mx-auto animate-fade-in origin-top">
                    {loading ? (
                        <div className="flex justify-center py-12">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        </div>
                    ) : filteredItems.length === 0 ? (
                        <div
                            className="text-center py-12 font-semibold text-lg"
                            style={{ color: "#000000" }}
                        >
                            {menuItems.length === 0
                                ? "No menu items available. Please check with the restaurant."
                                : "No items in this category."}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredItems.map(item => (
                                <MenuItemCard key={item.id} item={item} />
                            ))}
                        </div>
                    )}
                </main>
            )}

            {/* Floating "View Active Orders" Button — Only if orders exist and in menu mode */}
            {viewMode === "menu" && activeOrders.length > 0 && cartCount === 0 && (
                <div className="fixed bottom-6 left-0 right-0 px-4 z-20 md:hidden max-w-3xl mx-auto flex gap-3">
                    <button
                        onClick={() => { setViewMode("tracking"); wasTracking.current = true; }}
                        className="flex-1 bg-green-600 font-bold text-white py-4 rounded-2xl shadow-xl shadow-green-600/30 flex justify-center gap-2 items-center px-6 transition-all active:scale-95"
                    >
                        <ShoppingBag className="w-5 h-5" />
                        View Live Order ({activeOrders.length})
                    </button>
                </div>
            )}

            {/* Sidebar Overlay */}
            {isSidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/50 z-40 animate-fade-in backdrop-blur-sm" 
                    onClick={() => setIsSidebarOpen(false)} 
                />
            )}

            {/* Sidebar Drawer */}
            <div className={`fixed inset-y-0 left-0 w-72 bg-white dark:bg-gray-900 z-50 transform transition-transform duration-300 ease-in-out ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} shadow-2xl flex flex-col`}>
                <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50 dark:bg-gray-900 md:bg-white md:dark:bg-gray-800">
                    <h2 className="text-xl font-bold flex items-center gap-2 text-black dark:text-white">
                        <Menu className="w-5 h-5 text-gray-500" /> Options
                    </h2>
                    <button 
                        onClick={() => setIsSidebarOpen(false)} 
                        className="p-2 bg-gray-200 dark:bg-gray-700 rounded-full text-gray-600 hover:text-gray-900 dark:hover:text-white transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
                
                <div className="p-4 flex-1 flex flex-col gap-3 overflow-y-auto">
                    <button 
                        onClick={() => { handleServiceRequest('waiter'); setIsSidebarOpen(false); }} 
                        disabled={callingService || waiterCalled}
                        className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all text-left font-medium ${
                            waiterCalled 
                                ? 'bg-green-500 text-white shadow-lg shadow-green-500/30' 
                                : 'bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-black dark:text-white border border-gray-100 dark:border-gray-700'
                        }`}
                    >
                        {waiterCalled ? <CheckCircle2 className="w-5 h-5" /> : <Bell className="w-5 h-5 text-amber-500" />}
                        {waiterCalled ? 'Waiter Notified' : 'Call Waiter'}
                    </button>

                    <button 
                        onClick={() => { handleServiceRequest('bill'); setIsSidebarOpen(false); }} 
                        disabled={callingService || billRequested}
                        className={`w-full flex items-center gap-3 p-4 rounded-xl transition-all text-left font-medium ${
                            billRequested 
                                ? 'bg-green-500 text-white shadow-lg shadow-green-500/30' 
                                : 'bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-black dark:text-white border border-gray-100 dark:border-gray-700'
                        }`}
                    >
                        {billRequested ? <CheckCircle2 className="w-5 h-5" /> : <Receipt className="w-5 h-5 text-gray-700 dark:text-gray-300" />}
                        {billRequested ? 'Bill Requested' : 'Request Bill'}
                    </button>

                    <div className="my-2 border-b border-gray-100 dark:border-gray-800" />
                    
                    <button 
                        onClick={() => { setIsAIOpen(true); setIsSidebarOpen(false); }} 
                        className="w-full flex items-center gap-3 p-4 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl hover:opacity-90 transition-opacity text-left text-white font-medium shadow-lg shadow-blue-500/20 group relative overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 pointer-events-none" />
                        <Sparkles className="w-5 h-5 text-blue-100 animate-pulse" />
                        AI Concierge
                    </button>
                </div>
            </div>

            <CartModal
                isOpen={isCartOpen}
                onClose={() => setIsCartOpen(false)}
                restaurantId={restaurantId || ""}
                restaurantSlug={restaurant_slug}
                tableNumber={resolvedTableNumber || ""}
                tableToken={resolvedTableToken}
                isStoreOpen={isStoreOpen}
                isTableOpen={isTableOpen}
                tableSecurityMode={tableSecurityMode}
                tablePin={tablePin}
                onTablePinChange={handleTablePinChange}
            />

            <BillModal
                isOpen={isBillModalOpen}
                onClose={() => setIsBillModalOpen(false)}
                restaurantId={restaurantId || ""}
                restaurantSlug={restaurant_slug}
                tableNumber={resolvedTableNumber || ""}
                tableToken={resolvedTableToken}
                tablePin={tablePin}
                tableSecurityMode={tableSecurityMode}
                onTablePinChange={handleTablePinChange}
                tableLastClearedAt={tableLastClearedAt}
                onConfirmRequest={handleConfirmBill}
                onProceedToPay={(total) => {
                    setDirectCheckoutTotal(total);
                    setIsDirectCheckoutOpen(true);
                }}
            />

            <CheckoutModal
                isOpen={isDirectCheckoutOpen}
                onClose={() => setIsDirectCheckoutOpen(false)}
                grandTotal={directCheckoutTotal}
                restaurantId={restaurantId || ""}
                restaurantSlug={restaurant_slug}
                tableNumber={resolvedTableNumber || ""}
                tableToken={resolvedTableToken}
                tablePin={tablePin}
                tableSecurityMode={tableSecurityMode}
                onTablePinChange={handleTablePinChange}
            />
            <TasteBot 
                menuItems={menuItems} 
                isOpen={isAIOpen}
                onClose={() => setIsAIOpen(false)}
                hasProAccess={hasProAccess}
            />
        </div>
    );
}
