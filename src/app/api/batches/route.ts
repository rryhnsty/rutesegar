import { NextResponse } from "next/server";
import { getBatchesWithProducts } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();
    const batches = await getBatchesWithProducts(now);

    return NextResponse.json(
      {
        batches,
        generated_at: now.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengambil daftar stok batch.";

    return NextResponse.json(
      { error: message },
      { status: 500 },
    );
  }
}
