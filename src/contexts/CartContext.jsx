import { createContext, useContext, useState } from "react";
import { useLocation } from "react-router-dom";

const CartContext = createContext();

export function CartProvider({ children }) {
    const location = useLocation();
    const [cartState, setCartState] = useState({ path: location.pathname, items: [] });

    // Derive empty cart automatically whenever the table or restaurant URL changes
    const cart = cartState.path === location.pathname ? cartState.items : [];

    const addToCart = (item) => {
        setCartState((prev) => {
            const items = prev.path === location.pathname ? prev.items : [];
            const existing = items.find((i) => i.id === item.id);
            const nextItems = existing
                ? items.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i))
                : [...items, { ...item, quantity: 1 }];
            return { path: location.pathname, items: nextItems };
        });
    };

    const removeFromCart = (id) => {
        setCartState((prev) => {
            const items = prev.path === location.pathname ? prev.items : [];
            return { path: location.pathname, items: items.filter((i) => i.id !== id) };
        });
    };

    const updateQuantity = (id, delta) => {
        setCartState((prev) => {
            const items = prev.path === location.pathname ? prev.items : [];
            const nextItems = items
                .map((i) => (i.id === id ? { ...i, quantity: i.quantity + delta } : i))
                .filter((i) => i.quantity > 0);
            return { path: location.pathname, items: nextItems };
        });
    };

    const clearCart = () => setCartState({ path: location.pathname, items: [] });

    const cartTotal = cart.reduce((total, item) => total + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);
    const cartCount = cart.reduce((count, item) => count + (Number(item.quantity) || 0), 0);

    return (
        <CartContext.Provider
            value={{ cart, addToCart, removeFromCart, updateQuantity, clearCart, cartTotal, cartCount }}
        >
            {children}
        </CartContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
    return useContext(CartContext);
}
