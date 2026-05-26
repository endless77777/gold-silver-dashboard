import { NextRequest, NextResponse } from "next/server";

import {
  getMetalsDashboardData,
  normalizeHistoryRange,
  toMetalsApiErrorResponse,
} from "@/lib/metalsApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const range = normalizeHistoryRange(
      request.nextUrl.searchParams.get("range"),
    );
    const data = await getMetalsDashboardData(range);

    return NextResponse.json(data, {
      headers: {
        // Vercel CDN 缓存接口响应 60 秒，避免大量用户刷新时直接打到第三方 API。
        "Cache-Control": "s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    const { body, status } = toMetalsApiErrorResponse(error);

    return NextResponse.json(body, {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  }
}
