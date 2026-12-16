import { useCart } from "../../contexts/CartContext";
import { Plus, Image as ImageIcon } from "lucide-react";

const DIETARY_META = {
    veg:     { label: "Veg",     color: "#16a34a" },
    non_veg: { label: "Non-Veg", color: "#dc2626" },
    egg:     { label: "Egg",     color: "#d97706" },
};

export default function MenuItemCard({ item }) {
    const { addToCart } = useCart();
    const isSoldOut = item.is_available === false;
    const dietary = DIETARY_META[item.dietary_type];

    return (
        <div className={`bg-white rounded-2xl p-4 shadow-sm border transition-all
            ${isSoldOut
                ? "border-gray-100 opacity-70"
                : "border-gray-100 hover:shadow-md"
            }`}
        >
            <div className="flex gap-4">
                {/* Text */}
                <div className="flex-1 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {dietary && (
                                <span
                                    className="inline-flex items-center justify-center w-4 h-4 rounded-[3px] flex-shrink-0"
                                    style={{ border: `1.5px solid ${dietary.color}` }}
                                    title={dietary.label}
                                >
                                    <span
                                        className="w-2 h-2 rounded-full"
                                        style={{ backgroundColor: dietary.color }}
                                    />
                                </span>
                            )}
                            <h3 className={`font-bold text-lg leading-snug ${isSoldOut ? "text-gray-400" : "text-gray-900"}`}>
                                {item.name}
                            </h3>
                            {isSoldOut && (
                                <span style={{
                                    fontSize: 10, fontWeight: 700,
                                    letterSpacing: "0.08em",
                                    textTransform: "uppercase",
                                    background: "#fee2e2",
                                    color: "#dc2626",
                                    border: "1px solid #fecaca",
                                    padding: "2px 8px",
                                    borderRadius: 99,
                                    whiteSpace: "nowrap",
                                }}>
                                    Sold Out
                                </span>
                            )}
                        </div>
                        <p className={`font-semibold mt-1 ${isSoldOut ? "text-gray-400" : "text-blue-600"}`}>
                            ₹{Number(item.price || 0).toFixed(2)}
                        </p>
                        {item.description && (
                            <p className="text-sm text-gray-500 mt-2 line-clamp-2">{item.description}</p>
                        )}
                    </div>

                    <div className="mt-4">
                        <button
                            onClick={() => !isSoldOut && addToCart(item)}
                            disabled={isSoldOut}
                            className={`font-medium py-2 px-4 rounded-xl text-sm transition-colors flex items-center gap-2
                                ${isSoldOut
                                    ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                                    : "bg-blue-50 text-blue-700 hover:bg-blue-100"
                                }`}
                        >
                            <Plus className="w-4 h-4" />
                            {isSoldOut ? "Unavailable" : "Add"}
                        </button>
                    </div>
                </div>

                {/* Image */}
                <div className="w-28 h-28 rounded-xl bg-gray-50 flex-shrink-0 relative overflow-hidden flex items-center justify-center">
                    {item.image_url ? (
                        <img
                            src={item.image_url}
                            alt={item.name}
                            className={`w-full h-full object-cover transition-all ${isSoldOut ? "grayscale opacity-50" : ""}`}
                        />
                    ) : (
                        <ImageIcon className={`w-8 h-8 ${isSoldOut ? "text-gray-200" : "text-gray-300"}`} />
                    )}

                    {/* Sold Out overlay badge on image */}
                    {isSoldOut && (
                        <div className="absolute inset-0 flex items-center justify-center"
                             style={{ background: "rgba(0,0,0,0.35)" }}>
                            <span style={{
                                background: "#dc2626",
                                color: "#fff",
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: "0.08em",
                                textTransform: "uppercase",
                                padding: "3px 10px",
                                borderRadius: 4,
                                transform: "rotate(-12deg)",
                                display: "block",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                            }}>
                                Sold Out
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
