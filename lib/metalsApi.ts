import "server-only";

import {
  DEFAULT_GOLD_API_BASE_URL,
  DEFAULT_METAL_SENTINEL_BASE_URL,
  DEFAULT_RAPIDAPI_HOST,
  HISTORY_CACHE_SECONDS,
  HISTORY_RANGE_CONFIG,
  METALS,
  PRICE_CHANGE_TIMEZONE,
  REALTIME_CACHE_SECONDS,
} from "@/lib/constants";
import { usdPerOunceToCnyPerGram } from "@/lib/format";
import type {
  ChangeBasis,
  CurrencyConversion,
  HistoryPoint,
  HistoryRange,
  HistoryRangeInfo,
  MetalHistory,
  MetalKey,
  MetalPrice,
  MetalPrices,
  MetalSymbol,
  MetalsApiErrorResponse,
  MetalsApiResponse,
} from "@/types/metals";

type MetalsApiProvider = "goldapi" | "metal-sentinel";
type MetalSentinelSymbol = "AU" | "AG";
type UnknownRecord = Record<string, unknown>;

type GoldApiQuote = {
  price?: number | string;
  ask?: number | string;
  bid?: number | string;
  ch?: number | string;
  chp?: number | string;
  change?: number | string;
  changePercent?: number | string;
  prev_close_price?: number | string;
  previous_close?: number | string;
  error?: string;
  message?: string;
};

type CacheEntry<T> = {
  key: string;
  value: T;
  expiresAt: number;
};

type RealtimeBundle = {
  prices: MetalPrices;
  conversion: CurrencyConversion;
  changeBasis: ChangeBasis;
};

type UsdCnyRateResult = {
  rate: number;
  source: string;
  updatedAt: string | null;
};

type ExchangeRateApiResponse = {
  result?: string;
  provider?: string;
  time_last_update_utc?: string;
  rates?: Record<string, number>;
};

const METAL_SENTINEL_SYMBOLS: Record<MetalKey, MetalSentinelSymbol> = {
  gold: "AU",
  silver: "AG",
};

export class MetalsDataError extends Error {
  code: string;
  status: number;
  detail?: string;

  constructor(code: string, message: string, status = 500, detail?: string) {
    super(message);
    this.name = "MetalsDataError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

let realtimeCache: CacheEntry<RealtimeBundle> | null = null;
const historyCache = new Map<string, CacheEntry<MetalHistory>>();

export async function getMetalsDashboardData(
  range: HistoryRange = "1m",
): Promise<MetalsApiResponse> {
  const useMockData = isMockDataEnabled();
  const provider = getProvider();
  const selectedRange = normalizeHistoryRange(range);
  const [realtime, history] = await Promise.all([
    getRealtimeBundle(useMockData, provider),
    getHistory(useMockData, provider, selectedRange),
  ]);

  return {
    updatedAt: new Date().toISOString(),
    unit: "USD/oz",
    cnyUnit: "CNY/g",
    prices: realtime.prices,
    history,
    historyRange: getHistoryRangeInfo(selectedRange),
    conversion: realtime.conversion,
    changeBasis: realtime.changeBasis,
    source: {
      type: useMockData ? "mock" : "api",
      name: useMockData ? "模拟数据" : getProviderDisplayName(provider),
      note: useMockData
        ? "当前 USE_MOCK_DATA=true，页面展示的是本地模拟行情。"
        : "第三方接口请求仅在服务端执行，API Key 不会暴露给前端。",
    },
  };
}

export function normalizeHistoryRange(value: unknown): HistoryRange {
  return value === "1w" ||
    value === "3m" ||
    value === "6m" ||
    value === "1y"
    ? value
    : "1m";
}

export function toMetalsApiErrorResponse(
  error: unknown,
): { body: MetalsApiErrorResponse; status: number } {
  if (error instanceof MetalsDataError) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.message,
          detail: error.detail,
          status: error.status,
        },
      },
    };
  }

  return {
    status: 500,
    body: {
      error: {
        code: "UNKNOWN_ERROR",
        message: "获取贵金属价格时发生未知错误。",
        detail: error instanceof Error ? error.message : String(error),
        status: 500,
      },
    },
  };
}

