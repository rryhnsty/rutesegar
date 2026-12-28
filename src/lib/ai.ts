import { buildPromoCopy, formatRupiah, recommendedWindow } from "./format.ts";
import type { AiStatus, ProductRecord } from "./types.ts";

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_TIMEOUT_MS = 8000;

/**
 * Status konfigurasi Gemini untuk ringkasan dashboard dan jejak agen.
 * Fungsi ini dipakai juga oleh src/lib/db.ts (Modul 1).
 */
export function getAiStatus(): AiStatus {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return {
    configured: Boolean(key),
    model: key ? model : "fallback-deterministic",
    label: key ? `Gemini (${model})` : "Fallback Deterministik",
  };
}

export interface PromoCopyInput {
  storeName: string;
  storeCity: string;
  primaryProduct: ProductRecord;
  secondaryProduct?: ProductRecord | null;
  isBundle: boolean;
  qty: number;
  normalPriceTotal: number;
  promoPrice: number;
  discountPercent: number;
  sisaJam: number;
}

export interface PromoCopyResult {
  title: string;
  promo_copy: string;
  recommended_window: string;
  reason: string;
  usedAI: boolean;
  aiSource: string;
}

interface RawGeminiJson {
  title?: unknown;
  promo_copy?: unknown;
  recommended_window?: unknown;
  reason?: unknown;
}

function asNonEmptyString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

/**
 * Template otomatis (deterministik) yang selalu aman dipakai jika API key
 * kosong, koneksi lambat/timeout, atau respons Gemini tidak valid.
 */
export function buildDeterministicPromoCopy(input: PromoCopyInput): PromoCopyResult {
  const windowLabel = recommendedWindow(input.sisaJam);
  const roundedHours = Math.max(1, Math.round(input.sisaJam));

  if (input.isBundle && input.secondaryProduct) {
    const title = `Paket Hemat ${input.primaryProduct.sku_name} + ${input.secondaryProduct.sku_name}`;
    const promoCopy = [
      `[${input.storeName} - ${input.storeCity}] ${title}!`,
      `Pasangan roti favorit hanya ${formatRupiah(input.promoPrice)}`,
      `(normal ${formatRupiah(input.normalPriceTotal)}, hemat ${input.discountPercent}%).`,
      `Tersedia ${input.qty} paket saja.`,
      `Jadwal ambil: ${windowLabel}.`,
      `Yuk bantu selamatkan roti segar hari ini sebelum kehabisan!`,
    ].join(" ");

    const reason = `${input.primaryProduct.sku_name} tersisa sekitar ${roundedHours} jam dan dipasangkan dengan ${input.secondaryProduct.sku_name} agar lebih cepat laku namun harga paket tetap untung di atas modal.`;

    return {
      title,
      promo_copy: promoCopy,
      recommended_window: windowLabel,
      reason,
      usedAI: false,
      aiSource: "fallback-deterministic",
    };
  }

  const title = `Promo Segar ${input.primaryProduct.sku_name} Hemat ${input.discountPercent}%`;
  const promoCopy = buildPromoCopy({
    storeName: input.storeName,
    title,
    product: input.primaryProduct,
    qty: input.qty,
    promoPrice: input.promoPrice,
    discountPercent: input.discountPercent,
    sisaJam: input.sisaJam,
  });

  const reason = `Stok ${input.primaryProduct.sku_name} sebanyak ${input.qty} pcs tersisa sekitar ${roundedHours} jam. Diskon ${input.discountPercent}% disarankan agar cepat terjual sebelum lewat masa simpan.`;

  return {
    title,
    promo_copy: promoCopy,
    recommended_window: windowLabel,
    reason,
    usedAI: false,
    aiSource: "fallback-deterministic",
  };
}

/**
 * Menyusun prompt dengan angka harga yang SUDAH dihitung secara deterministik.
 * AI hanya merangkai kalimat promo dan alasan — tidak pernah menghitung uang.
 */
