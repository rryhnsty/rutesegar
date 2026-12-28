import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { calcRemainingHours, evaluateBatchRisk, getRiskStatus } from "./formulas.ts";
import { formatRupiah, getProductImage, recommendedWindow, roundToHundred } from "./format.ts";
import { getAiStatus } from "./ai.ts";
import { getProductImageMap, normalizeSkuKey } from "./storage.ts";
import type {
  AuditLogItem,
  BatchWithProduct,
  FlashSaleItem,
  ProductRecord,
  ProposalItemDetail,
  ProposalStatus,
  ProposalWithDetails,
  SummaryApiResponse,
} from "./types.ts";

export const STORE_NAME = "Toko Roti Mentari";
export const STORE_CITY = "Malang";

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

export async function getBatchesWithProducts(
  now: Date = new Date(),
  preloadedImageMap?: Record<string, string>,
): Promise<BatchWithProduct[]> {
  const supabase = getServerSupabase();

  const [{ data, error }, imageMap] = await Promise.all([
    supabase
      .from("inventory_batches")
      .select(
        "id, product_id, qty_remaining, expiry_at, products (id, sku_name, category, hpp_price, normal_price)",
      )
      .order("expiry_at", { ascending: true }),
    preloadedImageMap ? Promise.resolve(preloadedImageMap) : getProductImageMap(supabase),
  ]);

  if (error) {
    console.error("Supabase getBatchesWithProducts error:", error);
    throw new Error("Gagal mengambil data batch dari basis data.");
  }

  const rows = (data ?? []) as RawBatchRow[];
  const result: BatchWithProduct[] = [];

  for (const row of rows) {
    const rawProduct = Array.isArray(row.products) ? row.products[0] : row.products;
    if (!rawProduct) continue;
    const product: ProductRecord = {
      ...rawProduct,
      image_url: imageMap[normalizeSkuKey(rawProduct.sku_name)] ?? null,
    };

    const sisaJam = calcRemainingHours(row.expiry_at, now);
    const status = getRiskStatus(sisaJam);
    const evalRes = evaluateBatchRisk({
      hpp: product.hpp_price,
      hargaNormal: product.normal_price,
      qty: row.qty_remaining,
      sisaJam,
    });

    result.push({
      id: row.id,
      product_id: row.product_id,
      qty_remaining: row.qty_remaining,
      expiry_at: row.expiry_at,
      product,
      sisa_jam: sisaJam,
      status,
      risk_score: evalRes.riskScoreRounded,
      can_action: evalRes.canDiscount,
    });
  }

  return result;
}

interface RawProposalRow {
  id: string;
  title: string;
  discount_pct: number | string;
  is_below_hpp: boolean;
  promo_copy: string;
  status: string;
  created_at: string;
  proposal_batches: Array<{
    batch_id: string;
    qty: number;
    inventory_batches: {
      id: string;
      expiry_at: string;
      qty_remaining: number;
      products: ProductRecord | ProductRecord[] | null;
    } | Array<{
      id: string;
      expiry_at: string;
      qty_remaining: number;
      products: ProductRecord | ProductRecord[] | null;
    }> | null;
  }> | null;
}