async function getRealtimeBundle(
  useMockData: boolean,
  provider: MetalsApiProvider,
): Promise<RealtimeBundle> {
  const cacheKey = `${provider}:${useMockData ? "mock" : "api"}`;
  const cached = readSingleCache(realtimeCache, cacheKey);
  if (cached) {
    return cached;
  }

  const value = useMockData
    ? buildMockRealtimeBundle()
    : await fetchProviderRealtimeBundle(provider);

  // 实时价格、北京时间 00:00 基准价和 USD/CNY 汇率一起缓存 60 秒，减少第三方调用。
  realtimeCache = {
    key: cacheKey,
    value,
    expiresAt: Date.now() + REALTIME_CACHE_SECONDS * 1000,
  };

  return value;
}

async function getHistory(
  useMockData: boolean,
  provider: MetalsApiProvider,
  range: HistoryRange,
): Promise<MetalHistory> {
  const cacheKey = `${provider}:${useMockData ? "mock" : "api"}:${range}`;
  const cached = readMapCache(historyCache, cacheKey);
  if (cached) {
    return cached;
  }

  const value = useMockData
    ? buildMockHistory(range)
    : await fetchProviderHistory(provider, range);

  // 历史走势按区间分别缓存 24 小时，避免用户切换区间时反复打第三方历史接口。
  historyCache.set(cacheKey, {
    key: cacheKey,
    value,
    expiresAt: Date.now() + HISTORY_CACHE_SECONDS * 1000,
  });

  return value;
}

function readSingleCache<T>(
  entry: CacheEntry<T> | null,
  key: string,
): T | null {
  if (!entry || entry.key !== key || entry.expiresAt <= Date.now()) {
    return null;
  }

  return entry.value;
}

function readMapCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
): T | null {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  return entry.value;
}

async function fetchProviderRealtimeBundle(
  provider: MetalsApiProvider,
): Promise<RealtimeBundle> {
  if (provider === "metal-sentinel") {
    return fetchMetalSentinelRealtimeBundle();
  }

  return fetchGoldApiRealtimeBundle();
}

async function fetchProviderHistory(
  provider: MetalsApiProvider,
  range: HistoryRange,
): Promise<MetalHistory> {
  if (provider === "metal-sentinel") {
    return fetchMetalSentinelHistory(range);
  }

  return fetchGoldApiHistory(range);
}

async function fetchGoldApiRealtimeBundle(): Promise<RealtimeBundle> {
  const [gold, silver] = await Promise.all([
    fetchGoldApiQuote("XAU", REALTIME_CACHE_SECONDS),
    fetchGoldApiQuote("XAG", REALTIME_CACHE_SECONDS),
  ]);
  const changeBasis = buildChangeBasis();

  return {
    prices: {
      gold: normalizeGoldApiQuote("gold", gold),
      silver: normalizeGoldApiQuote("silver", silver),
    },
    conversion: buildUnavailableConversion("GoldAPI.io 未提供 USD/CNY 汇率。"),
    changeBasis,
  };
}

async function fetchGoldApiHistory(range: HistoryRange): Promise<MetalHistory> {
  const [gold, silver] = await Promise.all([
    fetchGoldApiHistoryForSymbol("gold", range),
    fetchGoldApiHistoryForSymbol("silver", range),
  ]);

  return { gold, silver };
}

