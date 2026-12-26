import type { SupabaseClient } from "@supabase/supabase-js";

export const PRODUCT_IMAGES_BUCKET = "product-images";
const MANIFEST_PATH = "manifest.json";
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function normalizeSkuKey(name: string): string {
  return String(name ?? "").trim().toLowerCase();
}

function slugifySku(name: string): string {
  const s = normalizeSkuKey(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "produk";
}

async function ensureBucket(supabase: SupabaseClient): Promise<void> {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw error;
  const existing = (buckets ?? []).find((b) => b.name === PRODUCT_IMAGES_BUCKET);
  const bucketOpts = {
    public: true,
    fileSizeLimit: MAX_IMAGE_BYTES,
    allowedMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/json",
    ],
  };
  if (!existing) {
    const { error: createErr } = await supabase.storage.createBucket(
      PRODUCT_IMAGES_BUCKET,
      bucketOpts,
    );
    if (createErr && !createErr.message.toLowerCase().includes("already exists")) {
      throw createErr;
    }
  } else if (
    !existing.allowed_mime_types ||
    !existing.allowed_mime_types.includes("application/json")
  ) {
    await supabase.storage.updateBucket(PRODUCT_IMAGES_BUCKET, bucketOpts);
  }
}

export async function getProductImageMap(
  supabase: SupabaseClient,
): Promise<Record<string, string>> {
  try {
    const { data, error } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .download(MANIFEST_PATH);
    if (error || !data) return {};
    const text = await data.text();
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

async function saveManifest(
  supabase: SupabaseClient,
  manifest: Record<string, string>,
): Promise<void> {
  const body = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(MANIFEST_PATH, body, {
      contentType: "application/json",
      upsert: true,
      cacheControl: "0",
    });
  if (error) throw error;
}

export function validateImageFile(file: File): string | null {
  const mime = String(file.type ?? "").toLowerCase();
  if (!ALLOWED_TYPES[mime]) {
    return "Format foto harus JPG, PNG, atau WebP.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Ukuran foto maksimal 3 MB.";
  }
  return null;
}

export async function uploadProductImage(params: {
  supabase: SupabaseClient;
  skuName: string;
  file: File;
}): Promise<string> {
  const { supabase, skuName, file } = params;
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  await ensureBucket(supabase);

  const mime = String(file.type ?? "").toLowerCase();
  const ext = ALLOWED_TYPES[mime] ?? "jpg";
  const path = `products/${slugifySku(skuName)}-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, buffer, {
      contentType: mime,
      upsert: true,
      cacheControl: "3600",
    });
  if (uploadErr) {
    throw new Error("Gagal mengunggah foto produk.");
  }

  const { data: pub } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(path);
  const publicUrl = pub.publicUrl;

  const manifest = await getProductImageMap(supabase);
  manifest[normalizeSkuKey(skuName)] = publicUrl;
  await saveManifest(supabase, manifest);

  return publicUrl;
}

export async function removeProductImage(
  supabase: SupabaseClient,
  skuName: string,
): Promise<void> {
  try {
    const key = normalizeSkuKey(skuName);
    const manifest = await getProductImageMap(supabase);
    const oldUrl = manifest[key];
    if (!oldUrl) return;

    delete manifest[key];
    await saveManifest(supabase, manifest);

    const marker = `/object/public/${PRODUCT_IMAGES_BUCKET}/`;
    const idx = oldUrl.indexOf(marker);
    if (idx !== -1) {
      const storagePath = oldUrl.slice(idx + marker.length).split("?")[0];
      if (storagePath) {
        await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([storagePath]);
      }
    }
  } catch {
    // Cleanup is best-effort; never block product deletion
  }
}
