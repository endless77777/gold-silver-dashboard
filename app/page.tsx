"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import CombinedMetalChart from "@/components/CombinedMetalChart";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingState from "@/components/LoadingState";
import MetalChart from "@/components/MetalChart";
import PriceCard from "@/components/PriceCard";
import RangeSelector from "@/components/RangeSelector";
import RefreshButton from "@/components/RefreshButton";
import { METALS } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/format";
import type {
  HistoryRange,
  MetalsApiErrorResponse,
  MetalsApiResponse,
} from "@/types/metals";

const AUTO_REFRESH_MS = 60 * 1000;

export default function HomePage() {
  const [range, setRange] = useState<HistoryRange>("1m");
  const [data, setData] = useState<MetalsApiResponse | null>(null);
  const [cachedData, setCachedData] = useState<
    Partial<Record<HistoryRange, MetalsApiResponse>>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const activeRequestRef = useRef(0);

  const fetchMetals = useCallback(
    async (selectedRange: HistoryRange, silent = false) => {
      const requestId = activeRequestRef.current + 1;
      activeRequestRef.current = requestId;
      const previousRange = data?.historyRange.value ?? range;
      const hasExistingData = Boolean(data);

      if (silent || data) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({ range: selectedRange });
        const response = await fetch(`/api/metals?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as
          | MetalsApiResponse
          | MetalsApiErrorResponse;

        if (!response.ok || "error" in payload) {
          const message =
            "error" in payload
              ? payload.error.message
              : "请求贵金属价格接口失败。";
          throw new Error(message);
        }

        if (requestId !== activeRequestRef.current) {
          return;
        }

        setData(payload);
        setCachedData((current) => ({
          ...current,
          [selectedRange]: payload,
        }));
        setError(null);
      } catch (fetchError) {
        if (requestId !== activeRequestRef.current) {
          return;
        }

        if (hasExistingData) {
          setRange(previousRange);
          setError(null);
        } else {
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "请求贵金属价格接口失败。",
          );
        }
      } finally {
        if (requestId === activeRequestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [data, range],
  );

  useEffect(() => {
    void fetchMetals("1m", false);
    // Initial load runs once. Range changes are triggered directly by the selector.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchMetals(range, true);
    }, AUTO_REFRESH_MS);

    return () => window.clearInterval(timer);
  }, [fetchMetals, range]);

  const handleRangeChange = useCallback(
    (nextRange: HistoryRange) => {
      setRange(nextRange);

      const cached = cachedData[nextRange];
      if (cached) {
        setData(cached);
        void fetchMetals(nextRange, true);
        return;
      }

      void fetchMetals(nextRange, false);
    },
    [cachedData, fetchMetals],
  );

  const sourceLabel = useMemo(() => {
    if (!data) {
      return "数据源待加载";
    }

    return data.source.type === "mock"
      ? "当前使用：模拟数据"
      : `当前使用：真实 API 数据（${data.source.name}）`;
  }, [data]);

  const rangeLabel = data?.historyRange.label ?? "一个月";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 rounded-[20px] border border-white/70 bg-white/86 p-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">贵金属行情</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-normal text-slate-950 sm:text-3xl">
            实时黄金白银价格看板
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
              单位：{data?.unit ?? "USD/oz"}，人民币：{data?.cnyUnit ?? "CNY/g"}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
              {sourceLabel}
            </span>
            {data?.conversion.usdCnyRate ? (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                USD/CNY：{formatNumber(data.conversion.usdCnyRate, 4)}
              </span>
            ) : null}
            {data ? (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                更新时间：{formatDateTime(data.updatedAt)}
              </span>
            ) : null}
          </div>
          {data ? (
            <p className="mt-3 text-sm leading-6 text-slate-500">
              涨跌和涨跌幅均以{data.changeBasis.label}为基准计算。人民币/克严格按实时汇率换算：
              {data.conversion.formula}。
            </p>
          ) : null}
        </div>
        <RefreshButton
          disabled={loading || refreshing}
          loading={refreshing}
          onClick={() => void fetchMetals(range, true)}
        />
      </header>

      {loading && !data ? <LoadingState /> : null}

      {error ? (
        <ErrorMessage
          message={error}
          title={data ? "刷新失败，已保留上一次数据" : "数据加载失败"}
        />
      ) : null}

      {data ? (
        <>
          <section className="grid gap-4 md:grid-cols-2">
            <PriceCard
              cnyUnit={data.cnyUnit}
              metal="gold"
              price={data.prices.gold}
              unit={data.unit}
            />
            <PriceCard
              cnyUnit={data.cnyUnit}
              metal="silver"
              price={data.prices.silver}
              unit={data.unit}
            />
          </section>

          <section className="rounded-[20px] border border-white/70 bg-white/88 p-4 shadow-[0_24px_70px_rgba(15,23,42,0.07)] backdrop-blur-xl sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">
                  历史走势区间
                </h2>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    实线为价格
                  </span>
                  <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-500">
                    黄金浅红虚线为 7 日均线
                  </span>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-600">
                    白银浅绿虚线为 7 日均线
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    图表单位：{data.unit}
                  </span>
                </div>
              </div>
              <RangeSelector
                disabled={loading || refreshing}
                onChange={handleRangeChange}
                value={range}
              />
            </div>
          </section>

          <section className="relative grid gap-4 lg:grid-cols-2">
            {refreshing ? (
              <div className="absolute inset-0 z-10 flex items-start justify-center rounded-[20px] bg-white/55 pt-8 backdrop-blur-[2px]">
                <div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 shadow-sm">
                  正在更新走势图...
                </div>
              </div>
            ) : null}
            <MetalChart
              color={METALS.gold.chartColor}
              averageColor={METALS.gold.averageColor}
              data={data.history.gold}
              range={range}
              rangeLabel={rangeLabel}
              title={`黄金${rangeLabel}走势图`}
              unit={data.unit}
            />
            <MetalChart
              color={METALS.silver.chartColor}
              averageColor={METALS.silver.averageColor}
              data={data.history.silver}
              range={range}
              rangeLabel={rangeLabel}
              title={`白银${rangeLabel}走势图`}
              unit={data.unit}
            />
            <CombinedMetalChart
              gold={data.history.gold}
              range={range}
              rangeLabel={rangeLabel}
              silver={data.history.silver}
              unit={data.unit}
            />
          </section>
        </>
      ) : null}

      {!loading && !data && !error ? (
        <div className="rounded-[20px] border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
          暂无可展示的黄金白银价格数据。
        </div>
      ) : null}

      <footer className="mt-auto border-t border-slate-200 py-5 text-sm leading-6 text-slate-500">
        <p>数据来源于第三方贵金属价格接口，价格仅供参考，不构成投资建议。</p>
        <p className="mt-1 font-medium text-slate-600">网站制作：胡君宝</p>
      </footer>
    </main>
  );
}
