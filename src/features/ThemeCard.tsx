import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { FONTS, themeVars, type ThemeDef } from "@/theme/themes";
import { cn } from "@/lib/utils";

/** A miniature of the real interface, drawn with the theme's own tokens. */
export function ThemeCard({ theme, mode, selected, onSelect, name, accent }: { theme: ThemeDef; mode: "light" | "dark"; selected: boolean; onSelect: () => void; name?: string; accent?: string | null }) {
  const palette = { ...theme[mode], ...(accent ? { accent } : {}) };
  const vars = themeVars({ theme, mode, palette, headingFont: theme.display, bodyFont: theme.body, radius: 8, wallpaper: "none" });
  const Line = ({ w, c = "var(--border-strong)" }: { w: string; c?: string }) => <span className="block h-[3px] rounded-full" style={{ width: w, background: c }} />;
  return (
    <button type="button" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1} onClick={onSelect} className="group block w-full cursor-pointer rounded-lg text-left">
      <span style={vars as CSSProperties} className="block">
        <span className="flex aspect-[1.6] overflow-hidden rounded-lg border" style={{ background: "var(--bg)", borderColor: selected ? "var(--accent)" : "var(--border-strong)", boxShadow: selected ? "0 0 0 2px var(--accent)" : undefined }}>
          <span className="flex w-[24%] flex-col gap-[7px] border-r p-2.5" style={{ background: "var(--sidebar)", borderColor: "var(--border)" }}>
            <span className="mb-1 size-3 rounded-[3px]" style={{ background: "var(--fg)" }} />
            <Line w="80%" c="var(--accent)" />
            <Line w="64%" /><Line w="72%" /><Line w="56%" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col p-3" style={{ color: "var(--fg)" }}>
            <span className="truncate leading-tight" style={{ fontFamily: FONTS[theme.display].stack, fontWeight: 550, fontSize: "1.05rem" }}>Good morning</span>
            <span className="mt-2.5 flex flex-1 gap-2">
              <span className="flex flex-1 flex-col justify-center gap-[7px] rounded-[5px] border px-2" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                {["--p-critical", "--p-high", "--p-low"].map((c, i) => <span key={c} className="flex items-center gap-1.5"><span className="size-[6px] shrink-0 rounded-full" style={{ background: `var(${c})` }} /><Line w={`${78 - i * 14}%`} /></span>)}
              </span>
              <span className="flex w-[38%] items-end gap-[3px] rounded-[5px] p-2" style={{ background: "var(--card-2)" }}>
                {[45, 70, 38, 92, 60].map((h, i) => <span key={i} className="flex-1 rounded-t-[2px]" style={{ height: `${h}%`, background: `var(--chart-${i === 3 ? 1 : 3})` }} />)}
              </span>
            </span>
          </span>
        </span>
      </span>
      <span className="mt-2.5 flex items-center gap-1.5 text-[0.92rem] font-medium">{name ?? theme.name}{selected && <Check size={14} className="text-accent-ink" />}</span>
      <span className={cn("block text-[0.8rem] text-muted")}>{name ? `Based on ${theme.name}` : theme.tagline}</span>
    </button>
  );
}
