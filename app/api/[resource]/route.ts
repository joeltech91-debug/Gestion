import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const fields: Record<string, string[]> = {
  products: ["name","sku","description","category","unit","purchase_price","selling_price","stock_quantity","alert_threshold","is_active"],
  customers: ["name","phone","email","address","notes"],
  suppliers: ["name","phone","email","address","notes"],
  sales: ["customer_id","reference","subtotal","discount","total","payment_method","payment_status","notes"],
  expenses: ["label","category","amount","payment_method","notes","expense_date"],
  invoices: ["sale_id","reference","status","due_date","issued_at"],
  stock_movements: ["product_id","movement_type","quantity","reason","reference"],
  quotes: ["customer_id","reference","status","subtotal","discount","total","valid_until","notes"],
  quote_items: ["quote_id","product_id","description","quantity","unit_price","line_total"],
  purchases: ["supplier_id","reference","status","subtotal","total","purchase_date","expected_date","notes"],
  purchase_items: ["purchase_id","product_id","description","quantity","unit_cost","line_total"]
};
const schema = z.record(z.string(), z.unknown());
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
async function context(resource: string) {
  if (!Object.hasOwn(fields, resource)) throw new Error("UNKNOWN_RESOURCE");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("UNAUTHENTICATED");
  const { data: profile, error } = await supabase.from("profiles").select("tenant_id,role").eq("id", user.id).single();
  if (error || !profile?.tenant_id) throw new Error("TENANT_REQUIRED");
  return { supabase, user, tenantId: profile.tenant_id, role: profile.role };
}
function safeValues(resource: string, input: Record<string, unknown>) {
  const allowed = fields[resource];
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (allowed.includes(key) && !(resource === "purchases" && key === "status" && value === "received")) {\n      const nullable = ["customer_id","supplier_id","product_id","sale_id","quote_id","purchase_id","due_date","valid_until","expected_date"];\n      values[key] = value === "" && nullable.includes(key) ? null : value;\n    }
  }
  return values;
}
function errorResponse(e: unknown) {
  const message = e instanceof Error ? e.message : "";
  if (message === "UNAUTHENTICATED") return fail("Connexion requise.", 401);
  if (message === "TENANT_REQUIRED") return fail("Aucune entreprise n'est associée à ce compte. Configure le profil Supabase.", 403);
  if (message === "UNKNOWN_RESOURCE") return fail("Ressource inconnue.", 404);
  return fail("Une erreur est survenue lors du traitement.", 400);
}
export async function GET(_req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params;
    const { supabase } = await context(resource);
    const { data, error } = await supabase.from(resource).select("*").order("created_at", { ascending: false }).limit(500);
    if (error) return fail(error.message);
    return NextResponse.json({ data });
  } catch (e) { return errorResponse(e); }
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params;
    const { supabase, user, tenantId } = await context(resource);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail("Données invalides.");
    const values = safeValues(resource, parsed.data);
    if (["sales","quotes","purchases"].includes(resource)) values.created_by = user.id;
    const { data, error } = await supabase.from(resource).insert({ ...values, tenant_id: tenantId }).select("*").single();
    if (error) return fail(error.message);
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params;
    const { supabase } = await context(resource);
    const body = await req.json();
    if (resource === "purchases") { const { data: purchase } = await supabase.from("purchases").select("status").eq("id", body.id).single(); if (purchase?.status === "received") return fail("Une commande réceptionnée ne peut plus être modifiée.", 409); }
    if (resource === "purchase_items") { const { data: item } = await supabase.from("purchase_items").select("purchase_id").eq("id", body.id).single(); if (item?.purchase_id) { const { data: purchase } = await supabase.from("purchases").select("status").eq("id", item.purchase_id).single(); if (purchase?.status === "received") return fail("Les lignes d'un achat réceptionné sont verrouillées.", 409); } }
    const id = z.string().uuid().safeParse(body.id);
    const parsed = schema.safeParse(body.values);
    if (!id.success || !parsed.success) return fail("Identifiant ou données invalides.");
    const values = safeValues(resource, parsed.data);
    if (!Object.keys(values).length) return fail("Aucun champ modifiable fourni.");
    const { data, error } = await supabase.from(resource).update(values).eq("id", id.data).select("*").single();
    if (error) return fail(error.message);
    return NextResponse.json({ data });
  } catch (e) { return errorResponse(e); }
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params;
    const { supabase } = await context(resource);
    const id = z.string().uuid().safeParse(new URL(req.url).searchParams.get("id"));
    if (id.success && resource === "purchases") { const { data: purchase } = await supabase.from("purchases").select("status").eq("id", id.data).single(); if (purchase?.status === "received") return fail("Une commande réceptionnée ne peut pas être supprimée : utilisez un retour fournisseur.", 409); }
    if (id.success && resource === "purchase_items") { const { data: item } = await supabase.from("purchase_items").select("purchase_id").eq("id", id.data).single(); if (item?.purchase_id) { const { data: purchase } = await supabase.from("purchases").select("status").eq("id", item.purchase_id).single(); if (purchase?.status === "received") return fail("Les lignes d'un achat réceptionné sont verrouillées.", 409); } }
    if (!id.success) return fail("Identifiant invalide.");
    const { error } = await supabase.from(resource).delete().eq("id", id.data);
    if (error) return fail(error.message);
    return NextResponse.json({ success: true });
  } catch (e) { return errorResponse(e); }
}
