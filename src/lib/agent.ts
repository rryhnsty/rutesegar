import {
  STORE_CITY,
  STORE_NAME,
  getBatchesWithProducts,
  getProposalsWithDetails,
  getServerSupabase,
} from "./db.ts";
import {
  generatePromoCopy as callGeminiPromoCopy,
  getAiStatus,
  type PromoCopyInput,
  type PromoCopyResult,
} from "./ai.ts";
import {
  calcBreakEvenDiscount,
  clamp,
  evaluateBatchRisk,
  roundTo,
} from "./formulas.ts";
import { formatRupiah, roundToHundred } from "./format.ts";
import type {
  BatchWithProduct,
  ProposalWithDetails,
} from "./types.ts";

export interface SafeDiscountResult {
  riskScore: number;
  status: string;
  breakEvenDiscount: number;
  breakEvenDiscountPct: number;
  maxSafeDiscount: number;
  maxSafeDiscountPct: number;
  discountRatio: number;
  discountPercent: number;
  promoPrice: number;
  isBelowHPP: boolean;
}

export interface BundleCandidate {
  urgent: BatchWithProduct;
  partner: BatchWithProduct;
  qty: number;
  normalPriceTotal: number;
  hppPriceTotal: number;
  minSisaJam: number;
}

export interface AgentAnalysisResult {
  usedAI: boolean;
  aiModel: string;
  trace: string[];
  proposals: ProposalWithDetails[];
  reasons: Record<string, string>;
  createdCount: number;
}

/**
 * Mencatat langkah kerja tool agen atau keputusan pemilik ke tabel trace_approval_logs.
 */
export async function logTraceEvent(params: {
  proposalId?: string | null;
  toolName: string;
  summary: string;
  decision: string;
}): Promise<void> {
  const supabase = getServerSupabase();
  const { error } = await supabase.from("trace_approval_logs").insert({
    proposal_id: params.proposalId ?? null,
    tool_name: params.toolName,
    summary: params.summary,
    decision: params.decision,
  });

  if (error) {
    console.error("Gagal mencatat trace_approval_logs:", error);
  }
}

/**
 * Menghitung diskon maksimal (rasio 0..1) yang tetap aman di atas modal
 * setelah harga dibulatkan ke kelipatan Rp100 terdekat.
 */
export function calcMaxSafeDiscount(
  hargaNormal: number,
  hpp: number,
): number {
  if (hargaNormal <= 0 || hpp >= hargaNormal) {
    return 0;
  }
  const rawBreakEven = calcBreakEvenDiscount(hargaNormal, hpp);
  // Batasi maksimal 55% dan turunkan ke persen bulat yang aman setelah pembulatan Rp100.
  let candidatePct = Math.min(55, Math.floor(rawBreakEven * 100));
  while (candidatePct > 0) {
    const ratio = candidatePct / 100;
    const roundedPrice = roundToHundred(hargaNormal * (1 - ratio));
    if (roundedPrice >= hpp) {
      return roundTo(ratio, 4);
    }
    candidatePct -= 1;
  }
  return 0;
}

/**
 * TOOL 1: query_expiring_batches
 * Mengambil stok roti yang masih layak jual namun mendekati batas simpan (<= 48 jam).
 */
export async function query_expiring_batches(now: Date = new Date()): Promise<{
  allBatches: BatchWithProduct[];
  expiringBatches: BatchWithProduct[];
}> {
  const allBatches = await getBatchesWithProducts(now);
  const expiringBatches = allBatches
    .filter((b) => b.can_action && b.qty_remaining > 0 && b.sisa_jam > 0 && b.sisa_jam <= 48)
    .sort((a, b) => {
      if (b.risk_score !== a.risk_score) return b.risk_score - a.risk_score;
      return a.sisa_jam - b.sisa_jam;
    });

  return { allBatches, expiringBatches };
}

/**
 * TOOL 2: calc_expiry_risk
 * Menghitung tingkat risiko satu batch menggunakan rumus deterministik formulas.ts.
 */
