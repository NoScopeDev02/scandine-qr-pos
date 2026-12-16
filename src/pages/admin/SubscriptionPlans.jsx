import { useState, useEffect } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { buildUpiLinks } from "../../utils/restaurantHelpers";
import { CheckCircle2, X, Sparkles, Building2, Smartphone, Copy, Check } from "lucide-react";

const CYCLES = [
    { id: "monthly", label: "Monthly" },
    { id: "quarterly", label: "Quarterly" },
    { id: "half-yearly", label: "6 Months" },
    { id: "yearly", label: "Yearly" }
];

const PLANS = {
    lite: {
        name: "Lite",
        icon: Building2,
        color: "blue",
        prices: {
            "monthly": 999,
            "quarterly": 2499,
            "half-yearly": 3999,
            "yearly": 5999,
        },
        features: [
            "Unlimited Tables & Orders",
            "Custom Branded QR Menu",
            "Real-Time Live Order Tracking",
            "Standard Menu Management",
            "Integrated GST Billing"
        ]
    },
    pro: {
        name: "Pro",
        icon: Sparkles,
        color: "purple",
        badge: "Most Popular",
        prices: {
            "monthly": 2499,
            "quarterly": 6499,
            "half-yearly": 10499,
            "yearly": 14999,
        },
        features: [
            "Everything in Lite, plus:",
            "AI Concierge (TasteBot)",
            "AI Business Insights (Gemini)",
            "Advanced Revenue Analytics",
            "Priority WhatsApp Support"
        ]
    }
};

