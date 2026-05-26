"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatFullDate, formatNumber } from "@/lib/format";
import type { HistoryPoint, HistoryRange } from "@/types/metals";

interface MetalChartProps {
  title: string;
  data: HistoryPoint[];
  color: string;
  averageColor: string;
  unit: string;
  range: HistoryRange;
  rangeLabel: string;
}

type ChartPoint = HistoryPoint & {
  ma7?: number;
};

type TooltipPayload = {
  dataKey?: string;
  value?: number | string;
  color?: string;
  name?: string;
};

function formatAxisDate(value: string, range: HistoryRange): string {
  if (range === "1y") {
    return value.slice(0, 7);
  }

  return value.slice(5);
}

function withMovingAverage(data: HistoryPoint[]): ChartPoint[] {
  return data.map((point, index) => {
    const window = data.slice(Math.max(0, index - 6), index + 1);
    const average =
      window.reduce((sum, item) => sum + item.price, 0) / window.length;

    return {
      ...point,
      ma7: Math.round(average * 100) / 100,
    };
  });
}

function getExtremes(data: HistoryPoint[]) {
  if (data.length === 0) {
    return { max: null, min: null };
  }

  return data.reduce(
    (result, point) => ({
      max: point.price > result.max.price ? point : result.max,
      min: point.price < result.min.price ? point : result.min,
    }),
    { max: data[0], min: data[0] },
  );
}

function ChartTooltip({
  active,
  label,
  payload,
  unit,
}: {
  active?: boolean;
  label?: string;
  payload?: readonly TooltipPayload[];
  unit: string;
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-lg">
      <p className="font-medium text-slate-800">
        {label ? formatFullDate(label) : ""}
      </p>
      <div className="mt-2 space-y-1">
        {payload.map((item) => {
          const value = Number(item.value);
          return (
            <p className="text-slate-600" key={item.dataKey}>
              <span style={{ color: item.color }}>●</span> {item.name}：
              {Number.isFinite(value) ? formatNumber(value) : "暂无"} {unit}
            </p>
          );
        })}
      </div>
    </div>
  );
}

export default function MetalChart({
  title,
  data,
  color,
  averageColor,
  unit,
  range,
  rangeLabel,
}: MetalChartProps) {
  const chartData = withMovingAverage(data);
  const { max, min } = getExtremes(data);

  return (
    <section className="rounded-[20px] border border-white/70 bg-white/90 p-4 shadow-[0_24px_70px_rgba(15,23,42,0.07)] backdrop-blur-xl sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {rangeLabel}走势，单位 {unit}
          </p>
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="h-[342px] w-full min-w-0">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart
              data={chartData}
              margin={{ bottom: 24, left: 2, right: 18, top: 30 }}
            >
              <CartesianGrid stroke="#edf0f5" strokeDasharray="4 5" />
              <XAxis
                dataKey="date"
                interval="preserveStartEnd"
                minTickGap={range === "1y" ? 42 : 24}
                tick={{ fill: "#64748b", fontSize: 12 }}
                tickFormatter={(value) => formatAxisDate(String(value), range)}
                tickLine={false}
              />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fill: "#64748b", fontSize: 12 }}
                tickFormatter={(value) => formatNumber(Number(value), 0)}
                tickLine={false}
                width={72}
              />
              <Tooltip
                content={(props) => (
                  <ChartTooltip
                    active={props.active}
                    label={String(props.label ?? "")}
                    payload={props.payload as
                      | readonly TooltipPayload[]
                      | undefined}
                    unit={unit}
                  />
                )}
              />
              <Line
                activeDot={{ r: 5, strokeWidth: 0 }}
                dataKey="price"
                dot={false}
                isAnimationActive={false}
                name="价格"
                stroke={color}
                strokeLinecap="round"
                strokeWidth={2.6}
                type="monotone"
              />
              <Line
                dataKey="ma7"
                dot={false}
                isAnimationActive={false}
                name="7日均线"
                stroke={averageColor}
                strokeDasharray="6 5"
                strokeLinecap="round"
                strokeWidth={2}
                type="monotone"
              />
              {max ? (
                <ReferenceDot
                  fill={color}
                  ifOverflow="extendDomain"
                  label={{
                    value: `高 ${formatNumber(max.price)}`,
                    position: "top",
                    fill: "#0f172a",
                    fontSize: 12,
                  }}
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={max.date}
                  y={max.price}
                />
              ) : null}
              {min ? (
                <ReferenceDot
                  fill="#64748b"
                  ifOverflow="extendDomain"
                  label={{
                    value: `低 ${formatNumber(min.price)}`,
                    position: "top",
                    offset: 22,
                    fill: "#0f172a",
                    fontSize: 12,
                  }}
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={min.date}
                  y={min.price}
                />
              ) : null}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-[342px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
          暂无该区间历史价格数据。
        </div>
      )}
    </section>
  );
}
