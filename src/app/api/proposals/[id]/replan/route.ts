import { NextResponse } from "next/server";
import {
  calcMaxSafeDiscount,
  calc_safe_discount,
  logTraceEvent,
} from "@/lib/agent";
import { buildDeterministicPromoCopy } from "@/lib/ai";
import {
  STORE_CITY,
  STORE_NAME,
  getProposalsWithDetails,
  getServerSupabase,
} from "@/lib/db";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const now = new Date();
    const proposals = await getProposalsWithDetails(now);
    const proposal = proposals.find((item) => item.id === id);

    if (!proposal) {
      return NextResponse.json(
        { error: "Usulan promo tidak ditemukan." },
        { status: 404 },
      );
    }

    const maxSafeDiscount = calcMaxSafeDiscount(
      proposal.normal_price_total,
      proposal.hpp_price_total,
    );
    const safeCalc = calc_safe_discount({
      hpp: proposal.hpp_price_total,
      hargaNormal: proposal.normal_price_total,
      qty: proposal.qty,
      sisaJam: proposal.sisa_jam,
      overrideDiscountRatio: maxSafeDiscount,
      clampToSafe: true,
    });

    const copy = buildDeterministicPromoCopy({
      storeName: STORE_NAME,
      storeCity: STORE_CITY,
      primaryProduct: proposal.bundle_items[0].product,
      secondaryProduct: proposal.is_bundle
        ? proposal.bundle_items[1]?.product ?? null
        : null,
      isBundle: proposal.is_bundle,
      qty: proposal.qty,
      normalPriceTotal: proposal.normal_price_total,
      promoPrice: safeCalc.promoPrice,
      discountPercent: safeCalc.discountPercent,
      sisaJam: proposal.sisa_jam,
    });

    const wasRejected = proposal.status === "rejected";
    const supabase = getServerSupabase();
    const { error: updErr } = await supabase
      .from("agent_proposals")
      .update({
        title: copy.title,
        discount_pct: safeCalc.discountRatio,
        is_below_hpp: safeCalc.isBelowHPP,
        promo_copy: copy.promo_copy,
        ...(wasRejected ? { status: "pending" } : {}),
      })
      .eq("id", proposal.id);

    if (updErr) {
      console.error("Gagal replan proposal:", updErr);
      return NextResponse.json(
        { error: "Gagal menyesuaikan harga aman." },
        { status: 500 },
      );
    }

    await logTraceEvent({
      proposalId: proposal.id,
      toolName: wasRejected ? "replan_bundle_options" : "calc_safe_discount",
      summary: wasRejected
        ? `Merancang ulang usulan ditolak "${copy.title}" ke harga aman ${formatRupiah(safeCalc.promoPrice)} (diskon ${safeCalc.discountPercent}%) dan mengembalikan ke daftar Menunggu Persetujuan.`
        : `Menyesuaikan harga aman "${copy.title}" ke ${formatRupiah(safeCalc.promoPrice)} (diskon ${safeCalc.discountPercent}%).`,
      decision: wasRejected ? "waiting" : "safe",
    });

    const refreshed = await getProposalsWithDetails(new Date());
    const updated = refreshed.find((item) => item.id === id) ?? proposal;

    return NextResponse.json(
      {
        ok: true,
        proposal: updated,
        reason: copy.reason,
        recommended_window: copy.recommended_window,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("POST /api/proposals/[id]/replan error:", error);
    return NextResponse.json(
      { error: "Terjadi kendala saat menghitung ulang harga aman." },
      { status: 500 },
    );
  }
}