async function fetchGoldApiHistoryForSymbol(
  metalKey: MetalKey,
  range: HistoryRange,
): Promise<HistoryPoint[]> {
  const symbol = METALS[metalKey].symbol;
  const dates = getLastDateKeys(HISTORY_RANGE_CONFIG[range].days);
  const points = await mapWithConcurrency(dates, 4, async (date) => {
    try {
      const quote = await fetchGoldApiQuote(
        symbol,
        HISTORY_CACHE_SECONDS,
        date.replaceAll("-", ""),
      );
      return { date, price: extractGoldApiPrice(quote) };
    } catch (error) {
      if (error instanceof MetalsDataError && error.status === 404) {
        return null;
      }

      throw error;
    }
  });

  const filteredPoints = points.filter((point): point is HistoryPoint =>
    Boolean(point),
  );

  if (filteredPoints.length === 0) {
    throw new MetalsDataError(
      "NO_HISTORY_DATA",
      `${METALS[metalKey].name}历史价格为空，请确认第三方历史接口权限是否可用。`,
      502,
    );
  }

  return filteredPoints;
}

async function fetchGoldApiQuote(
  symbol: MetalSymbol,
  revalidateSeconds: number,
  historicalDate?: string,
): Promise<GoldApiQuote> {
  const apiKey = getApiKey();
  const baseUrl = getBaseUrl("goldapi");
  const path = historicalDate
    ? `${symbol}/USD/${historicalDate}`
    : `${symbol}/USD`;
  const url = `${baseUrl}/${path}`;
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      "x-access-token": apiKey,
    },
    next: {
      revalidate: revalidateSeconds,
    },
  });

  if (!response.ok) {
    await raiseFetchError(response);
  }

  const payload = (await response.json()) as GoldApiQuote;
  if (payload.error || payload.message === "Forbidden") {
    throw new MetalsDataError(
      "UPSTREAM_ERROR",
      "第三方贵金属价格接口返回错误。",
      502,
      payload.error ?? payload.message,
    );
  }

  return payload;
}

async function fetchMetalSentinelRealtimeBundle(): Promise<RealtimeBundle> {
  const now = getCurrentUnixSeconds();
  const midnight = getShanghaiMidnightUnixSeconds();
  const [currentGold, currentSilver, midnightGold, midnightSilver] =
    await Promise.all([
      fetchMetalSentinelQuotePrice("gold", now),
      fetchMetalSentinelQuotePrice("silver", now),
      fetchMetalSentinelQuotePrice("gold", midnight),
      fetchMetalSentinelQuotePrice("silver", midnight),
    ]);
  const usdCnyRate = await fetchUsdCnyRate(now, currentGold, currentSilver);

  return {
    prices: {
      gold: buildMetalPrice("gold", currentGold, midnightGold, usdCnyRate.rate),
      silver: buildMetalPrice(
        "silver",
        currentSilver,
        midnightSilver,
        usdCnyRate.rate,
      ),
    },
    conversion: {
      usdCnyRate: usdCnyRate.rate,
      updatedAt: usdCnyRate.updatedAt,
      formula: "元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035",
      source: usdCnyRate.source,
    },
    changeBasis: buildChangeBasis(midnight),
  };
}

async function fetchMetalSentinelHistory(
  range: HistoryRange,
): Promise<MetalHistory> {
  const [gold, silver] = await Promise.all([
    fetchMetalSentinelHistoryForMetal("gold", range),
    fetchMetalSentinelHistoryForMetal("silver", range),
  ]);

  return { gold, silver };
}

async function fetchMetalSentinelQuotePrice(
  metalKey: MetalKey,
  timestamp: number,
  currency = "USD",
): Promise<number> {
  const payload = await fetchMetalSentinelJson(
    "/metal-quote",
    {
      symbol: METAL_SENTINEL_SYMBOLS[metalKey],
      currency,
      timestamp: String(timestamp),
    },
    REALTIME_CACHE_SECONDS,
  );

  return extractMetalSentinelPrice(payload);
}