function buildPrompt(input: PromoCopyInput, windowLabel: string): string {
  const itemDesc =
    input.isBundle && input.secondaryProduct
      ? `Paket Hemat 2 produk: ${input.primaryProduct.sku_name} + ${input.secondaryProduct.sku_name}`
      : `Produk satuan: ${input.primaryProduct.sku_name}`;

  return [
    `Kamu adalah asisten pemasaran ramah untuk toko roti UMKM "${input.storeName}" di ${input.storeCity}.`,
    `Tugasmu menulis draf promo WhatsApp dalam Bahasa Indonesia yang singkat, hangat, dan persuasif.`,
    `ATURAN KETAT:`,
    `1. JANGAN mengubah angka harga, diskon, stok, atau jam tayang yang diberikan di bawah.`,
    `2. JANGAN memakai istilah teknis seperti HITL, HPP, RLS, JSON, fallback, atau AI.`,
    `3. Kembalikan output sesuai skema JSON yang diminta.`,
    ``,
    `Data Promo (hasil hitungan sistem):`,
    `- Jenis: ${itemDesc}`,
    `- Jumlah tersedia: ${input.qty} ${input.isBundle ? "paket" : "pcs"}`,
    `- Harga normal: ${formatRupiah(input.normalPriceTotal)}`,
    `- Harga promo: ${formatRupiah(input.promoPrice)}`,
    `- Diskon: ${input.discountPercent}%`,
    `- Sisa waktu simpan: ${Math.max(0.5, input.sisaJam).toFixed(1)} jam`,
    `- Rekomendasi jam tayang: ${windowLabel}`,
    ``,
    `Isi bidang berikut:`,
    `- title: judul promo singkat (maksimal 60 karakter)`,
    `- promo_copy: pesan WhatsApp siap salin (maksimal 280 karakter, mencantumkan nama toko, harga promo, harga normal, diskon, stok, dan jam tayang)`,
    `- recommended_window: jadwal tayang singkat (gunakan "${windowLabel}")`,
    `- reason: alasan singkat yang mudah dipahami pemilik toko mengapa promo ini disarankan (1 kalimat)`,
    '- jangan ada em dash',
    '- tambahkan emot yang menarik'
  ].join("\n");
}

function extractCandidateText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0] as { content?: { parts?: unknown } } | undefined;
  const parts = first?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const textPart = parts[0] as { text?: unknown } | undefined;
  return typeof textPart?.text === "string" ? textPart.text : null;
}

/**
 * Menghasilkan judul promo, pesan WhatsApp, jam tayang, dan alasan rekomendasi.
 * Memanggil Gemini REST API dengan timeout 8 detik; otomatis beralih ke
 * template deterministik jika terjadi kendala.
 */
export async function generatePromoCopy(
  input: PromoCopyInput,
): Promise<PromoCopyResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const fallback = buildDeterministicPromoCopy(input);

  if (!apiKey) {
    return fallback;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: buildPrompt(input, fallback.recommended_window) }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 400,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              promo_copy: { type: "STRING" },
              recommended_window: { type: "STRING" },
              reason: { type: "STRING" },
            },
            required: ["title", "promo_copy", "recommended_window", "reason"],
          },
        },
      }),
    });

    if (!response.ok) {
      return fallback;
    }

    const payload: unknown = await response.json();
    const rawText = extractCandidateText(payload);
    if (!rawText) {
      return fallback;
    }

    const parsed = JSON.parse(rawText) as RawGeminiJson;
    const title = asNonEmptyString(parsed.title, 80);
    const promoCopy = asNonEmptyString(parsed.promo_copy, 400);
    const windowLabel = asNonEmptyString(parsed.recommended_window, 80);
    const reason = asNonEmptyString(parsed.reason, 260);

    if (!title || !promoCopy) {
      return fallback;
    }

    return {
      title,
      promo_copy: promoCopy,
      recommended_window: windowLabel ?? fallback.recommended_window,
      reason: reason ?? fallback.reason,
      usedAI: true,
      aiSource: model,
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeoutId);
  }
}
