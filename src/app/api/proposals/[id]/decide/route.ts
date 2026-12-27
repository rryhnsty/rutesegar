import { NextResponse } from "next/server";
import {
  calc_safe_discount,
  logTraceEvent,
  publish_flash_sale,
} from "@/lib/agent";
import { getProposalsWithDetails, getServerSupabase } from "@/lib/db";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

interface DecideBody {
  action?: unknown;
  discount?: unknown;
  discount_percent?: unknown;
  promo_copy?: unknown;
}

function parseOverrideRatio(body: DecideBody, fallbackRatio: number): number {
  if (typeof body.discount === "number" && Number.isFinite(body.discount)) {
    return body.discount > 1 ? body.discount / 100 : body.discount;
  }
  if (
    typeof body.discount_percent === "number" &&
    Number.isFinite(body.discount_percent)
  ) {
    return body.discount_percent / 100;
  }
  return fallbackRatio;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as DecideBody;
    const action = typeof body.action === "string" ? body.action.trim() : "";

    if (action !== "approve" && action !== "donate" && action !== "reject") {
      return NextResponse.json(
        { error: "Aksi keputusan tidak valid." },
        { status: 400 },
      );
    }

    const now = new Date();
    const proposals = await getProposalsWithDetails(now);
    const proposal = proposals.find((item) => item.id === id);

    if (!proposal) {
      return NextResponse.json(
        { error: "Usulan promo tidak ditemukan." },
        { status: 404 },
      );
    }

    const promoCopy =
      typeof body.promo_copy === "string" && body.promo_copy.trim()
        ? body.promo_copy.trim()
        : proposal.promo_copy;

    const supabase = getServerSupabase();

    if (action === "approve") {
      if (proposal.sisa_jam <= 0 || proposal.qty <= 0) {
        return NextResponse.json(
          {
            error:
              "Stok sudah melewati batas waktu atau habis, sehingga promo tidak dapat ditayangkan.",
          },
          { status: 400 },
        );
      }

      const overrideRatio = parseOverrideRatio(body, proposal.discount_pct);
      const calc = calc_safe_discount({
        hpp: proposal.hpp_price_total,
        hargaNormal: proposal.normal_price_total,
        qty: proposal.qty,
        sisaJam: proposal.sisa_jam,
        overrideDiscountRatio: overrideRatio,
        clampToSafe: false,
      });

      const safetyNote = calc.isBelowHPP
        ? " (disetujui pemilik meski di bawah modal)"
        : " (harga aman di atas modal)";

      const { flashSaleId } = await publish_flash_sale({
        proposalId: proposal.id,
        salePrice: calc.promoPrice,
        activeUntil: proposal.expiry_at,
        discountRatio: calc.discountRatio,
        isBelowHpp: calc.isBelowHPP,
        promoCopy,
        summary: `Menayangkan "${proposal.title}" seharga ${formatRupiah(calc.promoPrice)} (diskon ${calc.discountPercent}%)${safetyNote}.`,
      });

      const refreshed = await getProposalsWithDetails(new Date());
      const updated = refreshed.find((item) => item.id === id) ?? proposal;

      return NextResponse.json(
        { ok: true, action, flash_sale_id: flashSaleId, proposal: updated },
        { status: 200 },
      );
    }

    if (action === "donate") {
      if (proposal.sisa_jam <= 0 || proposal.qty <= 0) {
        return NextResponse.json(
          {
            error:
              "Stok sudah melewati batas waktu atau habis, sehingga tidak dapat dialihkan ke donasi.",
          },
          { status: 400 },
        );
      }

      const { error: updErr } = await supabase
        .from("agent_proposals")
        .update({ status: "donated", promo_copy: promoCopy })
        .eq("id", proposal.id);

      if (updErr) {
        console.error("Gagal update donasi:", updErr);
        return NextResponse.json(
          { error: "Gagal mengalihkan stok ke donasi." },
          { status: 500 },
        );
      }

      // Pastikan tidak ada promo aktif yang tertinggal di katalog.
      await supabase
        .from("flash_sale_catalog")
        .update({ is_published: false })
        .eq("proposal_id", proposal.id);

      await logTraceEvent({
        proposalId: proposal.id,
        toolName: "human_approval_gate",
        summary: `Pemilik mengalihkan "${proposal.title}" (${proposal.qty} ${proposal.is_bundle ? "paket" : "pcs"}) ke donasi.`,
        decision: "donated",
      });
    } else {
      const { error: rejErr } = await supabase
        .from("agent_proposals")
        .update({ status: "rejected" })
        .eq("id", proposal.id);

      if (rejErr) {
        console.error("Gagal menolak usulan:", rejErr);
        return NextResponse.json(
          { error: "Gagal menolak usulan promo." },
          { status: 500 },
        );
      }

      await supabase
        .from("flash_sale_catalog")
        .update({ is_published: false })
        .eq("proposal_id", proposal.id);

      await logTraceEvent({
        proposalId: proposal.id,
        toolName: "human_approval_gate",
        summary: `Pemilik menolak usulan "${proposal.title}".`,
        decision: "rejected",
      });
    }

    const refreshed = await getProposalsWithDetails(new Date());
    const updated = refreshed.find((item) => item.id === id) ?? proposal;

    return NextResponse.json(
      { ok: true, action, proposal: updated },
      { status: 200 },
    );
  } catch (error) {
    console.error("POST /api/proposals/[id]/decide error:", error);
    return NextResponse.json(
      { error: "Terjadi kendala saat menyimpan keputusan pemilik." },
      { status: 500 },
    );
  }
}
