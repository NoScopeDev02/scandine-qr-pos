import { useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase";
import { CheckCircle2, Clock, ChefHat, ShoppingBag } from "lucide-react";
import CheckoutModal from "./CheckoutModal";

const STAGES = [
    { id: 'pending', label: 'Waiting for Kitchen...', icon: Clock },
    { id: 'preparing', label: 'Chef is cooking your meal', icon: ChefHat },
    { id: 'ready', label: 'Your food is ready! (Table service coming)', icon: ShoppingBag },
    { id: 'completed', label: 'Served. Hope you enjoyed!', icon: CheckCircle2 }
];

export default function LiveTokenTracker({ activeOrders, restaurantId, restaurantSlug, tableNumber, tableToken, tablePin = "", tableSecurityMode = "pin", onTablePinChange }) {
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

    const handleCancel = async (orderId) => {
        if (!window.confirm("Are you sure you want to cancel this order?")) return;
        try {
            await updateDoc(doc(db, "orders", orderId), {
                status: "cancelled",
                cancelled_at: serverTimestamp(),
            });
        } catch (e) {
            console.error("Cancel failed", e);
            alert("Could not cancel this order. It may already be in preparation.");
        }
    };

    const handleFinishVisit = () => {
        setIsCheckoutOpen(true);
    };

    if (activeOrders.length === 0) return null;

    const billableOrders = activeOrders.filter(
        (order) => order.status !== "cancelled" && order.status !== "rejected"
    );
    const grandTotal = billableOrders.reduce((sum, order) => sum + (order.total_amount || 0), 0);

    return (
        <div className="space-y-4 mb-2">
            <div className="flex items-center gap-2 mb-6 px-1">
                <h3 className="font-black text-2xl text-gray-900 tracking-tight">Your Live Orders</h3>
                <span className="bg-blue-600 text-white text-sm font-bold px-3 py-1 rounded-full shadow-sm">
                    {activeOrders.length}
                </span>
            </div>

            <div className="space-y-6">
                    {activeOrders.map(order => (
                        <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 border-l-4 border-l-blue-600 relative overflow-hidden">
                            <div className="flex justify-between items-start mb-3">
                                <div>
                                    <span className="bg-gray-900 text-white font-bold px-2 py-1 rounded text-xs mb-2 inline-block shadow-sm">
                                        Token #{order.token_number}
                                    </span>
                                    <p className="font-medium text-gray-900 text-sm">{order.customer_name} • Table {order.tableId}</p>
                                </div>
                                <div className="text-right">
                                    <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-sm
                                        ${order.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                                            order.status === 'preparing' ? 'bg-blue-100 text-blue-700 animate-pulse' :
                                                order.status === 'ready' ? 'bg-green-100 text-green-700' :
                                                    order.status === 'completed' ? 'bg-purple-100 text-purple-700' :
                                                        'bg-red-100 text-red-700'}`
                                    }>
                                        {order.status === 'preparing' ? 'In Kitchen' : order.status}
                                    </span>
                                </div>
                            </div>

                            {/* 4-Stage Progress Bar */}
                            <div className="mt-6 mb-2 relative">
                                <div className="absolute top-4 left-0 w-full h-1 bg-gray-100 rounded-full"></div>

                                {/* Calculate fill width */}
                                <div
                                    className="absolute top-4 left-0 h-1 bg-green-500 rounded-full transition-all duration-700 ease-in-out"
                                    style={{
                                        width: order.status === 'pending' ? '0%' :
                                            order.status === 'preparing' ? '33.33%' :
                                                order.status === 'ready' ? '66.66%' :
                                                    order.status === 'completed' ? '100%' : '0%'
                                    }}
                                ></div>

                                <div className="relative flex justify-between">
                                    {STAGES.map((stage) => {
                                        const Icon = stage.icon;
                                        const stageIndex = STAGES.findIndex(s => s.id === stage.id);
                                        const currentIndex = STAGES.findIndex(s => s.id === (order.status === 'active' ? 'pending' : order.status));

                                        const isCompleted = currentIndex >= stageIndex;
                                        const isCurrent = currentIndex === stageIndex;

                                        return (
                                            <div key={stage.id} className="flex flex-col items-center">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center border-4 border-white shadow-sm z-10 transition-colors duration-500 ${isCompleted ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-400'
                                                    } ${isCurrent && 'ring-4 ring-green-100'}`}>
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                <span className={`text-[10px] text-center max-w-[80px] leading-tight font-bold mt-2 ${isCurrent ? 'text-gray-900' : isCompleted ? 'text-gray-600' : 'text-gray-400'
                                                    }`}>
                                                    {stage.label}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex justify-between items-center mt-6 bg-gray-50 -mx-4 -mb-4 px-4 py-3 border-t border-gray-100">
                                <div className="text-sm font-black text-gray-800">₹{order.total_amount?.toFixed(2)}</div>
                                {order.status === 'pending' && (
                                    <button onClick={() => handleCancel(order.id)} className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors font-bold">
                                        Cancel Order
                                    </button>
                                )}
                                {order.status === 'ready' && (
                                    <div className="text-xs text-green-600 font-bold flex items-center gap-1">
                                        ✓ Ready for pickup
                                    </div>
                                )}
                                {order.status === 'completed' && (
                                    <div className="text-xs text-gray-500 font-bold flex items-center gap-1">
                                        ✓ Order Complete
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}

                    {/* Session Actions & Grand Total */}
                    <div className="bg-gray-900 text-white rounded-xl shadow-xl p-5 mt-8 max-w-3xl mx-auto border border-gray-800 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -mr-10 -mt-10"></div>
                        <div className="flex justify-between items-end mb-4 relative z-10">
                            <div>
                                <p className="text-gray-400 font-bold uppercase tracking-widest text-xs mb-1">Session Total</p>
                                <p className="font-black text-3xl">₹{grandTotal.toFixed(2)}</p>
                            </div>
                        </div>

                        <button
                            onClick={handleFinishVisit}
                            className="w-full bg-green-500 hover:bg-green-600 text-white font-bold py-4 rounded-xl shadow-lg transition-colors flex items-center justify-center gap-2 relative z-10"
                        >
                            <CheckCircle2 className="w-6 h-6" />
                            Finish & Pay
                        </button>
                    </div>
                </div>
            {/* Mounted CheckoutModal */}
            <CheckoutModal
                isOpen={isCheckoutOpen}
                onClose={() => setIsCheckoutOpen(false)}
                grandTotal={grandTotal}
                restaurantId={restaurantId}
                restaurantSlug={restaurantSlug}
                tableNumber={tableNumber}
                tableToken={tableToken}
                tablePin={tablePin}
                tableSecurityMode={tableSecurityMode}
                onTablePinChange={onTablePinChange}
            />
        </div>
    )
}
