import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { calcRemainingHours, getRiskStatus } from "./formulas.ts";
import type { BatchWithProduct, ProductRecord } from "./types.ts";

/**
 * Membuat instance Supabase khusus server menggunakan SUPABASE_SECRET_KEY.
 * Tidak boleh dipanggil dari komponen browser.
 */
export function getServerSupabase(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error(
      "getServerSupabase hanya boleh dijalankan di lingkungan server.",
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!supabaseUrl || !supabaseSecretKey) {
    throw new Error(
      "Konfigurasi Supabase belum lengkap. Pastikan SUPABASE_URL dan SUPABASE_SECRET_KEY sudah diisi di .env.local.",
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error(
      "SUPABASE_URL tidak valid. Gunakan format https://<project-ref>.supabase.co dari Project Settings -> Data API.",
    );
  }

  if (
    parsedUrl.hostname === "supabase.com" ||
    (parsedUrl.pathname !== "/" && parsedUrl.pathname !== "")
  ) {
    throw new Error(
      "SUPABASE_URL tidak boleh memakai URL dashboard atau path tambahan. Gunakan Project URL murni (contoh: https://<project-ref>.supabase.co).",
    );
  }

  return createClient(parsedUrl.origin, supabaseSecretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

interface RawBatchRow {
  id: string;
  product_id: string;
  qty_remaining: number;
  expiry_at: string;
  products: ProductRecord | ProductRecord[] | null;
}

/**
 * Mengambil seluruh batch stok beserta produk terkait dan menghitung
 * sisa jam serta status risiko secara dinamis saat dibaca.
 */
export async function getBatchesWithProducts(
  now: Date = new Date(),
): Promise<BatchWithProduct[]> {
  const supabase = getServerSupabase();

  const { data, error } = await supabase
    .from("inventory_batches")
    .select(
      "id, product_id, qty_remaining, expiry_at, products (id, sku_name, category, hpp_price, normal_price)",
    )
    .order("expiry_at", { ascending: true });

  if (error) {
    throw new Error(`Gagal mengambil data batch dari basis data: ${error.message}`);
  }

  const rows = (data ?? []) as RawBatchRow[];
  const result: BatchWithProduct[] = [];

  for (const row of rows) {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    if (!product) {
      continue;
    }

    const sisaJam = calcRemainingHours(row.expiry_at, now);
    const status = getRiskStatus(sisaJam);

    result.push({
      id: row.id,
      product_id: row.product_id,
      qty_remaining: row.qty_remaining,
      expiry_at: row.expiry_at,
      product,
      sisa_jam: sisaJam,
      status,
    });
  }

  return result;
}
