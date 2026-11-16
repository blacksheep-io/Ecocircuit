export const THEME_STORAGE_KEY = "ecocircuit-theme";
export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

export function parseThemePreference(value: unknown): ThemePreference | null {
  return value === "light" || value === "dark" || value === "system" ? value : null;
}

export function resolveTheme(preference: ThemePreference | null, darkSystem: boolean): Theme {
  return preference === "dark" || (preference === "system" && darkSystem) ? "dark" : "light";
}

/** Static, parser-blocking head script: the initial paint never waits for React. */
export function buildThemeBootstrap(): string {
  return `(function(){var d=document.documentElement,p='light',v,s=false;try{v=window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(v==='light'||v==='dark'||v==='system')p=v;}catch(e){}if(p==='system'){try{s=window.matchMedia('(prefers-color-scheme: dark)').matches;}catch(e){}}var t=p==='dark'||(p==='system'&&s)?'dark':'light';d.setAttribute('data-theme',t);d.setAttribute('data-theme-preference',p);d.style.colorScheme=t;if(d.classList)d.classList.toggle('dark',t==='dark');})();`;
}
