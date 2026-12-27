import { NextResponse } from "next/server";
import { getAiStatus } from "@/lib/ai";
import { getProposalsWithDetails, getPublishedFlashSales } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();
    const [proposals, flashSales] = await Promise.all([
      getProposalsWithDetails(now),
      getPublishedFlashSales(now),
    ]);
    const publishedProposalIds = flashSales.map((item) => item.proposal_id);

    return NextResponse.json(
      {
        proposals,
        published_proposal_ids: publishedProposalIds,
        ai: getAiStatus(),
        generated_at: now.toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/proposals error:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar usulan promo." },
      { status: 500 },
    );
  }
}
