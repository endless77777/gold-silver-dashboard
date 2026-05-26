"use client";

import { HISTORY_RANGE_CONFIG, HISTORY_RANGE_OPTIONS } from "@/lib/constants";
import type { HistoryRange } from "@/types/metals";

interface RangeSelectorProps {
  value: HistoryRange;
  disabled?: boolean;
  onChange: (value: HistoryRange) => void;
}

export default function RangeSelector({
  value,
  disabled = false,
  onChange,
}: RangeSelectorProps) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-white/80 bg-slate-100/80 p-1 shadow-inner shadow-slate-200/70">
      {HISTORY_RANGE_OPTIONS.map((option) => {
        const selected = option === value;

        return (
          <button
            className={`h-9 min-w-[4.5rem] rounded-xl px-3 text-sm font-medium transition duration-150 ${
              selected
                ? "bg-white text-slate-950 shadow-sm ring-1 ring-slate-200"
                : "text-slate-500 hover:bg-white/60 hover:text-slate-800"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            disabled={disabled}
            key={option}
            onClick={() => onChange(option)}
            type="button"
          >
            {HISTORY_RANGE_CONFIG[option].label}
          </button>
        );
      })}
    </div>
  );
}
