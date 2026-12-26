import type { FormulaInput, FormulaResult, RiskStatus } from "./types.ts";

/**
 * Membatasi angka agar selalu berada di antara nilai min dan max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Membulatkan angka ke jumlah angka di belakang koma tertentu.
 */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Menghitung sisa jam dari waktu kedaluwarsa terhadap waktu acuan.
 */
export function calcRemainingHours(
  expiryAt: string | Date,
  now: Date = new Date(),
): number {
  const expiryTime =
    expiryAt instanceof Date ? expiryAt.getTime() : Date.parse(expiryAt);
  const diffHours = (expiryTime - now.getTime()) / (1000 * 60 * 60);
  return roundTo(diffHours, 1);
}

/**
 * Menentukan label status risiko berdasarkan sisa jam kedaluwarsa.
 */
export function getRiskStatus(sisaJam: number): RiskStatus {
  if (sisaJam <= 0) {
    return "Kedaluwarsa";
  }
  if (sisaJam <= 24) {
    return "Kritis";
  }
  if (sisaJam <= 48) {
    return "Waspada";
  }
  return "Aman";
}

/**
 * Menghitung RiskScore (0-100) dari sisa jam dan kuantitas stok.
 */
export function calcRiskScore(sisaJam: number, qty: number): number {
  const safeQty = Math.max(qty, 0);
  const timeFactor = 1 - sisaJam / 48;
  const qtyFactor = 0.7 + 0.3 * Math.min(safeQty / 20, 1);
  return clamp(100 * timeFactor * qtyFactor, 0, 100);
}

/**
 * Menghitung batas diskon impas (BreakEvenDiscount) terhadap HPP.
 */
export function calcBreakEvenDiscount(
  hargaNormal: number,
  hpp: number,
): number {
  if (hargaNormal <= 0) {
    return 0;
  }
  return (hargaNormal - hpp) / hargaNormal;
}

/**
 * Menghitung usulan diskon deterministik berdasarkan RiskScore (maksimal 55%).
 */
export function calcSuggestedDiscount(riskScore: number): number {
  return Math.min(0.55, 0.15 + 0.4 * (riskScore / 100));
}

/**
 * Menghitung harga promo setelah diskon dan dibulatkan ke Rupiah terdekat.
 */
export function calcPromoPrice(hargaNormal: number, discount: number): number {
  return Math.round(hargaNormal * (1 - discount));
}

/**
 * Mengevaluasi seluruh metrik risiko, diskon aman, harga promo, dan kelayakan aksi.
 * Produk kedaluwarsa (sisaJam <= 0) atau stok habis (qty <= 0) tidak boleh didiskon,
 * dipromosikan, atau didonasikan.
 */
export function evaluateBatchRisk(input: FormulaInput): FormulaResult {
  const { hpp, hargaNormal, qty, sisaJam } = input;
  const status = getRiskStatus(sisaJam);
  const riskScore = calcRiskScore(sisaJam, qty);
  const breakEvenDiscount = calcBreakEvenDiscount(hargaNormal, hpp);
  const isActionable = sisaJam > 0 && qty > 0;

  const suggestedDiscount = isActionable ? calcSuggestedDiscount(riskScore) : 0;
  const promoPrice = isActionable
    ? calcPromoPrice(hargaNormal, suggestedDiscount)
    : hargaNormal;
  const isBelowHPP = isActionable ? promoPrice < hpp : false;

  return {
    riskScore,
    riskScoreRounded: roundTo(riskScore, 1),
    breakEvenDiscount,
    breakEvenDiscountPct: roundTo(breakEvenDiscount * 100, 2),
    suggestedDiscount,
    suggestedDiscountPct: roundTo(suggestedDiscount * 100, 2),
    promoPrice,
    isBelowHPP,
    status,
    canDiscount: isActionable,
    canPromote: isActionable,
    canDonate: isActionable,
  };
}
