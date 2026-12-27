import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/db";
import {
  getProductImageMap,
  normalizeSkuKey,
  uploadProductImage,
  validateImageFile,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

function numberField(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function GET() {
  try {
    const supabase = getServerSupabase();
    const { data, error } = await supabase
      .from("products")
      .select("id, sku_name, category, hpp_price, normal_price")
      .order("sku_name", { ascending: true });
    if (error) throw error;
    const images = await getProductImageMap(supabase);
    const products = (data ?? []).map((product) => ({
      ...product,
      image_url: images[normalizeSkuKey(product.sku_name)] ?? null,
    }));
    return NextResponse.json({
      products,
      categories: [
        ...new Set(products.map((product) => product.category).filter(Boolean)),
      ].sort(),
    });
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: "Gagal memuat produk." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  let skuName = "";
  let uploadedImage = false;
  try {
    const form = await request.formData();
    skuName = String(form.get("name") ?? "").trim();
    const category = String(form.get("category") ?? "").trim();
    const hpp = numberField(form.get("hpp"));
    const normalPrice = numberField(form.get("normal_price"));
    const quantity = numberField(form.get("quantity"));
    const hours = numberField(form.get("hours"));
    const rawImage = form.get("image");
    const image =
      rawImage instanceof File && rawImage.size > 0 ? rawImage : null;

    if (!skuName || skuName.length > 120 || !category || category.length > 60) {
      return NextResponse.json(
        {
          error:
            "Nama produk dan kategori wajib diisi dengan panjang yang valid.",
        },
        { status: 400 },
      );
    }
    if (
      hpp === null ||
      normalPrice === null ||
      quantity === null ||
      hours === null ||
      hpp < 0 ||
      normalPrice <= 0 ||
      quantity < 1 ||
      hours <= 0 ||
      !Number.isInteger(hpp) ||
      !Number.isInteger(normalPrice) ||
      !Number.isInteger(quantity) ||
      hours > 720
    ) {
      return NextResponse.json(
        { error: "HPP, harga jual, stok, atau sisa jam tidak valid." },
        { status: 400 },
      );
    }
    if (image) {
      const imageError = validateImageFile(image);
      if (imageError)
        return NextResponse.json({ error: imageError }, { status: 400 });
    }

    const supabase = getServerSupabase();
    const { data: existing, error: existingError } = await supabase
      .from("products")
      .select("id")
      .ilike("sku_name", skuName)
      .limit(1);
    if (existingError) throw existingError;
    if (existing?.length)
      return NextResponse.json(
        { error: "Nama produk sudah digunakan." },
        { status: 409 },
      );

    if (image) {
      await uploadProductImage({ supabase, skuName, file: image });
      uploadedImage = true;
    }
    const { data: product, error: productError } = await supabase
      .from("products")
      .insert({
        sku_name: skuName,
        category,
        hpp_price: hpp,
        normal_price: normalPrice,
      })
      .select("id, sku_name, category, hpp_price, normal_price")
      .single();
    if (productError || !product)
      throw productError ?? new Error("Produk tidak berhasil dibuat.");

    const expiryAt = new Date(
      Date.now() + hours * 60 * 60 * 1000,
    ).toISOString();
    const { data: batch, error: batchError } = await supabase
      .from("inventory_batches")
      .insert({
        product_id: product.id,
        qty_remaining: quantity,
        expiry_at: expiryAt,
      })
      .select("id, product_id, qty_remaining, expiry_at")
      .single();
    if (batchError || !batch) {
      await supabase.from("products").delete().eq("id", product.id);
      throw batchError ?? new Error("Batch awal tidak berhasil dibuat.");
    }
    return NextResponse.json({ product, batch }, { status: 201 });
  } catch (error) {
    if (uploadedImage) {
      // Best effort cleanup if product/batch creation did not complete.
      try {
        const supabase = getServerSupabase();
        const { data } = await supabase
          .from("products")
          .select("id")
          .ilike("sku_name", skuName)
          .limit(1);
        if (!data?.length) {
          const { removeProductImage } = await import("@/lib/storage");
          await removeProductImage(supabase, skuName);
        }
      } catch (cleanupError) {
        console.error("Product image cleanup error:", cleanupError);
      }
    }
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan produk dan stok awal." },
      { status: 500 },
    );
  }
}
