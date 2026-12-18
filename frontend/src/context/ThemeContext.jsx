import { createContext, useContext, useEffect, useState } from "react";

const ThemeCtx = createContext(null);

const getAutoTheme = () => {
  const hora = new Date().getHours();
  return (hora >= 7 && hora < 19) ? "light" : "dark";
};

export const ThemeProvider = ({ children }) => {
  // manualTheme persisted in localStorage overrides auto (until reset to null)
  const [manualTheme, setManualTheme] = useState(() => {
    try { return localStorage.getItem("theme_pref") || null; } catch { return null; }
  });
  const [autoTheme, setAutoTheme] = useState(getAutoTheme);
  const [forceDark, setForceDark] = useState(false);

  const theme = manualTheme || autoTheme;
  const applied = forceDark ? "dark" : theme;

  // Auto-update every minute if no manual override
  useEffect(() => {
    const interval = setInterval(() => {
      setAutoTheme(getAutoTheme());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.classList.toggle("dark", applied === "dark");
    document.documentElement.classList.toggle("light", applied === "light");
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content", applied === "dark" ? "#08080a" : "#f6efe3"
    );
  }, [applied]);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setManualTheme(next);
    try { localStorage.setItem("theme_pref", next); } catch {}
  };

  return (
    <ThemeCtx.Provider value={{ theme, applied, toggle, setForceDark }}>
      {children}
    </ThemeCtx.Provider>
  );
};

export const useTheme = () => useContext(ThemeCtx);
