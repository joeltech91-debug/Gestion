import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const saleSchema = z.object({
  customer_id: z.string().uuid().nullable().optional(),
  reference: z.string().trim().min(1).max(80),
  discount: z.coerce.number().min(0).default(0),
  payment_method: z.enum(["cash","mobile_money","bank","card"]).default("cash"),
  notes: z.string().max(2000).optional().nullable(),
  initial_payment: z.coerce.number().min(0).default(0),
  items: z.array(z.object({
    product_id: z.string().uuid().nullable().optional(),
    description: z.string().trim().min(1).max(240),
    quantity: z.coerce.number().positive(),
    unit_price: z.coerce.number().min(0)
  })).min(1).max(100)
});

async function authenticatedClient() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Connexion requise." }, { status: 401 }) };
  const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", user.id).single();
  if (!profile?.tenant_id) return { error: NextResponse.json({ error: "Aucune entreprise associée à ce compte." }, { status: 403 }) };
  return { supabase, user };
}

export async function GET() {
  const ctx = await authenticatedClient();
  if ("error" in ctx) return ctx.error;
  const { data, error } = await ctx.supabase.from("sales").select("*,customers(name,phone),sale_items(*),sale_payments(*)").order("created_at",{ascending:false}).limit(500);
  if (error) return NextResponse.json({ error: "Impossible de charger les ventes." }, { status: 400 });
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const ctx = await authenticatedClient();
  if ("error" in ctx) return ctx.error;
  const parsed = saleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Vérifie les articles, les quantités, les prix et le paiement." }, { status: 400 });
  const input = parsed.data;
  const { data, error } = await ctx.supabase.rpc("create_sale_with_items", {
    p_customer_id: input.customer_id || null,
    p_reference: input.reference,
    p_discount: input.discount,
    p_payment_method: input.payment_method,
    p_notes: input.notes || null,
    p_items: input.items,
    p_initial_payment: input.initial_payment
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH() {
  return NextResponse.json({ error: "Une vente validée n'est pas modifiable directement. Enregistre un encaissement complémentaire ou contacte l'administrateur pour une correction tracée." }, { status: 409 });
}
export async function DELETE() {
  return NextResponse.json({ error: "La suppression directe des ventes est désactivée pour préserver l'historique et les mouvements de stock." }, { status: 409 });
}
