import { NextResponse } from "next/server";
import { logTraceEvent } from "@/lib/agent";
import { getProposalsWithDetails, getServerSupabase } from "@/lib/db";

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

    const supabase = getServerSupabase();

    const { error: unpubErr } = await supabase
      .from("flash_sale_catalog")
      .update({ is_published: false })
      .eq("proposal_id", proposal.id);

    if (unpubErr) {
      console.error("Gagal menonaktifkan flash_sale_catalog:", unpubErr);
      return NextResponse.json(
        { error: "Gagal menarik promo dari katalog." },
        { status: 500 },
      );
    }

    const { error: propErr } = await supabase
      .from("agent_proposals")
      .update({ status: "pending" })
      .eq("id", proposal.id);

    if (propErr) {
      console.error("Gagal mengembalikan status proposal:", propErr);
      return NextResponse.json(
        { error: "Gagal memperbarui status usulan." },
        { status: 500 },
      );
    }

    await logTraceEvent({
      proposalId: proposal.id,
      toolName: "human_approval_gate",
      summary: `Pemilik membatalkan & menarik "${proposal.title}" dari katalog promo tayang.`,
      decision: "unpublished",
    });

    const refreshed = await getProposalsWithDetails(new Date());
    const updated = refreshed.find((item) => item.id === id) ?? proposal;

    return NextResponse.json({ ok: true, proposal: updated }, { status: 200 });
  } catch (error) {
    console.error("POST /api/proposals/[id]/unpublish error:", error);
    return NextResponse.json(
      { error: "Terjadi kendala saat menarik promo dari katalog." },
      { status: 500 },
    );
  }
}
