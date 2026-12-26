export type RiskStatus = "Kedaluwarsa" | "Kritis" | "Waspada" | "Aman";

export interface ProductRecord {
  id: string;
  sku_name: string;
  category: string;
  hpp_price: number;
  normal_price: number;
}

export interface InventoryBatchRecord {
  id: string;
  product_id: string;
  qty_remaining: number;
  expiry_at: string;
}

export interface BatchWithProduct extends InventoryBatchRecord {
  product: ProductRecord;
  sisa_jam: number;
  status: RiskStatus;
}

export interface FormulaInput {
  hpp: number;
  hargaNormal: number;
  qty: number;
  sisaJam: number;
}

export interface FormulaResult {
  riskScore: number;
  riskScoreRounded: number;
  breakEvenDiscount: number;
  breakEvenDiscountPct: number;
  suggestedDiscount: number;
  suggestedDiscountPct: number;
  promoPrice: number;
  isBelowHPP: boolean;
  status: RiskStatus;
  canDiscount: boolean;
  canPromote: boolean;
  canDonate: boolean;
}

export interface BatchesApiResponse {
  batches: BatchWithProduct[];
  generated_at: string;
}
