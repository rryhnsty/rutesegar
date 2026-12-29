import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/db";
import { formatDateTime, formatExpiryCountdown } from "@/lib/format";

export const dynamic = "force-dynamic";

const FONT_NAME = "Times New Roman";

const COL_DARK = "222222";      // Corporate charcoal banner
const COL_GOLD = "E5A93B";      // Accent divider
const COL_HEAD = "3B2F27";      // Warm dark table header
const COL_CREAM = "FFF4E8";     // Soft highlight row
const COL_ZEBRA = "FAF7F3";     // Subtle zebra row
const COL_BORDER = "D9CFC3";    // Soft crisp border
const COL_WHITE = "FFFFFF";
const COL_TEXT = "2E1E14";
const COL_MUTED = "6E5544";

const ACTION_LABEL: Record<string, string> = {
  query_expiring_batches: "Pengecekan stok",
  calc_expiry_risk: "Hitung prioritas",
  calc_safe_discount: "Cek batas harga",
  generate_promo_copy: "Buat pesan promo",
  generate_bundle_recommendation: "Rekomendasi paket hemat",
  replan_bundle_options: "Penyesuaian harga aman",
  human_approval_gate: "Menunggu persetujuan",
  publish_flash_sale: "Promo ditayangkan",
  unpublish_flash_sale: "Promo ditarik",
  divert_to_donation: "Dialihkan ke donasi",
  reject_proposal: "Promo dibatalkan",
  create_batch: "Tambah produk baru",
  bulk_restock: "Isi stok harian",
  import_csv: "Impor daftar stok",
  update_batch: "Perbarui data stok",
  delete_batch: "Hapus stok",
  delete_product: "Hapus menu",
};

const DECISION_LABEL: Record<string, string> = {
  done: "Selesai",
  info: "Tercatat",
  warning: "Perhatian",
  waiting: "Menunggu",
  approved: "Tayang",
  approved_cutloss: "Tayang",
  donated: "Donasi",
  rejected: "Dibatalkan",
};

const STATUS_LABEL: Record<string, string> = {
  Aman: "Aman",
  Waspada: "Waspada",
  Kritis: "Segera Jual",
  Kedaluwarsa: "Lewat Batas",
};

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: COL_BORDER } },
  left: { style: "thin", color: { argb: COL_BORDER } },
  bottom: { style: "thin", color: { argb: COL_BORDER } },
  right: { style: "thin", color: { argb: COL_BORDER } },
};

function styleBanner(
  ws: ExcelJS.Worksheet,
  endCol: string,
  title: string,
  subtitle: string,
) {
  ws.mergeCells(`A1:${endCol}1`);
  const c1 = ws.getCell("A1");
  c1.value = title;
  c1.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: COL_WHITE } };
  c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_DARK } };
  c1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 30;

  ws.mergeCells(`A2:${endCol}2`);
  const c2 = ws.getCell("A2");
  c2.value = subtitle;
  c2.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COL_TEXT } };
  c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_CREAM } };
  c2.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  c2.border = { bottom: { style: "medium", color: { argb: COL_GOLD } } };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 10;
}

