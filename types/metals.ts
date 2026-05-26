export type MetalKey = "gold" | "silver";

export type MetalSymbol = "XAU" | "XAG";

export type DataSourceType = "mock" | "api";

export type HistoryRange = "1w" | "1m" | "3m" | "6m" | "1y";

export interface MetalPrice {
  symbol: MetalSymbol;
  name: string;
  price: number;
  priceCnyPerGram: number | null;
  change: number | null;
  changePercent: number | null;
}

export interface HistoryPoint {
  date: string;
  price: number;
}

export type MetalPrices = Record<MetalKey, MetalPrice>;

export type MetalHistory = Record<MetalKey, HistoryPoint[]>;

export interface MetalsSource {
  type: DataSourceType;
  name: string;
  note?: string;
}

export interface CurrencyConversion {
  usdCnyRate: number | null;
  updatedAt: string | null;
  formula: string;
  source: string;
}

export interface ChangeBasis {
  timezone: "Asia/Shanghai";
  baseTime: string;
  label: string;
}

export interface HistoryRangeInfo {
  value: HistoryRange;
  label: string;
  days: number;
}

export interface MetalsApiResponse {
  updatedAt: string;
  unit: "USD/oz";
  cnyUnit: "CNY/g";
  prices: MetalPrices;
  history: MetalHistory;
  historyRange: HistoryRangeInfo;
  conversion: CurrencyConversion;
  changeBasis: ChangeBasis;
  source: MetalsSource;
}

export interface MetalsApiErrorResponse {
  error: {
    code: string;
    message: string;
    detail?: string;
    status: number;
  };
}
