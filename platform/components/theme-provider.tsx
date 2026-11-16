"use client";

import {createContext, useContext, useMemo, useSyncExternalStore, type ReactNode} from "react";
import {parseThemePreference, resolveTheme, THEME_STORAGE_KEY, type Theme, type ThemePreference} from "../lib/theme-preference";

const CHANGE_EVENT = "ecocircuit-theme-change";
type ThemeContextValue = {theme: Theme; preference: ThemePreference; setPreference: (value: ThemePreference) => void};
const ThemeContext = createContext<ThemeContextValue | null>(null);
let transitionTimer: ReturnType<typeof setTimeout> | undefined;

function mediaQuery(query: string): MediaQueryList | null {
  try { return window.matchMedia(query); } catch { return null; }
}

function applyPreference(preference: ThemePreference, animate = false) {
  const root = document.documentElement;
  const theme = resolveTheme(preference, preference === "system" && Boolean(mediaQuery("(prefers-color-scheme: dark)")?.matches));
  if (transitionTimer) clearTimeout(transitionTimer);
  if (animate && mediaQuery("(prefers-reduced-motion: reduce)")?.matches === false) {
    root.setAttribute("data-theme-transition", "");
    transitionTimer = setTimeout(() => root.removeAttribute("data-theme-transition"), 220);
  } else root.removeAttribute("data-theme-transition");
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-theme-preference", preference);
  root.style.colorScheme = theme;
  root.classList.toggle("dark", theme === "dark");
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function setPreference(value: ThemePreference) {
  const preference = parseThemePreference(value);
  if (!preference) return;
  try { window.localStorage.setItem(THEME_STORAGE_KEY, preference); } catch { /* Current-tab controls work when persistence is blocked. */ }
  applyPreference(preference, true);
}

function snapshot() {
  const root = document.documentElement;
  return `${parseThemePreference(root.getAttribute("data-theme-preference")) ?? "light"}:${root.getAttribute("data-theme") === "dark" ? "dark" : "light"}`;
}

function subscribe(onChange: () => void) {
  const media = mediaQuery("(prefers-color-scheme: dark)");
  const systemChanged = () => {
    if (document.documentElement.getAttribute("data-theme-preference") === "system") applyPreference("system");
  };
  const storageChanged = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    try { if (event.storageArea && event.storageArea !== window.localStorage) return; } catch { /* Storage can become unavailable after initial load. */ }
    applyPreference(parseThemePreference(event.newValue) ?? "light");
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", storageChanged);
  if (media?.addEventListener) media.addEventListener("change", systemChanged);
  else media?.addListener?.(systemChanged);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", storageChanged);
    if (media?.removeEventListener) media.removeEventListener("change", systemChanged);
    else media?.removeListener?.(systemChanged);
  };
}

export function ThemeProvider({children}: {children: ReactNode}) {
  // Stable server markup hydrates first; the already-applied head-script theme
  // supplies the client snapshot without reading browser APIs during SSR.
  const value = useSyncExternalStore(subscribe, snapshot, () => "light:light");
  const context = useMemo<ThemeContextValue>(() => {
    const [preference, theme] = value.split(":");
    return {preference: preference as ThemePreference, theme: theme as Theme, setPreference};
  }, [value]);
  return <ThemeContext.Provider value={context}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("Appearance controls require the shared ThemeProvider.");
  return context;
}
