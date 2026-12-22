// STUDIÉ design system: six complete themes, each with a light and a dark
// variation. Every surface in the app reads from these tokens via CSS custom
// properties, so switching themes restyles backgrounds, cards, sidebar, text,
// borders, shadows, buttons, inputs, charts, calendar, priority indicators,
// dialogs, menus and notifications at once.

export interface Palette {
  bg: string;
  sidebar: string;
  card: string;
  card2: string; // secondary surface (oat, sage, lilac…)
  hover: string;
  fg: string;
  muted: string;
  subtle: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentFg: string;
  accentInk: string; // accent used as text, contrast-safe
  success: string;
  warning: string;
  danger: string;
  critical: string;
  high: string;
  medium: string;
  low: string;
  charts: [string, string, string, string, string, string];
  shadow: string;
  glow: string; // luminous detail (dark themes) or soft wash
  backdrop: string; // decorative wash for the main canvas
}

export interface ThemeDef {
  id: string;
  name: string;
  tagline: string;
  display: string; // heading font family key
  body: string; // body font family key
  native: "light" | "dark";
  light: Palette;
  dark: Palette;
}

export const FONTS: Record<string, { label: string; stack: string; kind: "serif" | "sans" }> = {
  playfair: { label: "Playfair Display", stack: "'Playfair Display Variable', 'Playfair Display', Georgia, serif", kind: "serif" },
  cormorant: { label: "Cormorant Garamond", stack: "'Cormorant Garamond', Garamond, Georgia, serif", kind: "serif" },
  fraunces: { label: "Fraunces", stack: "'Fraunces Variable', Fraunces, Georgia, serif", kind: "serif" },
  dmsans: { label: "DM Sans", stack: "'DM Sans Variable', 'DM Sans', system-ui, sans-serif", kind: "sans" },
  inter: { label: "Inter", stack: "'Inter Variable', Inter, system-ui, sans-serif", kind: "sans" },
  manrope: { label: "Manrope", stack: "'Manrope Variable', Manrope, system-ui, sans-serif", kind: "sans" },
  jakarta: { label: "Plus Jakarta Sans", stack: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif", kind: "sans" },
};

const shadowLight = (c: string) => `0 1px 2px ${c}14, 0 6px 24px -8px ${c}26`;
const shadowDark = "0 1px 2px #0000004d, 0 10px 30px -12px #00000080";

export const THEMES: ThemeDef[] = [
  {
    id: "vanilla",
    name: "Vanilla Editorial",
    tagline: "Warm ivory, espresso ink, muted gold.",
    display: "playfair",
    body: "dmsans",
    native: "light",
    light: {
      bg: "#F7F2E9", sidebar: "#F0E8DA", card: "#FCF9F3", card2: "#EFE6D5", hover: "#EBE1CF",
      fg: "#2B2018", muted: "#6E5F52", subtle: "#736559", border: "#E6DBC8", borderStrong: "#D5C6AE",
      accent: "#906E37", accentFg: "#FFFBF2", accentInk: "#7B5E2B",
      success: "#6F8A5A", warning: "#C1903A", danger: "#B0533F",
      critical: "#A8432F", high: "#C27A3A", medium: "#B79B57", low: "#8E9A80",
      charts: ["#A9853F", "#6E5F52", "#C9A97A", "#8E9A80", "#A8432F", "#D8C7A6"],
      shadow: shadowLight("#5A4226"), glow: "#B08D4F22",
      backdrop: "radial-gradient(1200px 600px at 100% -10%, #EFE3CC66, transparent 60%)",
    },
    dark: {
      bg: "#1C1814", sidebar: "#181410", card: "#241F1A", card2: "#2D2720", hover: "#332C24",
      fg: "#F1E8DA", muted: "#BCAD98", subtle: "#968979", border: "#352D25", borderStrong: "#463C31",
      accent: "#C9A566", accentFg: "#1C1814", accentInk: "#D8B77A",
      success: "#93AD7C", warning: "#D8A657", danger: "#D07A64",
      critical: "#D9705A", high: "#D89A5B", medium: "#C9AE6E", low: "#9AA68D",
      charts: ["#C9A566", "#BCAD98", "#8C7350", "#9AA68D", "#D9705A", "#E6D2A8"],
      shadow: shadowDark, glow: "#C9A56626",
      backdrop: "radial-gradient(1000px 500px at 100% -10%, #C9A56612, transparent 60%)",
    },
  },
  {
    id: "lavender",
    name: "Lavender Haze",
    tagline: "Soft lavender, pale lilac, deep plum.",
    display: "fraunces",
    body: "manrope",
    native: "light",
    light: {
      bg: "#F1EDF8", sidebar: "#EAE4F4", card: "#FAF8FD", card2: "#E9E2F5", hover: "#E2D9F1",
      fg: "#2E2140", muted: "#66587E", subtle: "#6C6080", border: "#DFD6EE", borderStrong: "#CDC0E3",
      accent: "#7C5CC4", accentFg: "#FFFFFF", accentInk: "#6A49B3",
      success: "#5E9A84", warning: "#C99550", danger: "#A94F71",
      critical: "#B4466F", high: "#C77A9E", medium: "#9C86CF", low: "#A9A3BC",
      charts: ["#7C5CC4", "#B79BE6", "#C77A9E", "#5E9A84", "#4B3A6E", "#DCCBF5"],
      shadow: shadowLight("#3E2A6B"), glow: "#7C5CC422",
      backdrop: "radial-gradient(900px 520px at 85% -15%, #D9C9F6aa, transparent 65%), radial-gradient(800px 500px at -10% 110%, #F3D9EC88, transparent 60%)",
    },
    dark: {
      bg: "#18141F", sidebar: "#15111B", card: "#211B2B", card2: "#2A2337", hover: "#30283F",
      fg: "#EEE8F8", muted: "#B6A9CC", subtle: "#8F84A3", border: "#2F2840", borderStrong: "#3F3554",
      accent: "#A68BEA", accentFg: "#18141F", accentInk: "#BCA6F2",
      success: "#7FBCA4", warning: "#E0B06E", danger: "#E07D9F",
      critical: "#E0709A", high: "#D69ABA", medium: "#B3A0E6", low: "#8E87A3",
      charts: ["#A68BEA", "#D69ABA", "#7FBCA4", "#6C58A8", "#E0B06E", "#CFC0F5"],
      shadow: shadowDark, glow: "#A68BEA2e",
      backdrop: "radial-gradient(900px 520px at 85% -15%, #7C5CC422, transparent 65%)",
    },
  },
  {
    id: "matcha",
    name: "Matcha Studio",
    tagline: "Off-white, muted sage, forest ink.",
    display: "cormorant",
    body: "jakarta",
    native: "light",
    light: {
      bg: "#F6F4EC", sidebar: "#EDEDE1", card: "#FBFAF5", card2: "#E2E7D5", hover: "#DDE3CD",
      fg: "#23382A", muted: "#586959", subtle: "#5D6C5E", border: "#DCE0CD", borderStrong: "#C7CDB4",
      accent: "#6F783F", accentFg: "#FBFAF2", accentInk: "#5D672F",
      success: "#5F8A55", warning: "#B8923F", danger: "#A35D47",
      critical: "#A85A3C", high: "#B98A3E", medium: "#8F9A56", low: "#9CAC9A",
      charts: ["#7A8445", "#3F6B4E", "#A9B57A", "#B98A3E", "#6B8F86", "#D2D9B8"],
      shadow: shadowLight("#2F4630"), glow: "#7A844522",
      backdrop: "radial-gradient(1000px 520px at 100% -10%, #E3E9D0aa, transparent 60%)",
    },
    dark: {
      bg: "#151A16", sidebar: "#121613", card: "#1D231E", card2: "#252D26", hover: "#2B342C",
      fg: "#E5EBDC", muted: "#A9B6A2", subtle: "#83907A", border: "#28302A", borderStrong: "#37413A",
      accent: "#A6B26C", accentFg: "#151A16", accentInk: "#B8C380",
      success: "#8DB47F", warning: "#D4AE62", danger: "#D2846A",
      critical: "#D4805F", high: "#D3A95E", medium: "#A6B26C", low: "#7F8F7D",
      charts: ["#A6B26C", "#6FA287", "#D3A95E", "#839B91", "#D4805F", "#C9D3A6"],
      shadow: shadowDark, glow: "#A6B26C26",
      backdrop: "radial-gradient(900px 500px at 100% -10%, #A6B26C14, transparent 60%)",
    },
  },
  {
    id: "rose",
    name: "Rosé Atelier",
    tagline: "Soft blush, pale pink, muted burgundy.",
    display: "cormorant",
    body: "dmsans",
    native: "light",
    light: {
      bg: "#F8EEEC", sidebar: "#F2E3E0", card: "#FDF7F6", card2: "#F2DEDB", hover: "#EDD5D1",
      fg: "#562632", muted: "#81595F", subtle: "#815B63", border: "#EBD5D2", borderStrong: "#DDBFBB",
      accent: "#A3646D", accentFg: "#FFFFFF", accentInk: "#8F4C57",
      success: "#6E9479", warning: "#C69458", danger: "#B14A57",
      critical: "#A93E4F", high: "#C2716F", medium: "#C79A8D", low: "#B6A2A3",
      charts: ["#B56F79", "#562632", "#D9A3A8", "#C79A8D", "#6E9479", "#EFCFCF"],
      shadow: shadowLight("#5A2832"), glow: "#B56F7922",
      backdrop: "radial-gradient(1000px 520px at 100% -10%, #F5D6D4aa, transparent 60%)",
    },
    dark: {
      bg: "#1D1416", sidebar: "#191113", card: "#281C1F", card2: "#322327", hover: "#3A292D",
      fg: "#F5E6E7", muted: "#C9A9AD", subtle: "#9F8488", border: "#382A2D", borderStrong: "#4A373B",
      accent: "#D3929C", accentFg: "#1D1416", accentInk: "#E0A7AF",
      success: "#8FB89A", warning: "#DDB07A", danger: "#E07A87",
      critical: "#E06F80", high: "#DD9790", medium: "#CFAE9F", low: "#9C8789",
      charts: ["#D3929C", "#E6C0C3", "#9C5A66", "#CFAE9F", "#8FB89A", "#F0D5D7"],
      shadow: shadowDark, glow: "#D3929C26",
      backdrop: "radial-gradient(900px 500px at 100% -10%, #D3929C14, transparent 60%)",
    },
  },
  {
    id: "midnight",
    name: "Midnight Muse",
    tagline: "Deep charcoal, graphite, muted wine.",
    display: "fraunces",
    body: "inter",
    native: "dark",
    light: {
      bg: "#F3F1EF", sidebar: "#ECE9E6", card: "#FBFAF9", card2: "#E8E4E1", hover: "#E2DDD9",
      fg: "#26222A", muted: "#625B66", subtle: "#6C6670", border: "#E0DBD7", borderStrong: "#CEC7C2",
      accent: "#8C3C50", accentFg: "#FFFFFF", accentInk: "#80354A",
      success: "#5D8A6E", warning: "#B98940", danger: "#A8384D",
      critical: "#A33449", high: "#B9654F", medium: "#9C7E86", low: "#A39CA3",
      charts: ["#8C3C50", "#3E3742", "#C07A8A", "#9C7E86", "#5D8A6E", "#D9C6CB"],
      shadow: shadowLight("#26222A"), glow: "#8C3C501f",
      backdrop: "radial-gradient(1000px 520px at 100% -10%, #E6DCDD99, transparent 60%)",
    },
    dark: {
      bg: "#161518", sidebar: "#121114", card: "#1F1D22", card2: "#28252B", hover: "#2E2B32",
      fg: "#F1EBE3", muted: "#ADA59C", subtle: "#8E8883", border: "#2D2A31", borderStrong: "#3C3841",
      accent: "#96475C", accentFg: "#FFF6F2", accentInk: "#D07F95",
      success: "#86B394", warning: "#D9A85F", danger: "#E06B7F",
      critical: "#E0647C", high: "#D9896A", medium: "#B9939D", low: "#7E7880",
      charts: ["#C4677F", "#E8D9C7", "#7E5A8C", "#D9A85F", "#86B394", "#5D5562"],
      shadow: shadowDark, glow: "#96475C40",
      backdrop: "radial-gradient(900px 480px at 100% -10%, #A9506A1c, transparent 60%), radial-gradient(700px 400px at -10% 110%, #E8D9C70d, transparent 60%)",
    },
  },
  {
    id: "cloud",
    name: "Cloud Nine",
    tagline: "Icy white, pale blue, slate.",
    display: "manrope",
    body: "inter",
    native: "light",
    light: {
      bg: "#F7FAFC", sidebar: "#EFF4F8", card: "#FFFFFF", card2: "#E8F0F7", hover: "#E2EBF3",
      fg: "#2F3B4C", muted: "#5D6C7E", subtle: "#636F7E", border: "#DFE7EF", borderStrong: "#CBD7E3",
      accent: "#7FA7CF", accentFg: "#0F2740", accentInk: "#3D6B98",
      success: "#5E9C8A", warning: "#C79A52", danger: "#AA5C66",
      critical: "#C0505E", high: "#D08A5E", medium: "#7FA7CF", low: "#A7B4C2",
      charts: ["#7FA7CF", "#2F3B4C", "#B6D0E8", "#5E9C8A", "#C79A52", "#D7E5F2"],
      shadow: shadowLight("#2A3F5A"), glow: "#7FA7CF26",
      backdrop: "radial-gradient(1000px 520px at 100% -10%, #DDEBF8cc, transparent 60%)",
    },
    dark: {
      bg: "#121820", sidebar: "#0F141B", card: "#19212B", card2: "#202A36", hover: "#26313F",
      fg: "#E2E8F0", muted: "#A0AEC0", subtle: "#808D9C", border: "#243040", borderStrong: "#334255",
      accent: "#8DB4DB", accentFg: "#0E1A27", accentInk: "#A6C6E6",
      success: "#7CC0AC", warning: "#DDB273", danger: "#E07C86",
      critical: "#E07080", high: "#E0A070", medium: "#8DB4DB", low: "#7A8899",
      charts: ["#8DB4DB", "#CFDCEA", "#5B7FA6", "#7CC0AC", "#DDB273", "#3B4D63"],
      shadow: shadowDark, glow: "#8DB4DB26",
      backdrop: "radial-gradient(900px 500px at 100% -10%, #8DB4DB14, transparent 60%)",
    },
  },
];

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export const WALLPAPERS: { id: string; label: string }[] = [
  { id: "none", label: "Plain" },
  { id: "wash", label: "Soft wash" },
  { id: "paper", label: "Paper grain" },
  { id: "dots", label: "Dot grid" },
  { id: "grid", label: "Drafting grid" },
  { id: "linen", label: "Linen" },
];

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

/** Relative luminance for choosing readable foregrounds on custom accents. */
export function luminance(hex: string) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface ResolvedTheme {
  theme: ThemeDef;
  mode: "light" | "dark";
  palette: Palette;
  headingFont: string;
  bodyFont: string;
  radius: number;
  wallpaper: string;
}

export function wallpaperCss(id: string, p: Palette): string {
  const line = p.border;
  switch (id) {
    case "wash":
      return p.backdrop;
    case "paper":
      return `url("data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.45 0 0 0 0 0.4 0 0 0 .07 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`,
      )}"), ${p.backdrop}`;
    case "dots":
      return `radial-gradient(${line} 1px, transparent 1.2px) 0 0 / 22px 22px`;
    case "grid":
      return `linear-gradient(${line}99 1px, transparent 1px) 0 0 / 32px 32px, linear-gradient(90deg, ${line}99 1px, transparent 1px) 0 0 / 32px 32px`;
    case "linen":
      return `repeating-linear-gradient(45deg, ${line}55 0 1px, transparent 1px 7px), repeating-linear-gradient(-45deg, ${line}40 0 1px, transparent 1px 7px)`;
    default:
      return "none";
  }
}

