import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_req: Request, ctx: { params: Promise<{ purchaseId: string }> }) {
  const { purchaseId } = await ctx.params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("tenant_id,role").eq("id", user.id).single();
  if (!profile?.tenant_id) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
  if (!["owner","admin","manager","stock"].includes(profile.role)) return NextResponse.json({ error: "Vous n'avez pas le droit de réceptionner un achat." }, { status: 403 });
  const { data, error } = await supabase.rpc("receive_purchase", { p_purchase_id: purchaseId });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data });
}
