import { getServerSupabase } from "../src/lib/db.ts";

interface SeedProductSpec {
  sku_name: string;
  category: string;
  hpp_price: number;
  normal_price: number;
  qty_remaining: number;
  offsetHours: number;
}

const SEED_ITEMS: SeedProductSpec[] = [
  {
    sku_name: "Croissant Butter",
    category: "Pastry",
    hpp_price: 8000,
    normal_price: 16000,
    qty_remaining: 18,
    offsetHours: 14, // Kritis
  },
  {
    sku_name: "Roti Tawar Gandum",
    category: "Roti Tawar",
    hpp_price: 11000,
    normal_price: 20000,
    qty_remaining: 10,
    offsetHours: 30, // Waspada
  },
  {
    sku_name: "Kue Lapis Legit",
    category: "Kue Tradisional",
    hpp_price: 15000,
    normal_price: 25000,
    qty_remaining: 8,
    offsetHours: 8, // Kritis (berpotensi di bawah HPP jika didiskon tinggi)
  },
  {
    sku_name: "Brioche Cokelat",
    category: "Roti Manis",
    hpp_price: 7500,
    normal_price: 15000,
    qty_remaining: 14,
    offsetHours: 5, // Kritis
  },
  {
    sku_name: "Bagel Wijen",
    category: "Roti Gurih",
    hpp_price: 6500,
    normal_price: 14000,
    qty_remaining: 12,
    offsetHours: 36, // Waspada
  },
  {
    sku_name: "Donat Kentang Gula",
    category: "Donat",
    hpp_price: 4500,
    normal_price: 10000,
    qty_remaining: 22,
    offsetHours: 44, // Waspada
  },
  {
    sku_name: "Sourdough Kampung",
    category: "Artisan Bread",
    hpp_price: 18000,
    normal_price: 35000,
    qty_remaining: 9,
    offsetHours: 64, // Aman
  },
  {
    sku_name: "Bolu Gulung Pandan",
    category: "Kue & Bolu",
    hpp_price: 22000,
    normal_price: 42000,
    qty_remaining: 6,
    offsetHours: 72, // Aman
  },
  {
    sku_name: "Roti Sobek Keju",
    category: "Roti Manis",
    hpp_price: 12000,
    normal_price: 24000,
    qty_remaining: 5,
    offsetHours: -4, // Kedaluwarsa
  },
  {
    sku_name: "Muffin Blueberry",
    category: "Pastry",
    hpp_price: 7000,
    normal_price: 15000,
    qty_remaining: 4,
    offsetHours: -12, // Kedaluwarsa
  },
];

async function clearTable(table: string, nonNullColumn: string): Promise<void> {
  const supabase = getServerSupabase();
  const { error } = await supabase
    .from(table)
    .delete()
    .not(nonNullColumn, "is", null);

  if (error) {
    throw new Error(`Gagal mengosongkan tabel ${table}: ${error.message}`);
  }
}

async function clearExistingData(): Promise<void> {
  // Hapus berurutan dari tabel anak ke tabel induk agar aman terhadap FK.
  await clearTable("trace_approval_logs", "id");
  await clearTable("flash_sale_catalog", "id");
  await clearTable("proposal_batches", "proposal_id");
  await clearTable("agent_proposals", "id");
  await clearTable("inventory_batches", "id");
  await clearTable("products", "id");
}

async function seed() {
  const supabase = getServerSupabase();
  const nowMs = Date.now();

  console.log("Mengosongkan data contoh sebelumnya...");
  await clearExistingData();

  console.log(`Mengisi ${SEED_ITEMS.length} produk roti sintetis...`);
  const { data: insertedProducts, error: productsError } = await supabase
    .from("products")
    .insert(
      SEED_ITEMS.map((item) => ({
        sku_name: item.sku_name,
        category: item.category,
        hpp_price: item.hpp_price,
        normal_price: item.normal_price,
      })),
    )
    .select("id, sku_name");

  if (productsError || !insertedProducts) {
    throw new Error(
      `Gagal menyisipkan data produk: ${productsError?.message ?? "unknown"}`,
    );
  }

  const productIdByName = new Map<string, string>();
  for (const row of insertedProducts) {
    productIdByName.set(row.sku_name as string, row.id as string);
  }

  const batchPayloads = SEED_ITEMS.map((item) => {
    const productId = productIdByName.get(item.sku_name);
    if (!productId) {
      throw new Error(`ID produk tidak ditemukan untuk ${item.sku_name}`);
    }
    const expiryAt = new Date(
      nowMs + item.offsetHours * 60 * 60 * 1000,
    ).toISOString();

    return {
      product_id: productId,
      qty_remaining: item.qty_remaining,
      expiry_at: expiryAt,
    };
  });

  const { error: batchesError } = await supabase
    .from("inventory_batches")
    .insert(batchPayloads);

  if (batchesError) {
    throw new Error(`Gagal menyisipkan data batch: ${batchesError.message}`);
  }

  console.log("Seed selesai: 10 produk dan 10 batch stok berhasil diisi.");
}

seed().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Terjadi kesalahan saat seed.";
  console.error(message);
  process.exitCode = 1;
});
