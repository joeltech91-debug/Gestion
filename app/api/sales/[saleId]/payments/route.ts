import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  amount: z.coerce.number().positive(),
  payment_method: z.enum(["cash","mobile_money","bank","card"]).default("cash"),
  reference: z.string().max(120).optional().nullable(),
  notes: z.string().max(1000).optional().nullable()
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ saleId: string }> }) {
  const { saleId } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saleId)) {
    return NextResponse.json({ error: "Vente invalide." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Montant ou mode de paiement invalide." }, { status: 400 });
  const { data, error } = await supabase.rpc("record_sale_payment", {
    p_sale_id: saleId,
    p_amount: parsed.data.amount,
    p_payment_method: parsed.data.payment_method,
    p_reference: parsed.data.reference || null,
    p_notes: parsed.data.notes || null
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data }, { status: 201 });
}
