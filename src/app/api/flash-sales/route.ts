import { NextResponse } from "next/server";
import { getPublishedFlashSales } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await getPublishedFlashSales(new Date());
    return NextResponse.json({ flash_sales: items }, { status: 200 });
  } catch (error) {
    console.error("GET /api/flash-sales error:", error);
    return NextResponse.json({ error: "Gagal mengambil katalog promo." }, { status: 500 });
  }
}