async function fetchUsdCnyRate(
  timestamp: number,
  currentGoldUsd: number,
  currentSilverUsd: number,
): Promise<UsdCnyRateResult> {
  try {
    return {
      rate: await fetchMetalSentinelUsdCnyRate(timestamp),
      source: "Metal Sentinel forex quote",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    // If the forex endpoint returns an API-level error, derive USD/CNY from
    // simultaneous CNY and USD metal quotes instead of failing the whole page.
  }

  try {
    return {
      rate: await deriveUsdCnyRateFromMetalQuotes(
        timestamp,
        currentGoldUsd,
        currentSilverUsd,
      ),
      source: "Metal Sentinel CNY metal quotes",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    // Final fallback keeps the dashboard usable when RapidAPI forex is down.
  }

  return fetchOpenUsdCnyRate();
}

async function fetchMetalSentinelUsdCnyRate(timestamp: number): Promise<number> {
  const attempts: Record<string, string>[] = [
    { symbol: "USD", currency: "CNY", timestamp: String(timestamp) },
    { base: "USD", quote: "CNY", timestamp: String(timestamp) },
    { from: "USD", to: "CNY", timestamp: String(timestamp) },
    { source: "USD", target: "CNY", timestamp: String(timestamp) },
    { pair: "USDCNY", timestamp: String(timestamp) },
  ];
  let lastError: unknown = null;

  for (const searchParams of attempts) {
    try {
      const payload = await fetchMetalSentinelJson(
        "/forex-quote",
        searchParams,
        REALTIME_CACHE_SECONDS,
      );
      const rate = extractUsdCnyRate(payload);
      if (rate > 0) {
        return rate;
      }
    } catch (error) {
      lastError = error;
      if (!isRetryableParameterError(error)) {
        throw error;
      }
    }
  }

  throw new MetalsDataError(
    "FOREX_RATE_UNAVAILABLE",
    "无法从 Metal Sentinel 获取实时 USD/CNY 汇率，人民币/克换算已停止。",
    502,
    lastError instanceof Error ? lastError.message : String(lastError),
  );
}

async function deriveUsdCnyRateFromMetalQuotes(
  timestamp: number,
  currentGoldUsd: number,
  currentSilverUsd: number,
): Promise<number> {
  const [goldCny, silverCny] = await Promise.all([
    fetchMetalSentinelQuotePrice("gold", timestamp, "CNY"),
    fetchMetalSentinelQuotePrice("silver", timestamp, "CNY"),
  ]);
  const rates = [
    currentGoldUsd > 0 ? goldCny / currentGoldUsd : null,
    currentSilverUsd > 0 ? silverCny / currentSilverUsd : null,
  ].filter((value): value is number => typeof value === "number" && value > 0);

  if (rates.length === 0) {
    throw new MetalsDataError(
      "FOREX_RATE_UNAVAILABLE",
      "无法通过 CNY 贵金属报价反推 USD/CNY 汇率。",
      502,
    );
  }

  return round(
    rates.reduce((sum, value) => sum + value, 0) / rates.length,
    6,
  );
}

async function fetchOpenUsdCnyRate(): Promise<UsdCnyRateResult> {
  const response = await fetch("https://open.er-api.com/v6/latest/USD", {
    next: {
      revalidate: 60 * 60,
    },
  });

  if (!response.ok) {
    throw new MetalsDataError(
      "FOREX_RATE_UNAVAILABLE",
      `公开汇率接口请求失败，HTTP ${response.status}。`,
      502,
    );
  }

  const payload = (await response.json()) as ExchangeRateApiResponse;
  const rate = payload.rates?.CNY;
  if (typeof rate !== "number" || rate <= 0) {
    throw new MetalsDataError(
      "FOREX_RATE_UNAVAILABLE",
      "公开汇率接口没有返回可用的 USD/CNY 汇率。",
      502,
      JSON.stringify(payload).slice(0, 1000),
    );
  }

  return {
    rate: round(rate, 6),
    source: payload.provider ?? "open.er-api.com",
    updatedAt: payload.time_last_update_utc
      ? new Date(payload.time_last_update_utc).toISOString()
      : new Date().toISOString(),
  };
}

async function fetchMetalSentinelHistoryForMetal(
  metalKey: MetalKey,
  range: HistoryRange,
): Promise<HistoryPoint[]> {
  const dates = getLastDateKeys(HISTORY_RANGE_CONFIG[range].days);
  const startDate = dates[0];
  const endDate = dates[dates.length - 1];
  const normalizePoints = (points: HistoryPoint[]) => {
    const deduped = new Map<string, HistoryPoint>();
    points
      .filter((point) => point.date >= startDate && point.date <= endDate)
      .sort((left, right) => left.date.localeCompare(right.date))
      .forEach((point) => {
        deduped.set(point.date, point);
      });

    return Array.from(deduped.values());
  };

  const chunks = chunkDateKeys(dates, 30);
  const chunkPoints = await mapWithConcurrency(chunks, 4, async (chunk) => {
    const payload = await fetchMetalSentinelJson(
      "/metal-history",
      {
        symbol: METAL_SENTINEL_SYMBOLS[metalKey],
        currency: "USD",
        startTime: String(toUnixSecondsAtShanghaiStart(chunk[0])),
        endTime: String(toUnixSecondsAtShanghaiEnd(chunk[chunk.length - 1])),
        limit: String(Math.min(chunk.length, 30)),
      },
      HISTORY_CACHE_SECONDS,
    );
    return extractHistoryPoints(payload);
  });
  const result = normalizePoints(chunkPoints.flat());

  if (result.length === 0) {
    throw new MetalsDataError(
      "NO_HISTORY_DATA",
      `${METALS[metalKey].name}历史价格为空，请确认 Metal Sentinel 历史接口是否返回数据。`,
      502,
    );
  }

  return result;
}

async function fetchMetalSentinelJson(
  endpoint: string,
  searchParams: Record<string, string>,
  revalidateSeconds: number,
): Promise<unknown> {
  const apiKey = getApiKey();
  const baseUrl = getBaseUrl("metal-sentinel");
  const url = new URL(endpoint, baseUrl);
  Object.entries(searchParams).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": getRapidApiHost(),
    },
    next: {
      revalidate: revalidateSeconds,
    },
  });

  if (!response.ok) {
    await raiseFetchError(response);
  }

  const payload = await response.json();
  if (isErrorPayload(payload)) {
    throw new MetalsDataError(
      "UPSTREAM_ERROR",
      "Metal Sentinel 返回错误。",
      502,
      JSON.stringify(payload),
    );
  }

  return payload;
}

