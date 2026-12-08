import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const resources = ["products", "customers", "suppliers", "sales", "expenses", "invoices", "stock_movements"] as const;
const createSchema = z.record(z.string(), z.unknown());
function fail(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }
async function table(resource: string) {
  if (!resources.includes(resource as typeof resources[number])) throw new Error("Ressource inconnue.");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("UNAUTHENTICATED");
  return { supabase, user };
}
export async function GET(_req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params; const { supabase } = await table(resource);
    const { data, error } = await supabase.from(resource).select("*").order("created_at", { ascending: false }).limit(500);
    if (error) return fail(error.message, 400);
    return NextResponse.json({ data });
  } catch (e) { return fail(e instanceof Error && e.message === "UNAUTHENTICATED" ? "Connexion requise." : "Impossible de charger les données.", e instanceof Error && e.message === "UNAUTHENTICATED" ? 401 : 400); }
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params; const { supabase } = await table(resource);
    const parsed = createSchema.safeParse(await req.json()); if (!parsed.success) return fail("Données invalides.");
    const { data, error } = await supabase.from(resource).insert(parsed.data).select("*").single();
    if (error) return fail(error.message, 400);
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) { return fail(e instanceof Error && e.message === "UNAUTHENTICATED" ? "Connexion requise." : "Requête invalide.", e instanceof Error && e.message === "UNAUTHENTICATED" ? 401 : 400); }
}
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params; const { supabase } = await table(resource);
    const body = await req.json(); const id = z.string().uuid().safeParse(body.id);
    if (!id.success) return fail("Identifiant invalide.");
    const parsed = createSchema.safeParse(body.values); if (!parsed.success) return fail("Données invalides.");
    const { id: _id, tenant_id: _tenant, created_at: _created, ...values } = parsed.data as Record<string, unknown>;
    const { data, error } = await supabase.from(resource).update(values).eq("id", id.data).select("*").single();
    if (error) return fail(error.message, 400);
    return NextResponse.json({ data });
  } catch (e) { return fail(e instanceof Error && e.message === "UNAUTHENTICATED" ? "Connexion requise." : "Requête invalide.", e instanceof Error && e.message === "UNAUTHENTICATED" ? 401 : 400); }
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  try {
    const { resource } = await ctx.params; const { supabase } = await table(resource);
    const id = new URL(req.url).searchParams.get("id"); if (!id || !z.string().uuid().safeParse(id).success) return fail("Identifiant invalide.");
    const { error } = await supabase.from(resource).delete().eq("id", id);
    if (error) return fail(error.message, 400);
    return NextResponse.json({ success: true });
  } catch (e) { return fail(e instanceof Error && e.message === "UNAUTHENTICATED" ? "Connexion requise." : "Requête invalide.", e instanceof Error && e.message === "UNAUTHENTICATED" ? 401 : 400); }
}