export async function getProposalsWithDetails(
  now: Date = new Date(),
  preloadedImageMap?: Record<string, string>,
): Promise<ProposalWithDetails[]> {
  const supabase = getServerSupabase();
  const [{ data, error }, imageMap] = await Promise.all([
    supabase
      .from("agent_proposals")
      .select(
        "id, title, discount_pct, is_below_hpp, promo_copy, status, created_at, proposal_batches (batch_id, qty, inventory_batches (id, expiry_at, qty_remaining, products (id, sku_name, category, hpp_price, normal_price)))",
      )
      .order("created_at", { ascending: false }),
    preloadedImageMap ? Promise.resolve(preloadedImageMap) : getProductImageMap(supabase),
  ]);

  if (error) {
    console.error("Supabase getProposalsWithDetails error:", error);
    throw new Error("Gagal mengambil daftar usulan promo.");
  }

  const rows = (data ?? []) as RawProposalRow[];
  const out: ProposalWithDetails[] = [];
  const aiStatus = getAiStatus();

  for (const row of rows) {
    const rawLinks = row.proposal_batches ?? [];
    const items: ProposalItemDetail[] = [];
    for (const link of rawLinks) {
      const batch = Array.isArray(link.inventory_batches)
        ? link.inventory_batches[0]
        : link.inventory_batches;
      if (!batch) continue;
      const rawProduct = Array.isArray(batch.products) ? batch.products[0] : batch.products;
      if (!rawProduct) continue;
      const product: ProductRecord = {
        ...rawProduct,
        image_url: imageMap[normalizeSkuKey(rawProduct.sku_name)] ?? null,
      };
      items.push({
        batch_id: link.batch_id,
        qty: link.qty,
        product,
        sisa_jam: calcRemainingHours(batch.expiry_at, now),
        expiry_at: batch.expiry_at,
      });
    }
    if (items.length === 0) continue;

    const primary = items[0];
    const isBundle = items.length >= 2;
    const discountRatio = Number(row.discount_pct);
    const discountPercent = Math.round(discountRatio * 100);
    const minSisaJam = Math.min(...items.map((it) => it.sisa_jam));
    const earliestExpiry = items.reduce(
      (min, it) => (it.expiry_at < min ? it.expiry_at : min),
      primary.expiry_at,
    );

    const normalPriceTotal = isBundle
      ? items.reduce((s, it) => s + it.product.normal_price, 0)
      : primary.product.normal_price;
    const hppPriceTotal = isBundle
      ? items.reduce((s, it) => s + it.product.hpp_price, 0)
      : primary.product.hpp_price;
    const bundleQty = isBundle ? Math.min(...items.map((it) => it.qty)) : primary.qty;

    const evalRes = evaluateBatchRisk({
      hpp: hppPriceTotal,
      hargaNormal: normalPriceTotal,
      qty: bundleQty,
      sisaJam: minSisaJam,
    });
    const promoPrice = roundToHundred(normalPriceTotal * (1 - discountRatio));
    const totalHpp = hppPriceTotal * bundleQty;
    const totalPromo = promoPrice * bundleQty;
    const safeStatus: ProposalStatus =
      row.status === "approved" || row.status === "rejected" || row.status === "donated"
        ? row.status
        : "pending";

    out.push({
      id: row.id,
      title: row.title,
      discount_pct: discountRatio,
      discount_percent: discountPercent,
      is_below_hpp: promoPrice < hppPriceTotal,
      promo_copy: row.promo_copy,
      status: safeStatus,
      created_at: row.created_at,
      batch_id: primary.batch_id,
      qty: bundleQty,
      expiry_at: earliestExpiry,
      sisa_jam: minSisaJam,
      risk_score: evalRes.riskScoreRounded,
      product: primary.product,
      is_bundle: isBundle,
      bundle_items: items,
      normal_price_total: normalPriceTotal,
      hpp_price_total: hppPriceTotal,
      promo_price: promoPrice,
      break_even_pct: Math.round(evalRes.breakEvenDiscount * 100),
      total_hpp: totalHpp,
      total_promo: totalPromo,
      net_margin: totalPromo - totalHpp,
      recommended_window: recommendedWindow(minSisaJam),
      ai_source: aiStatus.model,
    });
  }

  return out;
}

interface RawFlashSaleRow {
  id: string;
  proposal_id: string;
  sale_price: number;
  active_until: string;
  is_published: boolean;
  agent_proposals: {
    title: string;
    discount_pct: number | string;
    promo_copy: string;
    proposal_batches: Array<{
      batch_id: string;
      qty: number;
      inventory_batches: {
        expiry_at: string;
        qty_remaining: number;
        products: ProductRecord | ProductRecord[] | null;
      } | Array<{
        expiry_at: string;
        qty_remaining: number;
        products: ProductRecord | ProductRecord[] | null;
      }> | null;
    }> | null;
  } | Array<{
    title: string;
    discount_pct: number | string;
    promo_copy: string;
    proposal_batches: Array<{
      batch_id: string;
      qty: number;
      inventory_batches: {
        expiry_at: string;
        qty_remaining: number;
        products: ProductRecord | ProductRecord[] | null;
      } | Array<{
        expiry_at: string;
        qty_remaining: number;
        products: ProductRecord | ProductRecord[] | null;
      }> | null;
    }> | null;
  }> | null;
}

