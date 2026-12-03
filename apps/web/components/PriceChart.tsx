"use client";
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { formatWon, monthLabel } from "@/lib/format";
import type { MonthPoint } from "@/lib/queries";

/**
 * 6-month line (docs/web-plan.md 3): thick line, last value in bold, no tooltip, no y axis.
 * A month still being collected gets a hollow dot.
 */
export default function PriceChart({ points, partialMonth }: { points: MonthPoint[]; partialMonth: string | null }) {
  const data = points.map((p) => ({ label: monthLabel(p.month), month: p.month, price: p.price }));
  const lastIndex = data.findLastIndex((d) => d.price !== null);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 28, right: 28, bottom: 4, left: 28 }}>
        <CartesianGrid vertical={false} stroke="#d6d9de" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#4b4b4b" }} />
        <YAxis hide domain={["dataMin - 100", "dataMax + 100"]} />
        <Line
          type="monotone"
          dataKey="price"
          stroke="#2c3e50"
          strokeWidth={3}
          connectNulls={false}
          isAnimationActive={false}
          dot={(props: { cx?: number; cy?: number; index?: number; payload?: { month: string } }) => {
            const hollow = props.payload?.month === partialMonth;
            return (
              <circle
                key={props.index}
                cx={props.cx}
                cy={props.cy}
                r={4}
                stroke="#2c3e50"
                strokeWidth={2}
                fill={hollow ? "#fff" : "#2c3e50"}
              />
            );
          }}
        >
          <LabelList
            dataKey="price"
            position="top"
            content={(props) => {
              const { x, y, value, index } = props as { x?: number; y?: number; value?: number; index?: number };
              if (value === null || value === undefined || x === undefined || y === undefined) return null;
              const last = index === lastIndex;
              return (
                <text
                  x={x}
                  y={y - 10}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={last ? 700 : 400}
                  fill={last ? "#9f2c2c" : "#4b4b4b"}
                >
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
