import { createContext, useContext, useState, useEffect } from "react";

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(() => {
        // Read persisted preference; default to "dark"
        return localStorage.getItem("scandine-theme") || "dark";
    });

    useEffect(() => {
        // Apply to both html and body so all CSS variable consumers get the right value
        document.documentElement.setAttribute("data-theme", theme);
        document.body.setAttribute("data-theme", theme);
        // Force inline style consumers by setting the variable at body level too
        const lightBg = "#ffffff";
        const darkBg  = "#050505";
        document.documentElement.style.setProperty("--bg",      theme === "light" ? lightBg  : darkBg);
        document.documentElement.style.setProperty("--surface", theme === "light" ? "#ffffff" : "#0f0f0f");
        document.documentElement.style.setProperty("--surface-2", theme === "light" ? "#f7f7f7" : "#161616");
        document.documentElement.style.setProperty("--border",   theme === "light" ? "#e5e7eb" : "#222222");
        document.documentElement.style.setProperty("--text",     theme === "light" ? "#111111" : "#f5f5f5");
        document.documentElement.style.setProperty("--text-muted", theme === "light" ? "#6b7280" : "#666666");
        document.documentElement.style.setProperty("--text-dim",   theme === "light" ? "#d1d5db" : "#333333");
        document.documentElement.style.setProperty("--blue-glow",   theme === "light" ? "rgba(59,130,246,0.07)" : "rgba(59,130,246,0.12)");
        document.documentElement.style.setProperty("--card-shadow", theme === "light"
            ? "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)"
            : "none");
        localStorage.setItem("scandine-theme", theme);
    }, [theme]);

    const toggleTheme = () => setTheme(t => t === "dark" ? "light" : "dark");

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, isDark: theme === "dark" }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return useContext(ThemeContext);
}
