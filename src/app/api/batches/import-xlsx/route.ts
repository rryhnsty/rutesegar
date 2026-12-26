import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";

function normHeader(val: unknown): string {
  return String(val ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function toNum(val: unknown): number {
  if (typeof val === "number") return val;
  if (val && typeof val === "object" && "result" in val) {
    const r = (val as { result?: unknown }).result;
    if (typeof r === "number") return r;
  }
  const cleaned = String(val ?? "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function cellText(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object" && "text" in val) {
    return String((val as { text?: unknown }).text ?? "").trim();
  }
  if (typeof val === "object" && "result" in val) {
    return String((val as { result?: unknown }).result ?? "").trim();
  }
  return String(val).trim();
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Pilih file Excel (.xlsx) terlebih dahulu." }, { status: 400 });
    }

    const name = file.name.toLowerCase();
    if (!name.endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Gunakan file Excel berformat .xlsx (unduh template terlebih dahulu bila perlu)." },
        { status: 400 },
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuf);
    const ws = wb.worksheets[0];
    if (!ws) {
      return NextResponse.json({ error: "File Excel kosong." }, { status: 400 });
    }

    // Detect header row (row 1..10)
    let headerRowNum = -1;
    const colMap: Record<string, number> = {};
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const row = ws.getRow(r);
      const found: Record<string, number> = {};
      row.eachCell((cell, colNumber) => {
        const h = normHeader(cell.value);
        if (h.includes("nama_produk") || h === "produk" || h === "product_name" || h === "nama") found.name = colNumber;
        if (h.includes("kategori") || h === "category") found.category = colNumber;
        if (h.includes("jumlah") || h === "qty" || h.includes("stok")) found.qty = colNumber;
        if (h.includes("modal") || h.includes("hpp")) found.hpp = colNumber;
        if (h.includes("normal") || h === "harga" || h.includes("jual")) found.normalPrice = colNumber;
        if (h.includes("sisa") || h.includes("jam") || h.includes("hours")) found.hoursLeft = colNumber;
      });
      if (found.name && found.qty) {
        headerRowNum = r;
        Object.assign(colMap, found);
        break;
      }
    }

    if (headerRowNum === -1) {
      return NextResponse.json(
        { error: "Header kolom tidak dikenali. Gunakan template Excel RuteSegar agar formatnya sesuai." },
        { status: 400 },
      );
    }

    const supabase = getServerSupabase();
    const nowMs = Date.now();
    let imported = 0;

    for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const skuName = cellText(row.getCell(colMap.name).value);
      if (!skuName || skuName.toUpperCase().startsWith("TOTAL")) continue;

      const qty = Math.round(toNum(row.getCell(colMap.qty).value));
      if (!(qty > 0)) continue;

      const category = colMap.category ? cellText(row.getCell(colMap.category).value) || "Umum" : "Umum";
      const hpp = colMap.hpp ? Math.max(0, Math.round(toNum(row.getCell(colMap.hpp).value))) : 0;
      const normalPrice = colMap.normalPrice
        ? Math.max(500, Math.round(toNum(row.getCell(colMap.normalPrice).value)))
        : Math.max(1000, hpp * 2);
      const hoursLeft = colMap.hoursLeft
        ? Math.max(1, toNum(row.getCell(colMap.hoursLeft).value) || 24)
        : 24;

      const { data: prod, error: pErr } = await supabase
        .from("products")
        .insert({
          sku_name: skuName,
          category,
          hpp_price: hpp,
          normal_price: normalPrice,
        })
        .select("id")
        .single();

      if (pErr || !prod) continue;

      const expiryAt = new Date(nowMs + hoursLeft * 60 * 60 * 1000).toISOString();
      const { error: bErr } = await supabase.from("inventory_batches").insert({
        product_id: prod.id,
        qty_remaining: qty,
        expiry_at: expiryAt,
      });

      if (!bErr) imported++;
    }

    if (imported === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris produk valid yang ditemukan di dalam file Excel." },
        { status: 400 },
      );
    }

    await supabase.from("trace_approval_logs").insert({
      proposal_id: null,
      tool_name: "import_csv",
      summary: `Berhasil mengimpor ${imported} produk dari file Excel (${file.name}).`,
      decision: "info",
    });

    return NextResponse.json({ ok: true, imported }, { status: 201 });
  } catch (error) {
    console.error("POST /api/batches/import-xlsx error:", error);
    return NextResponse.json({ error: "Gagal membaca file Excel." }, { status: 500 });
  }
}
