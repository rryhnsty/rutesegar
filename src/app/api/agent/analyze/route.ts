import { NextResponse } from "next/server";
import { runAgentAnalysis } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await runAgentAnalysis(new Date());
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("POST /api/agent/analyze error:", error);
    return NextResponse.json(
      { error: "Gagal menjalankan analisis stok otomatis." },
      { status: 500 },
    );
  }
}
