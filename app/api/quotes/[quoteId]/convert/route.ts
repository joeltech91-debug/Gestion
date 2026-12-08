import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const inputSchema = z.object({
  reference: z.string().trim().min(1).max(80),
  payment_method: z.enum(["cash","mobile_money","bank","card"]).default("cash"),
  initial_payment: z.coerce.number().min(0).default(0)
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ quoteId: string }> }) {
  const { quoteId } = await ctx.params;
  if (!z.string().uuid().safeParse(quoteId).success) return NextResponse.json({ error: "Devis invalide." }, { status: 400 });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("tenant_id,role").eq("id", user.id).single();
  if (!profile?.tenant_id) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
  if (!["owner","admin","manager","cashier"].includes(profile.role)) return NextResponse.json({ error: "Vous n'avez pas le droit de convertir un devis." }, { status: 403 });
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Référence ou paiement invalide." }, { status: 400 });
  const { data, error } = await supabase.rpc("convert_quote_to_sale", {
    p_quote_id: quoteId,
    p_sale_reference: parsed.data.reference,
    p_payment_method: parsed.data.payment_method,
    p_initial_payment: parsed.data.initial_payment
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data }, { status: 201 });
}
