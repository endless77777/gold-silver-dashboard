"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { METALS } from "@/lib/constants";
import { formatFullDate, formatNumber } from "@/lib/format";
import type { HistoryPoint, HistoryRange } from "@/types/metals";

interface CombinedMetalChartProps {
  gold: HistoryPoint[];
  silver: HistoryPoint[];
  unit: string;
  range: HistoryRange;
  rangeLabel: string;
}

type CombinedPoint = {
  date: string;
  gold?: number;
  silver?: number;
  goldMa7?: number;
  silverMa7?: number;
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

function movingAverage(data: HistoryPoint[], index: number): number {
  const window = data.slice(Math.max(0, index - 6), index + 1);
  const average = window.reduce((sum, item) => sum + item.price, 0) / window.length;
  return Math.round(average * 100) / 100;
}

function mergeHistory(gold: HistoryPoint[], silver: HistoryPoint[]) {
  const points = new Map<string, CombinedPoint>();

  gold.forEach((point, index) => {
    points.set(point.date, {
      ...points.get(point.date),
      date: point.date,
      gold: point.price,
      goldMa7: movingAverage(gold, index),
    });
  });
  silver.forEach((point, index) => {
    points.set(point.date, {
      ...points.get(point.date),
      date: point.date,
      silver: point.price,
      silverMa7: movingAverage(silver, index),
    });
  });

  return Array.from(points.values()).sort((left, right) =>
    left.date.localeCompare(right.date),
  );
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

function ExtremePill({
  label,
  value,
  color,
}: {
  label: string;
  value: number | null;
  color: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: color }}
      />
      {label} {typeof value === "number" ? formatNumber(value) : "暂无"}
    </span>
  );
}

function CombinedTooltip({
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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-lg">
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

export default function CombinedMetalChart({
  gold,
  silver,
  unit,
  range,
  rangeLabel,
}: CombinedMetalChartProps) {
  const data = mergeHistory(gold, silver);
  const goldExtremes = getExtremes(gold);
  const silverExtremes = getExtremes(silver);

  return (
    <section className="rounded-[22px] border border-white/70 bg-white/90 p-4 shadow-[0_24px_70px_rgba(15,23,42,0.07)] backdrop-blur-xl sm:p-5 lg:col-span-2">
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">
            黄金白银合并走势图
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {rangeLabel}走势，单位 {unit}，最高/最低点以圆点标记。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExtremePill
            color={METALS.gold.chartColor}
            label="黄金高"
            value={goldExtremes.max?.price ?? null}
          />
          <ExtremePill
            color="#92400e"
            label="黄金低"
            value={goldExtremes.min?.price ?? null}
          />
          <ExtremePill
            color={METALS.silver.chartColor}
            label="白银高"
            value={silverExtremes.max?.price ?? null}
          />
          <ExtremePill
            color="#475569"
            label="白银低"
            value={silverExtremes.min?.price ?? null}
          />
        </div>
      </div>

      {data.length > 0 ? (
        <div className="h-[380px] w-full min-w-0">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart
              data={data}
              margin={{ bottom: 24, left: 2, right: 18, top: 24 }}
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
                yAxisId="gold"
                domain={["auto", "auto"]}
                tick={{ fill: "#b7791f", fontSize: 12 }}
                tickFormatter={(value) => formatNumber(Number(value), 0)}
                tickLine={false}
                width={72}
              />
              <YAxis
                yAxisId="silver"
                domain={["auto", "auto"]}
                orientation="right"
                tick={{ fill: "#64748b", fontSize: 12 }}
                tickFormatter={(value) => formatNumber(Number(value), 1)}
                tickLine={false}
                width={66}
              />
              <Tooltip
                content={(props) => (
                  <CombinedTooltip
                    active={props.active}
                    label={String(props.label ?? "")}
                    payload={props.payload as
                      | readonly TooltipPayload[]
                      | undefined}
                    unit={unit}
                  />
                )}
              />
              <Legend />
              <Line
                activeDot={{ r: 5, strokeWidth: 0 }}
                connectNulls
                dataKey="gold"
                dot={false}
                isAnimationActive={false}
                name="黄金"
                stroke={METALS.gold.chartColor}
                strokeLinecap="round"
                strokeWidth={2.5}
                type="monotone"
                yAxisId="gold"
              />
              <Line
                connectNulls
                dataKey="goldMa7"
                dot={false}
                isAnimationActive={false}
                name="黄金7日均线"
                stroke={METALS.gold.averageColor}
                strokeDasharray="6 5"
                strokeLinecap="round"
                strokeWidth={2}
                type="monotone"
                yAxisId="gold"
              />
              <Line
                activeDot={{ r: 5, strokeWidth: 0 }}
                connectNulls
                dataKey="silver"
                dot={false}
                isAnimationActive={false}
                name="白银"
                stroke={METALS.silver.chartColor}
                strokeLinecap="round"
                strokeWidth={2.5}
                type="monotone"
                yAxisId="silver"
              />
              <Line
                connectNulls
                dataKey="silverMa7"
                dot={false}
                isAnimationActive={false}
                name="白银7日均线"
                stroke={METALS.silver.averageColor}
                strokeDasharray="6 5"
                strokeLinecap="round"
                strokeWidth={2}
                type="monotone"
                yAxisId="silver"
              />
              {goldExtremes.max ? (
                <ReferenceDot
                  fill={METALS.gold.chartColor}
                  ifOverflow="extendDomain"
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={goldExtremes.max.date}
                  y={goldExtremes.max.price}
                  yAxisId="gold"
                />
              ) : null}
              {goldExtremes.min ? (
                <ReferenceDot
                  fill="#92400e"
                  ifOverflow="extendDomain"
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={goldExtremes.min.date}
                  y={goldExtremes.min.price}
                  yAxisId="gold"
                />
              ) : null}
              {silverExtremes.max ? (
                <ReferenceDot
                  fill={METALS.silver.chartColor}
                  ifOverflow="extendDomain"
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={silverExtremes.max.date}
                  y={silverExtremes.max.price}
                  yAxisId="silver"
                />
              ) : null}
              {silverExtremes.min ? (
                <ReferenceDot
                  fill="#475569"
                  ifOverflow="extendDomain"
                  r={4}
                  stroke="#ffffff"
                  strokeWidth={2}
                  x={silverExtremes.min.date}
                  y={silverExtremes.min.price}
                  yAxisId="silver"
                />
              ) : null}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-[380px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
          暂无可合并展示的历史价格数据。
        </div>
      )}
    </section>
  );
}
