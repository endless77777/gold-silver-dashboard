import { TROY_OUNCE_TO_GRAM } from "@/lib/constants";

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCny(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number, fractionDigits = 2): string {
  return new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatSignedNumber(value: number | null): string {
  if (typeof value !== "number") {
    return "暂无";
  }

  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value)}`;
}

export function formatPercent(value: number | null): string {
  if (typeof value !== "number") {
    return "暂无";
  }

  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

export function formatChartDate(value: string): string {
  return value.slice(5);
}

export function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(`${value}T00:00:00`));
}

export function usdPerOunceToCnyPerGram(
  usdPerOunce: number,
  usdCnyRate: number,
): number {
  // 元/克 = 美元/盎司 x 美元兑人民币汇率 / 31.1035
  return (usdPerOunce * usdCnyRate) / TROY_OUNCE_TO_GRAM;
}
