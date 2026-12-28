import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/db";
import { removeProductImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "ID produk tidak valid." },
        { status: 400 },
      );
    }

    const supabase = getServerSupabase();
    const { data: product, error: prodErr } = await supabase
      .from("products")
      .select("id, sku_name")
      .eq("id", id)
      .maybeSingle();

    if (prodErr) throw prodErr;
    if (!product) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 },
      );
    }

    const { data: batches, error: batchErr } = await supabase
      .from("inventory_batches")
      .select("id")
      .eq("product_id", id);

    if (batchErr) throw batchErr;

    const batchIds = (batches ?? []).map((b) => b.id as string);
    if (batchIds.length > 0) {
      const { data: linked, error: linkErr } = await supabase
        .from("proposal_batches")
        .select("batch_id")
        .in("batch_id", batchIds)
        .limit(1);

      if (linkErr) throw linkErr;
      if (linked?.length) {
        return NextResponse.json(
          {
            error:
              "Produk masih terhubung dengan usulan atau promo, sehingga tidak dapat dihapus.",
          },
          { status: 409 },
        );
      }
    }

    const { error: delErr } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (delErr) {
      if (delErr.code === "23503") {
        return NextResponse.json(
          { error: "Produk masih digunakan dan tidak dapat dihapus." },
          { status: 409 },
        );
      }
      throw delErr;
    }

    try {
      await removeProductImage(supabase, product.sku_name as string);
    } catch (imgErr) {
      console.error("Remove product image error:", imgErr);
    }

    await supabase.from("trace_approval_logs").insert({
      proposal_id: null,
      tool_name: "delete_product",
      summary: `Menghapus produk "${product.sku_name}" beserta seluruh batch stoknya.`,
      decision: "info",
    });

    return NextResponse.json({
      ok: true,
      deleted_name: product.sku_name,
    });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus produk." },
      { status: 500 },
    );
  }
}
