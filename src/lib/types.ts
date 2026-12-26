export type RiskStatus = "Kedaluwarsa" | "Kritis" | "Waspada" | "Aman";

export type ProposalStatus = "pending" | "approved" | "rejected" | "donated";

export interface ProductRecord {
  id: string;
  sku_name: string;
  category: string;
  hpp_price: number;
  normal_price: number;
  image_url?: string | null;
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
  risk_score: number;
  can_action: boolean;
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

export interface AiStatus {
  configured: boolean;
  model: string;
  label: string;
}

export interface ProposalItemDetail {
  batch_id: string;
  qty: number;
  product: ProductRecord;
  sisa_jam: number;
  expiry_at: string;
}

export interface ProposalWithDetails {
  id: string;
  title: string;
  discount_pct: number;
  discount_percent: number;
  is_below_hpp: boolean;
  promo_copy: string;
  status: ProposalStatus;
  created_at: string;
  batch_id: string;
  qty: number;
  expiry_at: string;
  sisa_jam: number;
  risk_score: number;
  product: ProductRecord;
  is_bundle: boolean;
  bundle_items: ProposalItemDetail[];
  normal_price_total: number;
  hpp_price_total: number;
  promo_price: number;
  break_even_pct: number;
  total_hpp: number;
  total_promo: number;
  net_margin: number;
  recommended_window: string;
  ai_source: string;
}

export interface FlashSaleItem {
  id: string;
  proposal_id: string;
  batch_id: string;
  product: ProductRecord;
  is_bundle: boolean;
  bundle_items: ProposalItemDetail[];
  normal_price_total: number;
  title: string;
  qty_available: number;
  sale_price: number;
  discount_percent: number;
  promo_copy: string;
  active_until: string;
  recommended_window: string;
  total_hpp: number;
  total_promo: number;
  is_published: boolean;
}

export interface AuditLogItem {
  id: string;
  proposal_id: string | null;
  tool_name: string;
  summary: string;
  decision: string;
  decided_at: string;
}

export interface SummaryMetrics {
  store_name: string;
  store_city: string;
  ai: AiStatus;
  total_batches: number;
  at_risk_count: number;
  critical_count: number;
  expired_count: number;
  threat_hpp: number;
  saved_sales: number;
  saved_hpp: number;
  promo_net_profit: number;
  expired_loss_hpp: number;
  recovery_rate_pct: number;
  pending_count: number;
  live_promo_count: number;
}

export interface SummaryApiResponse {
  summary: SummaryMetrics;
  batches: BatchWithProduct[];
  proposals: ProposalWithDetails[];
  flash_sales: FlashSaleItem[];
  audit_logs: AuditLogItem[];
  trace_logs: AuditLogItem[];
  generated_at: string;
}
