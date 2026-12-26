import ExcelJS from "exceljs";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const FONT_NAME = "Times New Roman";

export async function GET() {
  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = "RuteSegar";
    const ws = wb.addWorksheet("Template Stok", {
      properties: { tabColor: { argb: "E5A93B" } },
    });

    ws.columns = [
      { width: 6 },
      { width: 28 },
      { width: 18 },
      { width: 14 },
      { width: 18 },
      { width: 18 },
      { width: 14 },
    ];

    ws.mergeCells("A1:G1");
    const c1 = ws.getCell("A1");
    c1.value = "TEMPLATE IMPOR STOK HARIAN | RUTESEGAR";
    c1.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: "FFFFFF" } };
    c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "222222" } };
    c1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    ws.getRow(1).height = 28;

    ws.mergeCells("A2:G2");
    const c2 = ws.getCell("A2");
    c2.value = "Petunjuk: Isi data mulai baris 5. Hapus atau ganti baris contoh di bawah. Tulis angka saja tanpa Rp atau titik.";
    c2.font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: "2E1E14" } };
    c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4E8" } };
    c2.border = { bottom: { style: "medium", color: { argb: "E5A93B" } } };
    c2.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    ws.getRow(2).height = 21;

    ws.getRow(3).height = 8;

    const headers = [
      "No",
      "Nama Produk",
      "Kategori",
      "Jumlah (pcs)",
      "Modal / pcs",
      "Harga Normal",
      "Sisa Jam",
    ];
    const hRow = ws.getRow(4);
    hRow.height = 25;
    headers.forEach((h, i) => {
      const cell = hRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: "FFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "3B2F27" } };
      cell.alignment = { vertical: "middle", horizontal: i === 1 || i === 2 ? "left" : "center", indent: i === 1 || i === 2 ? 1 : 0 };
      cell.border = {
        top: { style: "thin", color: { argb: "D9CFC3" } },
        left: { style: "thin", color: { argb: "D9CFC3" } },
        bottom: { style: "thin", color: { argb: "D9CFC3" } },
        right: { style: "thin", color: { argb: "D9CFC3" } },
      };
    });

    const samples = [
      [1, "Danish Aprikot", "Pastry", 15, 9000, 17000, 12],
      [2, "Es Kopi Susu Gula Aren", "Minuman", 20, 8000, 18000, 16],
      [3, "Nasi Bento Ayam Teriyaki", "Makanan Berat", 10, 14000, 28000, 8],
    ];

    const border = {
      top: { style: "thin" as const, color: { argb: "D9CFC3" } },
      left: { style: "thin" as const, color: { argb: "D9CFC3" } },
      bottom: { style: "thin" as const, color: { argb: "D9CFC3" } },
      right: { style: "thin" as const, color: { argb: "D9CFC3" } },
    };

    samples.forEach((vals, idx) => {
      const r = 5 + idx;
      const row = ws.getRow(r);
      row.height = 22;
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.font = { name: FONT_NAME, size: 10, color: { argb: "2E1E14" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 1 ? "FAF7F3" : "FFFFFF" } };
        c.border = border;
        c.alignment = {
          vertical: "middle",
          horizontal: i === 1 || i === 2 ? "left" : i === 4 || i === 5 ? "right" : "center",
          indent: i === 1 || i === 2 ? 1 : 0,
        };
      });
      row.getCell(4).numFmt = "#,##0";
      row.getCell(5).numFmt = '"Rp "#,##0';
      row.getCell(6).numFmt = '"Rp "#,##0';
      row.getCell(7).numFmt = "0";
    });

    // Empty formatted rows ready for typing (rows 8..34)
    for (let r = 8; r <= 34; r++) {
      const row = ws.getRow(r);
      row.height = 21;
      for (let col = 1; col <= 7; col++) {
        const c = row.getCell(col);
        c.font = { name: FONT_NAME, size: 10, color: { argb: "2E1E14" } };
        c.border = border;
        c.alignment = {
          vertical: "middle",
          horizontal: col === 2 || col === 3 ? "left" : col === 5 || col === 6 ? "right" : "center",
          indent: col === 2 || col === 3 ? 1 : 0,
        };
      }
      row.getCell(4).numFmt = "#,##0";
      row.getCell(5).numFmt = '"Rp "#,##0';
      row.getCell(6).numFmt = '"Rp "#,##0';
      row.getCell(7).numFmt = "0";
    }

    ws.views = [{ state: "frozen", ySplit: 4, showGridLines: true }];

    const buffer = await wb.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Template_Stok_RuteSegar.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/batches/template error:", error);
    return NextResponse.json({ error: "Gagal membuat template Excel." }, { status: 500 });
  }
}