async function raiseFetchError(response: Response): Promise<never> {
  const detail = await response.text().catch(() => "");

  if (response.status === 401 || response.status === 403) {
    throw new MetalsDataError(
      "API_KEY_INVALID",
      "第三方 API Key 无效，或当前套餐没有权限访问该接口。",
      response.status,
      detail,
    );
  }

  if (response.status === 429) {
    throw new MetalsDataError(
      "API_QUOTA_EXCEEDED",
      "第三方 API 额度可能已经用完，请稍后重试或升级接口套餐。",
      429,
      detail,
    );
  }

  throw new MetalsDataError(
    response.status === 404 ? "UPSTREAM_NOT_FOUND" : "UPSTREAM_ERROR",
    `第三方贵金属价格接口请求失败，HTTP ${response.status}。`,
    response.status === 404 ? 404 : 502,
    detail,
  );
}

function normalizeGoldApiQuote(
  metalKey: MetalKey,
  quote: GoldApiQuote,
): MetalPrice {
  const price = extractGoldApiPrice(quote);
  const previousClose = toNumber(quote.prev_close_price ?? quote.previous_close);
  const explicitChange = toNumber(quote.ch ?? quote.change);
  const change =
    explicitChange ??
    (typeof previousClose === "number" ? price - previousClose : null);
  const explicitChangePercent = toNumber(quote.chp ?? quote.changePercent);
  const changePercent =
    explicitChangePercent ??
    (typeof previousClose === "number" && previousClose !== 0
      ? ((change ?? 0) / previousClose) * 100
      : null);

  return {
    symbol: METALS[metalKey].symbol,
    name: METALS[metalKey].name,
    price: round(price),
    priceCnyPerGram: null,
    change: typeof change === "number" ? round(change) : null,
    changePercent:
      typeof changePercent === "number" ? round(changePercent) : null,
  };
}

