import type { HistoryRange, MetalKey } from "@/types/metals";

export const REALTIME_CACHE_SECONDS = 60;
export const HISTORY_CACHE_SECONDS = 60 * 60 * 24;
export const DEFAULT_GOLD_API_BASE_URL = "https://www.goldapi.io/api";
export const DEFAULT_METAL_SENTINEL_BASE_URL =
  "https://metal-sentinel.p.rapidapi.com";
export const DEFAULT_RAPIDAPI_HOST = "metal-sentinel.p.rapidapi.com";
export const TROY_OUNCE_TO_GRAM = 31.1035;
export const PRICE_CHANGE_TIMEZONE = "Asia/Shanghai" as const;
export const GOLD_AVERAGE_COLOR = "#f4a7a3";
export const SILVER_AVERAGE_COLOR = "#9bd8b6";

export const HISTORY_RANGE_CONFIG: Record<
  HistoryRange,
  { label: string; days: number }
> = {
  "1w": { label: "一星期", days: 7 },
  "1m": { label: "一个月", days: 31 },
  "3m": { label: "三个月", days: 92 },
  "6m": { label: "半年", days: 183 },
  "1y": { label: "一年", days: 366 },
};

export const HISTORY_RANGE_OPTIONS: HistoryRange[] = [
  "1w",
  "1m",
  "3m",
  "6m",
  "1y",
];

export const METALS: Record<
  MetalKey,
  {
    symbol: "XAU" | "XAG";
    name: string;
    chartColor: string;
    averageColor: string;
    accentClassName: string;
  }
> = {
  gold: {
    symbol: "XAU",
    name: "黄金",
    chartColor: "#d99a21",
    averageColor: GOLD_AVERAGE_COLOR,
    accentClassName: "border-amber-200 bg-amber-50 text-amber-700",
  },
  silver: {
    symbol: "XAG",
    name: "白银",
    chartColor: "#7c8797",
    averageColor: SILVER_AVERAGE_COLOR,
    accentClassName: "border-slate-200 bg-slate-100 text-slate-700",
  },
};
