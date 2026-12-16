import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { Lock, Coffee, ArrowRight } from "lucide-react";
import { checkProAccess } from "../../utils/proAccess";

export default function FeatureGuard({ children }) {
    const { user } = useAuth();
    const [restaurantData, setRestaurantData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user?.uid) return;
        const fetchPlan = async () => {
            try {
                const snap = await getDoc(doc(db, "restaurants", user.uid));
                if (snap.exists()) {
                    setRestaurantData(snap.data());
                } else {
                    setRestaurantData({ plan: "free" });
                }
            } catch (err) {
                console.error("FeatureGuard error:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchPlan();
    }, [user]);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    if (!checkProAccess(restaurantData)) {
        return (
            <div className="flex flex-col items-center justify-center h-full max-w-lg mx-auto text-center px-4 animate-fade-in">
                <div className="w-20 h-20 bg-orange-100 text-orange-600 rounded-[2rem] flex items-center justify-center mb-6 shadow-sm">
                    <Lock className="w-10 h-10" />
                </div>
                <span className="text-xs font-black uppercase tracking-widest text-orange-600 mb-2">Pro Feature</span>
                <h2 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">Access Locked</h2>
                <p className="text-gray-500 text-lg mb-8 leading-relaxed font-medium">
                    You're currently on the ScanDine Free Plan. Upgrade your account to gain access to Analytics, Digital Billing, Tax Configurations, and more.
                </p>
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200 w-full flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                        <Coffee className="w-5 h-5 text-gray-400" />
                        <span className="text-sm font-bold text-gray-700">Need to upgrade?</span>
                    </div>
                    <p className="text-sm text-gray-500 text-left">
                        Upgrade to Pro to unlock AI Analytics, AI Menu Concierge, and Digital Billing.
                    </p>
                    <Link
                        to="/admin/subscription"
                        className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                        View Pro Plans <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>
            </div>
        );
    }

    return children;
}