function buildMetalPrice(
  metalKey: MetalKey,
  currentPrice: number,
  basePrice: number,
  usdCnyRate: number | null,
): MetalPrice {
  const change = currentPrice - basePrice;

  return {
    symbol: METALS[metalKey].symbol,
    name: METALS[metalKey].name,
    price: round(currentPrice),
    priceCnyPerGram:
      typeof usdCnyRate === "number"
        ? round(usdPerOunceToCnyPerGram(currentPrice, usdCnyRate))
        : null,
    change: round(change),
    changePercent: basePrice > 0 ? round((change / basePrice) * 100) : null,
  };
}

function extractGoldApiPrice(quote: GoldApiQuote): number {
  const price = toNumber(quote.price ?? quote.ask ?? quote.bid);
  if (typeof price !== "number" || Number.isNaN(price)) {
    throw new MetalsDataError(
      "INVALID_UPSTREAM_DATA",
      "第三方接口没有返回可用的价格字段。",
      502,
      JSON.stringify(quote),
    );
  }

  return round(price);
}

function extractMetalSentinelPrice(payload: unknown): number {
  const price = findPositiveNumericValue(payload, [
    "price",
    "price_ounce",
    "price_oz",
    "priceTroyOunce",
    "price_troy_ounce",
    "ask",
    "bid",
    "close",
    "value",
  ]);

  if (typeof price !== "number") {
    throw new MetalsDataError(
      "INVALID_UPSTREAM_DATA",
      "Metal Sentinel 没有返回可用的美元/盎司价格字段。",
      502,
      JSON.stringify(payload).slice(0, 1000),
    );
  }

  return round(price);
}

function extractUsdCnyRate(payload: unknown): number {
  const rate = findPositiveNumericValue(payload, [
    "USDCNY",
    "CNY",
    "rate",
    "exchangeRate",
    "exchange_rate",
    "price",
    "close",
    "value",
    "ask",
    "bid",
  ]);

  if (typeof rate !== "number") {
    throw new MetalsDataError(
      "INVALID_FOREX_DATA",
      "Metal Sentinel 没有返回可用的 USD/CNY 实时汇率字段。",
      502,
      JSON.stringify(payload).slice(0, 1000),
    );
  }

  return round(rate, 6);
}

function extractHistoryPoints(payload: unknown): HistoryPoint[] {
  const arrays = collectArrays(payload);
  const points: HistoryPoint[] = [];

  arrays.forEach((items) => {
    items.forEach((item) => {
      if (!isRecord(item)) {
        return;
      }

      const date = extractDateValue(item);
      const price = findPositiveNumericValue(item, [
        "close",
        "c",
        "price",
        "price_ounce",
        "price_oz",
        "priceTroyOunce",
        "price_troy_ounce",
        "value",
        "open",
        "o",
        "high",
        "h",
        "low",
        "l",
      ]);

      if (date && typeof price === "number") {
        points.push({ date, price: round(price) });
      }
    });
  });

  return points;
}

function collectArrays(value: unknown): unknown[][] {
  if (Array.isArray(value)) {
    return [value, ...value.flatMap((item) => collectArrays(item))];
  }

  if (!isRecord(value)) {
    return [];
  }

  return Object.values(value).flatMap((item) => collectArrays(item));
}

