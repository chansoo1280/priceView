"use client";
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useI18n } from "@/shared/i18n";
import { formatPrice, formatWon, monthLabel } from "@/shared/lib/format";
import type { MonthPoint } from "@/entities/price";

// Theme colours from app/globals.css (`@theme static`), read by the SVG attributes.
const LINE = "var(--color-chart-line)";
const SEOUL = "var(--color-chart-seoul)";
const GRID = "var(--color-chart-grid)";
const CURSOR = "var(--color-chart-cursor)";
const LABEL = "var(--color-chart-label)";
const TEXT = "var(--color-ink)";
const DOT_FILL = "var(--color-white)";

type Row = { label: string; month: string; price: number | null; seoul: number | null };

/**
 * 12-month line (feature-proposals 3-3). Too narrow on a phone for a price on every point,
 * so only the last month is labelled, months are named every 3rd, and a tap shows that
 * month's value. On district pages the Seoul-wide average is a light second line.
 * A month still being collected gets a hollow dot.
 */
export default function PriceChart({
  points,
  seoul,
  partialMonth,
}: {
  points: MonthPoint[];
  seoul: MonthPoint[] | null;
  partialMonth: string | null;
}) {
  const { lang, t } = useI18n();
  const data: Row[] = points.map((p, i) => ({
    label: monthLabel(p.month, lang),
    month: p.month,
    price: p.price,
    seoul: seoul?.[i]?.price ?? null,
  }));
  const lastIndex = data.findLastIndex((d) => d.price !== null);
  // Name every 3rd month, counted back from the last so the newest month is always named.
  const ticks = data.filter((_, i) => (data.length - 1 - i) % 3 === 0).map((d) => d.label);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 20, right: 52, bottom: 4, left: 16 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="label"
          ticks={ticks}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 12, fill: TEXT }}
        />
        <YAxis hide domain={["dataMin - 100", "dataMax + 100"]} />
        <Tooltip
          position={{ y: 0 }}
          cursor={{ stroke: CURSOR, strokeDasharray: "3 3" }}
          isAnimationActive={false}
          content={({ active, label }) => {
            // Look the month up by label: Recharts sends no payload for a month with no values,
            // and that month should still say "조사 없음".
            const row = data.find((d) => d.label === label);
            if (!active || !row) return null;
            return (
              <div className="rounded-badge bg-white px-2.5 py-1.5 text-13 leading-normal text-ink shadow-tooltip">
                <strong>{row.label}</strong>{" "}
                {row.price === null ? t.common.noSurvey : formatPrice(row.price, lang)}
                {seoul && row.seoul !== null && (
                  <div className="text-muted">{t.group.seoulAverage(formatPrice(row.seoul, lang))}</div>
                )}
              </div>
            );
          }}
        />
        {seoul && (
          <Line
            type="monotone"
            dataKey="seoul"
            stroke={SEOUL}
            strokeWidth={2}
            dot={false}
            activeDot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        )}
        <Line
          type="monotone"
          dataKey="price"
          stroke={LINE}
          strokeWidth={3}
          connectNulls={false}
          isAnimationActive={false}
          activeDot={{ r: 6, fill: LINE, stroke: DOT_FILL, strokeWidth: 2 }}
          dot={(props: { cx?: number; cy?: number; index?: number; payload?: Row }) => {
            // Months without a price get no dot (Recharts would place it off the chart).
            if (props.payload?.price === null || props.cy === undefined || Number.isNaN(props.cy))
              return <g key={props.index} />;
            const hollow = props.payload?.month === partialMonth;
            return (
              <circle
                key={props.index}
                cx={props.cx}
                cy={props.cy}
                r={3}
                stroke={LINE}
                strokeWidth={2}
                fill={hollow ? DOT_FILL : LINE}
              />
            );
          }}
        >
          <LabelList
            dataKey="price"
            position="right"
            content={(props) => {
              const { x, y, value, index } = props as { x?: number; y?: number; value?: number; index?: number };
              if (index !== lastIndex || value === null || value === undefined || x === undefined || y === undefined)
                return null;
              return (
                // Right of the last point, clear of the line.
                <text x={x + 8} y={y + 4} textAnchor="start" fontSize={12} fontWeight={700} fill={LABEL}>
                  {formatWon(value, lang)}
                </text>
              );
            }}
          />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  );
}