export function calc_expiry_risk(batch: BatchWithProduct) {
  return evaluateBatchRisk({
    hpp: batch.product.hpp_price,
    hargaNormal: batch.product.normal_price,
    qty: batch.qty_remaining,
    sisaJam: batch.sisa_jam,
  });
}

/**
 * TOOL 3: calc_safe_discount
 * Menghitung diskon aman, harga promo bulat Rp100, dan status di bawah modal.
 */
export function calc_safe_discount(params: {
  hpp: number;
  hargaNormal: number;
  qty: number;
  sisaJam: number;
  overrideDiscountRatio?: number;
  clampToSafe?: boolean;
}): SafeDiscountResult {
  const risk = evaluateBatchRisk({
    hpp: params.hpp,
    hargaNormal: params.hargaNormal,
    qty: params.qty,
    sisaJam: params.sisaJam,
  });

  const maxSafeDiscount = calcMaxSafeDiscount(params.hargaNormal, params.hpp);
  let chosenRatio =
    typeof params.overrideDiscountRatio === "number"
      ? clamp(params.overrideDiscountRatio, 0, 0.8)
      : risk.suggestedDiscount;

  if (params.clampToSafe) {
    chosenRatio = Math.min(chosenRatio, maxSafeDiscount);
  }

  // Bulatkan rasio ke 2 desimal (persen bulat) agar rapi dan konsisten dengan slider UI.
  const discountPercent = Math.round(chosenRatio * 100);
  const discountRatio = roundTo(discountPercent / 100, 4);
  const promoPrice = roundToHundred(params.hargaNormal * (1 - discountRatio));

  return {
    riskScore: risk.riskScoreRounded,
    status: risk.status,
    breakEvenDiscount: risk.breakEvenDiscount,
    breakEvenDiscountPct: risk.breakEvenDiscountPct,
    maxSafeDiscount,
    maxSafeDiscountPct: Math.round(maxSafeDiscount * 100),
    discountRatio,
    discountPercent,
    promoPrice,
    isBelowHPP: promoPrice < params.hpp,
  };
}

/**
 * TOOL 4: replan_bundle_options
 * Menyusun opsi Paket Hemat 2 produk: 1 stok mendesak + 1 produk margin sehat.
 */
export function replan_bundle_options(
  expiringBatches: BatchWithProduct[],
  allBatches: BatchWithProduct[],
): BundleCandidate | null {
  if (expiringBatches.length === 0) return null;
  const urgent = expiringBatches[0];

  const partnerCandidates = allBatches
    .filter((b) => {
      if (b.id === urgent.id) return false;
      if (b.product_id === urgent.product_id) return false;
      if (!b.can_action || b.qty_remaining < 2) return false;
      if (b.sisa_jam <= 24) return false;
      return b.product.normal_price > b.product.hpp_price;
    })
    .sort((a, b) => {
      const marginA = calcBreakEvenDiscount(a.product.normal_price, a.product.hpp_price);
      const marginB = calcBreakEvenDiscount(b.product.normal_price, b.product.hpp_price);
      if (marginB !== marginA) return marginB - marginA;
      return b.sisa_jam - a.sisa_jam;
    });

  const partner = partnerCandidates[0];
  if (!partner) return null;

  const qty = Math.min(urgent.qty_remaining, partner.qty_remaining, 10);
  if (qty <= 0) return null;

  return {
    urgent,
    partner,
    qty,
    normalPriceTotal: urgent.product.normal_price + partner.product.normal_price,
    hppPriceTotal: urgent.product.hpp_price + partner.product.hpp_price,
    minSisaJam: Math.min(urgent.sisa_jam, partner.sisa_jam),
  };
}

/**
 * TOOL 5: generate_promo_copy
 * Memanggil modul Gemini (src/lib/ai.ts) dengan pengaman timeout & template otomatis.
 */
export async function generate_promo_copy(
  input: PromoCopyInput,
): Promise<PromoCopyResult> {
  return callGeminiPromoCopy(input);
}

/**
 * TOOL 6: publish_flash_sale
 * Hanya boleh dipanggil SETELAH pemilik toko menyetujui usulan (Approval Gate).
 */
