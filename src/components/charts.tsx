import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const axis = {
  tick: { fill: "var(--subtle)", fontSize: 11.5, fontFamily: "var(--font-body)" },
  axisLine: false,
  tickLine: false,
} as const;

export function ChartTip({ active, payload, label, format }: { active?: boolean; payload?: readonly { value?: unknown; name?: unknown; color?: string; payload?: unknown }[]; label?: ReactNode; format?: (v: number, name: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border-strong bg-card px-3 py-2 text-[0.8rem] shadow-soft">
      {label !== undefined && <p className="mb-1 font-medium">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="text-muted tabular">{format ? format(Number(p.value), String(p.name)) : `${String(p.name)}: ${String(p.value)}`}</p>
      ))}
    </div>
  );
}

export function Figure({ value, label, tone, className, sub }: { value: ReactNode; label: string; tone?: "danger"; className?: string; sub?: ReactNode }) {
  return (
    <div className={cn("min-w-0 flex-1 px-5 first:pl-0 last:pr-0", className)}>
      <p className={cn("font-display text-[calc(1.85rem*var(--display-scale))] leading-none tabular [font-feature-settings:'lnum']", tone === "danger" && "text-danger")}>{value}</p>
      <p className="mt-2 text-[0.83rem] text-muted">{label}</p>
      {sub && <p className="mt-0.5 text-[0.77rem] text-subtle">{sub}</p>}
    </div>
  );
}