function extractDateValue(record: UnknownRecord): string | null {
  const raw =
    record.date ??
    record.day ??
    record.datetime ??
    record.timestamp ??
    record.time ??
    record.created_at;

  if (typeof raw === "string") {
    const match = raw.match(/\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : null;
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    const timestamp = raw > 10_000_000_000 ? raw : raw * 1000;
    return getDateKeyInTimeZone(new Date(timestamp));
  }

  return null;
}

function findPositiveNumericValue(value: unknown, keys: string[]): number | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPositiveNumericValue(item, keys);
      if (typeof found === "number") {
        return found;
      }
    }

    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  for (const key of keys) {
    const found = toNumber(value[key]);
    if (typeof found === "number" && found > 0) {
      return found;
    }
  }

  for (const item of Object.values(value)) {
    const found = findPositiveNumericValue(item, keys);
    if (typeof found === "number") {
      return found;
    }
  }

  return null;
}

function findNumericValue(value: unknown, keys: string[]): number | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findNumericValue(item, keys);
      if (typeof found === "number") {
        return found;
      }
    }

    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  for (const key of keys) {
    const found = toNumber(value[key]);
    if (typeof found === "number") {
      return found;
    }
  }

  for (const item of Object.values(value)) {
    const found = findNumericValue(item, keys);
    if (typeof found === "number") {
      return found;
    }
  }

  return null;
}

function isRetryableParameterError(error: unknown): boolean {
  return (
    error instanceof MetalsDataError &&
    (error.status === 400 ||
      error.status === 404 ||
      error.status === 422 ||
      error.code === "INVALID_FOREX_DATA")
  );
}