export async function publish_flash_sale(params: {
  proposalId: string;
  salePrice: number;
  activeUntil: string;
  discountRatio: number;
  isBelowHpp: boolean;
  promoCopy: string;
  summary: string;
}): Promise<{ flashSaleId: string }> {
  const supabase = getServerSupabase();

  const { error: propErr } = await supabase
    .from("agent_proposals")
    .update({
      discount_pct: roundTo(params.discountRatio, 4),
      is_below_hpp: params.isBelowHpp,
      promo_copy: params.promoCopy,
      status: "approved",
    })
    .eq("id", params.proposalId);

  if (propErr) {
    console.error("Gagal update status agent_proposals:", propErr);
    throw new Error("Gagal memperbarui status usulan promo.");
  }

  // Pastikan tidak membuat baris ganda di flash_sale_catalog untuk proposal yang sama.
  const { data: existing, error: existingErr } = await supabase
    .from("flash_sale_catalog")
    .select("id")
    .eq("proposal_id", params.proposalId)
    .limit(1);

  if (existingErr) {
    console.error("Gagal memeriksa flash_sale_catalog:", existingErr);
    throw new Error("Gagal memeriksa katalog promo.");
  }

  let flashSaleId: string;
  if (existing && existing.length > 0) {
    const existingId = String(existing[0].id);
    const { error: updErr } = await supabase
      .from("flash_sale_catalog")
      .update({
        sale_price: Math.round(params.salePrice),
        active_until: params.activeUntil,
        is_published: true,
      })
      .eq("id", existingId);

    if (updErr) {
      console.error("Gagal update flash_sale_catalog:", updErr);
      throw new Error("Gagal memperbarui katalog promo tayang.");
    }
    flashSaleId = existingId;
  } else {
    const { data: inserted, error: insErr } = await supabase
      .from("flash_sale_catalog")
      .insert({
        proposal_id: params.proposalId,
        sale_price: Math.round(params.salePrice),
        active_until: params.activeUntil,
        is_published: true,
      })
      .select("id")
      .single();

    if (insErr || !inserted) {
      console.error("Gagal insert flash_sale_catalog:", insErr);
      throw new Error("Gagal menayangkan promo ke katalog.");
    }
    flashSaleId = String(inserted.id);
  }

  await logTraceEvent({
    proposalId: params.proposalId,
    toolName: "publish_flash_sale",
    summary: params.summary,
    decision: "approved",
  });

  return { flashSaleId };
}

function makeBatchSignature(batchIds: string[]): string {
  return [...batchIds].sort().join("|");
}

async function savePendingProposal(params: {
  title: string;
  discountRatio: number;
  isBelowHpp: boolean;
  promoCopy: string;
  items: Array<{ batchId: string; qty: number }>;
}): Promise<string> {
  const supabase = getServerSupabase();

  const { data: inserted, error: propErr } = await supabase
    .from("agent_proposals")
    .insert({
      title: params.title,
      discount_pct: roundTo(params.discountRatio, 4),
      is_below_hpp: params.isBelowHpp,
      promo_copy: params.promoCopy,
      status: "pending",
    })
    .select("id")
    .single();

  if (propErr || !inserted) {
    console.error("Gagal menyimpan agent_proposals:", propErr);
    throw new Error("Gagal menyimpan usulan promo baru.");
  }

  const proposalId = String(inserted.id);
  const { error: linkErr } = await supabase.from("proposal_batches").insert(
    params.items.map((item) => ({
      proposal_id: proposalId,
      batch_id: item.batchId,
      qty: item.qty,
    })),
  );

  if (linkErr) {
    console.error("Gagal menyimpan proposal_batches:", linkErr);
    // Hapus proposal yatim agar data tetap rapi.
    await supabase.from("agent_proposals").delete().eq("id", proposalId);
    throw new Error("Gagal menautkan stok ke usulan promo.");
  }

  return proposalId;
}

/**
 * Orkestrasi utama Agen AI RuteSegar.
 * Menjalankan rangkaian tool nyata, mencatat jejak langkah, lalu menyimpan
 * usulan dengan status 'pending' (berhenti di gerbang persetujuan pemilik).
 */