export async function getPublishedFlashSales(
  now: Date = new Date(),
  preloadedImageMap?: Record<string, string>,
): Promise<FlashSaleItem[]> {
  const supabase = getServerSupabase();
  const [{ data, error }, imageMap] = await Promise.all([
    supabase
      .from("flash_sale_catalog")
      .select(
        "id, proposal_id, sale_price, active_until, is_published, agent_proposals (title, discount_pct, promo_copy, proposal_batches (batch_id, qty, inventory_batches (expiry_at, qty_remaining, products (id, sku_name, category, hpp_price, normal_price))))",
      )
      .eq("is_published", true)
      .gt("active_until", now.toISOString())
      .order("active_until", { ascending: true }),
    preloadedImageMap ? Promise.resolve(preloadedImageMap) : getProductImageMap(supabase),
  ]);

  if (error) {
    console.error("Supabase getPublishedFlashSales error:", error);
    throw new Error("Gagal mengambil katalog flash sale.");
  }

  const rows = (data ?? []) as RawFlashSaleRow[];
  const out: FlashSaleItem[] = [];

  for (const row of rows) {
    const prop = Array.isArray(row.agent_proposals)
      ? row.agent_proposals[0]
      : row.agent_proposals;
    if (!prop) continue;
    const rawLinks = prop.proposal_batches ?? [];
    const items: ProposalItemDetail[] = [];
    for (const link of rawLinks) {
      const batch = Array.isArray(link.inventory_batches)
        ? link.inventory_batches[0]
        : link.inventory_batches;
      if (!batch) continue;
      const rawProduct = Array.isArray(batch.products) ? batch.products[0] : batch.products;
      if (!rawProduct) continue;
      const sisaBatch = calcRemainingHours(batch.expiry_at, now);
      // Sembunyikan otomatis batch yang sudah kedaluwarsa atau stoknya habis
      if (sisaBatch <= 0 || batch.qty_remaining <= 0) continue;
      const product: ProductRecord = {
        ...rawProduct,
        image_url: imageMap[normalizeSkuKey(rawProduct.sku_name)] ?? null,
      };
      items.push({
        batch_id: link.batch_id,
        qty: Math.min(link.qty, batch.qty_remaining),
        product,
        sisa_jam: sisaBatch,
        expiry_at: batch.expiry_at,
      });
    }
    if (items.length === 0) continue;

    // Untuk paket hemat, pastikan semua komponen batch masih tersedia
    if (rawLinks.length >= 2 && items.length < rawLinks.length) continue;

    const primary = items[0];
    const isBundle = items.length >= 2;
    const bundleQty = isBundle ? Math.min(...items.map((it) => it.qty)) : primary.qty;
    if (bundleQty <= 0) continue;

    const normalPriceTotal = isBundle
      ? items.reduce((s, it) => s + it.product.normal_price, 0)
      : primary.product.normal_price;
    const hppPriceTotal = isBundle
      ? items.reduce((s, it) => s + it.product.hpp_price, 0)
      : primary.product.hpp_price;

    const sisaJam = calcRemainingHours(row.active_until, now);
    if (sisaJam <= 0) continue;

    const discountPercent = Math.round(Number(prop.discount_pct) * 100);

    out.push({
      id: row.id,
      proposal_id: row.proposal_id,
      batch_id: primary.batch_id,
      product: primary.product,
      is_bundle: isBundle,
      bundle_items: items,
      normal_price_total: normalPriceTotal,
      title: prop.title,
      qty_available: bundleQty,
      sale_price: row.sale_price,
      discount_percent: discountPercent,
      promo_copy: prop.promo_copy,
      active_until: row.active_until,
      recommended_window: recommendedWindow(sisaJam),
      total_hpp: hppPriceTotal * bundleQty,
      total_promo: row.sale_price * bundleQty,
      is_published: row.is_published,
    });
  }

  return out;
}

export interface PublicCatalogItem {
  id: string;
  title: string;
  category: string;
  image_url: string | null;
  sku_name: string;
  is_bundle: boolean;
  item_names: string[];
  item_images: Array<{ src: string; alt: string }>;
  normal_price: number;
  sale_price: number;
  discount_percent: number;
  qty_available: number;
  active_until: string;
  sisa_jam: number;
}

/**
 * Proyeksi khusus halaman pelanggan (/katalog).
 * Sengaja tidak menyertakan HPP, untung/rugi, pesan internal pemilik, atau log.
 */
