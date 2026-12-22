import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axis, ChartTip } from "@/components/charts";
import type { byDay } from "@/lib/stats";
import { plural, todayKey } from "@/lib/utils";

/** The dashboard's two small charts. Loaded after the page, because the chart library is large. */
export default function WeekCharts({ days }: { days: ReturnType<typeof byDay> }) {
  return (
  <div className="grid gap-6 md:grid-cols-2">
    {([["completed", "Tasks completed", "var(--chart-1)"], ["minutes", "Focus minutes", "var(--chart-2)"]] as const).map(([key, label, color]) => (
      <figure key={key}>
        <figcaption className="mb-2 text-[0.84rem] text-muted">{label}</figcaption>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
            <XAxis dataKey="label" {...axis} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => (key === "minutes" ? `${v} min` : plural(v, "task"))} />} />
            <Bar dataKey={key} name={label} radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false}>
              {days.map((d) => <Cell key={d.key} fill={color} fillOpacity={d.key === todayKey() ? 1 : 0.6} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </figure>
    ))}
  </div>
  );
}
