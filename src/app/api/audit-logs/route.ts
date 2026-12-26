import { NextResponse } from "next/server";
import { getAuditLogs } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const logs = await getAuditLogs(80);
    return NextResponse.json({ audit_logs: logs }, { status: 200 });
  } catch (error) {
    console.error("GET /api/audit-logs error:", error);
    return NextResponse.json({ error: "Gagal mengambil log audit." }, { status: 500 });
  }
}
