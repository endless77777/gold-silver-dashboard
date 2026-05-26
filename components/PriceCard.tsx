import { TrendingDown, TrendingUp } from "lucide-react";

import { METALS } from "@/lib/constants";
import {
  formatCny,
  formatPercent,
  formatSignedNumber,
  formatUsd,
} from "@/lib/format";
import type { MetalKey, MetalPrice } from "@/types/metals";

interface PriceCardProps {
  metal: MetalKey;
  price: MetalPrice;
  unit: string;
  cnyUnit: string;
}

export default function PriceCard({
  metal,
  price,
  unit,
  cnyUnit,
}: PriceCardProps) {
  const config = METALS[metal];
  const isUp = typeof price.change === "number" && price.change >= 0;
  const TrendIcon = isUp ? TrendingUp : TrendingDown;

  return (
    <article className="rounded-[22px] border border-white/70 bg-white/90 p-5 shadow-[0_24px_70px_rgba(15,23,42,0.07)] backdrop-blur-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div
            className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium ${config.accentClassName}`}
          >
            {price.name} · {price.symbol}
          </div>
          <h2 className="mt-4 text-base font-medium text-slate-500">
            {price.name}实时价格
          </h2>
        </div>
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-full border ${
            metal === "gold"
              ? "border-amber-200 bg-amber-50 text-amber-600"
              : "border-slate-200 bg-slate-100 text-slate-500"
          }`}
        >
          <TrendIcon aria-hidden="true" className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-5 space-y-2">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-3xl font-semibold tracking-normal text-slate-950 sm:text-4xl">
          <span>{formatUsd(price.price)}</span>
          <span className="text-sm font-medium text-slate-500">{unit}</span>
        </p>
        {price.priceCnyPerGram !== null ? (
          <p className="flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold text-slate-800">
            <span>≈ {formatCny(price.priceCnyPerGram)}</span>
            <span className="text-sm font-medium text-slate-500">
              {cnyUnit}
            </span>
          </p>
        ) : (
          <p className="text-sm text-slate-500">人民币价格暂无</p>
        )}
      </div>

      <dl className="mt-5 grid gap-3 border-t border-slate-100/80 pt-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">涨跌</dt>
          <dd className={isUp ? "text-emerald-600" : "text-rose-600"}>
            {formatSignedNumber(price.change)} {unit}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">涨跌幅</dt>
          <dd className={isUp ? "text-emerald-600" : "text-rose-600"}>
            {formatPercent(price.changePercent)}
          </dd>
        </div>
      </dl>
    </article>
  );
}
