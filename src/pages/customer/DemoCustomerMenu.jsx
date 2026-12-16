import { useState, useEffect, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { useCart } from "../../contexts/CartContext";
import { buildUpiLinks } from "../../utils/restaurantHelpers";
import MenuItemCard from "../../components/customer/MenuItemCard";
import { QRCodeSVG } from "qrcode.react";
import {
    ShoppingBag, Coffee, Sparkles, Receipt, X, Minus, Plus,
    CheckCircle2, Clock, ChefHat, ArrowLeft, Users, Smartphone,
    Banknote, HelpCircle, Send, Zap, Copy, Check, ExternalLink
} from "lucide-react";

const DEMO_MENU_ITEMS = [
    {
        id: "demo-1",
        name: "Masala Chai Kulhad",
        price: 60,
        category: "Chai & Coffee",
        dietary_type: "veg",
        description: "Slow-brewed Assam tea infused with crushed cardamom, ginger, and saffron in an earthen kulhad.",
        is_available: true,
    },
    {
        id: "demo-2",
        name: "Hazelnut Cold Coffee",
        price: 175,
        category: "Chai & Coffee",
        dietary_type: "veg",
        description: "Double-shot espresso blended with roasted hazelnut syrup, chilled milk, and velvety crema.",
        is_available: true,
    },
    {
        id: "demo-3",
        name: "Peri-Peri Paneer Tikka",
        price: 260,
        category: "Starters",
        dietary_type: "veg",
        description: "Char-grilled cottage cheese cubes glazed with smoky peri-peri spice and mint chutney.",
        is_available: true,
    },
    {
        id: "demo-4",
        name: "Crispy Chicken Keema Bao",
        price: 295,
        category: "Starters",
        dietary_type: "non_veg",
        description: "Steamed fluffy bao stuffed with spiced minced chicken, pickled onions, and sriracha mayo.",
        is_available: true,
    },
    {
        id: "demo-5",
        name: "Bun Maska & Egg Bhurji",
        price: 165,
        category: "Starters",
        dietary_type: "egg",
        description: "Toasted Irani-style buttered bun served alongside Mumbai-style spiced scrambled eggs.",
        is_available: true,
    },
    {
        id: "demo-6",
        name: "Smoked Butter Chicken Bowl",
        price: 340,
        category: "Mains",
        dietary_type: "non_veg",
        description: "Creamy tomato makhani gravy with tandoori chicken served over fragrant jeera rice.",
        is_available: true,
    },
    {
        id: "demo-7",
        name: "Truffle Mushroom Kulcha Pizza",
        price: 310,
        category: "Mains",
        dietary_type: "veg",
        description: "Crisp sourdough kulcha base topped with wild mushrooms, mozzarella, and truffle oil.",
        is_available: true,
    },
    {
        id: "demo-8",
        name: "Filter Kaapi Tiramisu",
        price: 220,
        category: "Desserts",
        dietary_type: "veg",
        description: "South Indian decoction coffee soaked sponge layered with mascarpone cream.",
        is_available: false, // Sold Out demo item
    },
];

const KANBAN_STAGES = [
    { id: "pending", label: "Accepted", icon: Clock },
    { id: "preparing", label: "Preparing", icon: ChefHat },
    { id: "ready", label: "Ready", icon: ShoppingBag },
    { id: "completed", label: "Served", icon: CheckCircle2 },
];

function getConciergeSuggestions(queryText) {
    const q = queryText.toLowerCase();
    const available = DEMO_MENU_ITEMS.filter((m) => m.is_available);

    if (q.includes("veg") || q.includes("paneer") || q.includes("vegetarian")) {
        return {
            reply: "Here are our top vegetarian picks — crispy Peri-Peri Paneer Tikka and the Truffle Mushroom Kulcha Pizza:",
            items: available.filter((m) => m.dietary_type === "veg").slice(0, 3),
        };
    }
    if (q.includes("coffee") || q.includes("chai") || q.includes("drink") || q.includes("beverage")) {
        return {
            reply: "Need a caffeine boost? Try our signature Masala Chai Kulhad or Hazelnut Cold Coffee:",
            items: available.filter((m) => m.category === "Chai & Coffee"),
        };
    }
    if (q.includes("budget") || q.includes("under") || q.includes("cheap") || q.includes("200")) {
        return {
            reply: "Great value picks under ₹200 that come out fast from the kitchen:",
            items: available.filter((m) => m.price <= 200),
        };
    }
    if (q.includes("non") || q.includes("chicken") || q.includes("spicy")) {
        return {
            reply: "For bold flavors, guests love our Crispy Chicken Keema Bao and Smoked Butter Chicken Bowl:",
            items: available.filter((m) => m.dietary_type === "non_veg" || m.name.includes("Peri")),
        };
    }
    return {
        reply: "Our chef's most-ordered crowd favorites right now are:",
        items: [available[2], available[5], available[1]].filter(Boolean),
    };
}

export default function DemoCustomerMenu() {
    const { table_number = "1" } = useParams();
    const { cart, cartTotal, cartCount, addToCart, updateQuantity, clearCart } = useCart();

    const [activeCategory, setActiveCategory] = useState("All");
    const [viewMode, setViewMode] = useState("menu"); // 'menu' | 'tracking'
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [isAIOpen, setIsAIOpen] = useState(false);
    const [isBillOpen, setIsBillOpen] = useState(false);

    // Cart form
    const [customerName, setCustomerName] = useState("Guest");
    const [specialNotes, setSpecialNotes] = useState("");
    const [toastMessage, setToastMessage] = useState("");

    // Simulated orders (local state only)
    const [demoOrders, setDemoOrders] = useState([]);

    // Bill & Split state
    const [splitGuests, setSplitGuests] = useState(2);
    const [paymentMode, setPaymentMode] = useState("upi");
    const [splitCashAmount, setSplitCashAmount] = useState("");
    const [paidSuccess, setPaidSuccess] = useState(false);
    const [copiedDemoUpi, setCopiedDemoUpi] = useState(false);

    // AI Concierge state
    const [aiInput, setAiInput] = useState("");
    const [aiMessages, setAiMessages] = useState([
        {
            id: 1,
            role: "assistant",
            text: "Namaste! I'm the ScanDine AI Concierge. Ask for veg picks, spicy starters, or combos under ₹250 and add them in 1 click!",
            items: [DEMO_MENU_ITEMS[2], DEMO_MENU_ITEMS[1]],
        },
    ]);

    const categories = useMemo(
        () => ["All", ...new Set(DEMO_MENU_ITEMS.map((i) => i.category))],
        []
    );

    const filteredItems = useMemo(
        () =>
            DEMO_MENU_ITEMS.filter(
                (item) => activeCategory === "All" || item.category === activeCategory
            ),
        [activeCategory]
    );

    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(""), 3200);
    };

    // Auto-advance simulated kitchen Kanban statuses so guests see live updates
    useEffect(() => {
        const hasAdvancing = demoOrders.some(
            (o) => o.status === "pending" || o.status === "preparing"
        );
        if (!hasAdvancing) return;

        const timer = setInterval(() => {
            setDemoOrders((prev) =>
                prev.map((o) => {
                    if (o.status === "pending") return { ...o, status: "preparing" };
                    if (o.status === "preparing") return { ...o, status: "ready" };
                    return o;
                })
            );
        }, 4000);

        return () => clearInterval(timer);
    }, [demoOrders]);

    const gstPercent = 5;
    const cartGst = cartTotal * (gstPercent / 100);
    const cartGrandTotal = cartTotal + cartGst;

    const handlePlaceDemoOrder = (e) => {
        e.preventDefault();
        if (cart.length === 0) return;

        const newOrder = {
            id: `demo-ord-${Date.now()}`,
            token_number: Math.floor(1000 + Math.random() * 9000),
            customer_name: customerName.trim() || "Guest",
            tableId: String(table_number),
            items: cart.map((i) => ({
                menu_item_id: i.id,
                name: i.name,
                quantity: i.quantity,
                unit_price: i.price,
            })),
            subtotal: cartTotal,
            gst_percent: gstPercent,
            total_amount: parseFloat(cartGrandTotal.toFixed(2)),
            status: "pending",
            customer_notes: specialNotes.trim(),
            createdLabel: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };

        setDemoOrders((prev) => [newOrder, ...prev]);
        clearCart();
        setSpecialNotes("");
        setIsCartOpen(false);
        setViewMode("tracking");
        showToast(`Order #${newOrder.token_number} sent to Kitchen Kanban!`);
    };

    const advanceOrderStage = (orderId) => {
        setDemoOrders((prev) =>
            prev.map((o) => {
                if (o.id !== orderId) return o;
                const next =
                    o.status === "pending"
                        ? "preparing"
                        : o.status === "preparing"
                        ? "ready"
                        : "completed";
                return { ...o, status: next };
            })
        );
    };

    const handleAiSubmit = (textOverride) => {
        const queryText = (textOverride ?? aiInput).trim();
        if (!queryText) return;

        const suggestion = getConciergeSuggestions(queryText);
        setAiMessages((prev) => {
            const baseId = prev.length + 1;
            const userMsg = { id: baseId, role: "user", text: queryText };
            const botMsg = {
                id: baseId + 1,
                role: "assistant",
                text: suggestion.reply,
                items: suggestion.items,
            };
            return [...prev, userMsg, botMsg];
        });
        if (!textOverride) setAiInput("");
    };

    // Aggregate bill from active demo orders (or current cart if no order placed yet)
    const billSourceOrders = demoOrders.filter((o) => o.status !== "cancelled");
    const billItems = useMemo(() => {
        const map = new Map();
        const source =
            billSourceOrders.length > 0
                ? billSourceOrders.flatMap((o) => o.items)
                : cart.map((c) => ({ name: c.name, quantity: c.quantity, unit_price: c.price }));

        source.forEach((item) => {
            const key = `${item.name}_${item.unit_price}`;
            const existing = map.get(key);
            if (existing) {
                existing.quantity += item.quantity;
            } else {
                map.set(key, { ...item });
            }
        });
        return Array.from(map.values());
    }, [billSourceOrders, cart]);

    const billSubtotal = billItems.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const billGst = billSubtotal * (gstPercent / 100);
    const billGrandTotal = billSubtotal + billGst;
    const perPersonAmount = splitGuests > 0 ? billGrandTotal / splitGuests : billGrandTotal;

    const cashPay =
        paymentMode === "cash"
            ? billGrandTotal
            : paymentMode === "split"
            ? Math.min(parseFloat(splitCashAmount) || 0, billGrandTotal)
            : 0;
    const upiPay = Math.max(0, billGrandTotal - cashPay);
    const demoUpiLinks = buildUpiLinks("demo@scandine", "Chai & Co. Bistro", upiPay, `Demo Table ${table_number}`);
    const demoUpiUrl = demoUpiLinks?.upiUrl || "";

    return (
        <div className="min-h-screen bg-gray-50 pb-28 relative">
            {/* Demo Top Bar */}
            <div className="bg-gray-950 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b border-gray-800">
                <div className="flex items-center gap-2">
                    <Link to="/" className="inline-flex items-center gap-1 text-gray-300 hover:text-white font-semibold">
                        <ArrowLeft className="w-3.5 h-3.5" /> Back
                    </Link>
                    <span className="text-gray-600">|</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                        <Zap className="w-3.5 h-3.5" /> Interactive Live Demo (No Login Required)
                    </span>
                </div>
                <Link
                    to="/signup"
                    className="bg-emerald-400 text-gray-950 font-bold px-3 py-1 rounded-full hover:bg-emerald-300 transition-colors"
                >
                    Start Free Trial →
                </Link>
            </div>

            {toastMessage && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 animate-slide-up px-4">
                    <div className="bg-gray-900 text-white px-5 py-3 rounded-full shadow-xl text-sm font-semibold flex items-center gap-2 border border-gray-700 whitespace-nowrap">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        {toastMessage}
                    </div>
                </div>
            )}

            {/* Header */}
            <header className="bg-white sticky top-0 z-20 shadow-sm border-b border-gray-100">
                <div className="px-4 py-4 flex justify-between items-center max-w-3xl mx-auto">
                    <div>
                        <h1 className="text-xl font-bold flex items-center gap-2 text-gray-900">
                            <Coffee className="w-5 h-5 text-blue-600" />
                            Chai &amp; Co. Bistro
                        </h1>
                        <p className="text-xs font-semibold text-gray-500 mt-0.5">
                            Table {table_number} · 5% GST · Live QR Preview
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsAIOpen(true)}
                            className="px-3 py-2 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                            <Sparkles className="w-3.5 h-3.5" /> AI Concierge
                        </button>

                        <button
                            onClick={() => {
                                setPaidSuccess(false);
                                setIsBillOpen(true);
                            }}
                            className="px-3 py-2 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                        >
                            <Receipt className="w-3.5 h-3.5" /> Bill
                        </button>

                        <button
                            onClick={() => setIsCartOpen(true)}
                            className="relative p-2.5 bg-gray-900 text-white rounded-full hover:bg-black transition-colors"
                            aria-label="Open cart"
                        >
                            <ShoppingBag className="w-5 h-5" />
                            {cartCount > 0 && (
                                <span className="absolute -top-1 -right-1 bg-emerald-400 text-gray-950 text-xs font-black w-5 h-5 flex items-center justify-center rounded-full shadow">
                                    {cartCount}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* View switcher + Categories */}
                <div className="px-4 pb-3 max-w-3xl mx-auto flex flex-col gap-2">
                    {demoOrders.length > 0 && (
                        <div className="flex gap-2">
                            <button
                                onClick={() => setViewMode("menu")}
                                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    viewMode === "menu"
                                        ? "bg-blue-600 text-white"
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                            >
                                Menu
                            </button>
                            <button
                                onClick={() => setViewMode("tracking")}
                                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    viewMode === "tracking"
                                        ? "bg-blue-600 text-white"
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                            >
                                Kitchen Kanban ({demoOrders.length})
                            </button>
                        </div>
                    )}

                    {viewMode === "menu" && (
                        <div className="overflow-x-auto flex gap-2 scrollbar-hide pt-1">
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    onClick={() => setActiveCategory(cat)}
                                    className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                                        activeCategory === cat
                                            ? "bg-gray-900 text-white shadow-sm"
                                            : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
                                    }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </header>

            {/* Main Content */}
            {viewMode === "tracking" ? (
                <main className="px-4 py-6 max-w-3xl mx-auto space-y-5">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-black text-gray-900">
                            Simulated Kitchen Kanban Progress
                        </h2>
                        <button
                            onClick={() => setViewMode("menu")}
                            className="text-sm font-semibold text-blue-600 hover:underline"
                        >
                            + Order More
                        </button>
                    </div>

                    {demoOrders.map((order) => {
                        const currentIndex = KANBAN_STAGES.findIndex((s) => s.id === order.status);
                        return (
                            <div
                                key={order.id}
                                className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4"
                            >
                                <div className="flex justify-between items-start">
                                    <div>
                                        <span className="bg-gray-900 text-white text-xs font-bold px-2.5 py-1 rounded">
                                            Token #{order.token_number}
                                        </span>
                                        <p className="text-sm font-semibold text-gray-800 mt-2">
                                            {order.customer_name} · Table {order.tableId} · {order.createdLabel}
                                        </p>
                                    </div>
                                    <span className="text-base font-black text-blue-600">
                                        ₹{order.total_amount.toFixed(2)}
                                    </span>
                                </div>

                                <div className="relative pt-2">
                                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-3">
                                        <div
                                            className="h-full bg-emerald-500 transition-all duration-500"
                                            style={{
                                                width: `${(Math.max(0, currentIndex) / (KANBAN_STAGES.length - 1)) * 100}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="grid grid-cols-4 gap-2 text-center">
                                        {KANBAN_STAGES.map((stage, idx) => {
                                            const Icon = stage.icon;
                                            const done = idx <= currentIndex;
                                            return (
                                                <div key={stage.id} className="flex flex-col items-center gap-1">
                                                    <div
                                                        className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                                            done
                                                                ? "bg-emerald-500 text-white"
                                                                : "bg-gray-100 text-gray-400"
                                                        }`}
                                                    >
                                                        <Icon className="w-4 h-4" />
                                                    </div>
                                                    <span
                                                        className={`text-[11px] font-bold ${
                                                            done ? "text-gray-900" : "text-gray-400"
                                                        }`}
                                                    >
                                                        {stage.label}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                                    <div className="text-xs text-gray-500">
                                        {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}
                                    </div>
                                    {order.status !== "completed" && (
                                        <button
                                            onClick={() => advanceOrderStage(order.id)}
                                            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                                        >
                                            Next Stage →
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    <button
                        onClick={() => {
                            setPaidSuccess(false);
                            setIsBillOpen(true);
                        }}
                        className="w-full py-3.5 rounded-xl bg-gray-900 text-white font-bold flex items-center justify-center gap-2 hover:bg-black transition-colors"
                    >
                        <Receipt className="w-5 h-5" /> Preview Bill &amp; Split / UPI Payment
                    </button>
                </main>
            ) : (
                <main className="px-4 py-6 max-w-3xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredItems.map((item) => (
                            <MenuItemCard key={item.id} item={item} />
                        ))}
                    </div>
                </main>
            )}

            {/* Floating Cart Bar */}
            {cartCount > 0 && (
                <div className="fixed bottom-5 left-0 right-0 px-4 z-30 max-w-3xl mx-auto">
                    <button
                        onClick={() => setIsCartOpen(true)}
                        className="w-full bg-gray-900 hover:bg-black text-white py-3.5 px-5 rounded-2xl shadow-xl flex items-center justify-between font-bold transition-all"
                    >
                        <span>
                            {cartCount} {cartCount === 1 ? "item" : "items"} in cart
                        </span>
                        <span>View Cart · ₹{cartGrandTotal.toFixed(2)} →</span>
                    </button>
                </div>
            )}

            {/* Cart Drawer Modal */}
            {isCartOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center">
                            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <ShoppingBag className="w-5 h-5" /> Demo Cart
                            </h2>
                            <button
                                onClick={() => setIsCartOpen(false)}
                                className="p-2 hover:bg-gray-100 rounded-full text-gray-500"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {cart.length === 0 ? (
                                <p className="text-center text-gray-400 py-16 text-sm">
                                    Your cart is empty. Add items from the menu or AI Concierge!
                                </p>
                            ) : (
                                cart.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex justify-between items-center p-3 rounded-xl border border-gray-200 bg-white"
                                    >
                                        <div>
                                            <h4 className="font-semibold text-gray-900 text-sm">{item.name}</h4>
                                            <p className="text-xs font-bold text-blue-600">
                                                ₹{(item.price * item.quantity).toFixed(2)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
                                            <button
                                                onClick={() => updateQuantity(item.id, -1)}
                                                className="w-7 h-7 bg-white rounded flex items-center justify-center border border-gray-200"
                                            >
                                                <Minus className="w-3.5 h-3.5 text-gray-900" />
                                            </button>
                                            <span className="w-5 text-center text-xs font-bold text-gray-900">
                                                {item.quantity}
                                            </span>
                                            <button
                                                onClick={() => updateQuantity(item.id, 1)}
                                                className="w-7 h-7 bg-white rounded flex items-center justify-center border border-gray-200"
                                            >
                                                <Plus className="w-3.5 h-3.5 text-gray-900" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {cart.length > 0 && (
                            <form onSubmit={handlePlaceDemoOrder} className="p-4 border-t border-gray-200 space-y-3 bg-gray-50">
                                <div className="space-y-1 text-sm">
                                    <div className="flex justify-between text-gray-600">
                                        <span>Subtotal</span>
                                        <span>₹{cartTotal.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-gray-600">
                                        <span>GST (5%)</span>
                                        <span>₹{cartGst.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between font-black text-base text-gray-900 pt-2 border-t border-gray-200">
                                        <span>Total</span>
                                        <span>₹{cartGrandTotal.toFixed(2)}</span>
                                    </div>
                                </div>

                                <input
                                    type="text"
                                    required
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    placeholder="Your Name"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm outline-none focus:border-blue-500"
                                />
                                <input
                                    type="text"
                                    value={specialNotes}
                                    onChange={(e) => setSpecialNotes(e.target.value)}
                                    placeholder="Chef notes (e.g. extra spicy)"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-900 text-sm outline-none focus:border-blue-500"
                                />

                                <button
                                    type="submit"
                                    className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition-colors"
                                >
                                    Place Demo Order · ₹{cartGrandTotal.toFixed(2)}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* AI Menu Concierge Drawer */}
            {isAIOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 p-4 flex justify-between items-center text-white">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-5 h-5" />
                                <div>
                                    <h3 className="font-bold text-sm">AI Menu Concierge (Demo)</h3>
                                    <p className="text-[11px] text-blue-100">Tap + Add to put picks in your cart</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsAIOpen(false)}
                                className="p-1.5 rounded-full bg-white/15 hover:bg-white/25"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-3 border-b border-gray-100 flex gap-1.5 overflow-x-auto scrollbar-hide bg-gray-50">
                            {["Vegetarian picks", "Under ₹200", "Coffee & Chai", "Spicy Non-Veg"].map((chip) => (
                                <button
                                    key={chip}
                                    onClick={() => handleAiSubmit(chip)}
                                    className="px-3 py-1 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 whitespace-nowrap"
                                >
                                    {chip}
                                </button>
                            ))}
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                            {aiMessages.map((msg) => (
                                <div
                                    key={msg.id}
                                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                                >
                                    <div
                                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                                            msg.role === "user"
                                                ? "bg-blue-600 text-white"
                                                : "bg-white text-gray-800 border border-gray-100"
                                        }`}
                                    >
                                        {msg.text}
                                    </div>
                                    {msg.items && msg.items.length > 0 && (
                                        <div className="mt-2 space-y-2 w-full max-w-[92%]">
                                            {msg.items.map((item) => (
                                                <div
                                                    key={item.id}
                                                    className="bg-white border border-gray-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-sm"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-gray-900 truncate">{item.name}</p>
                                                        <p className="text-xs font-semibold text-blue-600">₹{item.price}</p>
                                                    </div>
                                                    <button
                                                        onClick={() => {
                                                            addToCart(item);
                                                            showToast(`Added ${item.name} to cart`);
                                                        }}
                                                        className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold flex-shrink-0"
                                                    >
                                                        + Add
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleAiSubmit();
                            }}
                            className="p-3 border-t border-gray-100 bg-white flex gap-2"
                        >
                            <input
                                type="text"
                                value={aiInput}
                                onChange={(e) => setAiInput(e.target.value)}
                                placeholder="Ask for dishes, veg options, budget..."
                                className="flex-1 bg-gray-100 text-gray-900 text-sm px-4 py-2.5 rounded-full outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                                type="submit"
                                className="p-2.5 rounded-full bg-blue-600 text-white hover:bg-blue-700"
                            >
                                <Send className="w-4 h-4" />
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Bill & Split / UPI Payment Preview Modal */}
            {isBillOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                        <div className="bg-gray-900 px-6 py-4 flex justify-between items-center text-white">
                            <div>
                                <h3 className="font-bold text-base">Bill &amp; Split / UPI Preview</h3>
                                <p className="text-xs text-gray-400">Chai &amp; Co. Bistro · Table {table_number}</p>
                            </div>
                            <button
                                onClick={() => setIsBillOpen(false)}
                                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-4">
                            {paidSuccess ? (
                                <div className="text-center py-8 space-y-3">
                                    <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
                                    <h4 className="text-xl font-black text-gray-900">Payment Preview Complete!</h4>
                                    <p className="text-sm text-gray-500">
                                        In a live restaurant, the waiter is notified immediately and the table clears automatically.
                                    </p>
                                </div>
                            ) : billItems.length === 0 ? (
                                <p className="text-center text-gray-400 py-10 text-sm">
                                    Add items to your cart or place a demo order first to preview the bill!
                                </p>
                            ) : (
                                <>
                                    <div className="bg-[#fdfbf7] border border-gray-200 rounded-2xl p-4 font-mono text-xs space-y-2 text-gray-800">
                                        {billItems.map((i, idx) => (
                                            <div key={idx} className="flex justify-between">
                                                <span>
                                                    {i.quantity}x {i.name}
                                                </span>
                                                <span className="font-bold">₹{(i.quantity * i.unit_price).toFixed(2)}</span>
                                            </div>
                                        ))}
                                        <div className="border-t border-dashed border-gray-300 pt-2 space-y-1">
                                            <div className="flex justify-between text-gray-500">
                                                <span>Subtotal</span>
                                                <span>₹{billSubtotal.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between text-gray-500">
                                                <span>GST ({gstPercent}%)</span>
                                                <span>₹{billGst.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between text-base font-black text-gray-900 pt-1">
                                                <span>TOTAL</span>
                                                <span>₹{billGrandTotal.toFixed(2)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Equal Per-Person Split */}
                                    <div className="bg-blue-50 border border-blue-100 rounded-2xl p-3.5 flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                                            <Users className="w-4 h-4 text-blue-600" />
                                            Split Equally ({splitGuests} {splitGuests === 1 ? "guest" : "guests"})
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <select
                                                value={splitGuests}
                                                onChange={(e) => setSplitGuests(Number(e.target.value))}
                                                className="bg-white border border-blue-200 rounded-lg px-2 py-1 text-xs font-bold text-gray-900"
                                            >
                                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                                    <option key={n} value={n}>
                                                        {n} {n === 1 ? "Guest" : "Guests"}
                                                    </option>
                                                ))}
                                            </select>
                                            <span className="text-sm font-black text-blue-700">
                                                ₹{perPersonAmount.toFixed(2)}/person
                                            </span>
                                        </div>
                                    </div>

                                    {/* Payment Modes */}
                                    <div className="grid grid-cols-3 gap-2">
                                        {[
                                            { id: "upi", label: "Pay UPI", icon: Smartphone },
                                            { id: "cash", label: "Pay Cash", icon: Banknote },
                                            { id: "split", label: "Split", icon: HelpCircle },
                                        ].map((mode) => {
                                            const ModeIcon = mode.icon;
                                            return (
                                                <button
                                                    key={mode.id}
                                                    onClick={() => setPaymentMode(mode.id)}
                                                    className={`py-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 ${
                                                        paymentMode === mode.id
                                                            ? "bg-purple-50 border-purple-500 text-purple-700"
                                                            : "bg-white border-gray-200 text-gray-600"
                                                    }`}
                                                >
                                                    <ModeIcon className="w-4 h-4" />
                                                    {mode.label}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {paymentMode === "split" && (
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
                                            <label className="text-xs font-bold text-gray-700 block">
                                                Cash portion (₹):
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                max={billGrandTotal}
                                                value={splitCashAmount}
                                                onChange={(e) => setSplitCashAmount(e.target.value)}
                                                placeholder="e.g. 200"
                                                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm text-gray-900"
                                            />
                                            <p className="text-xs font-semibold text-purple-700">
                                                Remaining UPI: ₹{upiPay.toFixed(2)}
                                            </p>
                                        </div>
                                    )}

                                    {(paymentMode === "upi" || paymentMode === "split") && (
                                        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 flex flex-col items-center space-y-3">
                                            <div className="w-full space-y-2">
                                                <a
                                                    href={demoUpiUrl}
                                                    className="w-full py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                                                >
                                                    <Smartphone className="w-4 h-4" />
                                                    Pay ₹{upiPay.toFixed(2)} in UPI App
                                                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                                                </a>
                                                <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-3 py-1.5">
                                                    <span className="text-xs font-bold text-gray-700">demo@scandine</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            navigator.clipboard?.writeText("demo@scandine");
                                                            setCopiedDemoUpi(true);
                                                            setTimeout(() => setCopiedDemoUpi(false), 1800);
                                                        }}
                                                        className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-bold flex items-center gap-1"
                                                    >
                                                        {copiedDemoUpi ? <><Check className="w-3 h-3 text-emerald-600" /> Copied</> : <><Copy className="w-3 h-3" /> Copy UPI ID</>}
                                                    </button>
                                                </div>
                                            </div>
                                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                                Or scan from another phone
                                            </p>
                                            <div className="bg-white p-2 rounded-xl border border-gray-200">
                                                <QRCodeSVG value={demoUpiUrl} size={132} level="M" />
                                            </div>
                                        </div>
                                    )}

                                    <button
                                        onClick={() => setPaidSuccess(true)}
                                        className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
                                    >
                                        Simulate Payment Complete
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