/** Converts a resolved theme into CSS custom properties. */
export function themeVars(r: ResolvedTheme): Record<string, string> {
  const p = r.palette;
  const own = r.theme[r.mode].accent;
  return {
    "--bg": p.bg,
    "--sidebar": p.sidebar,
    "--card": p.card,
    "--card-2": p.card2,
    "--hover": p.hover,
    "--fg": p.fg,
    "--muted": p.muted,
    "--subtle": p.subtle,
    "--border": p.border,
    "--border-strong": p.borderStrong,
    "--accent": p.accent,
    "--accent-fg": p.accentFg,
    "--accent-ink": p.accentInk,
    "--accent-soft": `color-mix(in oklab, ${p.accent} 14%, ${p.card})`,
    // The logo's tile is dark in light mode and light in dark mode, so its tick
    // uses the accent made for the other mode.
    "--logo-accent": p.accent === own ? r.theme[r.mode === "light" ? "dark" : "light"].accent : `color-mix(in oklab, ${p.accent} 65%, ${p.bg})`,
    "--success": p.success,
    "--warning": p.warning,
    "--danger": p.danger,
    "--p-critical": p.critical,
    "--p-high": p.high,
    "--p-medium": p.medium,
    "--p-low": p.low,
    "--chart-1": p.charts[0],
    "--chart-2": p.charts[1],
    "--chart-3": p.charts[2],
    "--chart-4": p.charts[3],
    "--chart-5": p.charts[4],
    "--chart-6": p.charts[5],
    "--shadow": p.shadow,
    "--glow": p.glow,
    "--wallpaper": wallpaperCss(r.wallpaper, p),
    "--font-display": FONTS[r.headingFont]?.stack ?? FONTS.playfair.stack,
    "--font-body": FONTS[r.bodyFont]?.stack ?? FONTS.dmsans.stack,
    "--display-weight": FONTS[r.headingFont]?.kind === "serif" ? (r.headingFont === "cormorant" ? "600" : "500") : "650",
    "--display-tracking": FONTS[r.headingFont]?.kind === "serif" ? "-0.01em" : "-0.025em",
    "--display-scale": r.headingFont === "cormorant" ? "1.12" : "1",
    "--r": `${r.radius}px`,
  };
}

export function resolveTheme(opts: {
  themeId: string;
  mode: "light" | "dark" | "system";
  systemDark: boolean;
  accent?: string | null;
  headingFont?: string | null;
  bodyFont?: string | null;
  radius: number;
  wallpaper: string;
}): ResolvedTheme {
  const theme = themeById(opts.themeId);
  const mode = opts.mode === "system" ? (opts.systemDark ? "dark" : "light") : opts.mode;
  let palette = { ...theme[mode] };
  if (opts.accent && hexToRgb(opts.accent)) {
    // Above this luminance dark text has the higher contrast ratio.
    const fgDark = luminance(opts.accent) > 0.19;
    palette = {
      ...palette,
      accent: opts.accent,
      accentFg: fgDark ? "#1A1A1A" : "#FFFFFF",
      accentInk: mode === "dark" ? `color-mix(in oklab, ${opts.accent} 80%, white)` : `color-mix(in oklab, ${opts.accent} 78%, black)`,
      glow: opts.accent + "26",
    };
  }
  return {
    theme,
    mode,
    palette,
    headingFont: opts.headingFont || theme.display,
    bodyFont: opts.bodyFont || theme.body,
    radius: opts.radius,
    wallpaper: opts.wallpaper,
  };
}
