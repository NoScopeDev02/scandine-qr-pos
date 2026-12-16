import { motion, AnimatePresence } from "framer-motion";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";

/**
 * Animated Sun ↔ Moon toggle button.
 * Works in both light and dark mode — reads CSS variables automatically.
 */
export default function ThemeToggle({ size = "md" }) {
    const { isDark, toggleTheme } = useTheme();

    const dim = size === "sm" ? 28 : 34;

    return (
        <motion.button
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="relative flex items-center justify-center rounded-xl overflow-hidden select-none"
            style={{
                width: dim,
                height: dim,
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                cursor: "pointer",
            }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
        >
            <AnimatePresence mode="wait" initial={false}>
                {isDark ? (
                    <motion.span
                        key="moon"
                        initial={{ rotate: -30, opacity: 0, scale: 0.7 }}
                        animate={{ rotate: 0,   opacity: 1, scale: 1   }}
                        exit={{    rotate:  30, opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.22, ease: "easeInOut" }}
                        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        <Moon
                            size={size === "sm" ? 13 : 15}
                            style={{ color: "#94a3b8", strokeWidth: 1.25 }}
                        />
                    </motion.span>
                ) : (
                    <motion.span
                        key="sun"
                        initial={{ rotate: 30,  opacity: 0, scale: 0.7 }}
                        animate={{ rotate: 0,   opacity: 1, scale: 1   }}
                        exit={{    rotate: -30, opacity: 0, scale: 0.7 }}
                        transition={{ duration: 0.22, ease: "easeInOut" }}
                        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        <Sun
                            size={size === "sm" ? 13 : 15}
                            style={{ color: "#f59e0b", strokeWidth: 1.25 }}
                        />
                    </motion.span>
                )}
            </AnimatePresence>
        </motion.button>
    );
}