export async function runAgentAnalysis(
  now: Date = new Date(),
): Promise<AgentAnalysisResult> {
  const trace: string[] = [];
  const reasons: Record<string, string> = {};
  let usedAnyAI = false;
  let aiModel = getAiStatus().model;
  let createdCount = 0;

  // Langkah 1: Cek stok mendekati batas simpan
  const { allBatches, expiringBatches } = await query_expiring_batches(now);
  trace.push(
    `Memeriksa stok toko: ditemukan ${expiringBatches.length} stok yang perlu segera diselamatkan (sisa waktu ≤ 48 jam).`,
  );
  await logTraceEvent({
    toolName: "query_expiring_batches",
    summary: `Ditemukan ${expiringBatches.length} stok berisiko dari total ${allBatches.length} batch.`,
    decision: "info",
  });

  if (expiringBatches.length === 0) {
    trace.push("Semua stok masih aman untuk saat ini. Belum ada usulan promo baru yang perlu dibuat.");
    const existingProposals = await getProposalsWithDetails(now);
    return {
      usedAI: false,
      aiModel,
      trace,
      proposals: existingProposals,
      reasons,
      createdCount: 0,
    };
  }

  // Ambil daftar usulan yang masih menunggu agar tidak membuat duplikat persis sama.
  const existingProposals = await getProposalsWithDetails(now);
  const existingPendingSignatures = new Set(
    existingProposals
      .filter((p) => p.status === "pending")
      .map((p) => makeBatchSignature(p.bundle_items.map((it) => it.batch_id))),
  );

  // Langkah 2 & 3: Evaluasi risiko & diskon aman untuk maksimal 3 stok paling mendesak.
  const topUrgent = expiringBatches.slice(0, 3);
  trace.push(
    `Menghitung urutan prioritas & harga diskon aman untuk ${topUrgent.length} produk teratas agar toko tetap untung.`,
  );

  for (const batch of topUrgent) {
    const signature = makeBatchSignature([batch.id]);
    const risk = calc_expiry_risk(batch);
    const safeDisc = calc_safe_discount({
      hpp: batch.product.hpp_price,
      hargaNormal: batch.product.normal_price,
      qty: batch.qty_remaining,
      sisaJam: batch.sisa_jam,
      clampToSafe: true,
    });

    await logTraceEvent({
      toolName: "calc_expiry_risk",
      summary: `${batch.product.sku_name}: skor risiko ${risk.riskScoreRounded}/100 (${risk.status}, sisa ${batch.sisa_jam.toFixed(1)} jam).`,
      decision: "info",
    });

    if (existingPendingSignatures.has(signature)) {
      trace.push(
        `Usulan satuan untuk ${batch.product.sku_name} sudah ada di daftar tunggu persetujuan.`,
      );
      continue;
    }

    await logTraceEvent({
      toolName: "calc_safe_discount",
      summary: `${batch.product.sku_name}: diskon aman ${safeDisc.discountPercent}% (${formatRupiah(safeDisc.promoPrice)}).`,
      decision: safeDisc.isBelowHPP ? "warning" : "safe",
    });

    const copy = await generate_promo_copy({
      storeName: STORE_NAME,
      storeCity: STORE_CITY,
      primaryProduct: batch.product,
      isBundle: false,
      qty: batch.qty_remaining,
      normalPriceTotal: batch.product.normal_price,
      promoPrice: safeDisc.promoPrice,
      discountPercent: safeDisc.discountPercent,
      sisaJam: batch.sisa_jam,
    });

    if (copy.usedAI) {
      usedAnyAI = true;
      aiModel = copy.aiSource;
    }

    const proposalId = await savePendingProposal({
      title: copy.title,
      discountRatio: safeDisc.discountRatio,
      isBelowHpp: safeDisc.isBelowHPP,
      promoCopy: copy.promo_copy,
      items: [{ batchId: batch.id, qty: batch.qty_remaining }],
    });

    reasons[proposalId] = copy.reason;
    existingPendingSignatures.add(signature);
    createdCount += 1;

    await logTraceEvent({
      proposalId,
      toolName: "generate_promo_copy",
      summary: `Menyusun draf promo "${copy.title}" (${copy.usedAI ? "asisten pintar" : "template otomatis"}).`,
      decision: "pending",
    });

    trace.push(
      `Menyiapkan usulan satuan "${copy.title}" seharga ${formatRupiah(safeDisc.promoPrice)} (hemat ${safeDisc.discountPercent}%).`,
    );
  }

  // Langkah 4: Susun Paket Hemat 2 produk (1 mendesak + 1 margin sehat).
  const bundle = replan_bundle_options(expiringBatches, allBatches);
  if (bundle) {
    const bundleSig = makeBatchSignature([bundle.urgent.id, bundle.partner.id]);
    if (existingPendingSignatures.has(bundleSig)) {
      trace.push(
        `Usulan Paket Hemat ${bundle.urgent.product.sku_name} + ${bundle.partner.product.sku_name} sudah ada di daftar tunggu.`,
      );
    } else {
      const safeBundleDisc = calc_safe_discount({
        hpp: bundle.hppPriceTotal,
        hargaNormal: bundle.normalPriceTotal,
        qty: bundle.qty,
        sisaJam: bundle.minSisaJam,
        clampToSafe: true,
      });

      await logTraceEvent({
        toolName: "replan_bundle_options",
        summary: `Paket Hemat: ${bundle.urgent.product.sku_name} + ${bundle.partner.product.sku_name} (${bundle.qty} paket, diskon aman ${safeBundleDisc.discountPercent}%).`,
        decision: safeBundleDisc.isBelowHPP ? "warning" : "safe",
      });

      const bundleCopy = await generate_promo_copy({
        storeName: STORE_NAME,
        storeCity: STORE_CITY,
        primaryProduct: bundle.urgent.product,
        secondaryProduct: bundle.partner.product,
        isBundle: true,
        qty: bundle.qty,
        normalPriceTotal: bundle.normalPriceTotal,
        promoPrice: safeBundleDisc.promoPrice,
        discountPercent: safeBundleDisc.discountPercent,
        sisaJam: bundle.minSisaJam,
      });

      if (bundleCopy.usedAI) {
        usedAnyAI = true;
        aiModel = bundleCopy.aiSource;
      }

      const bundleProposalId = await savePendingProposal({
        title: bundleCopy.title,
        discountRatio: safeBundleDisc.discountRatio,
        isBelowHpp: safeBundleDisc.isBelowHPP,
        promoCopy: bundleCopy.promo_copy,
        items: [
          { batchId: bundle.urgent.id, qty: bundle.qty },
          { batchId: bundle.partner.id, qty: bundle.qty },
        ],
      });

      reasons[bundleProposalId] = bundleCopy.reason;
      createdCount += 1;

      await logTraceEvent({
        proposalId: bundleProposalId,
        toolName: "generate_promo_copy",
        summary: `Menyusun draf Paket Hemat "${bundleCopy.title}".`,
        decision: "pending",
      });

      trace.push(
        `Menyusun Paket Hemat 2 produk: ${bundle.urgent.product.sku_name} + ${bundle.partner.product.sku_name} seharga ${formatRupiah(safeBundleDisc.promoPrice)} (${bundle.qty} paket).`,
      );
    }
  } else {
    trace.push(
      "Belum ditemukan pasangan produk bermargin sehat yang cocok untuk dibuat Paket Hemat 2 produk.",
    );
  }

  // Langkah 5: Berhenti di gerbang persetujuan pemilik toko (tidak pernah tayang otomatis).
  trace.push(
    createdCount > 0
      ? `Selesai membuat ${createdCount} usulan baru. Semua menunggu persetujuan pemilik toko sebelum tayang.`
      : "Tidak ada usulan baru tambahan karena semua rekomendasi sudah menunggu persetujuan Anda.",
  );
  await logTraceEvent({
    toolName: "human_approval_gate",
    summary: `${createdCount} usulan baru menunggu persetujuan pemilik toko.`,
    decision: "pending",
  });

  const updatedProposals = await getProposalsWithDetails(now);
  return {
    usedAI: usedAnyAI,
    aiModel: usedAnyAI ? aiModel : "fallback-deterministic",
    trace,
    proposals: updatedProposals,
    reasons,
    createdCount,
  };
}
