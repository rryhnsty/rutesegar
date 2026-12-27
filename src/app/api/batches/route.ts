import { NextResponse } from "next/server";
import { getBatchesWithProducts } from "@/lib/db";
import { getServerSupabase } from "@/lib/db";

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

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface NewBatchInput {
  product_id: string;
  quantity: number;
  hours: number;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 },
    );
  }
  try {
    const items = (body as { items?: unknown } | null)?.items;
    if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
      return NextResponse.json(
        { error: "Masukkan satu hingga 100 produk stok." },
        { status: 400 },
      );
    }
    const valid: NewBatchInput[] = [];
    for (const entry of items) {
      if (!entry || typeof entry !== "object") {
        return NextResponse.json(
          { error: "Data produk stok tidak valid." },
          { status: 400 },
        );
      }
      const row = entry as Record<string, unknown>;
      const productId =
        typeof row.product_id === "string" ? row.product_id.trim() : "";
      const quantity = Number(row.quantity);
      const hours = Number(row.hours);
      if (
        !productId ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 100000 ||
        !Number.isFinite(hours) ||
        hours <= 0 ||
        hours > 720
      ) {
        return NextResponse.json(
          { error: "Jumlah stok dan sisa jam harus lebih dari nol." },
          { status: 400 },
        );
      }
      valid.push({ product_id: productId, quantity, hours });
    }
    const supabase = getServerSupabase();
    const ids = [...new Set(valid.map((item) => item.product_id))];
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id")
      .in("id", ids);
    if (productsError) throw productsError;
    if ((products ?? []).length !== ids.length) {
      return NextResponse.json(
        { error: "Ada produk yang tidak ditemukan." },
        { status: 404 },
      );
    }
    const now = Date.now();
    const rows = valid.map((item) => ({
      product_id: item.product_id,
      qty_remaining: item.quantity,
      expiry_at: new Date(now + item.hours * 60 * 60 * 1000).toISOString(),
    }));
    const { data: batches, error } = await supabase
      .from("inventory_batches")
      .insert(rows)
      .select("id, product_id, qty_remaining, expiry_at");
    if (error) throw error;
    return NextResponse.json({ ok: true, batches }, { status: 201 });
  } catch (error) {
    console.error("POST /api/batches error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan stok batch." },
      { status: 500 },
    );
  }
}
