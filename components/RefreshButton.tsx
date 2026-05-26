"use client";

import { RefreshCcw } from "lucide-react";

interface RefreshButtonProps {
  disabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}

export default function RefreshButton({
  disabled = false,
  loading = false,
  onClick,
}: RefreshButtonProps) {
  return (
    <button
      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
      disabled={disabled}
      onClick={onClick}
      title="刷新数据"
      type="button"
    >
      <RefreshCcw
        aria-hidden="true"
        className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
      />
      <span>{loading ? "刷新中" : "刷新数据"}</span>
    </button>
  );
}
