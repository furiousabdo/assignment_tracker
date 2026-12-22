import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useData } from "@/store/data";
import { resolveTheme, themeVars, type ResolvedTheme } from "./themes";

function useSystemDark() {
  const [dark, setDark] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const fn = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return dark;
}

/** Resolves the active theme from settings (+ an optional saved custom theme). */
export function useResolvedTheme(): ResolvedTheme {
  const s = useData(
    useShallow((st) => ({
      themeId: st.settings.themeId,
      mode: st.settings.mode,
      accent: st.settings.accent,
      headingFont: st.settings.headingFont,
      bodyFont: st.settings.bodyFont,
      radius: st.settings.radius,
      wallpaper: st.settings.wallpaper,
      customThemeId: st.settings.customThemeId,
      themeConfigs: st.themeConfigs,
    })),
  );
  const systemDark = useSystemDark();
  return useMemo(() => {
    const custom = s.customThemeId ? s.themeConfigs.find((t) => t.id === s.customThemeId) : null;
    if (custom) {
      return resolveTheme({
        themeId: custom.base,
        mode: s.mode === "system" ? "system" : custom.mode,
        systemDark,
        accent: custom.overrides.accent ?? s.accent,
        headingFont: custom.overrides.headingFont ?? s.headingFont,
        bodyFont: custom.overrides.bodyFont ?? s.bodyFont,
        radius: custom.overrides.radius ?? s.radius,
        wallpaper: custom.overrides.wallpaper ?? s.wallpaper,
      });
    }
    return resolveTheme({ ...s, systemDark });
  }, [s, systemDark]);
}

/** Applies the theme to <html> as CSS variables + data attributes. */
export function useApplyTheme() {
  const resolved = useResolvedTheme();
  const { density, fontScale } = useData(useShallow((st) => ({ density: st.settings.density, fontScale: st.settings.fontScale })));
  useEffect(() => {
    const root = document.documentElement;
    const vars = themeVars(resolved);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.style.setProperty("--font-scale", String(fontScale));
    root.dataset.theme = resolved.theme.id;
    root.dataset.mode = resolved.mode;
    root.dataset.density = density;
    // Colours the phone's status bar. Only the web app has this tag.
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved.palette.bg);
  }, [resolved, density, fontScale]);
  return resolved;
}
