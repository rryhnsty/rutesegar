import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getDashboardSummary(new Date());
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/summary error:", error);
    return NextResponse.json(
      { error: "Gagal memuat ringkasan data toko." },
      { status: 500 },
    );
  }
}