export async function getPublicCatalogItems(
  now: Date = new Date(),
): Promise<PublicCatalogItem[]> {
  const sales = await getPublishedFlashSales(now);
  return sales.map((sale) => ({
    id: sale.id,
    title: sale.title,
    category: sale.product.category,
    image_url: sale.product.image_url ?? null,
    sku_name: sale.product.sku_name,
    is_bundle: sale.is_bundle,
    item_names: sale.bundle_items.map((it) => it.product.sku_name),
    item_images:
      sale.is_bundle && sale.bundle_items.length > 0
        ? sale.bundle_items.map((it) => ({
            src: getProductImage(
              it.product.sku_name,
              it.product.category,
              it.product.image_url,
            ),
            alt: it.product.sku_name,
          }))
        : [
            {
              src: getProductImage(
                sale.product.sku_name,
                sale.product.category,
                sale.product.image_url,
              ),
              alt: sale.product.sku_name,
            },
          ],
    normal_price: sale.normal_price_total,
    sale_price: sale.sale_price,
    discount_percent: sale.discount_percent,
    qty_available: sale.qty_available,
    active_until: sale.active_until,
    sisa_jam: calcRemainingHours(sale.active_until, now),
  }));
}

export async function getAuditLogs(limit = 50): Promise<AuditLogItem[]> {
  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("trace_approval_logs")
    .select("id, proposal_id, tool_name, summary, decision, decided_at")
    .order("decided_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Supabase getAuditLogs error:", error);
    throw new Error("Gagal mengambil riwayat audit log.");
  }

  return (data ?? []) as AuditLogItem[];
}

export async function getDashboardSummary(
  now: Date = new Date(),
): Promise<SummaryApiResponse> {
  const supabase = getServerSupabase();
  const imageMap = await getProductImageMap(supabase);
  const [batches, proposals, flashSales, auditLogs] = await Promise.all([
    getBatchesWithProducts(now, imageMap),
    getProposalsWithDetails(now, imageMap),
    getPublishedFlashSales(now, imageMap),
    getAuditLogs(50),
  ]);

  const active = batches.filter((b) => b.qty_remaining > 0);
  const atRisk = active.filter((b) => b.sisa_jam > 0 && b.sisa_jam <= 48);
  const critical = active.filter((b) => b.sisa_jam > 0 && b.sisa_jam <= 24);
  const expired = active.filter((b) => b.sisa_jam <= 0);
  const threatHpp = atRisk.reduce(
    (sum, b) => sum + b.qty_remaining * b.product.hpp_price,
    0,
  );
  const savedSales = flashSales.reduce((sum, s) => sum + s.total_promo, 0);
  const savedHpp = flashSales.reduce((sum, s) => sum + s.total_hpp, 0);
  const expiredLossHpp = expired.reduce(
    (sum, b) => sum + b.qty_remaining * b.product.hpp_price,
    0,
  );
  const promoNetProfit = savedSales - savedHpp;
  const recoveryRatePct =
    savedHpp > 0 ? Math.round((savedSales / savedHpp) * 1000) / 10 : 0;
  const pendingCount = proposals.filter((p) => p.status === "pending").length;

  const toolNames = new Set([
    "query_expiring_batches",
    "calc_expiry_risk",
    "calc_safe_discount",
    "generate_promo_copy",
    "replan_bundle_options",
    "human_approval_gate",
    "publish_flash_sale",
  ]);
  const traceLogs = auditLogs.filter((l) => toolNames.has(l.tool_name)).slice(0, 12);

  return {
    summary: {
      store_name: STORE_NAME,
      store_city: STORE_CITY,
      ai: getAiStatus(),
      total_batches: active.length,
      at_risk_count: atRisk.length,
      critical_count: critical.length,
      expired_count: expired.length,
      threat_hpp: threatHpp,
      saved_sales: savedSales,
      saved_hpp: savedHpp,
      promo_net_profit: promoNetProfit,
      expired_loss_hpp: expiredLossHpp,
      recovery_rate_pct: recoveryRatePct,
      pending_count: pendingCount,
      live_promo_count: flashSales.length,
    },
    batches,
    proposals,
    flash_sales: flashSales,
    audit_logs: auditLogs,
    trace_logs: traceLogs,
    generated_at: now.toISOString(),
  };
}

export { formatRupiah };