function setupPrint(ws: ExcelJS.Worksheet) {
  ws.views = [{ showGridLines: true }];
  ws.pageSetup = {
    orientation: "landscape",
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const period = url.searchParams.get("period") || "all";
    const now = new Date();
    const payload = await getDashboardSummary(now);
    const { summary, batches, audit_logs } = payload;

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const d7 = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const d30 = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    const filteredLogs = audit_logs.filter((log) => {
      const ts = new Date(log.decided_at).getTime();
      if (period === "today") return ts >= startOfToday;
      if (period === "7d") return ts >= d7;
      if (period === "30d") return ts >= d30;
      return true;
    });

    const periodLabel =
      period === "today"
        ? "Hari Ini"
        : period === "7d"
          ? "7 Hari Terakhir"
          : period === "30d"
            ? "30 Hari Terakhir"
            : "Semua Periode";

    const dateStr = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(now);
    const timeStr = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

    const wb = new ExcelJS.Workbook();
    wb.creator = "RuteSegar";
    wb.created = now;

    // ==========================
    // TAB 1: Ringkasan Eksekutif
    // ==========================
    const wsSum = wb.addWorksheet("Ringkasan Eksekutif", {
      properties: { tabColor: { argb: COL_GOLD } },
    });
    setupPrint(wsSum);
    wsSum.columns = [
      { width: 4 },
      { width: 34 },
      { width: 22 },
      { width: 16 },
      { width: 28 },
    ];
    styleBanner(
      wsSum,
      "E",
      `LAPORAN HARIAN TOKO | ${summary.store_name.toUpperCase()}`,
      `Lokasi: ${summary.store_city}  |  Dicetak: ${dateStr}, ${timeStr} WIB  |  Periode: ${periodLabel}`,
    );

    // Section A: KPI
    wsSum.mergeCells("B4:E4");
    const sA = wsSum.getCell("B4");
    sA.value = "A. RINGKASAN KEUANGAN & OPERASIONAL";
    sA.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: COL_WHITE } };
    sA.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_HEAD } };
    sA.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    wsSum.getRow(4).height = 24;

    const kpiRows: Array<{ label: string; value: number | ExcelJS.CellFormulaValue; fmt: string; note: string; accent?: "profit" | "loss" }> = [
      { label: "Total Produk Aktif Dipantau", value: summary.total_batches, fmt: '#,##0" produk"', note: "Stok tersedia > 0 pcs" },
      { label: "Modal yang Perlu Dijaga (HPP)", value: summary.threat_hpp, fmt: '"Rp "#,##0', note: "Produk batas simpan <= 48 jam" },
      { label: "Modal Promo Sedang Tayang", value: summary.saved_hpp, fmt: '"Rp "#,##0', note: "Total HPP promo aktif" },
      { label: "Estimasi Penjualan Promo", value: summary.saved_sales, fmt: '"Rp "#,##0', note: "Jika seluruh promo terjual" },
      {
        label: "Untung / Rugi Promo (Estimasi)",
        value: { formula: "C8-C7" },
        fmt: '"Rp "#,##0;[Red]"-Rp "#,##0;"Rp "0',
        note: "Positif berarti di atas modal",
        accent: summary.promo_net_profit < 0 ? "loss" : "profit",
      },
      {
        label: "Persentase Modal Terselamatkan",
        value: { formula: "IF(C7=0,0,C8/C7)" },
        fmt: "0.0%",
        note: "Perbandingan estimasi promo terhadap modalnya",
      },
      {
        label: "Potensi Rugi Stok Lewat Batas",
        value: summary.expired_loss_hpp,
        fmt: '"Rp "#,##0',
        note: `${summary.expired_count} produk lewat batas belum terjual`,
        accent: summary.expired_loss_hpp > 0 ? "loss" : undefined,
      },
      { label: "Jumlah Promo Sedang Tayang", value: summary.live_promo_count, fmt: '#,##0" promo"', note: "Aktif pada halaman pelanggan" },
      { label: "Menunggu Persetujuan Pemilik", value: summary.pending_count, fmt: '#,##0" usulan"', note: "Belum tayang sebelum disetujui" },
    ];

    kpiRows.forEach((kr, idx) => {
      const r = 5 + idx;
      const row = wsSum.getRow(r);
      row.height = 22;
      const bg = idx === 4 ? COL_CREAM : idx % 2 === 1 ? COL_ZEBRA : COL_WHITE;

      const cLabel = wsSum.getCell(`B${r}`);
      cLabel.value = kr.label;
      cLabel.font = { name: FONT_NAME, size: 10.5, bold: idx === 4, color: { argb: COL_TEXT } };
      cLabel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cLabel.border = thinBorder;
      cLabel.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      const cVal = wsSum.getCell(`C${r}`);
      cVal.value = kr.value;
      cVal.numFmt = kr.fmt;
      const valColor = kr.accent === "loss" ? "9B2C2C" : kr.accent === "profit" ? "2E6A3B" : COL_TEXT;
      cVal.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: valColor } };
      cVal.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cVal.border = thinBorder;
      cVal.alignment = { vertical: "middle", horizontal: "right" };

      wsSum.mergeCells(`D${r}:E${r}`);
      const cNote = wsSum.getCell(`D${r}`);
      cNote.value = kr.note;
      cNote.font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: COL_MUTED } };
      cNote.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cNote.border = thinBorder;
      cNote.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    });

    wsSum.getRow(14).height = 14;

    // Section B: Status Breakdown
    wsSum.mergeCells("B15:E15");
    const sB = wsSum.getCell("B15");
    sB.value = "B. KONDISI STOK SAAT INI";
    sB.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: COL_WHITE } };
    sB.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_HEAD } };
    sB.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    wsSum.getRow(15).height = 24;

    ["Status Stok", "Jumlah Produk", "Persentase", "Keterangan"].forEach((h, i) => {
      const col = ["B", "C", "D", "E"][i];
      const cell = wsSum.getCell(`${col}16`);
      cell.value = h;
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COL_TEXT } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_CREAM } };
      cell.border = thinBorder;
      cell.alignment = { vertical: "middle", horizontal: i === 0 || i === 3 ? "left" : "center", indent: i === 0 || i === 3 ? 1 : 0 };
    });
    wsSum.getRow(16).height = 22;

    const breakdown = [
      { label: "Aman (> 48 jam)", count: batches.filter((b) => b.status === "Aman").length, note: "Belum memerlukan diskon", fg: "2E6A3B", bg: "F1F7F2" },
      { label: "Waspada (25 - 48 jam)", count: batches.filter((b) => b.status === "Waspada").length, note: "Siapkan rencana promo ringan", fg: "A06512", bg: "FFF4E8" },
      { label: "Segera Jual (1 - 24 jam)", count: batches.filter((b) => b.status === "Kritis").length, note: "Prioritas flash sale atau bundle", fg: "9B2C2C", bg: "FBEAEA" },
      { label: "Lewat Batas (<= 0 jam)", count: batches.filter((b) => b.status === "Kedaluwarsa").length, note: "Terkunci dari penjualan", fg: "5C4738", bg: "EFE9E2" },
    ];

    breakdown.forEach((b, idx) => {
      const r = 17 + idx;
      wsSum.getRow(r).height = 22;
      const c1 = wsSum.getCell(`B${r}`);
      c1.value = b.label;
      c1.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: b.fg } };
      c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: b.bg } };
      c1.border = thinBorder;
      c1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

      const c2 = wsSum.getCell(`C${r}`);
      c2.value = b.count;
      c2.numFmt = '#,##0';
      c2.font = { name: FONT_NAME, size: 10, color: { argb: COL_TEXT } };
      c2.border = thinBorder;
      c2.alignment = { vertical: "middle", horizontal: "center" };

      const c3 = wsSum.getCell(`D${r}`);
      c3.value = { formula: `IF($C$21=0,0,C${r}/$C$21)` };
      c3.numFmt = "0.0%";
      c3.font = { name: FONT_NAME, size: 10, color: { argb: COL_TEXT } };
      c3.border = thinBorder;
      c3.alignment = { vertical: "middle", horizontal: "center" };

      const c4 = wsSum.getCell(`E${r}`);
      c4.value = b.note;
      c4.font = { name: FONT_NAME, size: 9.5, color: { argb: COL_MUTED } };
      c4.border = thinBorder;
      c4.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    });

    wsSum.getRow(21).height = 23;
    wsSum.getCell("B21").value = "TOTAL KESELURUHAN";
    wsSum.getCell("C21").value = { formula: "SUM(C17:C20)" };
    wsSum.getCell("D21").value = { formula: "SUM(D17:D20)" };
    wsSum.getCell("E21").value = "";
    ["B", "C", "D", "E"].forEach((col, i) => {
      const c = wsSum.getCell(`${col}21`);
      c.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COL_TEXT } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_CREAM } };
      c.border = { top: { style: "thin", color: { argb: COL_DARK } }, bottom: { style: "double", color: { argb: COL_DARK } }, left: thinBorder.left, right: thinBorder.right };
      c.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "center", indent: i === 0 ? 1 : 0 };
    });
    wsSum.getCell("C21").numFmt = "#,##0";
    wsSum.getCell("D21").numFmt = "0.0%";

    // ==========================
    // TAB 2: Daftar Stok
    // ==========================
    const wsStock = wb.addWorksheet("Daftar Stok", {
      properties: { tabColor: { argb: "2E6A3B" } },
    });
    setupPrint(wsStock);
    wsStock.columns = [
      { width: 6 },
      { width: 28 },
      { width: 18 },
      { width: 12 },
      { width: 16 },
      { width: 17 },
      { width: 18 },
      { width: 18 },
      { width: 19 },
      { width: 15 },
    ];
    styleBanner(
      wsStock,
      "J",
      `DAFTAR STOK & BATAS SIMPAN | ${summary.store_name.toUpperCase()}`,
      `Per tanggal: ${dateStr}, ${timeStr} WIB`,
    );

    const stockHeaders = [
      "No",
      "Nama Produk",
      "Kategori",
      "Jumlah (pcs)",
      "Modal / pcs",
      "Harga Normal",
      "Total Modal",
      "Total Nilai Normal",
      "Sisa Waktu",
      "Status",
    ];
    const hRow = wsStock.getRow(4);
    hRow.height = 26;
    stockHeaders.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COL_WHITE } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_HEAD } };
      c.border = thinBorder;
      c.alignment = { vertical: "middle", horizontal: i === 1 || i === 2 ? "left" : "center", indent: i === 1 || i === 2 ? 1 : 0, wrapText: true };
    });

    const nowMs = Date.now();
    batches.forEach((b, idx) => {
      const r = 5 + idx;
      const row = wsStock.getRow(r);
      row.height = 22;
      const bg = idx % 2 === 1 ? COL_ZEBRA : COL_WHITE;

      row.getCell(1).value = idx + 1;
      row.getCell(2).value = b.product.sku_name;
      row.getCell(3).value = b.product.category;
      row.getCell(4).value = b.qty_remaining;
      row.getCell(5).value = b.product.hpp_price;
      row.getCell(6).value = b.product.normal_price;
      row.getCell(7).value = { formula: `D${r}*E${r}` };
      row.getCell(8).value = { formula: `D${r}*F${r}` };
      const cd = formatExpiryCountdown(b.expiry_at, nowMs);
      row.getCell(9).value = cd.expired
        ? cd.expiredLabel
        : cd.days > 0
          ? `${cd.days} hari ${cd.clock}`
          : cd.clock;
      row.getCell(10).value = STATUS_LABEL[b.status] ?? b.status;

      for (let col = 1; col <= 10; col++) {
        const c = row.getCell(col);
        c.font = { name: FONT_NAME, size: 10, bold: col === 2, color: { argb: COL_TEXT } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        c.border = thinBorder;
        c.alignment = {
          vertical: "middle",
          horizontal: col === 2 || col === 3 ? "left" : col >= 5 && col <= 8 ? "right" : "center",
          indent: col === 2 || col === 3 ? 1 : 0,
        };
      }
      row.getCell(4).numFmt = "#,##0";
      row.getCell(5).numFmt = '"Rp "#,##0';
      row.getCell(6).numFmt = '"Rp "#,##0';
      row.getCell(7).numFmt = '"Rp "#,##0';
      row.getCell(8).numFmt = '"Rp "#,##0';
      row.getCell(9).numFmt = "@";

      const statusCell = row.getCell(10);
      if (b.status === "Aman") {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F7F2" } };
        statusCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: "2E6A3B" } };
      } else if (b.status === "Waspada") {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4E8" } };
        statusCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: "A06512" } };
      } else if (b.status === "Kritis") {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FBEAEA" } };
        statusCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: "9B2C2C" } };
      } else {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "EFE9E2" } };
        statusCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: "5C4738" } };
      }
    });

    const totalRowIdx = 5 + batches.length;
    const tRow = wsStock.getRow(totalRowIdx);
    tRow.height = 24;
    wsStock.mergeCells(`A${totalRowIdx}:C${totalRowIdx}`);
    tRow.getCell(1).value = "TOTAL KESELURUHAN";
    if (batches.length > 0) {
      tRow.getCell(4).value = { formula: `SUM(D5:D${totalRowIdx - 1})` };
      tRow.getCell(7).value = { formula: `SUM(G5:G${totalRowIdx - 1})` };
      tRow.getCell(8).value = { formula: `SUM(H5:H${totalRowIdx - 1})` };
    }
    for (let col = 1; col <= 10; col++) {
      const c = tRow.getCell(col);
      c.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COL_TEXT } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_CREAM } };
      c.border = { top: { style: "thin", color: { argb: COL_DARK } }, bottom: { style: "double", color: { argb: COL_DARK } }, left: thinBorder.left, right: thinBorder.right };
      c.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : col === 4 ? "center" : col === 7 || col === 8 ? "right" : "center", indent: col === 1 ? 1 : 0 };
    }
    tRow.getCell(4).numFmt = "#,##0";
    tRow.getCell(7).numFmt = '"Rp "#,##0';
    tRow.getCell(8).numFmt = '"Rp "#,##0';
    wsStock.autoFilter = `A4:J${Math.max(4, totalRowIdx - 1)}`;
    wsStock.views = [{ state: "frozen", ySplit: 4, showGridLines: true }];

    // ==========================
    // TAB 3: Riwayat Aktivitas
    // ==========================
    const wsLog = wb.addWorksheet("Riwayat Aktivitas", {
      properties: { tabColor: { argb: "9C5221" } },
    });
    setupPrint(wsLog);
    wsLog.columns = [
      { width: 6 },
      { width: 20 },
      { width: 26 },
      { width: 14 },
      { width: 58 },
    ];
    styleBanner(
      wsLog,
      "E",
      `CATATAN AKTIVITAS TOKO | ${summary.store_name.toUpperCase()}`,
      `Periode: ${periodLabel}  |  Total catatan: ${filteredLogs.length}`,
    );

    const logHeaders = ["No", "Waktu", "Aktivitas", "Status", "Keterangan"];
    const lhRow = wsLog.getRow(4);
    lhRow.height = 25;
    logHeaders.forEach((h, i) => {
      const c = lhRow.getCell(i + 1);
      c.value = h;
      c.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COL_WHITE } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COL_HEAD } };
      c.border = thinBorder;
      c.alignment = { vertical: "middle", horizontal: i === 2 || i === 4 ? "left" : "center", indent: i === 2 || i === 4 ? 1 : 0 };
    });

    filteredLogs.forEach((log, idx) => {
      const r = 5 + idx;
      const row = wsLog.getRow(r);
      row.height = 24;
      const bg = idx % 2 === 1 ? COL_ZEBRA : COL_WHITE;

      row.getCell(1).value = idx + 1;
      row.getCell(2).value = formatDateTime(log.decided_at);
      row.getCell(3).value = ACTION_LABEL[log.tool_name] ?? "Aktivitas toko";
      row.getCell(4).value = DECISION_LABEL[log.decision] ?? "Selesai";
      row.getCell(5).value = log.summary;

      for (let col = 1; col <= 5; col++) {
        const c = row.getCell(col);
        c.font = { name: FONT_NAME, size: 9.8, bold: col === 3, color: { argb: COL_TEXT } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        c.border = thinBorder;
        c.alignment = {
          vertical: "middle",
          horizontal: col === 3 || col === 5 ? "left" : "center",
          indent: col === 3 || col === 5 ? 1 : 0,
          wrapText: col === 5,
        };
      }
    });
    wsLog.views = [{ state: "frozen", ySplit: 4, showGridLines: true }];

    const buffer = await wb.xlsx.writeBuffer();
    const stamp = now.toISOString().slice(0, 10);
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Laporan_Harian_${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/report/xlsx error:", error);
    return NextResponse.json({ error: "Gagal membuat file laporan Excel." }, { status: 500 });
  }
}