function isErrorPayload(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  return Boolean(value.error || value.message === "Forbidden");
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function isMockDataEnabled(): boolean {
  return process.env.USE_MOCK_DATA?.toLowerCase() !== "false";
}

function getProvider(): MetalsApiProvider {
  const provider = process.env.METALS_API_PROVIDER?.trim().toLowerCase();
  if (provider === "metal-sentinel" || provider === "metalsentinel") {
    return "metal-sentinel";
  }

  if (provider === "goldapi" || provider === "gold-api") {
    return "goldapi";
  }

  const baseUrl = process.env.METALS_API_BASE_URL?.toLowerCase() ?? "";
  if (baseUrl.includes("metal-sentinel") || baseUrl.includes("rapidapi")) {
    return "metal-sentinel";
  }

  return "goldapi";
}

function getProviderDisplayName(provider: MetalsApiProvider): string {
  return provider === "metal-sentinel" ? "Metal Sentinel" : "GoldAPI.io";
}

function getApiKey(): string {
  const apiKey = process.env.METALS_API_KEY?.trim();
  if (!apiKey) {
    throw new MetalsDataError(
      "API_KEY_MISSING",
      "缺少 METALS_API_KEY。请在 .env.local 或 Vercel Environment Variables 中配置 API Key。",
      500,
    );
  }

  return apiKey;
}

function getBaseUrl(provider: MetalsApiProvider): string {
  const raw =
    process.env.METALS_API_BASE_URL ||
    (provider === "metal-sentinel"
      ? DEFAULT_METAL_SENTINEL_BASE_URL
      : DEFAULT_GOLD_API_BASE_URL);
  const withProtocol = raw.startsWith("//") ? `https:${raw}` : raw;
  return withProtocol.replace(/\/+$/, "");
}

function getRapidApiHost(): string {
  return process.env.RAPIDAPI_HOST?.trim().replace(/['"\\]/g, "") ||
    DEFAULT_RAPIDAPI_HOST;
}

function buildMockRealtimeBundle(): RealtimeBundle {
  const usdCnyRate = 7.23 + Math.sin(Date.now() / 3_600_000) * 0.02;
  const history = buildMockHistory("1m");
  const changeBasis = buildChangeBasis();

  return {
    prices: {
      gold: buildMockPrice("gold", history.gold, usdCnyRate),
      silver: buildMockPrice("silver", history.silver, usdCnyRate),
    },
    conversion: {
      usdCnyRate: round(usdCnyRate, 6),
      updatedAt: new Date().toISOString(),
      formula: "元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035",
      source: "模拟 USD/CNY 汇率",
    },
    changeBasis,
  };
}

function buildMockPrice(
  metalKey: MetalKey,
  history: HistoryPoint[],
  usdCnyRate: number,
): MetalPrice {
  const latest = history.at(-1)?.price ?? (metalKey === "gold" ? 2350 : 31);
  const base = history.at(-2)?.price ?? latest;
  const minuteBucket = Math.floor(Date.now() / (60 * 1000));
  const liveDrift =
    Math.sin(minuteBucket / (metalKey === "gold" ? 7 : 5)) *
    (metalKey === "gold" ? 4.8 : 0.12);

  return buildMetalPrice(metalKey, latest + liveDrift, base, usdCnyRate);
}

function buildMockHistory(range: HistoryRange): MetalHistory {
  return {
    gold: generateMockSeries("gold", range),
    silver: generateMockSeries("silver", range),
  };
}

function generateMockSeries(
  metalKey: MetalKey,
  range: HistoryRange,
): HistoryPoint[] {
  const dates = getLastDateKeys(HISTORY_RANGE_CONFIG[range].days);
  const base = metalKey === "gold" ? 2350 : 31;
  const dailyTrend = metalKey === "gold" ? 1.7 : 0.045;
  const waveSize = metalKey === "gold" ? 28 : 0.55;
  const noiseSize = metalKey === "gold" ? 8 : 0.16;

  return dates.map((date, index) => {
    const wave = Math.sin(index / 3.2) * waveSize;
    const noise = seededNoise(`${metalKey}-${date}`) * noiseSize;
    const price = base + (index - dates.length + 1) * dailyTrend + wave + noise;
    return { date, price: round(price) };
  });
}

function getHistoryRangeInfo(range: HistoryRange): HistoryRangeInfo {
  return {
    value: range,
    label: HISTORY_RANGE_CONFIG[range].label,
    days: HISTORY_RANGE_CONFIG[range].days,
  };
}

function buildUnavailableConversion(source: string): CurrencyConversion {
  return {
    usdCnyRate: null,
    updatedAt: null,
    formula: "元/克 = 美元/盎司 × 美元兑人民币汇率 ÷ 31.1035",
    source,
  };
}

function buildChangeBasis(timestamp = getShanghaiMidnightUnixSeconds()): ChangeBasis {
  return {
    timezone: PRICE_CHANGE_TIMEZONE,
    baseTime: new Date(timestamp * 1000).toISOString(),
    label: "北京时间当日 00:00",
  };
}

function getLastDateKeys(days: number): string[] {
  const dates: string[] = [];
  const todayKey = getDateKeyInTimeZone(new Date());
  const todayStart = new Date(`${todayKey}T00:00:00+08:00`);

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(todayStart);
    date.setUTCDate(todayStart.getUTCDate() - offset);
    dates.push(getDateKeyInTimeZone(date));
  }

  return dates;
}

function chunkDateKeys(dates: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < dates.length; index += size) {
    chunks.push(dates.slice(index, index + size));
  }

  return chunks;
}

function getCurrentUnixSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function getShanghaiMidnightUnixSeconds(): number {
  const todayKey = getDateKeyInTimeZone(new Date());
  return toUnixSecondsAtShanghaiStart(todayKey);
}

function toUnixSecondsAtShanghaiStart(date: string): number {
  return Math.floor(new Date(`${date}T00:00:00+08:00`).getTime() / 1000);
}

function toUnixSecondsAtShanghaiEnd(date: string): number {
  return Math.floor(new Date(`${date}T23:59:59+08:00`).getTime() / 1000);
}

function getDateKeyInTimeZone(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PRICE_CHANGE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    return date.toISOString().slice(0, 10);
  }

  return `${year}-${month}-${day}`;
}

function seededNoise(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) % 9973;
  }

  return hash / 9973 - 0.5;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );

  return results;
}
