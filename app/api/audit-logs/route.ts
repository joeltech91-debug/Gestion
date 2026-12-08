import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", user.id).single();
  if (!profile?.tenant_id) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 403 });
  const { data, error } = await supabase.from("audit_logs").select("id,actor_id,table_name,record_id,action,created_at").order("created_at",{ascending:false}).limit(300);
  if (error) return NextResponse.json({ error: "Impossible de charger le journal d'activité." }, { status: 400 });
  return NextResponse.json({ data });
}