export default function SubscriptionPlans() {
    const { user } = useAuth();
    const [restaurantData, setRestaurantData] = useState(null);
    const [selectedCycle, setSelectedCycle] = useState("yearly");
    const [selectedPayment, setSelectedPayment] = useState(null);
    const [copiedSubUpi, setCopiedSubUpi] = useState(false);

    useEffect(() => {
        if (!user?.uid) return;
        const fetchRestData = async () => {
            const snap = await getDoc(doc(db, "restaurants", user.uid));
            if (snap.exists()) setRestaurantData(snap.data());
        };
        fetchRestData();
    }, [user]);

    const handleSelect = (planKey) => {
        setSelectedPayment({
            name: PLANS[planKey].name,
            cycle: selectedCycle,
            price: PLANS[planKey].prices[selectedCycle]
        });
    };

    const closePayment = () => setSelectedPayment(null);

    const getUpiLink = () => {
        if (!selectedPayment || !user) return "";
        return buildUpiLinks(
            "7498183055@ybl",
            "ScanDine",
            selectedPayment.price,
            `ScanDine_${selectedPayment.name}_${selectedPayment.cycle}_${user.uid}`
        )?.upiUrl || "";
    };

    const getUpiQr = () => {
        const link = getUpiLink();
        if (!link) return "";
        return `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(link)}`;
    };

    const getWhatsAppLink = () => {
        if (!selectedPayment || !user) return "#";
        const rName = restaurantData?.restaurantName || "Unknown";
        const msg = `Hi Harshal, I have just paid ₹${selectedPayment.price} for the ${selectedPayment.name} Plan (${selectedPayment.cycle}) for my restaurant: ${rName} (ID: ${user.uid}). Please verify and activate my account. [Attached Screenshot below]`;
        return `https://wa.me/917498183055?text=${encodeURIComponent(msg)}`;
    };

    return (
        <div className="max-w-5xl mx-auto space-y-8 pb-16 animate-fade-in px-4">
            <div className="text-center pt-8">
                <h1 className="text-4xl font-black mb-3" style={{ color: "var(--text)", letterSpacing: "-0.02em" }}>
                    Choose Your Plan
                </h1>
                <p className="text-base font-medium max-w-xl mx-auto" style={{ color: "var(--text-muted)" }}>
                    From robust POS features to AI-powered insights, pick the plan that fits your restaurant's growth.
                </p>
                
                {/* Cycle Toggle */}
                <div className="flex justify-center mt-8">
                    <div className="bg-gray-100 p-1 rounded-2xl inline-flex shadow-inner">
                        {CYCLES.map(cycle => (
                            <button
                                key={cycle.id}
                                onClick={() => setSelectedCycle(cycle.id)}
                                className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
                                    selectedCycle === cycle.id 
                                        ? "bg-white text-blue-600 shadow-md" 
                                        : "text-gray-500 hover:text-gray-900"
                                }`}
                            >
                                {cycle.label}
                            </button>
                        ))}
                    </div>
                </div>
                {selectedCycle === "yearly" && (
                    <p className="text-xs font-bold text-green-500 mt-3 tracking-wide uppercase">
                        Save up to 25% with yearly billing
                    </p>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto mt-8">
                {/* LITE PLAN */}
                <div className="bg-white rounded-3xl p-8 shadow-xl border border-gray-200 flex flex-col relative transition-transform duration-300 hover:-translate-y-1">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-6">
                        <PLANS.lite.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-black text-gray-900 mb-2">{PLANS.lite.name}</h3>
                    <p className="text-gray-500 text-sm mb-6">Essential tools to digitize your restaurant and streamline operations.</p>
                    
                    <div className="mb-8">
                        <span className="text-4xl font-black text-gray-900">₹{PLANS.lite.prices[selectedCycle].toLocaleString("en-IN")}</span>
                        <span className="text-gray-500 font-medium ml-1">/ {selectedCycle.replace("ly", "")}</span>
                        {selectedCycle !== "monthly" && (
                            <p className="text-sm font-bold text-gray-400 mt-1">
                                Effective: ₹{Math.round(PLANS.lite.prices[selectedCycle] / (selectedCycle === 'yearly' ? 12 : selectedCycle === 'half-yearly' ? 6 : 3)).toLocaleString("en-IN")}/mo
                            </p>
                        )}
                    </div>

                    <button 
                        onClick={() => handleSelect('lite')}
                        className="w-full py-3.5 rounded-xl font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors mb-8"
                    >
                        Get Started with Lite
                    </button>

                    <div className="space-y-4 flex-1">
                        <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-4">Features included</p>
                        {PLANS.lite.features.map(feat => (
                            <div key={feat} className="flex items-start gap-3">
                                <CheckCircle2 className="w-5 h-5 text-blue-500 shrink-0" />
                                <span className="text-sm font-medium text-gray-700">{feat}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* PRO PLAN */}
                <div className="bg-gray-900 rounded-3xl p-8 shadow-2xl border border-gray-800 flex flex-col relative transition-transform duration-300 hover:-translate-y-1">
                    <div className="absolute -top-4 inset-x-0 flex justify-center">
                        <span className="bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-xs font-black uppercase tracking-widest px-4 py-1.5 rounded-full shadow-lg">
                            {PLANS.pro.badge}
                        </span>
                    </div>

                    <div className="w-12 h-12 rounded-xl bg-gray-800 text-purple-400 flex items-center justify-center mb-6 mt-2 border border-gray-700">
                        <PLANS.pro.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2">{PLANS.pro.name}</h3>
                    <p className="text-gray-400 text-sm mb-6">Advanced AI and Analytics to scale your business and boost revenue.</p>
                    
                    <div className="mb-8">
                        <span className="text-4xl font-black text-white">₹{PLANS.pro.prices[selectedCycle].toLocaleString("en-IN")}</span>
                        <span className="text-gray-500 font-medium ml-1">/ {selectedCycle.replace("ly", "")}</span>
                        {selectedCycle !== "monthly" && (
                            <p className="text-sm font-bold text-purple-300 mt-1">
                                Effective: ₹{Math.round(PLANS.pro.prices[selectedCycle] / (selectedCycle === 'yearly' ? 12 : selectedCycle === 'half-yearly' ? 6 : 3)).toLocaleString("en-IN")}/mo
                            </p>
                        )}
                    </div>

                    <button 
                        onClick={() => handleSelect('pro')}
                        className="w-full py-3.5 rounded-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:from-purple-500 hover:to-indigo-500 shadow-lg shadow-purple-500/25 transition-all mb-8"
                    >
                        Upgrade to Pro
                    </button>

                    <div className="space-y-4 flex-1">
                        <p className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-4">Features included</p>
                        {PLANS.pro.features.map(feat => (
                            <div key={feat} className="flex items-start gap-3">
                                <CheckCircle2 className="w-5 h-5 text-purple-400 shrink-0" />
                                <span className="text-sm font-medium text-gray-300">{feat}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Payment Modal */}
            {selectedPayment && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-gray-900/80 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl relative animate-slide-up flex flex-col items-center">
                        <button 
                            onClick={closePayment} 
                            className="absolute top-5 right-5 p-2 text-gray-400 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors"
                        >
                            <X className="w-5 h-5"/>
                        </button>
                        
                        <h2 className="text-2xl font-black text-gray-900 mb-2">Scan to Pay</h2>
                        <p className="text-sm text-gray-500 font-medium mb-8 text-center px-4">
                            You selected the <strong className="text-gray-900">{selectedPayment.name} Plan ({selectedPayment.cycle})</strong>. Open any UPI app to scan.
                        </p>
                        
                        <div className="p-4 bg-white border border-gray-200 shadow-sm rounded-2xl mb-8 flex flex-col items-center relative">
                            {/* Decorative framing */}
                            <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-green-500 rounded-tl-sm"/>
                            <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-green-500 rounded-tr-sm"/>
                            <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-green-500 rounded-bl-sm"/>
                            <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-green-500 rounded-br-sm"/>

                            <img src={getUpiQr()} alt="UPI Payment QR Code" className="w-[200px] h-[200px]" />
                        </div>

                        <div className="w-full flex items-center justify-between bg-gray-50 p-4 rounded-xl mb-4 border border-gray-100">
                            <div className="flex flex-col">
                                <span className="text-xs uppercase font-bold text-gray-400 tracking-wider">Amount</span>
                                <span className="text-xl font-black text-gray-900">₹{selectedPayment.price.toLocaleString("en-IN")}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="flex flex-col text-right">
                                    <span className="text-xs uppercase font-bold text-gray-400 tracking-wider">UPI ID</span>
                                    <span className="text-sm font-bold text-gray-800">7498183055@ybl</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard?.writeText("7498183055@ybl");
                                        setCopiedSubUpi(true);
                                        setTimeout(() => setCopiedSubUpi(false), 1800);
                                    }}
                                    className="p-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700"
                                    title="Copy UPI ID"
                                >
                                    {copiedSubUpi ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <a
                            href={getUpiLink()}
                            className="w-full py-3.5 mb-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md flex items-center justify-center gap-2 text-sm transition-colors"
                        >
                            <Smartphone className="w-4 h-4" />
                            Pay ₹{selectedPayment.price.toLocaleString("en-IN")} in UPI App
                        </a>

                        <a 
                            href={getWhatsAppLink()}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full py-4 bg-[#25D366] text-white rounded-xl font-bold shadow-lg shadow-[#25D366]/30 hover:scale-[1.02] hover:shadow-[#25D366]/50 transition-all flex items-center justify-center gap-2 uppercase tracking-wide text-sm"
                        >
                            I Have Paid — Send Screenshot
                        </a>
                    </div>
                </div>
            )}
        </div>
    );
}
