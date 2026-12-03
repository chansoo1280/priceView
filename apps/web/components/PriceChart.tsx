"use client";
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatWon, monthLabel } from "@/lib/format";
import type { MonthPoint } from "@/lib/queries";

const INK = "#2c3e50";
const SEOUL = "#a9b1ba";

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
  const data: Row[] = points.map((p, i) => ({
    label: monthLabel(p.month),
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
        <CartesianGrid vertical={false} stroke="#d6d9de" />
        <XAxis
          dataKey="label"
          ticks={ticks}
          interval={0}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 12, fill: "#4b4b4b" }}
        />
        <YAxis hide domain={["dataMin - 100", "dataMax + 100"]} />
        <Tooltip
          position={{ y: 0 }}
          cursor={{ stroke: "#9aa3ad", strokeDasharray: "3 3" }}
          isAnimationActive={false}
          content={({ active, label }) => {
            // Look the month up by label: Recharts sends no payload for a month with no values,
            // and that month should still say "조사 없음".
            const row = data.find((d) => d.label === label);
            if (!active || !row) return null;
            return (
              <div
                style={{
                  padding: "6px 10px",
                  borderRadius: 10,
                  background: "#fff",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "#4b4b4b",
                }}
              >
                <strong>{row.label}</strong>{" "}
                {row.price === null ? "조사 없음" : `${formatWon(row.price)}원`}
                {seoul && row.seoul !== null && (
                  <div style={{ color: "#7a7a7a" }}>서울 전체 {formatWon(row.seoul)}원</div>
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
          stroke={INK}
          strokeWidth={3}
          connectNulls={false}
          isAnimationActive={false}
          activeDot={{ r: 6, fill: INK, stroke: "#fff", strokeWidth: 2 }}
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
                stroke={INK}
                strokeWidth={2}
                fill={hollow ? "#fff" : INK}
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
                <text x={x + 8} y={y + 4} textAnchor="start" fontSize={12} fontWeight={700} fill="#9f2c2c">
                  {formatWon(value)}
                </text>
              );
            }}
          />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  );
}
