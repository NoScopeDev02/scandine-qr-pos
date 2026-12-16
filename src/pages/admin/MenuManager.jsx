import { useState, useEffect } from "react";
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, serverTimestamp, getDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { getRestaurantSlug } from "../../utils/restaurantHelpers";
import { Plus, Trash2, Edit2, Search, Image as ImageIcon, X } from "lucide-react";

const DIETARY_OPTIONS = [
    { id: "veg",     label: "Veg",     color: "#16a34a", bg: "bg-green-50 text-green-700 border-green-300" },
    { id: "non_veg", label: "Non-Veg", color: "#dc2626", bg: "bg-red-50 text-red-700 border-red-300" },
    { id: "egg",     label: "Egg",     color: "#d97706", bg: "bg-amber-50 text-amber-700 border-amber-300" },
];

function DietaryBadge({ type }) {
    const opt = DIETARY_OPTIONS.find(d => d.id === type) || DIETARY_OPTIONS[0];
    return (
        <span
            className="inline-flex items-center justify-center w-4 h-4 rounded-[3px] flex-shrink-0"
            style={{ border: `1.5px solid ${opt.color}` }}
            title={opt.label}
        >
            <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: opt.color }}
            />
        </span>
    );
}

export default function MenuManager() {
    const { user } = useAuth();
    const [menuItems, setMenuItems] = useState([]);
    const [loading, setLoading] = useState(true);

    // Form state
    const [editingItemId, setEditingItemId] = useState(null);
    const [name, setName] = useState("");
    const [price, setPrice] = useState("");
    const [category, setCategory] = useState("");
    const [description, setDescription] = useState("");
    const [imageUrl, setImageUrl] = useState("");
    const [dietaryType, setDietaryType] = useState("veg");
    const [isSaving, setIsSaving] = useState(false);

    // Filter
    const [searchTerm, setSearchTerm] = useState("");
    const [activeCategory, setActiveCategory] = useState("All");

    const defaultCategories = ["Beverages", "Food", "Desserts"];
    const dynamicCategories = ["All", ...new Set([...defaultCategories, ...menuItems.map(item => item.category).filter(Boolean)])];

    const restaurantId = user?.uid;
    const [restaurantSlug, setRestaurantSlug] = useState("");

    useEffect(() => {
        if (!restaurantId) return;

        // Fetch Restaurant Config for Slug
        const fetchRestaurant = async () => {
            try {
                const docRef = doc(db, "restaurants", restaurantId);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    setRestaurantSlug(getRestaurantSlug(docSnap.data()));
                }
            } catch (error) {
                console.error("Failed to fetch restaurant settings:", error);
            }
        };
        fetchRestaurant();

        const q = query(
            collection(db, "restaurants", restaurantId, "menu")
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const items = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setMenuItems(items);
            setLoading(false);
        }, (error) => {
            console.error("Error fetching menu items:", error.code, error.message, error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [restaurantId]);

    const resetForm = () => {
        setEditingItemId(null);
        setName("");
        setPrice("");
        setCategory("");
        setDescription("");
        setImageUrl("");
        setDietaryType("veg");
    };

    const handleStartEdit = (item) => {
        setEditingItemId(item.id);
        setName(item.name || "");
        setPrice(item.price !== undefined ? String(item.price) : "");
        setCategory(item.category || "");
        setDescription(item.description || "");
        setImageUrl(item.image_url || "");
        setDietaryType(item.dietary_type || "veg");
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleSaveItem = async (e) => {
        e.preventDefault();
        if (!name || !price || !category || !restaurantId) return;

        setIsSaving(true);
        try {
            const payload = {
                restaurantId: restaurantId,
                restaurant_slug: restaurantSlug,
                name: name.trim(),
                price: parseFloat(price),
                category: category.trim(),
                description: description.trim(),
                image_url: imageUrl.trim(),
                dietary_type: dietaryType,
            };

            if (editingItemId) {
                await updateDoc(doc(db, "restaurants", restaurantId, "menu", editingItemId), {
                    ...payload,
                    updated_at: serverTimestamp(),
                });
            } else {
                await addDoc(collection(db, "restaurants", restaurantId, "menu"), {
                    ...payload,
                    is_available: true,
                    created_at: serverTimestamp()
                });
            }

            resetForm();
        } catch (error) {
            console.error("Error saving item:", error);
            alert("Failed to save item. Check console for details.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleAvailability = async (id, currentStatus) => {
        try {
            const itemRef = doc(db, "restaurants", restaurantId, "menu", id);
            await updateDoc(itemRef, {
                is_available: !currentStatus
            });
        } catch (error) {
            console.error("Error updating availability:", error);
        }
    };

    const handleDeleteItem = async (id) => {
        if (!window.confirm("Are you sure you want to delete this item?")) return;

        try {
            await deleteDoc(doc(db, "restaurants", restaurantId, "menu", id));
        } catch (error) {
            console.error("Error deleting item:", error);
        }
    };

    const filteredItems = menuItems.filter(item => {
        const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = activeCategory === "All" || item.category === activeCategory;
        return matchesSearch && matchesCategory;
    });

    const INPUT_STYLE = {
        padding: "10px 14px",
        borderRadius: "10px",
        border: "1px solid #D1D5DB",
        background: "#ffffff",
        color: "#111111",
        fontSize: "14px",
        outline: "none",
        width: "100%",
        boxShadow: "inset 0 2px 4px rgba(0,0,0,0.04)",
        fontFamily: "Inter, system-ui, sans-serif",
        transition: "border-color 0.15s, box-shadow 0.15s",
    };

    return (
        <div className="flex flex-col md:flex-row gap-6 h-full pb-8">
            {/* Left Column - Form */}
            <div className="w-full md:w-1/3 flex flex-col gap-6">
                <div className="glass-panel p-6 rounded-2xl flex-shrink-0">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-bold" style={{ color: "var(--blue, #3b82f6)" }}>
                            {editingItemId ? "Edit Menu Item" : "Add New Item"}
                        </h2>
                        {editingItemId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="text-xs font-semibold text-gray-500 hover:text-gray-800 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100"
                            >
                                <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                        )}
                    </div>

                    {/* Placeholder contrast fix — dark enough to read on white */}
                    <style>{`
                        .mm-input::placeholder,
                        .mm-textarea::placeholder { color: #6B7280 !important; opacity: 1; }
                    `}</style>

                    <form onSubmit={handleSaveItem} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium mb-1" style={{ color: "var(--text)" }}>Item Name *</label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="mm-input w-full"
                                placeholder="e.g. Avocado Toast"
                                style={INPUT_STYLE}
                                onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                            />
                        </div>

                        <div className="flex gap-4">
                            <div className="w-1/2">
                                <label className="block text-sm font-medium mb-1" style={{ color: "var(--text)" }}>Price (₹) *</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    required
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)}
                                    className="mm-input w-full"
                                    placeholder="0.00"
                                    style={INPUT_STYLE}
                                    onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                    onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                                />
                            </div>
                            <div className="w-1/2">
                                <label className="block text-sm font-medium mb-1" style={{ color: "var(--text)" }}>Category *</label>
                                <input
                                    type="text"
                                    required
                                    list="category-options"
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="mm-input w-full"
                                    placeholder="e.g. Desserts"
                                    style={INPUT_STYLE}
                                    onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                    onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                                />
                                <datalist id="category-options">
                                    {dynamicCategories.filter(c => c !== "All").map(c => (
                                        <option key={c} value={c} />
                                    ))}
                                </datalist>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium mb-1" style={{ color: "var(--text)" }}>Description</label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="mm-textarea w-full"
                                placeholder="Brief description of the item..."
                                rows="2"
                                style={{ ...INPUT_STYLE, resize: "none" }}
                                onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--text)" }}>Dietary Type</label>
                            <div className="grid grid-cols-3 gap-2">
                                {DIETARY_OPTIONS.map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setDietaryType(opt.id)}
                                        className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                                            dietaryType === opt.id
                                                ? opt.bg
                                                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                                        }`}
                                    >
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: opt.color }} />
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium mb-1" style={{ color: "var(--text)" }}>Image URL (Optional)</label>
                            <div className="flex relative items-center">
                                <div className="absolute left-3" style={{ color: "var(--text-muted)" }}>
                                    <ImageIcon className="w-4 h-4" />
                                </div>
                                <input
                                    type="url"
                                    value={imageUrl}
                                    onChange={(e) => setImageUrl(e.target.value)}
                                    className="mm-input w-full"
                                    placeholder="https://example.com/image.jpg"
                                    style={{ ...INPUT_STYLE, paddingLeft: "36px" }}
                                    onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                    onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isSaving}
                            className="w-full font-medium py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                            style={{ background: "#2563eb", color: "#ffffff", boxShadow: "0 4px 14px rgba(37,99,235,0.3)" }}
                        >
                            {editingItemId ? <Edit2 className="w-4 h-4" /> : <Plus className="w-5 h-5" />}
                            {isSaving ? "Saving..." : editingItemId ? "Save Changes" : "Add to Menu"}
                        </button>
                    </form>
                </div>
            </div>

            {/* Right Column - Menu List */}
            <div className="w-full md:w-2/3 flex flex-col glass-panel rounded-2xl overflow-hidden h-full min-h-[500px]">
                <div className="p-6 border-b space-y-4" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <h2 className="text-xl font-bold" style={{ color: "var(--text)" }}>Current Menu</h2>

                        <div className="relative w-full sm:w-64">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none" style={{ color: "var(--text-muted)" }}>
                                <Search className="w-4 h-4" />
                            </div>
                            <input
                                type="text"
                                placeholder="Search menu..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="mm-input w-full text-sm"
                                style={{ ...INPUT_STYLE, paddingLeft: "36px" }}
                                onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 2px rgba(59,130,246,0.15), inset 0 2px 4px rgba(0,0,0,0.05)"; }}
                                onBlur={e  => { e.target.style.borderColor = "#D1D5DB";  e.target.style.boxShadow = "inset 0 2px 4px rgba(0,0,0,0.04)"; }}
                            />
                        </div>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                        {dynamicCategories.map(cat => (
                            <button
                                key={cat}
                                onClick={() => setActiveCategory(cat)}
                                className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${activeCategory === cat
                                    ? "bg-gray-900 text-white shadow-md"
                                    : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
                                    }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50">
                    {loading ? (
                        <div className="flex justify-center items-center h-full text-gray-500">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mr-3"></div>
                            Loading menu...
                        </div>
                    ) : filteredItems.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                                <ImageIcon className="w-8 h-8 text-gray-300" />
                            </div>
                            <p>No menu items found.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {filteredItems.map(item => (
                                <div key={item.id} className={`bg-white rounded-2xl p-4 border transition-all hover:shadow-md flex gap-4 ${item.is_available ? 'border-gray-100' : 'border-red-100 bg-red-50/30'}`}>
                                    <div className="w-20 h-20 rounded-xl bg-gray-100 flex-shrink-0 overflow-hidden flex items-center justify-center relative">
                                        {item.image_url ? (
                                            <img src={item.image_url} alt={item.name} className={`w-full h-full object-cover ${!item.is_available && 'grayscale opacity-70'}`} />
                                        ) : (
                                            <ImageIcon className="w-8 h-8 text-gray-300" />
                                        )}
                                        {!item.is_available && (
                                            <div className="absolute inset-0 bg-white/20 backdrop-blur-[1px]"></div>
                                        )}
                                    </div>

                                    <div className="flex-1 flex flex-col justify-between min-w-0">
                                        <div>
                                            <div className="flex justify-between items-start gap-2">
                                                <h3 className={`font-semibold truncate flex items-center gap-1.5 ${!item.is_available ? 'text-gray-500' : 'text-gray-900'}`}>
                                                    <DietaryBadge type={item.dietary_type} />
                                                    <span className="truncate">{item.name}</span>
                                                </h3>
                                                <span className="font-bold text-blue-600 flex-shrink-0">₹{item.price.toFixed(2)}</span>
                                            </div>
                                            <p className="text-sm text-gray-500 truncate">{item.category}</p>
                                        </div>

                                        <div className="flex items-center justify-between mt-3">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => handleToggleAvailability(item.id, item.is_available)}
                                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${item.is_available ? 'bg-blue-600' : 'bg-gray-200'}`}
                                                >
                                                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${item.is_available ? 'translate-x-6' : 'translate-x-1'}`} />
                                                </button>
                                                <span className={`text-xs font-semibold ${item.is_available ? 'text-gray-900' : 'text-gray-400'}`}>
                                                    {item.is_available ? 'Available' : 'Sold Out'}
                                                </span>
                                            </div>

                                            <div className="flex gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleStartEdit(item)}
                                                    className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                    title="Edit item"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteItem(item.id)}
                                                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                    title="Delete item"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
