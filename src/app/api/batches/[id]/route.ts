import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 },
    );
  }
  try {
    const { id } = await context.params;
    if (!id)
      return NextResponse.json(
        { error: "ID batch tidak valid." },
        { status: 400 },
      );
    const body =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : {};
    const quantity = body.quantity;
    const hours = body.hours;
    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > 100000 ||
      (hours !== undefined &&
        (typeof hours !== "number" ||
          !Number.isFinite(hours) ||
          Math.abs(hours) > 720))
    ) {
      return NextResponse.json(
        { error: "Jumlah stok atau sisa jam tidak valid." },
        { status: 400 },
      );
    }
    const supabase = getServerSupabase();
    const { data, error } = await supabase
      .from("inventory_batches")
      .update({
        qty_remaining: quantity,
        ...(hours === undefined
          ? {}
          : {
              expiry_at: new Date(Date.now() + hours * 3600000).toISOString(),
            }),
      })
      .eq("id", id)
      .select("id, product_id, qty_remaining, expiry_at")
      .maybeSingle();
    if (error) throw error;
    if (!data)
      return NextResponse.json(
        { error: "Batch tidak ditemukan." },
        { status: 404 },
      );
    return NextResponse.json({ batch: data });
  } catch (error) {
    console.error("PATCH /api/batches/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui batch." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!id)
      return NextResponse.json(
        { error: "ID batch tidak valid." },
        { status: 400 },
      );
    const supabase = getServerSupabase();
    const { data: linked, error: linkError } = await supabase
      .from("proposal_batches")
      .select("batch_id")
      .eq("batch_id", id)
      .limit(1);
    if (linkError) throw linkError;
    if (linked?.length)
      return NextResponse.json(
        { error: "Batch masih digunakan dalam usulan atau promo." },
        { status: 409 },
      );
    const { data, error } = await supabase
      .from("inventory_batches")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) {
      if (error.code === "23503")
        return NextResponse.json(
          { error: "Batch masih digunakan dan tidak dapat dihapus." },
          { status: 409 },
        );
      throw error;
    }
    if (!data)
      return NextResponse.json(
        { error: "Batch tidak ditemukan." },
        { status: 404 },
      );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/batches/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus batch." },
      { status: 500 },
    );
  }
}
